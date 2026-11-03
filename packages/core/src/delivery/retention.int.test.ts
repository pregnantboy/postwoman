import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, createWriterDb, runMigrations, type SendQueue } from '../index.js';
import { materialise, redact } from './index.js';

// Retention (S-062; SA-54 §7, D-147 (6)) against real Postgres.
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
let a: number;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const send = { addBulk: async () => undefined } as unknown as SendQueue;

beforeAll(async () => {
  pgc = await startPostgres();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  [{ id: a }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
});

afterAll(async () => {
  await app?.end();
  await pgc?.container.stop();
});

beforeEach(async () => {
  for (const t of ['campaign_stats_shards', 'deliveries', 'campaign_runs', 'import_rows', 'imports', 'campaigns']) await q(`DELETE FROM ${t}`);
});

/** A campaign of `owner` whose run finished `daysAgo` days ago, in `status`, with 3 recipients materialised. */
async function finished(owner: number, name: string, daysAgo: number, status = 'sent') {
  const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, status) VALUES ($1, $2, 'sending') RETURNING id`, [owner, name]);
  const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, $2, 'f.csv', 'ready', '{recipient}') RETURNING id`, [
    campaign,
    `campaigns/${campaign}/${crypto.randomUUID()}.csv`,
  ]);
  await q(`INSERT INTO import_rows (import_id, row_no, recipient_normalised) SELECT $1, g, 'r' || g || '@example.com' FROM generate_series(2, 4) g`, [importId]);
  const [{ id: run }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id) VALUES ($1, 'initial', $2) RETURNING id`, [campaign, importId]);
  await materialise({ db: app.db, send, chunkSize: 50 }, Number(run));
  await q(`UPDATE campaign_runs SET status = $2, finished_at = now() - make_interval(days => $3) WHERE id = $1`, [run, status === 'sent' ? 'done' : status, daysAgo]);
  await q(`UPDATE campaigns SET status = $2 WHERE id = $1`, [campaign, status]);
  await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, accepted) VALUES ($1, 0, 3)`, [campaign]);
  return Number(campaign);
}
const rowsOf = async (campaign: number) => ({
  deliveries: (await q(`SELECT count(*)::int n FROM deliveries WHERE campaign_id = $1`, [campaign]))[0].n,
  importRows: (await q(`SELECT count(*)::int n FROM import_rows WHERE import_id IN (SELECT id FROM imports WHERE campaign_id = $1)`, [campaign]))[0].n,
  redacted: (await q(`SELECT redacted_at IS NOT NULL AS r FROM campaigns WHERE id = $1`, [campaign]))[0].r,
});

describe('redaction (SA-54 §7)', () => {
  it("deletes a campaign's recipient rows 30 days after its run finished, stopped and halted ones too, and keeps the counts", async () => {
    const old = await finished(a, 'Old', 31);
    const stopped = await finished(a, 'Stopped', 31, 'stopped');
    const halted = await finished(a, 'Halted', 40, 'halted');
    const recent = await finished(a, 'Recent', 29);
    const stopping = await finished(a, 'Still stopping', 31, 'stopped');
    await q(`UPDATE campaign_runs SET finished_at = NULL WHERE campaign_id = $1`, [stopping]); // the 30 days start at finished_at
    expect((await redact(app.db)).sort()).toEqual([old, stopped, halted].sort());
    for (const c of [old, stopped, halted]) expect(await rowsOf(c)).toEqual({ deliveries: 0, importRows: 0, redacted: true });
    for (const c of [recent, stopping]) expect(await rowsOf(c)).toEqual({ deliveries: 3, importRows: 3, redacted: false });
    expect((await q(`SELECT sum(accepted)::int n FROM campaign_stats_shards WHERE campaign_id = $1`, [old]))[0].n).toBe(3);
    expect(await redact(app.db)).toEqual([]); // done once
  });
});
