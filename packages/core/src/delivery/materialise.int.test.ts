import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, createWriterDb, runMigrations, withTx, type DbWriter, type SendQueue } from '../index.js';
import { applyStatusDeltas, materialise } from './index.js';

// jobs:materialise as server_user (SA-30 P-4, P-6; R9-R12). The send queue is a recorder.
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
let owner: number;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;

type Added = { name: string; data: { runId: number; chunkNo: number }; opts: Record<string, unknown> };
let added: Added[][];
const send = { addBulk: async (jobs: Added[]) => void added.push(jobs) } as unknown as SendQueue;

beforeAll(async () => {
  pgc = await startPostgres();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
});

afterAll(async () => {
  await app?.end();
  await pgc?.container.stop();
});

beforeEach(async () => {
  added = [];
  for (const t of ['campaign_stats_shards', 'deliveries', 'campaign_runs', 'import_rows', 'imports', 'email_blacklist', 'suppressions', 'campaigns']) await q(`DELETE FROM ${t}`);
});

/**
 * A sending campaign whose ready import has `n` rows from row 2: every 10th invalid, every 7th a
 * repeat of the row before, one blacklisted. Returns the run (materialising) and the rows that get it.
 */
async function sendingRun(n: number, { keepDuplicates = false } = {}) {
  const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, status, keep_duplicates) VALUES ($1, 'Flu', 'sending', $2) RETURNING id`, [owner, keepDuplicates]);
  const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, $2, 'f.csv', 'ready', '{recipient,name}') RETURNING id`, [
    campaign,
    `campaigns/${campaign}/${crypto.randomUUID()}.csv`,
  ]);
  await q(
    `INSERT INTO import_rows (import_id, row_no, recipient_normalised, params, problem, reason)
     SELECT $1, g, 'r' || CASE WHEN g % 7 = 0 THEN g - 1 ELSE g END || '@example.com', jsonb_build_object('name', 'N' || g),
       CASE WHEN g % 10 = 0 THEN 'invalid' WHEN g % 7 = 0 THEN 'duplicate' END, CASE WHEN g % 10 = 0 THEN 'invalid_email' END
     FROM generate_series(2, $2 + 1) g`,
    [importId, n],
  );
  await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ('r3@example.com', 'hard_bounce')`);
  const [{ id: run }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id) VALUES ($1, 'initial', $2) RETURNING id`, [campaign, importId]);
  const [{ n: eligible }] = await q(
    `SELECT count(*)::int AS n FROM import_rows WHERE import_id = $1 AND recipient_normalised <> 'r3@example.com'
       AND (problem IS NULL OR ($2 AND problem = 'duplicate'))`,
    [importId, keepDuplicates],
  );
  return { campaign: Number(campaign), run: Number(run), eligible: eligible as number };
}

const deps = (db: DbWriter = app.db) => ({ db, send, chunkSize: 50 });
/** Every queued delivery of the run is in import order with chunk_no = its rank / 50, one queued_at = the run's created_at. */
const layoutOk = async (run: number) =>
  (
    await q(
      `SELECT bool_and(d.chunk_no = (d.rank - 1) / 50) AS chunks, bool_and(d.queued_at = r.created_at) AS queued_at,
         count(*)::int AS n, count(DISTINCT d.import_row_no)::int AS distinct_rows, bool_and(d.status = 'queued' AND d.attempt = 0) AS fresh
       FROM (SELECT *, row_number() OVER (ORDER BY import_row_no) AS rank FROM deliveries WHERE first_run_id = $1 AND status = 'queued') d
       JOIN campaign_runs r ON r.id = $1`,
      [run],
    )
  )[0];

/** The skipped counters of the run's campaign (P-9 shards). */
const skippedCounts = async (run: number) =>
  (
    await q(
      `SELECT coalesce(sum(skipped_blacklisted), 0)::int AS blacklisted, coalesce(sum(skipped_unsubscribed), 0)::int AS unsubscribed
       FROM campaign_stats_shards WHERE campaign_id = (SELECT campaign_id FROM campaign_runs WHERE id = $1)`,
      [run],
    )
  )[0];

describe('jobs:materialise', () => {
  it('writes one queued row per eligible recipient in 10k batches, chunks of 50, then running and one send job per chunk (R9, R12)', async () => {
    const { run, eligible } = await sendingRun(25_000);
    await materialise(deps(), run);
    const chunkCount = Math.ceil(eligible / 50);
    expect(await layoutOk(run)).toEqual({ chunks: true, queued_at: true, n: eligible, distinct_rows: eligible, fresh: true });
    // No row for invalid or repeated rows; the blacklisted one is skipped, with no chunk (the Review classification, live; S-053).
    expect(await q(`SELECT 1 FROM deliveries WHERE first_run_id = $1 AND (import_row_no % 10 = 0 OR import_row_no % 7 = 0)`, [run])).toEqual([]);
    expect(await q(`SELECT recipient, status, chunk_no FROM deliveries WHERE first_run_id = $1 AND status <> 'queued'`, [run])).toEqual([
      { recipient: 'r3@example.com', status: 'skipped_blacklisted', chunk_no: -1 },
    ]);
    expect(await q(`SELECT recipient, params FROM deliveries WHERE first_run_id = $1 ORDER BY import_row_no LIMIT 1`, [run])).toEqual([
      { recipient: 'r2@example.com', params: { name: 'N2' } },
    ]);
    expect((await q(`SELECT status, chunk_count, recipient_count, queued_count, materialised_at IS NOT NULL AS m, progress_at IS NOT NULL AS p FROM campaign_runs WHERE id = $1`, [run]))[0]).toEqual({
      status: 'running',
      chunk_count: chunkCount,
      recipient_count: eligible + 1,
      queued_count: eligible,
      m: true,
      p: true,
    });

    expect(added.map((b) => b.length)).toEqual([...Array(Math.floor(chunkCount / 1000)).fill(1000), chunkCount % 1000].filter(Boolean));
    const jobs = added.flat();
    expect(jobs.map((j) => j.data.chunkNo)).toEqual([...Array(chunkCount).keys()]);
    expect(jobs[0]).toEqual({
      name: 'send',
      data: { runId: run, chunkNo: 0 },
      opts: { jobId: `send-${run}-0`, group: { id: String(run) }, attempts: 3, backoff: { type: 'exponential', delay: 5_000 }, removeOnComplete: true, removeOnFail: true },
    });
  });

  it('keeps repeated addresses when the officer chose to (D-008)', async () => {
    const { run, eligible } = await sendingRun(100, { keepDuplicates: true });
    await materialise(deps(), run);
    expect((await layoutOk(run)).n).toBe(eligible);
    expect(await q(`SELECT 1 FROM deliveries WHERE first_run_id = $1 AND import_row_no % 7 = 0`, [run])).not.toHaveLength(0);
  });

  it('a crash after a batch resumes where it stopped: no duplicates, the same chunks, the same totals (R10)', async () => {
    const { run, eligible } = await sendingRun(25_000);
    // The second transaction (batch 2) fails once, as a killed worker would leave it.
    let calls = 0;
    const crashing = new Proxy(app.db, {
      get: (t, p, r) =>
        p === 'transaction'
          ? (fn: never) => {
              if (++calls === 2) return Promise.reject(new Error('worker killed'));
              // eslint-disable-next-line no-restricted-syntax -- the proxy stands in for the pool withTx calls
              return t.transaction(fn);
            }
          : Reflect.get(t, p, r),
    });
    await expect(materialise(deps(crashing), run)).rejects.toThrow('worker killed');
    expect((await q(`SELECT count(*)::int AS n FROM deliveries WHERE first_run_id = $1`, [run]))[0].n).toBe(10_000);
    expect(added).toEqual([]);

    await materialise(deps(), run); // the job's retry
    expect(await layoutOk(run)).toEqual({ chunks: true, queued_at: true, n: eligible, distinct_rows: eligible, fresh: true });
    expect((await q(`SELECT recipient_count, queued_count FROM campaign_runs WHERE id = $1`, [run]))[0]).toEqual({ recipient_count: eligible + 1, queued_count: eligible });
    expect(await skippedCounts(run)).toEqual({ blacklisted: 1, unsubscribed: 0 }); // counted once, not again on the retry
    expect(added.flat()).toHaveLength(Math.ceil(eligible / 50));
  });

  it('nobody left to receive it (all blacklisted since Review): every row skipped, the run is done and the campaign sent, no jobs (R11)', async () => {
    const { run, campaign } = await sendingRun(3); // rows 2, 3, 4
    await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ('r2@example.com', 'complaint'), ('r4@example.com', 'hard_bounce')`);
    await materialise(deps(), run);
    expect((await q(`SELECT status, finished_at IS NOT NULL AS f, recipient_count, queued_count FROM campaign_runs WHERE id = $1`, [run]))[0]).toEqual({
      status: 'done',
      f: true,
      recipient_count: 3,
      queued_count: 0,
    });
    expect(await skippedCounts(run)).toEqual({ blacklisted: 3, unsubscribed: 0 });
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ status: 'sent' }]);
    expect(added).toEqual([]);
  });

  it('does nothing unless the run is materialising (a redelivered job after it finished)', async () => {
    const { run } = await sendingRun(100);
    await materialise(deps(), run);
    const before = added.flat().length;
    await materialise(deps(), run);
    expect(added.flat()).toHaveLength(before);
    expect((await q(`SELECT count(*)::int AS n FROM deliveries WHERE first_run_id = $1`, [run]))[0].n).toBe((await layoutOk(run)).n + 1); // + r3, skipped
  });

  it("writes the officer's own unsubscribes and the blacklisted as skipped_* rows, with no chunk; a lifted one or another officer's still gets it (S-053, ADR-0003)", async () => {
    const { run } = await sendingRun(4); // rows 2..5, r3 blacklisted
    const [{ id: other }] = await q(`INSERT INTO users (email) VALUES ($1) RETURNING id`, [`${crypto.randomUUID()}@moh.gov.sg`]);
    await q(
      `INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, via, lifted_at) VALUES
        ('officer', $1, 'r2@example.com', 'link', NULL), ('officer', $1, 'r4@example.com', 'link', now()), ('officer', $2, 'r5@example.com', 'link', NULL)`,
      [owner, other],
    );
    await materialise(deps(), run);
    expect(await q(`SELECT recipient, status, chunk_no, status_at IS NOT NULL AS at FROM deliveries WHERE first_run_id = $1 ORDER BY import_row_no`, [run])).toEqual([
      { recipient: 'r2@example.com', status: 'skipped_unsubscribed', chunk_no: -1, at: true },
      { recipient: 'r3@example.com', status: 'skipped_blacklisted', chunk_no: -1, at: true },
      { recipient: 'r4@example.com', status: 'queued', chunk_no: 0, at: false },
      { recipient: 'r5@example.com', status: 'queued', chunk_no: 0, at: false },
    ]);
    expect((await q(`SELECT recipient_count, queued_count, chunk_count FROM campaign_runs WHERE id = $1`, [run]))[0]).toEqual({ recipient_count: 4, queued_count: 2, chunk_count: 1 });
    expect(await skippedCounts(run)).toEqual({ blacklisted: 1, unsubscribed: 1 });
    expect(added.flat().map((j) => j.data.chunkNo)).toEqual([0]);
  });

  // IE-27: the cost at the design target. `MATERIALISE_1M=1 pnpm vitest run --project int packages/core/src/delivery/materialise.int.test.ts`
  it.skipIf(!process.env.MATERIALISE_1M)('1M rows: timed', { timeout: 600_000 }, async () => {
    const { run, eligible } = await sendingRun(1_000_000);
    const t0 = Date.now();
    await materialise(deps(), run);
    console.log('materialise 1M', { eligible, seconds: (Date.now() - t0) / 1000 });
    expect((await layoutOk(run)).n).toBe(eligible);
  });

});

describe('applyStatusDeltas (P-9)', () => {
  it('adds deltas to random shards; the sums are the counts, and a no-op writes nothing', async () => {
    const { campaign } = await sendingRun(1);
    for (let i = 0; i < 40; i++) await withTx(app.db, (tx) => applyStatusDeltas(tx, campaign, [{ old: 'sending', new: 'accepted' }]));
    await withTx(app.db, (tx) => applyStatusDeltas(tx, campaign, [{ old: 'accepted', new: 'bounced' }, { old: 'sending', new: 'queued' }]));
    await withTx(app.db, (tx) => applyStatusDeltas(tx, campaign, []));
    const [sums] = await q(
      `SELECT sum(accepted)::int AS accepted, sum(bounced)::int AS bounced, sum(delivered)::int AS delivered, count(*)::int AS shards, max(shard) < 16 AS ok
       FROM campaign_stats_shards WHERE campaign_id = $1`,
      [campaign],
    );
    expect(sums).toMatchObject({ accepted: 39, bounced: 1, delivered: 0, ok: true });
    expect(sums.shards).toBeGreaterThan(1);
  });
});
