import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { CampaignListPage, CampaignRunStatus } from '@postwoman/contracts';
import { createDb, createRedis, createWriterDb, identity, loadConfig, runMigrations, type JobsQueue } from '@postwoman/core';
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
const added: string[] = [];
const jobs = { add: async (_n: string, _d: unknown, o: { jobId: string }) => void added.push(o.jobId) } as unknown as JobsQueue;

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
  const config = loadConfig({ DATABASE_URL: pgc.url('server_user'), SINGPASS_VERIFIED_EMAIL: 'true' }); // the opens routes (S-158)
  server = createApp({ logger: pino({ level: 'silent' }), auth: { db: db.db, dbRead: db.dbRead, redis, config, mailer: { send: async () => {} } }, jobs }).listen(0);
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
  return (path: string, method = 'GET') => fetch(`${base}${path}`, { method, headers: { cookie: `${SESSION_COOKIE}=${id}`, 'x-postwoman-csrf': '1' } });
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

// S-055 Stop and Resume, S-062 report (SA-54 §3, §4, §6; D-147).
it('Stop: 202 and the run reads Stopping until the stop job finishes it, then Stopped with Resume open; a second Stop is 200', async () => {
  const { campaignId, runId } = await sentCampaign(a, { status: 'running', recipientCount: 2 });
  const call = await as(a);
  const res = await call(`/api/campaigns/${campaignId}/stop`, 'POST');
  expect(res.status).toBe(202);
  expect(await res.json()).toMatchObject({ runId, status: 'stopping', canResume: false, stoppedAt: expect.any(String), halt: null });
  expect(added).toContain(`stop-${runId}`);
  expect((await call(`/api/campaigns/${campaignId}/stop`, 'POST')).status).toBe(200);
  await q(`UPDATE campaign_runs SET finished_at = now() WHERE id = $1`, [runId]);
  expect(await (await call(`/api/campaigns/${campaignId}/run`)).json()).toMatchObject({ status: 'stopped', canResume: false }); // nothing unsent: Resume would be nothing_to_retry
  await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, unsent) VALUES ($1, 0, 2)`, [campaignId]); // as the stop job leaves it
  const stopped = (await (await call(`/api/campaigns/${campaignId}/run`)).json()) as CampaignRunStatus;
  expect(stopped).toMatchObject({ status: 'stopped', canResume: true, report: { deletedAt: null } });
  expect(Date.parse(stopped.report.until!) - Date.parse(stopped.finishedAt!)).toBe(30 * 24 * 3600_000); // UX-58 "Until <date>"
  await q(`UPDATE campaigns SET redacted_at = now() WHERE id = $1`, [campaignId]);
  expect(await (await call(`/api/campaigns/${campaignId}/run`)).json()).toMatchObject({ canResume: false, report: { deletedAt: expect.any(String) } });
  expect((await (await as(b))(`/api/campaigns/${campaignId}/stop`, 'POST')).status).toBe(404);
});

it('Stop while Starting is 409 not_stoppable_yet; a halted run shows its hard bounces and accepted count since it started', async () => {
  const { campaignId, runId } = await sentCampaign(a, { status: 'materialising', recipientCount: 0 });
  const call = await as(a);
  const res = await call(`/api/campaigns/${campaignId}/stop`, 'POST');
  expect([res.status, ((await res.json()) as { code: string }).code]).toEqual([409, 'not_stoppable_yet']);
  await q(`UPDATE campaign_runs SET status = 'halted', stopped_at = now(), recipient_count = 300, halt_base_hard = 2, halt_base_sent = 10 WHERE id = $1`, [runId]);
  await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, accepted, bounced, hard_bounced) VALUES ($1, 0, 199, 13, 13)`, [campaignId]);
  expect(await (await call(`/api/campaigns/${campaignId}/run`)).json()).toMatchObject({ status: 'halted', halt: { hardBounces: 11, sent: 202 }, canResume: false });
});

it('Resume: 202 with the new retry run Starting, materialise added; 409 before the stop has finished, and with nothing to retry (SA-68 §6)', async () => {
  const { campaignId, runId } = await sentCampaign(a, { status: 'running', recipientCount: 2 });
  const call = await as(a);
  await call(`/api/campaigns/${campaignId}/stop`, 'POST');
  const early = await call(`/api/campaigns/${campaignId}/resume`, 'POST');
  expect([early.status, ((await early.json()) as { code: string }).code]).toEqual([409, 'still_stopping']);
  await q(`UPDATE campaign_runs SET finished_at = now() WHERE id = $1`, [runId]);
  const none = await call(`/api/campaigns/${campaignId}/resume`, 'POST'); // the stop job marked nothing unsent
  expect([none.status, ((await none.json()) as { code: string }).code]).toEqual([409, 'nothing_to_retry']);
  await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, unsent) VALUES ($1, 0, 2)`, [campaignId]);
  const res = await call(`/api/campaigns/${campaignId}/resume`, 'POST');
  expect(res.status).toBe(202);
  const run = (await res.json()) as CampaignRunStatus;
  expect(run).toMatchObject({ status: 'materialising', recipientCount: 2, canResume: false });
  expect(run.runId).not.toBe(runId);
  expect(added).toContain(`materialise-${run.runId}`);
});

it('report.csv: every recipient row in spreadsheet order with status words, reason, SGT time and unsubscribe columns; formula-safe; audited', async () => {
  const { campaignId, runId } = await sentCampaign(a, { status: 'done', recipientCount: 4, finished: true });
  await q(`UPDATE campaigns SET name = 'Flu jab / Oct' WHERE id = $1`, [campaignId]);
  const rows = [
    [3, '=cmd@example.com', 'bounced', null, 'hard_bounce', 'Permanent/General', '2026-11-03 02:00:00+00'],
    [2, 'ok@example.com', 'delivered', null, null, null, '2026-11-03 01:59:30+00'],
    [5, 'skip@example.com', 'skipped_unsubscribed', null, null, null, null],
    [4, 'stop@example.com', 'unsent', null, null, null, '2026-11-03 02:01:00+00'],
  ];
  for (const [row, to, status, cls, code, detail, at] of rows) {
    await q(
      `INSERT INTO deliveries (campaign_id, first_run_id, active_run_id, chunk_no, import_row_no, recipient, status, error_class, error_code, error_detail, status_at, queued_at)
       VALUES ($1, $2, $2, 0, $3, $4, $5, $6, $7, $8, $9, (SELECT created_at FROM campaign_runs WHERE id = $2))`,
      [campaignId, runId, row, to, status, cls, code, detail, at],
    );
  }
  await q(`INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, source_campaign_id, via, reason) VALUES ('officer', $1, 'ok@example.com', $2, 'one_click', 'never')`, [a, campaignId]);
  const call = await as(a);
  const res = await call(`/api/campaigns/${campaignId}/report.csv`);
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8');
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(res.headers.get('content-disposition')).toMatch(/^attachment; filename="flu-jab-oct-report-\d{1,2}-[a-z]{3}-\d{4}-\d{4}\.csv"$/);
  const lines = (await res.text()).split('\r\n');
  expect(lines[0]).toBe('Row,Recipient,Status,Reason,Time (SGT),Unsubscribed,Unsubscribe reason');
  expect(lines[1]).toBe('2,ok@example.com,Delivered,,2026-11-03 09:59:30,yes,I never signed up for these emails');
  expect(lines[2]).toBe("3,'=cmd@example.com,Bounced,Address can't receive email (General),2026-11-03 10:00:00,,");
  expect(lines[3]).toBe('4,stop@example.com,Not sent,Sending was stopped,2026-11-03 10:01:00,,');
  expect(lines[4]).toMatch(/^5,skip@example.com,Skipped: unsubscribed,,\d{4}-\d\d-\d\d \d\d:\d\d:\d\d,,$/); // no status_at: queued_at
  expect(lines.slice(5)).toEqual(['']);
  expect(await q(`SELECT action, details FROM audit_log WHERE resource_id = $1::text AND action = 'campaign.report_exported'`, [campaignId])).toEqual([
    { action: 'campaign.report_exported', details: { runId } },
  ]);
  expect((await (await as(b))(`/api/campaigns/${campaignId}/report.csv`)).status).toBe(404);
  await q(`UPDATE campaigns SET redacted_at = now() WHERE id = $1`, [campaignId]);
  const gone = await call(`/api/campaigns/${campaignId}/report.csv`);
  expect([gone.status, ((await gone.json()) as { code: string }).code]).toEqual([410, 'report_deleted']);
});

it('report.csv past one page (K20, SA-58 G2): 20,001 rows with gaps in their row numbers, each once, in order', async () => {
  const n = 20_001; // two full pages of 10,000 (report.ts PAGE) and one row more
  const { campaignId, runId } = await sentCampaign(a, { status: 'done', recipientCount: n, finished: true });
  await q(
    `INSERT INTO deliveries (campaign_id, first_run_id, active_run_id, chunk_no, import_row_no, recipient, status, queued_at)
     SELECT $1, $2, $2, 0, 2 * g, 'r' || g || '@example.com', 'delivered', (SELECT created_at FROM campaign_runs WHERE id = $2) FROM generate_series(1, $3) g`,
    [campaignId, runId, n],
  );
  const lines = (await (await (await as(a))(`/api/campaigns/${campaignId}/report.csv`)).text()).split('\r\n').slice(1, -1);
  expect(lines.map((l) => Number(l.split(',')[0]))).toEqual(Array.from({ length: n }, (_, i) => 2 * (i + 1)));
});

it('S-151: /opens and opens.csv are the owner\'s, Singpass-verified only; the download is email, opened and time, audited', async () => {
  const { campaignId, runId } = await sentCampaign(a, { status: 'done', recipientCount: 1, finished: true });
  expect((await (await as(a))(`/api/campaigns/${campaignId}/opens`)).status).toBe(404); // standard
  await q(`UPDATE campaigns SET kind = 'singpass', singpass_retention_days = 365 WHERE id = $1`, [campaignId]);
  const [{ import_id: imp }] = await q(`SELECT import_id FROM campaign_runs WHERE id = $1`, [runId]);
  await q(`INSERT INTO import_rows (import_id, row_no, recipient_normalised, params) VALUES ($1, 2, 'ann@example.com', '{"recipient":"ann@example.com"}')`, [imp]);
  await q(`INSERT INTO deliveries (campaign_id, first_run_id, active_run_id, chunk_no, import_row_no, recipient, status, queued_at) VALUES ($1, $2, $2, 0, 2, 'ann@example.com', 'accepted', now())`, [campaignId, runId]);
  await q(`INSERT INTO singpass_messages (link_id, campaign_id, import_id, row_no, id_mac, mac_key, ciphertext, wrapped_key, first_opened_at)
    VALUES (gen_random_uuid(), $1, $2, 2, decode(repeat('07', 32), 'hex'), 1, '\\x01', '\\x02', '2026-11-25T00:14:00Z')`, [campaignId, imp]);
  await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, accepted) VALUES ($1, 0, 1)`, [campaignId]);
  const page = await (await as(a))(`/api/campaigns/${campaignId}/opens?filter=opened`);
  expect(page.status).toBe(200);
  expect(await page.json()).toMatchObject({ opened: 1, sent: 1, list: { counts: { everyone: 1, opened: 1, notOpened: 0 }, rows: [{ rowNo: 2, email: 'ann@example.com' }] } });
  expect((await (await as(b))(`/api/campaigns/${campaignId}/opens`)).status).toBe(404);
  const csv = await (await as(a))(`/api/campaigns/${campaignId}/opens.csv`);
  expect(await csv.text()).toBe('email,opened,first_opened_sgt\r\nann@example.com,yes,2026-11-25 08:14\r\n');
  expect(await q(`SELECT details FROM audit_log WHERE action = 'campaign.opens_exported'`)).toEqual([{ details: { filter: 'everyone' } }]);
});
