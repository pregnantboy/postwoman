import http from 'node:http';
import https from 'node:https';
import { setTimeout as sleep } from 'node:timers/promises';
import { SendEmailCommand } from '@aws-sdk/client-sesv2';
import type { Redis } from 'ioredis';
import { sql } from 'drizzle-orm';
import type { CampaignMessage } from '@postwoman/contracts';
import { allows, type Allowlist } from '../allowlist.js';
import * as campaigns from '../campaigns/index.js';
import type { Config } from '../config.js';
import { type DbWriter, type Tx, withTx } from '../db/index.js';
import { createDemoSes, type SesSender } from '../demo/index.js';
import { buildEmail, createRealSes } from '../providers/index.js';
import * as recipients from '../recipients/index.js';
import * as suppression from '../suppression/index.js';
import { classifySendError, type SendClass } from './classify.js';
import { applyStatusDeltas, type StatusChange } from './stats.js';

// One `send` job = one chunk of a run (arch §6.2 "Processing a job", §7.1; SA-30 P-7, P-9, P-11,
// P-12, R13-R22; SA-31 pacing). Safe under BullMQ's at-least-once redelivery: only `queued` rows are
// claimed, and results are written forward-only, fenced on the claim's attempt.

const LEASE = '180 seconds'; // longer than an Aurora failover (IE-4 #2)
const STATUS_CHECK_EVERY = 10; // R21
const WRITE_RETRY_MS = 120_000; // IE-26: hold results through a failover rather than lose them to the sweeper

/**
 * The SES client for campaign mail (arch §6.2): maxAttempts 1 (an SDK retry of SendEmail can send
 * twice, FE-2 A4), keep-alive sockets for every call in flight, and a timeout so a hung call becomes
 * `ambiguous` rather than holding its chunk forever.
 */
/** Under DEMO_MODE, the demo outbox in `redis` (S-161, D-216 (2)); otherwise the real client, from the one builder. */
export function createCampaignSes(
  config: Pick<Config, 'SES_ENDPOINT' | 'SEND_JOB_CONCURRENCY' | 'SEND_INFLIGHT_PER_JOB'> & Partial<Pick<Config, 'DEMO_MODE'>>,
  redis?: Redis,
  requestTimeout = 15_000,
): SesSender {
  if (config.DEMO_MODE) {
    if (!redis) throw new Error('createCampaignSes: DEMO_MODE needs Redis for the demo outbox');
    return createDemoSes(redis);
  }
  const agent = { keepAlive: true, maxSockets: config.SEND_JOB_CONCURRENCY * config.SEND_INFLIGHT_PER_JOB };
  // throwOnRequestTimeout: without it @smithy/node-http-handler 4.x only logs a warning and the call never ends (SA-33 R16).
  return createRealSes(config, {
    requestHandler: { connectionTimeout: 3_000, requestTimeout, throwOnRequestTimeout: true, httpAgent: new http.Agent(agent), httpsAgent: new https.Agent(agent) },
  });
}

export interface SendDeps {
  db: DbWriter;
  /** SES, or the demo outbox under DEMO_MODE (S-161). */
  ses: SesSender;
  /** MAIL_FROM, the one sender address (D-099). */
  mailFrom: string;
  /** APP_ORIGIN: the crest and the unsubscribe link. */
  appOrigin: string;
  /** FILES_PUBLIC_ORIGIN: uploaded images survive the renderer, as in the preview and test (S-138, SA-67 §6.1, M18). */
  filesOrigin?: string;
  /** UNSUBSCRIBE_TOKEN_KEYS, parsed: each email's unsubscribe token (S-070). */
  tokenKeys: suppression.TokenKeys;
  /** SES_CONFIGURATION_SET_TRACKING: SES publishes events only for mail sent with a configuration set. */
  configurationSet: string;
  allowlist: Allowlist | null;
  chunkSize: number;
  /** SES calls in flight per job (SEND_INFLIGHT_PER_JOB). */
  inflight: number;
  /** Tests only: the pacing clock. */
  clock?: { now(): number; sleep(ms: number): Promise<unknown> };
}

/** Why a chunk stopped early; the processor turns it into a job outcome. */
export type ChunkStop = 'throttled' | 'account_blocked' | 'not_sent_transient' | 'stopped';
export interface ChunkResult {
  /** Rows per class, for the send_result metric (IE-25 §7.1); `not_allowlisted` is the P-12 backstop. */
  classes: Partial<Record<SendClass | 'not_allowlisted' | 'not_attempted', number>>;
  stop: ChunkStop | null;
  /** The run finished with this chunk (P-10). */
  finished: boolean;
  /** Images the renderer removed from this chunk's emails (S-033 row R), for images_dropped (IE-42). */
  imagesDropped: number;
  /** The run was stopped or halted mid-chunk: this job's last SendEmail start minus `stopped_at` (stop_latency_ms, D-147 (6)). */
  stopLatencyMs?: number;
}

type Claimed = { id: string; attempt: number; recipient: string; params: Record<string, string> };
type Outcome = { cls: SendClass | 'not_allowlisted'; messageId?: string; code?: string; detail?: string };
type RunInfo = { status: string; campaign_id: string; owner_user_id: string; owner_email: string; target_type: string; mailing_list_id: string | null } & Record<'subject' | 'preview_text' | 'body_html' | 'from_name' | 'reply_to', string | null>;

const runState = async (db: DbWriter, runId: number) =>
  (await db.execute(sql`SELECT status, extract(epoch FROM stopped_at) * 1000 AS stopped_ms FROM campaign_runs WHERE id = ${runId}`)).rows[0] as
    | { status: string; stopped_ms: string | null }
    | undefined;

/**
 * Sends one chunk. `lastAttempt` is the job's (P-7: job.attemptsMade + 1 >= attempts): a not-sent
 * transient error then fails its rows instead of returning them to `queued`.
 */
export async function sendChunk(deps: SendDeps, job: { runId: number; chunkNo: number; lastAttempt: boolean }): Promise<ChunkResult> {
  const { db, runId, chunkNo } = { db: deps.db, ...job };
  const clock = deps.clock ?? { now: () => Date.now(), sleep };
  const [run] = (
    await db.execute(sql`
      SELECT r.status, r.campaign_id, c.owner_user_id, c.target_type, c.mailing_list_id, u.email AS owner_email, t.subject, t.preview_text, t.body_html, t.from_name, t.reply_to
      FROM campaign_runs r JOIN campaigns c ON c.id = r.campaign_id JOIN users u ON u.id = c.owner_user_id
      LEFT JOIN email_templates t ON t.campaign_id = c.id WHERE r.id = ${runId}`)
  ).rows as RunInfo[];
  // Step 1: a run that isn't running sends nothing (a stopped run, a redelivered job after the end).
  if (run?.status !== 'running') return { classes: {}, stop: null, finished: false, imagesDropped: 0 };
  const message: CampaignMessage = { subject: run.subject, previewText: run.preview_text, bodyHtml: run.body_html, fromName: run.from_name, replyTo: run.reply_to };

  // Step 2: claim only `queued` rows; a redelivered job gets none it already took.
  const rows = (
    await db.execute(sql`
      UPDATE deliveries SET status = 'sending', attempt = attempt + 1, lease_until = now() + ${LEASE}::interval
      WHERE active_run_id = ${runId} AND chunk_no = ${chunkNo} AND status = 'queued'
      RETURNING id, attempt, recipient, params`)
  ).rows as Claimed[];
  rows.sort((a, b) => Number(a.id) - Number(b.id));

  // Step 3: paced over about a second (SA-31: send i no earlier than i × 1000 / C ms in), at most
  // `inflight` at once, the run re-checked every 10 messages.
  const outcomes = new Map<string, Outcome>();
  const dropped = { n: 0 };
  let stop: ChunkStop | null = null;
  let stoppedMs: number | null = null;
  let lastCall = 0;
  let next = 0;
  const t0 = clock.now();
  const spacing = 1000 / deps.chunkSize;
  const lane = async () => {
    for (;;) {
      if (stop) return;
      const i = next++;
      const row = rows[i];
      if (!row) return;
      if (i > 0 && i % STATUS_CHECK_EVERY === 0) {
        const now = await runState(db, runId);
        if (now?.status !== 'running') {
          stop ??= 'stopped';
          stoppedMs ??= now?.stopped_ms ? Number(now.stopped_ms) : null;
        }
      }
      const wait = t0 + i * spacing - clock.now();
      if (wait > 0) await clock.sleep(wait);
      if (stop) return;
      lastCall = Math.max(lastCall, Date.now());
      outcomes.set(row.id, await sendOne(deps, run, message, runId, row, dropped));
      const cls = outcomes.get(row.id)!.cls;
      if (cls === 'throttled' || cls === 'account_blocked' || cls === 'not_sent_transient') stop ??= cls;
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, deps.inflight) }, lane));

  // Step 4/5: final results forward-only; unattempted, throttled, blocked and (unless last attempt)
  // not-sent rows back to `queued`. An ambiguous call is `unconfirmed` at once (D-104 (4a)): never re-sent,
  // reconciled by any later event (P-13); the lease and sweep are left for dead workers. One transaction.
  const finals: (Outcome & { id: string; attempt: number; status: 'accepted' | 'failed' | 'unconfirmed' })[] = [];
  const requeue: { id: string; attempt: number }[] = [];
  const classes: ChunkResult['classes'] = {};
  for (const row of rows) {
    const o = outcomes.get(row.id);
    const cls = o?.cls ?? 'not_attempted';
    classes[cls] = (classes[cls] ?? 0) + 1;
    if (!o) requeue.push(row);
    else if (o.cls === 'accepted') finals.push({ ...o, id: row.id, attempt: row.attempt, status: 'accepted' });
    else if (o.cls === 'rejected_permanent' || o.cls === 'not_allowlisted' || (o.cls === 'not_sent_transient' && job.lastAttempt)) {
      finals.push({ ...o, id: row.id, attempt: row.attempt, status: 'failed' });
    } else if (o.cls === 'ambiguous') finals.push({ ...o, id: row.id, attempt: row.attempt, status: 'unconfirmed' });
    else requeue.push(row);
  }
  const campaignId = Number(run.campaign_id);
  await retryWrite(() => withTx(db, (tx) => writeResults(tx, { runId, chunkNo, campaignId, finals, requeue })));
  const finished = await finishIfDone(db, runId, campaignId);
  const result: ChunkResult = { classes, stop, finished, imagesDropped: dropped.n };
  if (stoppedMs !== null && lastCall) result.stopLatencyMs = Math.max(0, lastCall - stoppedMs);
  return result;
}

async function sendOne(deps: SendDeps, run: RunInfo, message: CampaignMessage, runId: number, row: Claimed, dropped: { n: number }): Promise<Outcome> {
  // P-12 backstop: never send outside the allowlist, whatever got past the route.
  if (!allows(deps.allowlist, row.recipient)) return { cls: 'not_allowlisted', code: 'not_allowlisted' };
  // The test-send chain (R14), with this delivery's own unsubscribe link in the footer and the RFC 8058
  // headers (S-070, SA-53 §3-§4). The scope is the campaign's: the list's for a list campaign, else the
  // officer's (ADR 0003, SA-59 §8; L2).
  const scope = recipients.scopeOf(run);
  const token = suppression.mintToken(deps.tokenKeys, {
    scopeType: scope.type,
    scopeId: Number(scope.id),
    campaignId: Number(run.campaign_id),
    deliveryId: Number(row.id),
    recipient: row.recipient,
  });
  const link = suppression.unsubscribeUrl(deps.appOrigin, token);
  const themed = campaigns.themedFor(message, { ...row.params, recipient: row.recipient }, deps.appOrigin, () => dropped.n++, link, deps.filesOrigin);
  const input = buildEmail(deps.mailFrom, {
    to: row.recipient,
    subject: themed.subject,
    html: themed.html,
    text: themed.text,
    fromName: message.fromName,
    replyTo: message.replyTo || run.owner_email,
    tags: { delivery_id: row.id, run_id: String(runId), kind: 'campaign' },
    headers: suppression.listUnsubscribeHeaders(link),
  });
  try {
    const out = await deps.ses.send(new SendEmailCommand({ ...input, ConfigurationSetName: deps.configurationSet }));
    return { cls: 'accepted', messageId: out.MessageId };
  } catch (err) {
    const e = err as { name?: string; message?: string };
    return { cls: classifySendError(err), code: e.name ?? 'unknown', detail: String(e.message ?? '').slice(0, 500) };
  }
}

/**
 * The batched forward-only write (arch §6.2 step 4, FE-2 A8): only rows still `sending` or
 * `unconfirmed` at this claim's attempt change, so a late or duplicate writer, or an event that
 * already moved the row (P-8 revised), is skipped. Counter deltas come from the rows that changed (P-9).
 */
async function writeResults(
  tx: Tx,
  input: { runId: number; chunkNo: number; campaignId: number; finals: (Outcome & { id: string; attempt: number; status: string })[]; requeue: { id: string; attempt: number }[] },
) {
  const { runId, chunkNo } = input;
  // The run first (FOR SHARE, against the Stop UPDATE): once it isn't running, rows that would go back to
  // `queued` go to `unsent`, so none is stranded behind a stop job that already passed this chunk (SA-54 §3.2).
  const run = (await tx.execute(sql`SELECT status FROM campaign_runs WHERE id = ${runId} FOR SHARE`)).rows[0] as { status: string } | undefined;
  const held = run?.status !== 'running';
  // Every row this write may touch, locked first and in id order, as the ingest locks them: no deadlock (SA-34).
  const ids = JSON.stringify([...input.finals, ...input.requeue].map((r) => r.id));
  await tx.execute(sql`
    SELECT 1 FROM deliveries WHERE active_run_id = ${runId} AND chunk_no = ${chunkNo}
      AND id IN (SELECT jsonb_array_elements_text(${ids}::jsonb)::bigint) ORDER BY id FOR UPDATE`);
  if (input.finals.length) {
    const data = JSON.stringify(
      input.finals.map((f) => ({ id: f.id, attempt: f.attempt, status: f.status, mid: f.messageId ?? null, cls: f.status === 'accepted' ? null : f.cls, code: f.status === 'accepted' ? null : f.code, detail: f.detail ?? null })),
    );
    const { rows } = await tx.execute(sql`
      WITH u AS (SELECT * FROM jsonb_to_recordset(${data}::jsonb) AS x(id bigint, attempt int, status text, mid text, cls text, code text, detail text)),
      o AS (
        SELECT d.id, d.queued_at, d.status AS old FROM deliveries d JOIN u ON u.id = d.id AND u.attempt = d.attempt
        WHERE d.active_run_id = ${runId} AND d.chunk_no = ${chunkNo} AND d.status IN ('sending', 'unconfirmed')
        ORDER BY d.id FOR UPDATE OF d)
      UPDATE deliveries d SET status = u.status, provider_message_id = coalesce(u.mid, d.provider_message_id),
        sent_at = CASE WHEN u.status = 'accepted' THEN now() ELSE d.sent_at END, status_at = now(),
        error_class = u.cls, error_code = u.code, error_detail = u.detail, lease_until = NULL
      FROM o JOIN u ON u.id = o.id
      WHERE d.id = o.id AND d.queued_at = o.queued_at
      RETURNING o.old, d.status AS new`);
    await applyStatusDeltas(tx, input.campaignId, rows as unknown as StatusChange[]);
  }
  if (input.requeue.length) {
    // `sending` → `queued` moves no counter (neither is counted); `sending` → `unsent` does.
    const data = JSON.stringify(input.requeue.map((r) => ({ id: r.id, attempt: r.attempt })));
    const { rows } = await tx.execute(sql`
      UPDATE deliveries d SET status = ${held ? 'unsent' : 'queued'}, lease_until = NULL, status_at = ${held ? sql`now()` : sql`d.status_at`}
      FROM jsonb_to_recordset(${data}::jsonb) AS u(id bigint, attempt int)
      WHERE d.id = u.id AND d.attempt = u.attempt AND d.active_run_id = ${runId} AND d.chunk_no = ${chunkNo} AND d.status = 'sending'
      RETURNING 'sending' AS old, d.status AS new`);
    await applyStatusDeltas(tx, input.campaignId, rows as unknown as StatusChange[]);
  }
}

// Data errors are bugs, not outages: no point waiting two minutes on them.
const PERMANENT_SQLSTATE = /^(22|23|42)/;

/** Retries a result write through a failover for up to 120 s (IE-26, R20); the write is idempotent. */
async function retryWrite(fn: () => Promise<void>): Promise<void> {
  const until = Date.now() + WRITE_RETRY_MS;
  for (let delay = 200; ; delay = Math.min(delay * 2, 5_000)) {
    try {
      return await fn();
    } catch (err) {
      const code = (err as { code?: unknown }).code;
      if ((typeof code === 'string' && PERMANENT_SQLSTATE.test(code)) || Date.now() + delay > until) throw err;
      await sleep(delay);
    }
  }
}

const COUNTED_SUM = sql`coalesce(sum(accepted + delivered + opened + bounced + complained + rejected + failed + unsent + skipped_blacklisted + skipped_unsubscribed + invalid + unconfirmed), 0)::int`;

/**
 * P-10: after a chunk, the run is finished once every row is counted (16 shard rows, no scan); then
 * the finish transaction, which the reconciler also runs. Idempotent. True if this call finished it.
 */
export async function finishIfDone(db: DbWriter, runId: number, campaignId: number): Promise<boolean> {
  const { rows } = await db.execute(sql`
    SELECT r.recipient_count AS total, (SELECT ${COUNTED_SUM} FROM campaign_stats_shards WHERE campaign_id = ${campaignId}) AS counted
    FROM campaign_runs r WHERE r.id = ${runId} AND r.status = 'running'`);
  const r = rows[0] as { total: number; counted: number } | undefined;
  if (!r || r.counted < r.total) return false;
  return finishRun(db, runId);
}

/** The finish transaction (P-10): `done` only if nothing of the run is `queued` or `sending`; then the campaign is `sent`. */
export function finishRun(db: DbWriter, runId: number): Promise<boolean> {
  return withTx(db, async (tx) => {
    // The campaign before the run, as Stop and halt lock them (control.ts), or the two deadlock (D-152).
    await tx.execute(sql`SELECT 1 FROM campaigns WHERE id = (SELECT campaign_id FROM campaign_runs WHERE id = ${runId}) FOR NO KEY UPDATE`);
    const { rows } = await tx.execute(sql`
      UPDATE campaign_runs SET status = 'done', finished_at = now() WHERE id = ${runId} AND status = 'running'
        AND NOT EXISTS (SELECT 1 FROM deliveries WHERE active_run_id = ${runId} AND status IN ('queued', 'sending'))
      RETURNING campaign_id`);
    const done = rows[0] as { campaign_id: string } | undefined;
    if (!done) return false;
    await tx.execute(sql`UPDATE campaigns SET status = 'sent', updated_at = now() WHERE id = ${done.campaign_id} AND status = 'sending'`);
    return true;
  });
}
