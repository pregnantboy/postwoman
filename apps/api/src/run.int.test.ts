import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { CampaignListPage, CampaignRunStatus } from '@postwoman/contracts';
import { createDb, createRedis, createWriterDb, identity, loadConfig, runMigrations } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createApp } from './app.js';
import { SESSION_COOKIE } from './auth.js';

// FE-56 run status read (SA-30 P-9, E15) against real Postgres, as server_user.
let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let db: ReturnType<typeof createDb>;
let redis: ReturnType<typeof createRedis>;
let server: Server;
let base: string;
let a: number;
let b: number;
const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows;

beforeAll(async () => {
  pgc = await startPostgres();
  const r = await startRedis();
  stopRedis = () => r.container.stop();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  db = createDb({ DATABASE_URL: pgc.url('server_user'), DATABASE_READ_URL: pgc.url('server_user'), DB_POOL_MAX: 2, DB_READ_POOL_MAX: 1 });
  redis = createRedis(r.url);
  [{ id: a }, { id: b }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg'), ('b@moh.gov.sg') RETURNING id`);
  const config = loadConfig({ DATABASE_URL: pgc.url('server_user') });
  server = createApp({ logger: pino({ level: 'silent' }), auth: { db: db.db, dbRead: db.dbRead, redis, config, mailer: { send: async () => {} } } }).listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server?.close();
  redis?.disconnect();
  await db?.end();
  await stopRedis?.();
  await pgc?.container.stop();
});

async function as(userId: number) {
  const { id } = await identity.createSession(redis, userId);
  return (path: string) => fetch(`${base}${path}`, { headers: { cookie: `${SESSION_COOKIE}=${id}` } });
}

/** A sent campaign with one run, as the send route and materialise leave it. */
async function sentCampaign(owner: number, run: { status: string; recipientCount: number; finished?: boolean }) {
  const [{ id }] = await q(`INSERT INTO campaigns (owner_user_id, name, status, sent_at) VALUES ($1, 'Flu', 'sending', now()) RETURNING id`, [owner]);
  const [imp] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns, row_count) VALUES ($1, $2, 'flu.csv', 'ready', '{recipient}', 1) RETURNING id`, [id, crypto.randomUUID()]);
  const [r] = await q(
    `INSERT INTO campaign_runs (campaign_id, kind, status, import_id, recipient_count, finished_at) VALUES ($1, 'initial', $2, $3, $4, $5) RETURNING id`,
    [id, run.status, imp.id, run.recipientCount, run.finished ? new Date() : null],
  );
  return { campaignId: Number(id), runId: Number(r.id) };
}

it('returns the latest run with counts summed over the shards and "not finished" derived (P-9)', async () => {
  const { campaignId, runId } = await sentCampaign(a, { status: 'running', recipientCount: 100 });
  await q(
    `INSERT INTO campaign_stats_shards (campaign_id, shard, accepted, delivered, opened, bounced, complained, rejected, failed, unconfirmed)
     VALUES ($1, 0, 5, 10, 2, 1, 0, 0, 1, 0), ($1, 7, 3, 20, 0, 2, 1, 1, 0, 1)`,
    [campaignId],
  );
  const res = await (await as(a))(`/api/campaigns/${campaignId}/run`);
  expect(res.status).toBe(200);
  const run = (await res.json()) as CampaignRunStatus;
  expect(run).toMatchObject({
    runId,
    status: 'running',
    recipientCount: 100,
    counts: { accepted: 8, delivered: 30, opened: 2, bounced: 3, complained: 1, rejected: 1, failed: 1, unconfirmed: 1, unsent: 0, skippedBlacklisted: 0, skippedUnsubscribed: 0, invalid: 0 },
    notFinished: 100 - 47,
    finishedAt: null,
  });
  expect(Date.parse(run.asOf)).toBeGreaterThan(0);
  expect(Date.parse(run.startedAt)).toBeGreaterThan(0);
});

it('materialising with no shards reads as 0 counts, nothing finished', async () => {
  const { campaignId } = await sentCampaign(a, { status: 'materialising', recipientCount: 0 });
  const run = (await (await (await as(a))(`/api/campaigns/${campaignId}/run`)).json()) as CampaignRunStatus;
  expect(run).toMatchObject({ status: 'materialising', recipientCount: 0, notFinished: 0, counts: { delivered: 0 } });
});

it("is owner only, and a campaign with no run is a 404 like another officer's", async () => {
  const { campaignId } = await sentCampaign(a, { status: 'running', recipientCount: 1 });
  expect((await (await as(b))(`/api/campaigns/${campaignId}/run`)).status).toBe(404);
  const [{ id: draft }] = await q(`INSERT INTO campaigns (owner_user_id, name) VALUES ($1, 'Draft') RETURNING id`, [a]);
  expect((await (await as(a))(`/api/campaigns/${draft}/run`)).status).toBe(404);
});

it('the read never touches deliveries (E15)', async () => {
  const { campaignId } = await sentCampaign(a, { status: 'running', recipientCount: 1 });
  // Table access counters for every deliveries partition stay put across three reads.
  const before = await q(`SELECT sum(seq_scan + coalesce(idx_scan, 0))::int AS n FROM pg_stat_user_tables WHERE relname LIKE 'deliveries%'`);
  for (let i = 0; i < 3; i++) await (await as(a))(`/api/campaigns/${campaignId}/run`);
  await q(`SELECT pg_stat_force_next_flush()`);
  const after = await q(`SELECT sum(seq_scan + coalesce(idx_scan, 0))::int AS n FROM pg_stat_user_tables WHERE relname LIKE 'deliveries%'`);
  expect(after[0].n).toBe(before[0].n);
});

it('the campaign list carries the finish time once Sent (D-102)', async () => {
  const { campaignId } = await sentCampaign(a, { status: 'done', recipientCount: 1, finished: true });
  const page = (await (await (await as(a))('/api/campaigns?sort=created_desc&page=1')).json()) as CampaignListPage;
  expect(page.items.find((c) => c.id === campaignId)?.finishedAt).toEqual(expect.any(String));
});
