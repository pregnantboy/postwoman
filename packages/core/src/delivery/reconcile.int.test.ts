import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, createWriterDb, runMigrations, type JobsQueue, type SendQueue } from '../index.js';
import { materialise, reconcile } from './index.js';

// The reconciler (SA-30 P-10, R27, R28; IE-26) against real Postgres; the queues are recorders.
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
let owner: number;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;

let added: string[];
let live: Set<string>;
const send = {
  addBulk: async (jobs: { opts: { jobId: string } }[]) => void added.push(...jobs.map((j) => j.opts.jobId)),
  deleteGroup: async () => undefined,
  getJob: async (id: string) => (live.has(id) ? { id } : undefined),
} as unknown as SendQueue;
const jobs = { add: async (_n: string, _d: unknown, o: { jobId: string }) => void added.push(o.jobId) } as unknown as JobsQueue;
const deps = { get db() { return app.db; }, jobs, send, stallMs: 0 };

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
  for (const t of ['campaign_stats_shards', 'deliveries', 'campaign_runs', 'import_rows', 'imports', 'campaigns']) await q(`DELETE FROM ${t}`);
  added = [];
  live = new Set();
});

/** A run of `n` recipients; materialised (running) unless `materialised` is false. */
async function run(n: number, { materialised = true } = {}) {
  const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, status) VALUES ($1, 'Flu', 'sending') RETURNING id`, [owner]);
  const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, $2, 'f.csv', 'ready', '{recipient}') RETURNING id`, [
    campaign,
    `campaigns/${campaign}/${crypto.randomUUID()}.csv`,
  ]);
  await q(`INSERT INTO import_rows (import_id, row_no, recipient_normalised) SELECT $1, g, 'r' || g || '@example.com' FROM generate_series(2, $2 + 1) g`, [importId, n]);
  const [{ id }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id) VALUES ($1, 'initial', $2) RETURNING id`, [campaign, importId]);
  if (materialised) await materialise({ db: app.db, send, chunkSize: 50 }, Number(id));
  added = [];
  return { campaign: Number(campaign), run: Number(id) };
}
const statuses = async (r: number) =>
  Object.fromEntries((await q(`SELECT status, count(*)::int n FROM deliveries WHERE first_run_id = $1 GROUP BY status`, [r])).map((x) => [x.status, x.n]));

describe('reconciler', () => {
  it('a run that is moving is only probed: progress stored, nothing swept or re-added', async () => {
    const { run: r, campaign } = await run(100);
    await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, accepted) VALUES ($1, 0, 10)`, [campaign]);
    await q(`UPDATE campaign_runs SET progress_at = now() - interval '1 hour' WHERE id = $1`, [r]);
    expect(await reconcile(deps)).toMatchObject({ running: 1, stalled: 0, reenqueued: 0, unconfirmed: 0 });
    expect((await q(`SELECT progress, progress_at > now() - interval '1 minute' AS fresh FROM campaign_runs WHERE id = $1`, [r]))[0]).toEqual({ progress: '10', fresh: true });
    expect(added).toEqual([]);
  });

  it('a stalled run: expired leases become unconfirmed (never queued), missing chunk jobs come back, live ones are left (R27, R28)', async () => {
    const { run: r, campaign } = await run(150); // chunks 0, 1, 2
    // A worker killed mid-chunk 0: its rows stay `sending` with a lease that has run out. Chunk 1 still has a live job.
    await q(`UPDATE deliveries SET status = 'sending', attempt = 1, lease_until = now() - interval '1 second' WHERE first_run_id = $1 AND chunk_no = 0`, [r]);
    live.add(`send-${r}-1`);
    // No counter has moved since materialise (stallMs 0 here), so this tick finds the run stalled.
    const result = await reconcile(deps);
    expect(result).toMatchObject({ stalled: 1, unconfirmed: 50, reenqueued: 1, finished: [] });
    expect(added).toEqual([`send-${r}-2`]);
    expect(await statuses(r)).toEqual({ unconfirmed: 50, queued: 100 });
    // Counted once each, as current-status counters (P-9).
    expect((await q(`SELECT sum(unconfirmed)::int AS n FROM campaign_stats_shards WHERE campaign_id = $1`, [campaign]))[0].n).toBe(50);
  });

  it('SEND_STARTS_PAUSED: a stalled run is still swept, but no send chunk is re-added (SA-60 L18b, restore guard)', async () => {
    const { run: r } = await run(100); // chunks 0, 1
    expect(await reconcile({ ...deps, startsPaused: true })).toMatchObject({ stalled: 1, reenqueued: 0 });
    expect(added).toEqual([]);
    expect(await statuses(r)).toEqual({ queued: 100 });
  });

  it('a stalled run with nothing queued or sending is finished, and the campaign sent (P-10 finish, R31)', async () => {
    const { run: r, campaign } = await run(50);
    await q(`UPDATE deliveries SET status = 'sending', attempt = 1, lease_until = now() - interval '1 second' WHERE first_run_id = $1`, [r]);
    expect((await reconcile(deps)).finished).toEqual([r]);
    expect(await q(`SELECT status FROM campaign_runs WHERE id = $1`, [r])).toEqual([{ status: 'done' }]);
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ status: 'sent' }]);
    expect(await reconcile(deps)).toMatchObject({ running: 0, finished: [] }); // idempotent
  });

  it('a lease that has not run out is left `sending` even in a stalled run', async () => {
    const { run: r } = await run(50);
    await q(`UPDATE deliveries SET status = 'sending', attempt = 1, lease_until = now() + interval '3 minutes' WHERE first_run_id = $1`, [r]);
    await reconcile(deps);
    expect(await reconcile(deps)).toMatchObject({ stalled: 1, unconfirmed: 0, finished: [] });
    expect(await statuses(r)).toEqual({ sending: 50 });
  });

  // A stopped or halted run is never resumed or finished by the reconciler (FE-94); it only re-adds a lost stop job (SA-54 §3.3).
  it.each(['stopped', 'halted'])('a %s run: only its lost stop job comes back, after a minute; never probed, re-chunked or finished', async (state) => {
    const { run: r, campaign } = await run(100);
    await q(`UPDATE campaign_runs SET status = $2, stopped_at = now(), progress_at = now() - interval '1 hour' WHERE id = $1`, [r, state]);
    expect(await reconcile(deps)).toEqual({ running: 0, stalled: 0, reenqueued: 0, unconfirmed: 0, finished: [], halted: [] });
    expect(added).toEqual([]); // the stop job added by the route is still live
    await q(`UPDATE campaign_runs SET stopped_at = now() - interval '2 minutes' WHERE id = $1`, [r]);
    await reconcile(deps);
    expect(added).toEqual([`stop-${r}`]);
    expect(await statuses(r)).toEqual({ queued: 100 });
    // Once the stop job has finished it, nothing more, even with nothing queued or sending.
    added = [];
    await q(`UPDATE deliveries SET status = 'failed' WHERE first_run_id = $1`, [r]);
    await q(`UPDATE campaign_runs SET finished_at = now() WHERE id = $1`, [r]);
    await reconcile(deps);
    expect(added).toEqual([]);
    expect(await q(`SELECT status FROM campaign_runs WHERE id = $1`, [r])).toEqual([{ status: state }]);
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ status: 'sending' }]);
  });

  it('halts a running run over the bounce rule, as the ingest would have (SA-54 §5 (2)), and adds its stop job', async () => {
    const { run: r, campaign } = await run(300);
    await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, accepted, bounced, hard_bounced) VALUES ($1, 0, 189, 11, 11)`, [campaign]);
    expect(await reconcile(deps)).toMatchObject({ running: 1, halted: [r] });
    expect(added).toEqual([`stop-${r}`]);
    expect(await q(`SELECT status FROM campaign_runs WHERE id = $1`, [r])).toEqual([{ status: 'halted' }]);
  });

  it('a materialise job lost after the send committed is re-added after a minute; stalled after five (P-10 (1), IE-26)', async () => {
    const { run: fresh } = await run(10, { materialised: false });
    const { run: lost } = await run(10, { materialised: false });
    const { run: old } = await run(10, { materialised: false });
    await q(`UPDATE campaign_runs SET created_at = now() - interval '2 minutes' WHERE id = $1`, [lost]);
    await q(`UPDATE campaign_runs SET created_at = now() - interval '6 minutes' WHERE id = $1`, [old]);
    const result = await reconcile(deps);
    expect(added.sort()).toEqual([`materialise-${lost}`, `materialise-${old}`].sort());
    expect(added).not.toContain(`materialise-${fresh}`);
    expect(result.stalled).toBe(1);
  });
});
