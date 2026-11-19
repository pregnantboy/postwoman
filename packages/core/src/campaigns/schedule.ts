import { sql } from 'drizzle-orm';
import type { CampaignScheduled, ScheduleCancelled } from '@postwoman/contracts';
import * as admin from '../admin/index.js';
import { type DbWriter, type Tx, withTx } from '../db/index.js';
import * as delivery from '../delivery/index.js';
import { AppError } from '../errors.js';
import type { JobsQueue } from '../queues.js';
import * as recipients from '../recipients/index.js';
import { beginRun, checkSendable, lockOwnCampaign, runImportFor, type SendInput } from './send.js';

// Schedule, reschedule, cancel and the polled start (S-054; SA-60 as ruled in D-155 (2)). Postgres is the only
// record of a schedule: a `jobs` scheduler polls for due campaigns every 15 s; there is no per-campaign job.
// Every path takes the locks in one order: flip lock, campaign row (then list, run, deliveries).

export const SCHEDULED_SENDS_JOB = 'scheduled_sends';
const DUE_PER_TICK = 100;
const OVERDUE_AFTER = '2 minutes'; // scheduled_overdue (IE-54)

const iso = (v: unknown) => new Date(v as string).toISOString();

/** "In the future" and "at most a year ahead", on the database clock, the one the poller compares against (SA-60 §5). */
async function checkTime(tx: Tx, scheduledAt: string): Promise<void> {
  const { rows } = await tx.execute(sql`
    SELECT ${scheduledAt}::timestamptz > now() AS future, ${scheduledAt}::timestamptz <= now() + interval '1 year' AS near, now() + interval '1 year' AS latest`);
  const r = rows[0] as { future: boolean; near: boolean; latest: Date };
  if (!r.future) throw new AppError(400, 'schedule_in_past', 'Choose a time in the future.');
  // The page words "Choose a date before <date>." from `latest`, not from the browser's clock (D-155 (2) Q-S3).
  if (!r.near) throw new AppError(400, 'schedule_too_far', 'Choose a time within a year.', undefined, { latest: iso(r.latest) });
}

/** Schedule: every Send-now check, then the time; `scheduled` with no run (the run is made at the start, SA-60 §4). */
export function scheduleSend(db: DbWriter, input: SendInput & { scheduledAt: string }): Promise<CampaignScheduled> {
  return withTx(db, async (tx) => {
    const checked = await checkSendable(tx, input);
    await checkTime(tx, input.scheduledAt);
    const { rows } = await tx.execute(sql`
      UPDATE campaigns SET status = 'scheduled', scheduled_at = ${input.scheduledAt}::timestamptz, updated_at = now()
      WHERE id = ${input.campaignId} RETURNING scheduled_at`);
    const scheduledAt = iso((rows[0] as { scheduled_at: Date }).scheduled_at);
    await admin.audit(tx, {
      action: 'campaign.scheduled',
      actorUserId: input.owner.id,
      actorIp: input.ip,
      resourceType: 'campaign',
      resourceId: input.campaignId,
      details: { scheduledAt, ...checked },
    });
    return { status: 'scheduled', scheduledAt };
  });
}

type Officer = { campaignId: number; owner: { id: number }; ip: string | null };

/** The campaign, locked, if it is still scheduled: 409 `not_scheduled` for a draft, `already_started` once it has started. */
async function lockScheduled(tx: Tx, input: Officer) {
  const campaign = await lockOwnCampaign(tx, input.campaignId, input.owner.id);
  if (campaign.status === 'draft') throw new AppError(409, 'not_scheduled', 'This campaign is not scheduled', undefined, { status: campaign.status });
  if (campaign.status !== 'scheduled') throw new AppError(409, 'already_started', 'Sending has already started', undefined, { status: campaign.status });
  return campaign;
}

/** A new time for a scheduled campaign. No version: nothing can change while it is scheduled. */
export function reschedule(db: DbWriter, input: Officer & { scheduledAt: string }): Promise<CampaignScheduled> {
  return withTx(db, async (tx) => {
    const campaign = await lockScheduled(tx, input);
    await checkTime(tx, input.scheduledAt);
    const { rows } = await tx.execute(sql`
      UPDATE campaigns SET scheduled_at = ${input.scheduledAt}::timestamptz, updated_at = now() WHERE id = ${input.campaignId} RETURNING scheduled_at`);
    const scheduledAt = iso((rows[0] as { scheduled_at: Date }).scheduled_at);
    await admin.audit(tx, {
      action: 'campaign.rescheduled',
      actorUserId: input.owner.id,
      actorIp: input.ip,
      resourceType: 'campaign',
      resourceId: input.campaignId,
      details: { from: iso(campaign.scheduled_at), to: scheduledAt },
    });
    return { status: 'scheduled', scheduledAt };
  });
}

/** Cancel returns the campaign to draft, its version unchanged (arch §5.1: no `cancelled` status). */
export function cancelSchedule(db: DbWriter, input: Officer): Promise<ScheduleCancelled> {
  return withTx(db, async (tx) => {
    const campaign = await lockScheduled(tx, input);
    await tx.execute(sql`UPDATE campaigns SET status = 'draft', scheduled_at = NULL, updated_at = now() WHERE id = ${input.campaignId}`);
    await admin.audit(tx, {
      action: 'campaign.schedule_cancelled',
      actorUserId: input.owner.id,
      actorIp: input.ip,
      resourceType: 'campaign',
      resourceId: input.campaignId,
      details: { scheduledAt: iso(campaign.scheduled_at) },
    });
    return { status: 'draft', version: campaign.version };
  });
}

/**
 * Starts one due campaign, entering through the same locks as Send now, never the row first (that would invert
 * the order against the import flip). Re-reads under the lock: no longer scheduled, or not yet due, is null, so
 * overlapping ticks start it once. No blockers and no recount: the officer passed them when scheduling, and
 * worker-send re-checks the allowlist per row. A 5 s lock timeout lets a tick skip a campaign an officer holds.
 */
export function startScheduled(db: DbWriter, campaignId: number): Promise<{ runId: number; lagMs: number } | null> {
  return withTx(db, async (tx) => {
    await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
    await recipients.lockCampaignImports(tx, campaignId);
    const { rows } = await tx.execute(sql`
      SELECT status, scheduled_at <= now() AS due, mailing_list_id,
        (SELECT id FROM imports WHERE campaign_id = c.id AND status = 'ready') AS import_id
      FROM campaigns c WHERE id = ${campaignId} AND deleted_at IS NULL FOR UPDATE`);
    const c = rows[0] as { status: string; due: boolean; import_id: string | null; mailing_list_id: string | null } | undefined;
    if (c?.status !== 'scheduled' || !c.due) return null;
    // A scheduled campaign can't lose its file (the import flip refuses a non-draft) or its list (delete refuses
    // a scheduled one), so either is a bug: the tick logs it every 15 s and scheduled_overdue pages.
    // A list campaign sends to whoever is on the list now (SA-59 §7).
    if (!c.import_id && !c.mailing_list_id) throw new Error('scheduled campaign has no ready import');
    const importId = await runImportFor(tx, campaignId, { importId: Number(c.import_id), listId: c.mailing_list_id ? Number(c.mailing_list_id) : null });
    const { runId } = await beginRun(tx, campaignId, importId);
    const { rows: lag } = await tx.execute(sql`
      SELECT (extract(epoch FROM sent_at - scheduled_at) * 1000)::bigint AS ms FROM campaigns WHERE id = ${campaignId}`);
    await admin.audit(tx, {
      action: 'campaign.send_started',
      actorUserId: null, // the system starts it; who scheduled it is in campaign.scheduled
      actorIp: null,
      resourceType: 'campaign',
      resourceId: campaignId,
      details: { runId, importId, listId: c.mailing_list_id ? Number(c.mailing_list_id) : null, scheduled: true },
    });
    return { runId, lagMs: Number((lag[0] as { ms: string }).ms) };
  });
}

const pgCode = (err: unknown): unknown =>
  typeof err === 'object' && err !== null ? ((err as { code?: unknown }).code ?? pgCode((err as { cause?: unknown }).cause)) : undefined;

export interface StartDueResult {
  started: { campaignId: number; runId: number; lagMs: number }[];
  /** Held by an officer's lock past the timeout: tried again next tick. */
  skipped: number;
  failed: { campaignId: number; err: string }[];
  /** Runs started whose jobs:materialise couldn't be added. */
  enqueueLost: number[];
  /** Still scheduled more than 2 minutes past their time, after this tick (scheduled_overdue). */
  overdue: number;
}

/**
 * One poll (SA-60 §3): starts each due campaign in its own transaction, so one failure doesn't stop the rest,
 * then adds jobs:materialise after each commit (the reconciler re-adds a lost one). With `paused` (the restore
 * guard, SEND_STARTS_PAUSED) it starts nothing.
 */
export async function startDue(deps: { db: DbWriter; jobs: JobsQueue; paused: boolean }): Promise<StartDueResult> {
  const out: StartDueResult = { started: [], skipped: 0, failed: [], enqueueLost: [], overdue: 0 };
  if (!deps.paused) {
    const { rows } = await deps.db.execute(sql`
      SELECT id FROM campaigns WHERE status = 'scheduled' AND scheduled_at <= now() AND deleted_at IS NULL ORDER BY scheduled_at LIMIT ${DUE_PER_TICK}`);
    for (const { id } of rows as { id: string }[]) {
      const campaignId = Number(id);
      try {
        const started = await startScheduled(deps.db, campaignId);
        if (!started) continue;
        out.started.push({ campaignId, ...started });
        // The reconciler re-adds a lost one after a minute; the worker logs it so the loss shows (SA-63).
        await delivery.enqueueMaterialise(deps.jobs, started.runId).catch(() => out.enqueueLost.push(started.runId));
      } catch (err) {
        if (pgCode(err) === '55P03') out.skipped++;
        else out.failed.push({ campaignId, err: err instanceof Error ? err.message : String(err) });
      }
    }
  }
  const { rows } = await deps.db.execute(sql`
    SELECT count(*)::int AS n FROM campaigns WHERE status = 'scheduled' AND scheduled_at < now() - ${OVERDUE_AFTER}::interval AND deleted_at IS NULL`);
  out.overdue = (rows[0] as { n: number }).n;
  return out;
}
