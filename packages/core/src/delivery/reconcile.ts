import { sql } from 'drizzle-orm';
import type { DbWriter } from '../db/index.js';
import type { JobsQueue, SendQueue } from '../queues.js';
import { enqueueStop, haltIfOver, sweepExpired } from './control.js';
import { enqueueChunks, enqueueMaterialise } from './materialise.js';
import { finishRun } from './send.js';

// The reconciler (arch §6.5, SA-30 P-10, IE-26): one `jobs` scheduler tick a minute. Postgres is
// authoritative; this brings BullMQ back in line with it without scanning every run every minute.
// A run is probed through its 16 counter rows; only a run that hasn't moved for STALL_MS is swept
// (expired leases → `unconfirmed`, never `queued`), has its missing chunk jobs re-added, and is
// finished if nothing is left. That covers a flushed Redis, a killed worker and a long pause.

export const RECONCILE_JOB = 'reconcile';
const STALL_MS = 2 * 60_000;
const MATERIALISE_GRACE_MS = 60_000; // a materialise job older than this with no progress is re-added (P-10 (1))
const MATERIALISE_STALLED_MS = 5 * 60_000; // counts as stalled for the gauge (IE-26)
const STOP_GRACE_MS = 60_000; // a stop job older than this with the run still stopping is re-added (SA-54 §3.3)

const COUNTED = sql`coalesce(sum(accepted + delivered + opened + bounced + complained + rejected + failed + unsent + skipped_blacklisted + skipped_unsubscribed + invalid + unconfirmed), 0)::bigint`;

export interface ReconcileDeps {
  db: DbWriter;
  jobs: JobsQueue;
  send: SendQueue;
  /** SEND_STARTS_PAUSED (SA-60 L18b): sweep and finish stalled runs, but re-add no send chunks. */
  startsPaused?: boolean;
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
  /** Runs this tick halted on hard bounces (S-057). */
  halted: number[];
}

export async function reconcile(deps: ReconcileDeps): Promise<ReconcileResult> {
  const { db } = deps;
  const stallMs = deps.stallMs ?? STALL_MS;
  const out: ReconcileResult = { running: 0, stalled: 0, reenqueued: 0, unconfirmed: 0, finished: [], halted: [] };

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

  // (1b) Stop jobs lost after a Stop or halt committed: the run would stay Stopping for good. A live job dedupes.
  const stopping = (
    await db.execute(sql`
      SELECT id FROM campaign_runs WHERE status IN ('stopped', 'halted') AND finished_at IS NULL
        AND stopped_at < now() - ${`${STOP_GRACE_MS} milliseconds`}::interval`)
  ).rows as { id: string }[];
  for (const r of stopping) await enqueueStop(deps.jobs, Number(r.id));

  // (2) Running runs: progress probe from the counters (no deliveries scan).
  const runs = (
    await db.execute(sql`
      SELECT r.id, r.campaign_id, r.progress, r.progress_at < now() - ${`${stallMs} milliseconds`}::interval AS idle,
        (SELECT ${COUNTED} FROM campaign_stats_shards s WHERE s.campaign_id = r.campaign_id) AS counted
      FROM campaign_runs r WHERE r.status = 'running'`)
  ).rows as { id: string; campaign_id: string; progress: string; idle: boolean | null; counted: string }[];
  out.running = runs.length;
  // The halt check the ingest makes, again: two batches at once can each miss the crossing (SA-54 §5 (2)).
  out.halted = await haltIfOver(db, runs.map((r) => Number(r.campaign_id)));
  for (const runId of out.halted) await enqueueStop(deps.jobs, runId);
  const halted = new Set(out.halted);
  for (const r of runs) {
    const runId = Number(r.id);
    if (halted.has(runId)) continue;
    if (r.counted !== r.progress || r.idle === null) {
      await db.execute(sql`UPDATE campaign_runs SET progress = ${r.counted}, progress_at = now() WHERE id = ${runId}`);
      continue;
    }
    if (!r.idle) continue;
    out.stalled++;
    out.unconfirmed += await sweepExpired(db, runId);
    if (!deps.startsPaused) out.reenqueued += await readdChunks(deps, runId);
    if (await finishRun(db, runId)) out.finished.push(runId);
    else await db.execute(sql`UPDATE campaign_runs SET progress_at = now() WHERE id = ${runId}`); // next look in another STALL_MS
  }
  return out;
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
