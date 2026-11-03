import { sql } from 'drizzle-orm';
import { type DbWriter, type Tx, withTx } from '../db/index.js';
import type { JobsQueue, SendQueue } from '../queues.js';
import * as recipients from '../recipients/index.js';
import { applyStatusDeltas, type StatusChange } from './stats.js';

// Runs and materialise (S-052a; arch §6.1 step 3, §6.5; SA-30 P-1, P-4, P-6). A run is created by the
// send route in its transaction; jobs:materialise then writes one `deliveries` row per eligible
// recipient in 10k-row transactions and adds one `send` job per chunk of SEND_CHUNK_SIZE rows.

export const MATERIALISE_JOB = 'materialise';
export const SEND_JOB = 'send';
const BATCH_ROWS = 10_000;
const ADD_BULK = 1_000;

/** Inserts the run in the caller's transaction (the send route's, P-2). */
export async function createRun(tx: Tx, input: { campaignId: number; importId: number }): Promise<number> {
  const { rows } = await tx.execute(sql`
    INSERT INTO campaign_runs (campaign_id, kind, status, import_id) VALUES (${input.campaignId}, 'initial', 'materialising', ${input.importId})
    RETURNING id`);
  return Number((rows[0] as { id: string }).id);
}

/** Adds jobs:materialise after the send committed (arch §6.5). The reconciler re-adds it if this is lost (P-10). */
export async function enqueueMaterialise(queue: JobsQueue, runId: number): Promise<void> {
  await queue.add(
    MATERIALISE_JOB,
    { runId },
    { jobId: `materialise-${runId}`, attempts: 5, backoff: { type: 'exponential', delay: 5_000 }, removeOnComplete: true, removeOnFail: true },
  );
}

/**
 * Adds `send` jobs for these chunks of a run (P-6): one group per run, so runs share the limiter
 * round-robin (arch §6.2). `removeOnFail: true` too: a kept failed job would stop the reconciler
 * re-adding its id. Live ids dedupe, so adding a chunk twice is harmless.
 */
export async function enqueueChunks(queue: SendQueue, runId: number, chunkNos: number[]): Promise<void> {
  for (let i = 0; i < chunkNos.length; i += ADD_BULK) {
    await queue.addBulk(
      chunkNos.slice(i, i + ADD_BULK).map((chunkNo) => ({
        name: SEND_JOB,
        data: { runId, chunkNo },
        opts: {
          jobId: `send-${runId}-${chunkNo}`,
          group: { id: String(runId) },
          attempts: 3,
          backoff: { type: 'exponential', delay: 5_000 },
          removeOnComplete: true,
          removeOnFail: true,
        },
      })),
    );
  }
}

type Run = { status: string; campaign_id: string; import_id: string; queued_count: number; owner_user_id: string; keep_duplicates: boolean };
/** The run's created_at, read in SQL: a JS Date would drop its microseconds. */
const runCreatedAt = (runId: number) => sql`(SELECT created_at FROM campaign_runs WHERE id = ${runId})`;

/** The run, locked, so two materialise executions of one run take turns (a redelivered stalled job). */
async function lockRun(tx: Tx, runId: number): Promise<Run | undefined> {
  const { rows } = await tx.execute(sql`
    SELECT r.status, r.campaign_id, r.import_id, r.queued_count, c.owner_user_id, c.keep_duplicates
    FROM campaign_runs r JOIN campaigns c ON c.id = r.campaign_id WHERE r.id = ${runId} FOR UPDATE OF r`);
  return rows[0] as Run | undefined;
}

export interface MaterialiseDeps {
  db: DbWriter;
  send: SendQueue;
  chunkSize: number;
}

/**
 * jobs:materialise (P-4). Does nothing unless the run is `materialising`. Each batch reads where the
 * last one stopped (the run's highest row, an index lookup) and the running count kept on the run in
 * the batch's own transaction (IE-27: no count(*) per batch), so a crash resumes exactly and `chunk_no`
 * stays continuous. `queued_at` is the run's `created_at` for every row: one partition, and a repeated
 * batch would hit the unique key rather than duplicate. The set is recipients' (`materialisedRecipients`),
 * live at this moment: blacklisted and unsubscribed rows, since Review too, are written as `skipped_*`
 * and counted (S-053). `recipient_count` counts every row, `queued_count` only those to send.
 * Nothing to send: the run is `done` and the campaign `sent`.
 */
export async function materialise(deps: MaterialiseDeps, runId: number): Promise<void> {
  const { db, chunkSize } = deps;
  for (;;) {
    const inserted = await withTx(db, async (tx) => {
      const run = await lockRun(tx, runId);
      if (run?.status !== 'materialising') return 0;
      const { rows } = await tx.execute(sql`
        SELECT coalesce(max(import_row_no), 0)::int AS last FROM deliveries WHERE first_run_id = ${runId} AND queued_at = ${runCreatedAt(runId)}`);
      const { last } = rows[0] as { last: number };
      const done = run.queued_count;
      const set = recipients.materialisedRecipients(Number(run.import_id), Number(run.owner_user_id), run.keep_duplicates);
      // Skipped rows take chunk_no -1, which no send job claims, so chunks stay full (SA-53 §8).
      const { rows: written } = await tx.execute(sql`
        WITH ins AS (
          INSERT INTO deliveries (campaign_id, first_run_id, active_run_id, chunk_no, import_row_no, recipient, params, status, status_at, queued_at)
          SELECT ${run.campaign_id}, ${runId}, ${runId},
            CASE WHEN status = 'queued' THEN (${done} + count(*) FILTER (WHERE status = 'queued') OVER (ORDER BY row_no) - 1) / ${chunkSize} ELSE -1 END,
            row_no, recipient_normalised, params, status, CASE WHEN status = 'queued' THEN NULL ELSE now() END, ${runCreatedAt(runId)}
          FROM (SELECT * FROM (${set}) e WHERE row_no > ${last} ORDER BY row_no LIMIT ${BATCH_ROWS}) b
          RETURNING status)
        SELECT status, count(*)::int AS n FROM ins GROUP BY status`);
      const counts = written as { status: string; n: number }[];
      const inserted = counts.reduce((sum, c) => sum + c.n, 0);
      const queued = counts.find((c) => c.status === 'queued')?.n ?? 0;
      await tx.execute(sql`
        UPDATE campaign_runs SET recipient_count = recipient_count + ${inserted}, queued_count = queued_count + ${queued} WHERE id = ${runId}`);
      const skipped = counts.filter((c) => c.status !== 'queued').flatMap((c) => Array<StatusChange>(c.n).fill({ old: null, new: c.status }));
      await applyStatusDeltas(tx, Number(run.campaign_id), skipped);
      return inserted;
    });
    if (!inserted) break;
  }

  const chunks = await withTx(db, async (tx) => {
    const run = await lockRun(tx, runId);
    if (run?.status !== 'materialising') return 0;
    const n = run.queued_count;
    const chunkCount = Math.ceil(n / chunkSize);
    if (!n) {
      await tx.execute(sql`UPDATE campaign_runs SET status = 'done', materialised_at = now(), finished_at = now() WHERE id = ${runId}`);
      await tx.execute(sql`UPDATE campaigns SET status = 'sent', updated_at = now() WHERE id = ${run.campaign_id} AND status = 'sending'`);
      return 0;
    }
    await tx.execute(sql`
      UPDATE campaign_runs SET status = 'running', chunk_count = ${chunkCount}, materialised_at = now(), progress_at = now()
      WHERE id = ${runId}`);
    return chunkCount;
  });
  // After the commit (arch §6.5); a crash here is healed by the reconciler (P-10).
  if (chunks) await enqueueChunks(deps.send, runId, Array.from({ length: chunks }, (_, i) => i));
}
