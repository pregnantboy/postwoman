import { sql } from 'drizzle-orm';
import { type DbWriter, type Tx, withTx } from '../db/index.js';
import * as lists from '../lists/index.js';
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

type Run = {
  status: string;
  kind: string;
  campaign_id: string;
  import_id: string;
  queued_count: number;
  owner_user_id: string;
  keep_duplicates: boolean;
  target_type: string;
  mailing_list_id: string | null;
  include_unconfirmed: boolean;
};
/** The run's created_at, read in SQL: a JS Date would drop its microseconds. */
const runCreatedAt = (runId: number) => sql`(SELECT created_at FROM campaign_runs WHERE id = ${runId})`;

/** The run, locked, so two materialise executions of one run take turns (a redelivered stalled job). */
async function lockRun(tx: Tx, runId: number): Promise<Run | undefined> {
  const { rows } = await tx.execute(sql`
    SELECT r.status, r.kind, r.campaign_id, r.import_id, r.queued_count, r.include_unconfirmed, c.owner_user_id, c.keep_duplicates, c.target_type, c.mailing_list_id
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
export async function materialise(deps: MaterialiseDeps, runId: number): Promise<{ snapshot: { rows: number; ms: number } | null }> {
  const { db, chunkSize } = deps;
  const snapshot = await snapshotStep(db, runId);
  for (let after = 0; ; ) {
    const inserted = await withTx(db, async (tx) => {
      const run = await lockRun(tx, runId);
      if (run?.status !== 'materialising') return 0;
      if (run.kind === 'retry') {
        const moved = await requeueBatch(tx, runId, run, after, chunkSize);
        after = moved.last;
        return moved.n;
      }
      const { rows } = await tx.execute(sql`
        SELECT coalesce(max(import_row_no), 0)::int AS last FROM deliveries WHERE first_run_id = ${runId} AND queued_at = ${runCreatedAt(runId)}`);
      const { last } = rows[0] as { last: number };
      const done = run.queued_count;
      const set = recipients.materialisedRecipients(Number(run.import_id), recipients.scopeOf(run), run.keep_duplicates);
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
    // The campaign before the run, as Stop and halt lock them (control.ts), or "nobody left" deadlocks with Stop (D-152).
    await tx.execute(sql`SELECT 1 FROM campaigns WHERE id = (SELECT campaign_id FROM campaign_runs WHERE id = ${runId}) FOR NO KEY UPDATE`);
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
  return { snapshot };
}

/**
 * A list campaign's first step (SA-59 §7): its send-start snapshot import is still empty, so copy the
 * list into it, in one transaction taking the flip lock, the campaign, then the run (the one lock order,
 * D-155 (2)). A crash rolls it back and the redelivered job does it again. Null for a CSV campaign, or
 * a snapshot already filled.
 */
async function snapshotStep(db: DbWriter, runId: number): Promise<{ rows: number; ms: number } | null> {
  const t0 = Date.now();
  const [r] = (await db.execute(sql`
    SELECT r.campaign_id FROM campaign_runs r JOIN imports i ON i.id = r.import_id
    WHERE r.id = ${runId} AND r.status = 'materialising' AND i.source_list_id IS NOT NULL AND i.status = 'processing'`)).rows as { campaign_id: string }[];
  if (!r) return null;
  const filled = await withTx(db, async (tx) => {
    await recipients.lockCampaignImports(tx, Number(r.campaign_id));
    await tx.execute(sql`SELECT 1 FROM campaigns WHERE id = ${r.campaign_id} FOR NO KEY UPDATE`);
    const run = await lockRun(tx, runId);
    if (run?.status !== 'materialising') return null;
    return lists.fillSnapshot(tx, Number(run.import_id));
  });
  if (!filled) return null;
  for (const id of filled.superseded) await recipients.deleteImportRows(db, id);
  return { rows: filled.rows, ms: Date.now() - t0 };
}

/**
 * One batch of a Resume's retry run (SA-54 §4, D-146 (d)): the campaign's next 10k `unsent` and `failed` rows
 * after `last` (spreadsheet order, on the unique key) move to this run, re-checked against the blacklist and
 * unsubscribes with `classifiedRows`' joins, on the batch's own addresses (joining classifiedRows itself
 * hashed the whole import for every batch: quadratic on a 1M-row resume, SA-57): now `skipped_*`, or
 * `queued` with this run's chunk numbers. Accepted and bounced rows stay as they are; `unconfirmed` ones too unless
 * the run was asked to include them (D-022, SA-68 §6), stored on the run so a re-run picks the same set.
 * Moved rows are no longer unsent or failed, so a re-run after a crash finds only what's left; `last` only
 * saves rescanning in one execution. Locked in id order, as the ingest and the result write lock them.
 */
async function requeueBatch(tx: Tx, runId: number, run: Run, last: number, chunkSize: number): Promise<{ n: number; last: number }> {
  const { rows } = await tx.execute(sql`
    WITH f AS (SELECT id, created_at FROM campaign_runs WHERE campaign_id = ${run.campaign_id} AND kind = 'initial'),
    pick AS (
      SELECT d.id FROM deliveries d, f WHERE d.first_run_id = f.id AND d.queued_at = f.created_at AND d.import_row_no > ${last}
        AND (d.status IN ('unsent', 'failed') OR (${run.include_unconfirmed} AND d.status = 'unconfirmed')) ORDER BY d.import_row_no LIMIT ${BATCH_ROWS}),
    o AS (
      SELECT d.id, d.queued_at, d.status AS old, d.import_row_no, d.recipient FROM deliveries d, f
      WHERE d.first_run_id = f.id AND d.queued_at = f.created_at AND d.id IN (SELECT id FROM pick) ORDER BY d.id FOR UPDATE OF d),
    cls AS (
      -- Review's own skip rule (recipients.suppressionJoins), so Resume can't drift from it (SA-57).
      SELECT o.*, coalesce('skipped_' || ${recipients.SKIP_STATUS}, 'queued') AS new
      FROM o ${recipients.suppressionJoins(sql`o.recipient`, recipients.scopeOf(run))}),
    num AS (
      SELECT cls.*, CASE WHEN new = 'queued' THEN (${run.queued_count} + count(*) FILTER (WHERE new = 'queued') OVER (ORDER BY import_row_no) - 1) / ${chunkSize} ELSE -1 END AS chunk
      FROM cls)
    UPDATE deliveries d SET status = num.new, active_run_id = ${runId}, chunk_no = num.chunk, lease_until = NULL, status_at = CASE WHEN num.new = 'queued' THEN NULL ELSE now() END
    FROM num WHERE d.id = num.id AND d.queued_at = num.queued_at
    RETURNING num.old, d.status AS new, d.import_row_no`);
  const changed = rows as unknown as (StatusChange & { import_row_no: number })[];
  if (!changed.length) return { n: 0, last };
  const queued = changed.filter((c) => c.new === 'queued').length;
  await tx.execute(sql`UPDATE campaign_runs SET queued_count = queued_count + ${queued} WHERE id = ${runId}`);
  await applyStatusDeltas(tx, Number(run.campaign_id), changed);
  return { n: changed.length, last: Math.max(...changed.map((c) => c.import_row_no)) };
}
