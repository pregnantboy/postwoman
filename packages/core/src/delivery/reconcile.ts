import { sql } from 'drizzle-orm';
import { type DbWriter, withTx } from '../db/index.js';
import type { JobsQueue, SendQueue } from '../queues.js';
import { enqueueChunks, enqueueMaterialise } from './materialise.js';
import { finishRun } from './send.js';
import { applyStatusDeltas, type StatusChange } from './stats.js';

// The reconciler (arch §6.5, SA-30 P-10, IE-26): one `jobs` scheduler tick a minute. Postgres is
// authoritative; this brings BullMQ back in line with it without scanning every run every minute.
// A run is probed through its 16 counter rows; only a run that hasn't moved for STALL_MS is swept
// (expired leases → `unconfirmed`, never `queued`), has its missing chunk jobs re-added, and is
// finished if nothing is left. That covers a flushed Redis, a killed worker and a long pause.

export const RECONCILE_JOB = 'reconcile';
const STALL_MS = 2 * 60_000;
const MATERIALISE_GRACE_MS = 60_000; // a materialise job older than this with no progress is re-added (P-10 (1))
const MATERIALISE_STALLED_MS = 5 * 60_000; // counts as stalled for the gauge (IE-26)

const COUNTED = sql`coalesce(sum(accepted + delivered + opened + bounced + complained + rejected + failed + unsent + skipped_blacklisted + skipped_unsubscribed + invalid + unconfirmed), 0)::bigint`;

export interface ReconcileDeps {
  db: DbWriter;
  jobs: JobsQueue;
  send: SendQueue;
  /** Tests only. */
  stallMs?: number;
}

export interface ReconcileResult {
  running: number;
  /** Runs stalled at this tick: running without progress for 2 minutes, or materialising for 5. */
  stalled: number;
  /** Chunk jobs that were missing and were added again (reconciler_reenqueued). */
  reenqueued: number;
  /** Expired leases turned `unconfirmed` (unconfirmed_marked). */
  unconfirmed: number;
  /** Runs this tick finished, for run_unconfirmed_pct. */
  finished: number[];
}

export async function reconcile(deps: ReconcileDeps): Promise<ReconcileResult> {
  const { db } = deps;
  const stallMs = deps.stallMs ?? STALL_MS;
  const out: ReconcileResult = { running: 0, stalled: 0, reenqueued: 0, unconfirmed: 0, finished: [] };

  // (1) Materialise jobs lost after the send committed; a live job dedupes on its id.
  const materialising = (
    await db.execute(sql`
      SELECT id, created_at < now() - ${`${MATERIALISE_STALLED_MS} milliseconds`}::interval AS stalled FROM campaign_runs
      WHERE status = 'materialising' AND created_at < now() - ${`${MATERIALISE_GRACE_MS} milliseconds`}::interval`)
  ).rows as { id: string; stalled: boolean }[];
  for (const r of materialising) {
    await enqueueMaterialise(deps.jobs, Number(r.id));
    if (r.stalled) out.stalled++;
  }

  // (2) Running runs: progress probe from the counters (no deliveries scan).
  const runs = (
    await db.execute(sql`
      SELECT r.id, r.progress, r.progress_at < now() - ${`${stallMs} milliseconds`}::interval AS idle,
        (SELECT ${COUNTED} FROM campaign_stats_shards s WHERE s.campaign_id = r.campaign_id) AS counted
      FROM campaign_runs r WHERE r.status = 'running'`)
  ).rows as { id: string; progress: string; idle: boolean | null; counted: string }[];
  out.running = runs.length;
  for (const r of runs) {
    const runId = Number(r.id);
    if (r.counted !== r.progress || r.idle === null) {
      await db.execute(sql`UPDATE campaign_runs SET progress = ${r.counted}, progress_at = now() WHERE id = ${runId}`);
      continue;
    }
    if (!r.idle) continue;
    out.stalled++;
    out.unconfirmed += await sweep(db, runId);
    out.reenqueued += await readdChunks(deps, runId);
    if (await finishRun(db, runId)) out.finished.push(runId);
    else await db.execute(sql`UPDATE campaign_runs SET progress_at = now() WHERE id = ${runId}`); // next look in another STALL_MS
  }
  return out;
}

/**
 * `sending` rows of the run past their lease become `unconfirmed`, never `queued` (arch §6.5, §7.1). Rows are
 * locked in id order, as the ingest and the result write lock them, so they can't deadlock.
 */
async function sweep(db: DbWriter, runId: number): Promise<number> {
  return withTx(db, async (tx) => {
    const { rows } = await tx.execute(sql`
      WITH o AS (
        SELECT id, queued_at, status AS old, campaign_id FROM deliveries
        WHERE active_run_id = ${runId} AND status = 'sending' AND lease_until < now()
        ORDER BY id FOR UPDATE)
      UPDATE deliveries d SET status = 'unconfirmed', lease_until = NULL FROM o
      WHERE d.id = o.id AND d.queued_at = o.queued_at
      RETURNING o.old, d.status AS new, o.campaign_id`);
    const changed = rows as unknown as (StatusChange & { campaign_id: string })[];
    if (changed.length) await applyStatusDeltas(tx, Number(changed[0]!.campaign_id), changed);
    return changed.length;
  });
}

/** Re-adds a job for every chunk of the run that still has `queued` rows and has no job (P-10 (2b)). */
async function readdChunks(deps: ReconcileDeps, runId: number): Promise<number> {
  const { rows } = await deps.db.execute(sql`SELECT DISTINCT chunk_no FROM deliveries WHERE active_run_id = ${runId} AND status = 'queued' ORDER BY chunk_no`);
  const missing: number[] = [];
  for (const { chunk_no: chunkNo } of rows as { chunk_no: number }[]) {
    if (!(await deps.send.getJob(`send-${runId}-${chunkNo}`))) missing.push(chunkNo);
  }
  await enqueueChunks(deps.send, runId, missing);
  return missing.length;
}

/** The share of a finished run left `unconfirmed` (run_unconfirmed_pct, infra.md §7.1), 0..100. */
export async function unconfirmedPct(db: DbWriter, runId: number): Promise<number> {
  const { rows } = await db.execute(sql`
    SELECT r.recipient_count AS total, (SELECT coalesce(sum(unconfirmed), 0)::int FROM campaign_stats_shards s WHERE s.campaign_id = r.campaign_id) AS n
    FROM campaign_runs r WHERE r.id = ${runId}`);
  const r = rows[0] as { total: number; n: number } | undefined;
  return r?.total ? (100 * r.n) / r.total : 0;
}
