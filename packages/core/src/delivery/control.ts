import { sql } from 'drizzle-orm';
import * as admin from '../admin/index.js';
import { type DbWriter, type Tx, withTx } from '../db/index.js';
import { AppError } from '../errors.js';
import type { JobsQueue, SendQueue } from '../queues.js';
import { applyStatusDeltas, type StatusChange } from './stats.js';

// Stop, auto-halt and resume (S-055, S-057; SA-54 §3-§5 as ruled in D-147). A stopped or halted run is
// final: the stop job turns what's left of it into `unsent` (or `unconfirmed` for expired leases) and then
// sets `finished_at`; Resume is a new `retry` run. Lock order everywhere: campaign, run, deliveries. The
// campaign lock is FOR NO KEY UPDATE: a sender holding the run inserts counter rows whose foreign key takes
// KEY SHARE on the campaign, which FOR UPDATE would block (a deadlock, found in the wave 1 closing run).

export const STOP_JOB = 'stop-run';
/** D-147 (5): halt at more than 10 hard bounces and more than 5% of what SES accepted (H > 10 and 20H > S). */
export const HALT_MIN_HARD_BOUNCES = 10;
export const HALT_HARD_BOUNCE_ONE_IN = 20;
const STOP_RANGE = 200; // chunks per transaction when the stop job marks queued rows unsent

/** H and S over the 16 shard rows: hard bounces, and rows SES accepted (SA-54 §5). */
const SUMS = sql`
  SELECT coalesce(sum(hard_bounced), 0)::int AS h, coalesce(sum(accepted + delivered + opened + bounced + complained + rejected), 0)::int AS s
  FROM campaign_stats_shards`;

/** Adds the stop job after the stop or halt committed. 40 tries 5 s apart outlast the 180 s lease (SA-54 §3.3). */
export async function enqueueStop(jobs: JobsQueue, runId: number): Promise<void> {
  await jobs.add(STOP_JOB, { runId }, { jobId: `stop-${runId}`, attempts: 40, backoff: { type: 'fixed', delay: 5_000 }, removeOnComplete: true, removeOnFail: true });
}

type Latest = { id: string; status: string; finished_at: Date | null };
/** The campaign (locked, with its status), then its latest run (locked). Null: no such campaign. */
async function lockLatest(tx: Tx, campaignId: number, ownerId: number) {
  const { rows } = await tx.execute(sql`
    SELECT status, redacted_at FROM campaigns WHERE id = ${campaignId} AND owner_user_id = ${ownerId} AND deleted_at IS NULL FOR NO KEY UPDATE`);
  const campaign = rows[0] as { status: string; redacted_at: Date | null } | undefined;
  if (!campaign) throw new AppError(404, 'not_found', 'Not found');
  const run = (await tx.execute(sql`SELECT id, status, finished_at FROM campaign_runs WHERE campaign_id = ${campaignId} ORDER BY id DESC LIMIT 1 FOR UPDATE`)).rows[0] as
    | Latest
    | undefined;
  return { campaign, run };
}

/**
 * Stop (SA-54 §3.1). A running run becomes `stopped` with `stopped_at`, the campaign `stopped`, audited;
 * `stopped: true` means the caller adds the stop job. A run already stopped or halted is a double click.
 * Starting (`materialising`) is 409 `not_stoppable_yet` (D-147 (6)); a finished run 409 `already_finished`.
 */
export function stopCampaign(db: DbWriter, input: { campaignId: number; owner: { id: number }; ip: string | null }): Promise<{ runId: number; stopped: boolean }> {
  return withTx(db, async (tx) => {
    const { run } = await lockLatest(tx, input.campaignId, input.owner.id);
    if (!run) throw new AppError(404, 'not_found', 'Not found');
    const runId = Number(run.id);
    if (run.status === 'stopped' || run.status === 'halted') return { runId, stopped: false };
    if (run.status === 'materialising') throw new AppError(409, 'not_stoppable_yet', 'Sending is still starting. Try again in a few seconds.');
    if (run.status !== 'running') throw new AppError(409, 'already_finished', 'This campaign has finished sending');
    await tx.execute(sql`UPDATE campaign_runs SET status = 'stopped', stopped_at = now() WHERE id = ${runId}`);
    await tx.execute(sql`UPDATE campaigns SET status = 'stopped', updated_at = now() WHERE id = ${input.campaignId}`);
    await admin.audit(tx, { action: 'campaign.stopped', actorUserId: input.owner.id, actorIp: input.ip, resourceType: 'campaign', resourceId: input.campaignId, details: { runId } });
    return { runId, stopped: true };
  });
}

/**
 * Auto-halt (SA-54 §5, D-147 (5)): for each campaign, its running run halts when its hard bounces and
 * accepted rows since it started (less the run's baseline) cross the rule. A cheap unlocked read first;
 * only a crossing takes the campaign lock, then re-checks under the run lock. Returns the halted run ids,
 * for the caller to add their stop jobs. Run by the ingest after a batch with a hard bounce, and by the
 * reconciler every minute (two batches that each saw the threshold not yet crossed).
 */
export async function haltIfOver(db: DbWriter, campaignIds: number[]): Promise<number[]> {
  const halted: number[] = [];
  const over = sql`(tot.h - r.halt_base_hard) > ${HALT_MIN_HARD_BOUNCES} AND (tot.h - r.halt_base_hard) * ${HALT_HARD_BOUNCE_ONE_IN} > (tot.s - r.halt_base_sent)`;
  for (const campaignId of new Set(campaignIds)) {
    const crossing = await db.execute(sql`
      SELECT 1 FROM campaign_runs r CROSS JOIN LATERAL (${SUMS} WHERE campaign_id = r.campaign_id) tot
      WHERE r.campaign_id = ${campaignId} AND r.status = 'running' AND ${over}`);
    if (!crossing.rows.length) continue;
    await withTx(db, async (tx) => {
      await tx.execute(sql`SELECT 1 FROM campaigns WHERE id = ${campaignId} FOR NO KEY UPDATE`);
      const { rows } = await tx.execute(sql`
        UPDATE campaign_runs r SET status = 'halted', stopped_at = now()
        FROM (${SUMS} WHERE campaign_id = ${campaignId}) tot
        WHERE r.campaign_id = ${campaignId} AND r.status = 'running' AND ${over}
        RETURNING r.id, tot.h - r.halt_base_hard AS hard, tot.s - r.halt_base_sent AS sent`);
      const run = rows[0] as { id: string; hard: number; sent: number } | undefined;
      if (!run) return;
      await tx.execute(sql`UPDATE campaigns SET status = 'halted', updated_at = now() WHERE id = ${campaignId} AND status = 'sending'`);
      // The system acted, so no actor (SA-54 §5).
      await admin.audit(tx, { action: 'campaign.halted', resourceType: 'campaign', resourceId: campaignId, details: { runId: Number(run.id), hardBounces: run.hard, sent: run.sent } });
      halted.push(Number(run.id));
    });
  }
  return halted;
}

/**
 * `sending` rows of the run past their lease become `unconfirmed`, never `queued` (arch §6.5, §7.1): the
 * reconciler's sweep and the stop job's step 3. Locked in id order, as the ingest and the result write lock them.
 */
export async function sweepExpired(db: DbWriter, runId: number): Promise<number> {
  return withTx(db, async (tx) => {
    const { rows } = await tx.execute(sql`
      WITH o AS (
        SELECT id, queued_at, status AS old, campaign_id FROM deliveries
        WHERE active_run_id = ${runId} AND status = 'sending' AND lease_until < now()
        ORDER BY id FOR UPDATE)
      UPDATE deliveries d SET status = 'unconfirmed', lease_until = NULL, status_at = now() FROM o
      WHERE d.id = o.id AND d.queued_at = o.queued_at
      RETURNING o.old, d.status AS new, o.campaign_id`);
    const changed = rows as unknown as (StatusChange & { campaign_id: string })[];
    if (changed.length) await applyStatusDeltas(tx, Number(changed[0]!.campaign_id), changed);
    return changed.length;
  });
}

export interface StopDeps {
  db: DbWriter;
  send: SendQueue;
}

/**
 * jobs:stop-run (SA-54 §3.3), for Stop and halt alike. Drops the run's waiting chunk jobs, marks its queued
 * rows unsent in ranges of chunks, sweeps expired leases, and throws (BullMQ retries in 5 s) while calls
 * in flight still hold rows. Then `finished_at`, which starts the 30-day clock (D-147 (6)). Idempotent.
 */
export async function stopRun(deps: StopDeps, runId: number): Promise<{ finished: boolean }> {
  const { db } = deps;
  const run = (await db.execute(sql`SELECT status, campaign_id, chunk_count, finished_at FROM campaign_runs WHERE id = ${runId}`)).rows[0] as
    | { status: string; campaign_id: string; chunk_count: number; finished_at: Date | null }
    | undefined;
  if (!run || (run.status !== 'stopped' && run.status !== 'halted') || run.finished_at) return { finished: false };
  const campaignId = Number(run.campaign_id);
  // Waiting chunk jobs would each take a global limiter slot as a no-op, slowing every other campaign.
  await deps.send.deleteGroup(String(runId)).catch(() => undefined);
  for (let a = 0; a < run.chunk_count; a += STOP_RANGE) {
    await withTx(db, async (tx) => {
      const { rows } = await tx.execute(sql`
        WITH o AS (
          SELECT id, queued_at, status AS old FROM deliveries
          WHERE active_run_id = ${runId} AND chunk_no BETWEEN ${a} AND ${a + STOP_RANGE - 1} AND status = 'queued'
          ORDER BY id FOR UPDATE)
        UPDATE deliveries d SET status = 'unsent', status_at = now() FROM o
        WHERE d.id = o.id AND d.queued_at = o.queued_at
        RETURNING o.old, d.status AS new`);
      await applyStatusDeltas(tx, campaignId, rows as unknown as StatusChange[]);
    });
  }
  await sweepExpired(db, runId);
  const { rows } = await db.execute(sql`
    SELECT r.recipient_count - (SELECT coalesce(sum(accepted + delivered + opened + bounced + complained + rejected + failed + unsent + skipped_blacklisted
      + skipped_unsubscribed + invalid + unconfirmed), 0) FROM campaign_stats_shards WHERE campaign_id = r.campaign_id)::int AS open
    FROM campaign_runs r WHERE r.id = ${runId}`);
  const open = Number((rows[0] as { open: number }).open);
  if (open > 0) throw new Error(`stop-run: ${open} rows still being sent`);
  await db.execute(sql`UPDATE campaign_runs SET finished_at = now() WHERE id = ${runId} AND finished_at IS NULL`);
  // A Stop between materialise's `running` commit and its enqueue can add chunk jobs after the first delete.
  await deps.send.deleteGroup(String(runId)).catch(() => undefined);
  return { finished: true };
}

/**
 * Resume and retry (SA-54 §4, D-146 (d); S-056, SA-68 §6): a new `retry` run over the campaign's unsent and
 * failed rows, made by materialise. 409 `not_resumable` unless the campaign is stopped, halted or sent,
 * `still_stopping` until the stop job has finished, `report_deleted` after the 30 days, `nothing_to_retry` with
 * no failed or unsent row (rejected rows are never retried). Unconfirmed rows go too only when asked: SES may
 * have accepted them, so those people may get it twice (D-022, D-164 Q-A5). The run's total is the initial run's (the
 * campaign's), and its halt baselines are the sums now, so old bounces don't halt it at once. The caller adds
 * jobs:materialise.
 */
export function resumeCampaign(
  db: DbWriter,
  input: { campaignId: number; owner: { id: number }; ip: string | null; includeUnconfirmed?: boolean },
): Promise<{ runId: number }> {
  const withUnconfirmed = !!input.includeUnconfirmed;
  return withTx(db, async (tx) => {
    const { campaign, run } = await lockLatest(tx, input.campaignId, input.owner.id);
    if (!run || !['stopped', 'halted', 'sent'].includes(campaign.status)) throw new AppError(409, 'not_resumable', 'This campaign is not stopped or sent');
    if (!run.finished_at) throw new AppError(409, 'still_stopping', 'Sending is still stopping. Try again in a few seconds.');
    if (campaign.redacted_at) throw new AppError(409, 'report_deleted', 'The recipients of this campaign were deleted after 30 days');
    // Under the campaign lock, so a second click can't count the same rows (it gets not_resumable).
    const left = (
      await tx.execute(sql`
        SELECT coalesce(sum(failed + unsent + CASE WHEN ${withUnconfirmed} THEN unconfirmed ELSE 0 END), 0)::int AS n FROM campaign_stats_shards WHERE campaign_id = ${input.campaignId}`)
    ).rows[0] as { n: number };
    if (!left.n) throw new AppError(409, 'nothing_to_retry', "Nothing is left to retry: every email was sent, or can't be sent again");
    const { rows } = await tx.execute(sql`
      INSERT INTO campaign_runs (campaign_id, kind, status, import_id, recipient_count, halt_base_hard, halt_base_sent, include_unconfirmed)
      SELECT ${input.campaignId}, 'retry', 'materialising', f.import_id, f.recipient_count, tot.h, tot.s, ${withUnconfirmed}
      FROM campaign_runs f, (${SUMS} WHERE campaign_id = ${input.campaignId}) tot
      WHERE f.campaign_id = ${input.campaignId} AND f.kind = 'initial'
      RETURNING id`);
    const runId = Number((rows[0] as { id: string }).id);
    await tx.execute(sql`UPDATE campaigns SET status = 'sending', updated_at = now() WHERE id = ${input.campaignId}`);
    await admin.audit(tx, {
      action: 'campaign.resumed',
      actorUserId: input.owner.id,
      actorIp: input.ip,
      resourceType: 'campaign',
      resourceId: input.campaignId,
      details: { runId, fromRunId: Number(run.id), includeUnconfirmed: withUnconfirmed },
    });
    return { runId };
  });
}
