import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { IMAGE_HOSTS, type SendStarted } from '@postwoman/contracts';
import { campaigns, createDb, createJobsQueue, createRedis, createWriterDb, delivery, identity, loadConfig, runMigrations, suppression, type JobsQueue, type Mail, type SendQueue } from '@postwoman/core';
import type { CampaignRunStatus } from '@postwoman/contracts';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { SESSION_COOKIE } from './auth.js';

// S-052a send route against real Postgres and Redis, as server_user (SA-30 P-2, P-3, P-5; R1-R7).
let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let db: ReturnType<typeof createDb>;
let redis: ReturnType<typeof createRedis>;
let jobs: JobsQueue;
let server: Server;
let base: string;
let a: number;
let b: number;
let jobsDown = false;
const mail: Mail[] = [];
const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows;

beforeAll(async () => {
  pgc = await startPostgres();
  const r = await startRedis();
  stopRedis = () => r.container.stop();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  db = createDb({ DATABASE_URL: pgc.url('server_user'), DATABASE_READ_URL: pgc.url('server_user'), DB_POOL_MAX: 8, DB_READ_POOL_MAX: 1 });
  redis = createRedis(r.url);
  jobs = createJobsQueue(redis);
  [{ id: a }, { id: b }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg'), ('b@moh.gov.sg') RETURNING id`);
  // Outside production: every recipient in these tests is allowed, except where a test adds one (D-101).
  const config = loadConfig({ DATABASE_URL: pgc.url('server_user'), APP_ORIGIN: 'https://pw.example.gov.sg', RECIPIENT_ALLOWLIST: 'a@moh.gov.sg,*@example.com' });
  const mailer = { send: async (m: Mail) => void mail.push(m) };
  // A queue whose add can be made to fail, as when Redis is down after the commit.
  const flaky = new Proxy(jobs, {
    get: (t, p, r) => (p === 'add' && jobsDown ? async () => Promise.reject(new Error('Redis down')) : Reflect.get(t, p, r)),
  });
  server = createApp({ logger: pino({ level: 'silent' }), auth: { db: db.db, dbRead: db.dbRead, redis, config, mailer }, jobs: flaky }).listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server?.close();
  await jobs?.close();
  redis?.disconnect();
  await db?.end();
  await stopRedis?.();
  await pgc?.container.stop();
});

beforeEach(async () => {
  mail.length = 0;
  jobsDown = false;
  await redis.flushall();
  for (const t of ['campaign_stats_shards', 'deliveries', 'campaign_runs', 'import_rows', 'imports', 'email_blacklist', 'suppressions', 'email_templates', 'files', 'campaigns']) await q(`DELETE FROM ${t}`);
});

async function as(userId: number) {
  const { id } = await identity.createSession(redis, userId);
  return (method: string, path: string, body?: unknown) =>
    fetch(`${base}${path}`, {
      method,
      headers: { cookie: `${SESSION_COOKIE}=${id}`, 'x-postwoman-csrf': '1', 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
}
type Api = Awaited<ReturnType<typeof as>>;
const read = async (res: Response) => (await res.json()) as Record<string, unknown>;

/** A draft with a message, a checked file (row 2 invalid, rows 3 and 4 get it) and, unless `tested` is false, a test. */
async function ready(api: Api, { tested = true, rows = true } = {}) {
  const { id } = (await read(await api('POST', '/api/campaigns', { name: 'Flu', kind: 'standard' }))) as { id: number };
  const saved = await read(await api('PUT', `/api/campaigns/${id}/message`, { version: 1, fromName: 'Ministry of Health', subject: 'Hello {{name}}', bodyHtml: '<p>Dear {{name}}</p>' }));
  const version = saved.version as number;
  const importId = rows ? await file(id) : null;
  if (tested) expect((await api('POST', `/api/campaigns/${id}/test-send`, { version, to: ['a@moh.gov.sg'] })).status).toBe(200);
  return { id, version, importId };
}
async function file(campaignId: number, status = 'ready') {
  const [{ id }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns, row_count) VALUES ($1, $2, 'flu.csv', $3, '{recipient,name}', 3) RETURNING id`, [
    campaignId,
    `campaigns/${campaignId}/${crypto.randomUUID()}.csv`,
    status,
  ]);
  await q(
    `INSERT INTO import_rows (import_id, row_no, recipient_normalised, params, problem, reason) VALUES
      ($1, 2, 'bad', '{"name":"Bad"}', 'invalid', 'invalid_email'),
      ($1, 3, 'tan.ah.kow@example.com', '{"name":"Tan Ah Kow"}', NULL, NULL),
      ($1, 4, 'lim.mei@example.com', '{"name":"Lim Mei"}', NULL, NULL)`,
    [id],
  );
  return Number(id);
}
const send = (api: Api, id: number, version: number, extra: object = {}) => api('POST', `/api/campaigns/${id}/send`, { version, ...extra });
const audits = (id: number) => q(`SELECT details FROM audit_log WHERE action = 'campaign.send_started' AND resource_id = $1`, [String(id)]);

describe('POST /api/campaigns/:id/send (S-052a)', () => {
  it('202: run materialising with its import, campaign sending, audit with exactly the P-5 keys and bccMe (SA-68 §5), then the materialise job (R6, R7)', async () => {
    const api = await as(a);
    const { id, version, importId } = await ready(api);
    await q(`UPDATE campaigns SET bcc_me = true WHERE id = $1`, [id]); // as fullstack-engineer-3's setting writes it
    const res = await send(api, id, version);
    expect(res.status).toBe(202);
    const started = (await res.json()) as SendStarted;
    expect(started).toEqual({ runId: expect.any(Number), status: 'sending', startedAt: expect.any(String) });

    const [run] = await q(`SELECT campaign_id, kind, status, import_id FROM campaign_runs WHERE id = $1`, [started.runId]);
    expect(run).toEqual({ campaign_id: String(id), kind: 'initial', status: 'materialising', import_id: String(importId) });
    const [c] = await q(`SELECT status, sent_at, version FROM campaigns WHERE id = $1`, [id]);
    expect(c).toMatchObject({ status: 'sending', version });
    expect(new Date(c.sent_at).toISOString()).toBe(started.startedAt);

    const [{ last_test_sent_hash: hash }] = await q(`SELECT last_test_sent_hash FROM campaigns WHERE id = $1`, [id]);
    expect((await audits(id)).map((r) => r.details)).toEqual([{ runId: started.runId, version, hash, importId, listId: null, willReceive: 2, keepDuplicates: false, bccMe: true, test: 'current' }]);

    const job = await jobs.getJob(`materialise-${started.runId}`);
    expect(job).toMatchObject({ name: 'materialise', data: { runId: started.runId } });
    // The page shows the campaign as sending (read-only from here, D-098).
    expect(await read(await api('GET', `/api/campaigns/${id}`))).toMatchObject({ status: 'sending' });
  });

  it('an uploaded image passes the send checks once its file is ready, through FILES_PUBLIC_ORIGIN (S-138, SA-67)', async () => {
    const api = await as(a);
    const { id, version } = await ready(api, { tested: false });
    const fileId = crypto.randomUUID();
    await q(`UPDATE email_templates SET body_html = $2 WHERE campaign_id = $1`, [id, `<p>Dear {{name}}</p><img src="http://localhost:8333/attachments/images/${fileId}.png">`]);
    await q(`INSERT INTO files (id, owner_user_id, campaign_id, kind, original_name, content_type, size, s3_key) VALUES ($1, $2, $3, 'image', 'crest.png', 'image/png', 10, $4)`, [
      fileId, a, id, `images/${fileId}.png`,
    ]);
    expect(await read(await send(api, id, version, { sendWithoutTest: true }))).toMatchObject({ code: 'send_blocked', blockers: [{ code: 'file_checking', fileId, name: 'crest.png' }] });
    await q(`UPDATE files SET status = 'ready' WHERE id = $1`, [fileId]);
    expect((await send(api, id, version, { sendWithoutTest: true })).status).toBe(202);
  });

  it("404 for another officer's campaign or one that doesn't exist; 400 without a version (R1)", async () => {
    const { id, version } = await ready(await as(a));
    const other = await as(b);
    for (const res of [await send(other, id, version), await send(other, 999_999, 1)]) expect([res.status, (await read(res)).code]).toEqual([404, 'not_found']);
    expect((await (await as(a))('POST', `/api/campaigns/${id}/send`, {})).status).toBe(400);
    expect(await q(`SELECT 1 FROM campaign_runs`)).toHaveLength(0);
  });

  it('one-shot: a second send is 409 already_sent with the status, before the version check (R1, R5)', async () => {
    const api = await as(a);
    const { id, version } = await ready(api);
    expect((await send(api, id, version)).status).toBe(202);
    for (const v of [version, version + 5]) {
      const again = await send(api, id, v);
      expect([again.status, await read(again)]).toEqual([409, expect.objectContaining({ code: 'already_sent', status: 'sending' })]);
    }
    // And the draft can no longer change underneath the run.
    const save = await api('PUT', `/api/campaigns/${id}/message`, { version, subject: 'Changed' });
    expect((await read(save)).code).toBe('not_editable');
  });

  it('409 version_conflict with the current version when the confirmed draft is stale (R1)', async () => {
    const api = await as(a);
    const { id, version } = await ready(api);
    const res = await send(api, id, version - 1);
    expect([res.status, await read(res)]).toEqual([409, expect.objectContaining({ code: 'version_conflict', currentVersion: version })]);
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [id])).toEqual([{ status: 'draft' }]);
  });

  it('409 send_blocked with the send-only codes: no file, no test, test out of date, nobody to receive, file being checked (R4)', async () => {
    const api = await as(a);
    const blockers = async (id: number, version: number) => {
      const res = await send(api, id, version);
      expect(res.status).toBe(409);
      const body = await read(res);
      expect(body.code).toBe('send_blocked');
      return (body.blockers as { code: string }[]).map((x) => x.code);
    };
    // No file, even though this message has no fields (a test needs none, D-086; a send does).
    const { id: plain } = (await read(await api('POST', '/api/campaigns', { name: 'P', kind: 'standard' }))) as { id: number };
    await api('PUT', `/api/campaigns/${plain}/message`, { version: 1, fromName: 'MOH', subject: 'Hi', bodyHtml: '<p>No fields</p>' });
    expect((await api('POST', `/api/campaigns/${plain}/test-send`, { version: 2, to: ['a@moh.gov.sg'] })).status).toBe(200);
    expect(await blockers(plain, 2)).toEqual(['recipients_needed']);

    const untested = await ready(api, { tested: false });
    expect(await blockers(untested.id, untested.version)).toEqual(['test_needed']);

    const changed = await ready(api);
    await api('PUT', `/api/campaigns/${changed.id}/message`, { version: changed.version, subject: 'Hello again {{name}}' });
    expect(await blockers(changed.id, changed.version + 1)).toEqual(['test_changed']);

    // Everyone who'd receive it was blacklisted after Review.
    const nobody = await ready(api);
    await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ('tan.ah.kow@example.com', 'hard_bounce'), ('lim.mei@example.com', 'complaint')`);
    expect(await blockers(nobody.id, nobody.version)).toEqual(['no_receiving_rows']);
    await q(`DELETE FROM email_blacklist`);

    const checking = await ready(api);
    await file(checking.id, 'processing');
    expect(await blockers(checking.id, checking.version)).toEqual(['recipients_checking']);

    // A message problem comes from the same list as the test send's.
    const empty = await ready(api);
    await api('PUT', `/api/campaigns/${empty.id}/message`, { version: empty.version, subject: ' ' });
    expect(await blockers(empty.id, empty.version + 1)).toEqual(['subject_missing', 'test_changed']);
    expect(await q(`SELECT 1 FROM campaign_runs`)).toHaveLength(0);
  });

  it('409 send_blocked not_allowlisted with the count of eligible recipients outside the allowlist; invalid rows are not counted (D-101 (2))', async () => {
    const api = await as(a);
    const { id, version, importId } = await ready(api);
    await q(
      `INSERT INTO import_rows (import_id, row_no, recipient_normalised, params, problem, reason) VALUES
        ($1, 5, 'ian@gmail.com', '{"name":"I"}', NULL, NULL), ($1, 6, 'x@sub.example.com', '{"name":"X"}', NULL, NULL),
        ($1, 7, 'bad@gmail', '{"name":"B"}', 'invalid', 'invalid_email')`,
      [importId],
    );
    const res = await send(api, id, version);
    expect([res.status, await read(res)]).toEqual([409, expect.objectContaining({ code: 'send_blocked', blockers: [{ code: 'not_allowlisted', count: 2 }] })]);
    expect(await q(`SELECT 1 FROM campaign_runs`)).toHaveLength(0);
  });

  it('sendWithoutTest: no test or an outdated one no longer blocks, and the audit says which; without the flag it still does (D-106)', async () => {
    const api = await as(a);
    const testOf = async (id: number) => (await audits(id)).map((r) => (r.details as { test: string }).test);

    const untested = await ready(api, { tested: false });
    const blocked = await send(api, untested.id, untested.version); // an old tab, no flag
    expect([blocked.status, ((await read(blocked)).blockers as { code: string }[]).map((b) => b.code)]).toEqual([409, ['test_needed']]);
    expect((await send(api, untested.id, untested.version, { sendWithoutTest: true })).status).toBe(202);
    expect(await testOf(untested.id)).toEqual(['none']);

    const outdated = await ready(api);
    await api('PUT', `/api/campaigns/${outdated.id}/message`, { version: outdated.version, subject: 'Hello again {{name}}' });
    expect((await read(await send(api, outdated.id, outdated.version + 1, { sendWithoutTest: false }))).code).toBe('send_blocked');
    expect((await send(api, outdated.id, outdated.version + 1, { sendWithoutTest: true })).status).toBe(202);
    expect(await testOf(outdated.id)).toEqual(['outdated']);

    const current = await ready(api);
    expect((await send(api, current.id, current.version, { sendWithoutTest: true })).status).toBe(202);
    expect(await testOf(current.id)).toEqual(['current']);
  });

  it('sendWithoutTest skips only the test: every other blocker, and the check order, stay (D-106)', async () => {
    const api = await as(a);
    const empty = await ready(api, { tested: false });
    await api('PUT', `/api/campaigns/${empty.id}/message`, { version: empty.version, subject: ' ' });
    const res = await send(api, empty.id, empty.version + 1, { sendWithoutTest: true });
    expect([res.status, ((await read(res)).blockers as { code: string }[]).map((b) => b.code)]).toEqual([409, ['subject_missing']]);
    // Stale version still beats blockers; a sent campaign is still already_sent.
    expect((await read(await send(api, empty.id, empty.version, { sendWithoutTest: true }))).code).toBe('version_conflict');
    const done = await ready(api);
    await send(api, done.id, done.version);
    expect((await read(await send(api, done.id, done.version, { sendWithoutTest: true }))).code).toBe('already_sent');
    expect((await send(api, done.id, done.version, { sendWithoutTest: 'yes' })).status).toBe(400);
  });

  it('a failed newer file leaves the ready one in use (D-087)', async () => {
    const api = await as(a);
    const { id, version, importId } = await ready(api);
    await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, error) VALUES ($1, $2, 'x.csv', 'failed', 'malformed_csv')`, [id, `campaigns/${id}/${crypto.randomUUID()}.csv`]);
    const started = (await (await send(api, id, version)).json()) as SendStarted;
    expect(await q(`SELECT import_id FROM campaign_runs WHERE id = $1`, [started.runId])).toEqual([{ import_id: String(importId) }]);
  });

  it('five concurrent sends: exactly one 202, one run, one audit row; the rest already_sent (R5)', async () => {
    const api = await as(a);
    const { id, version } = await ready(api);
    const results = await Promise.all(Array.from({ length: 5 }, () => send(api, id, version)));
    const statuses = await Promise.all(results.map(async (r) => [r.status, (await read(r)).code ?? 'ok']));
    expect(statuses.filter(([s]) => s === 202)).toHaveLength(1);
    expect(statuses.filter(([s, c]) => s === 409 && c === 'already_sent')).toHaveLength(4);
    expect(await q(`SELECT 1 FROM campaign_runs`)).toHaveLength(1);
    expect(await audits(id)).toHaveLength(1);
  });

  it('a lost materialise job still answers 202: the send is committed, the reconciler re-adds it (P-2 step 7, R6)', async () => {
    const api = await as(a);
    const { id, version } = await ready(api);
    jobsDown = true;
    const res = await send(api, id, version);
    expect(res.status).toBe(202);
    const { runId } = (await res.json()) as SendStarted;
    expect(await q(`SELECT status FROM campaign_runs WHERE id = $1`, [runId])).toEqual([{ status: 'materialising' }]);
    expect(await jobs.getJob(`materialise-${runId}`)).toBeUndefined();
  });

  it('an unsubscribe after the send started and before materialise skips that recipient; one lifted in that gap still gets it (D-153 (c))', async () => {
    const api = await as(a);
    const { id, version } = await ready(api);
    const { runId } = (await (await send(api, id, version)).json()) as SendStarted;
    // Through the citizen's own writers, as the unsubscribe page calls them (officer scope, wave 1).
    const token = (recipient: string) => ({ scopeType: 'officer' as const, scopeId: Number(a), campaignId: id, deliveryId: 1, recipient });
    expect(await suppression.unsubscribe(db.db, token('tan.ah.kow@example.com'), 'link', null)).toBe('unsubscribed');
    await suppression.unsubscribe(db.db, token('lim.mei@example.com'), 'one_click', null);
    await suppression.resubscribe(db.db, token('lim.mei@example.com'), null);

    const chunks: unknown[] = [];
    const sendQueue = { addBulk: async (j: unknown[]) => void chunks.push(...j) } as unknown as SendQueue;
    await delivery.materialise({ db: db.db, send: sendQueue, chunkSize: 50 }, runId);
    expect(await q(`SELECT recipient, status, chunk_no FROM deliveries WHERE first_run_id = $1 ORDER BY import_row_no`, [runId])).toEqual([
      { recipient: 'tan.ah.kow@example.com', status: 'skipped_unsubscribed', chunk_no: -1 },
      { recipient: 'lim.mei@example.com', status: 'queued', chunk_no: 0 },
    ]);
    expect(chunks).toHaveLength(1);
    // Review counted both at the start; the status page counts the skip.
    expect((await audits(id))[0].details).toMatchObject({ willReceive: 2 });
    const run = (await read(await api('GET', `/api/campaigns/${id}/run`))) as unknown as CampaignRunStatus;
    expect(run).toMatchObject({ status: 'running', recipientCount: 2, notFinished: 1, counts: { skippedUnsubscribed: 1 } });
  });

  it('an import flip holding the campaign lock is waited for; the send then uses the new file (R2)', async () => {
    const api = await as(a);
    const { id, version, importId: oldImport } = await ready(api);
    const newImport = await file(id, 'processing');
    // Stand in for the flip: hold its lock, make the new file ready, commit while the send waits.
    const flip = await pgc.client('server_user');
    try {
      await flip.query('BEGIN');
      await flip.query('SELECT pg_advisory_xact_lock(4002, $1)', [id]);
      const pending = send(api, id, version);
      await new Promise((r) => setTimeout(r, 300));
      await flip.query(`UPDATE imports SET status = 'superseded' WHERE id = $1`, [oldImport]);
      await flip.query(`UPDATE imports SET status = 'ready' WHERE id = $1`, [newImport]);
      await flip.query('COMMIT');
      const { runId } = (await (await pending).json()) as SendStarted;
      expect(await q(`SELECT import_id FROM campaign_runs WHERE id = $1`, [runId])).toEqual([{ import_id: String(newImport) }]);
    } finally {
      await flip.end();
    }
  });
});

// S-033 (D-134 (1)): send checks the stored body, including one saved before the check (stored here
// with SQL); sendWithoutTest keeps the test blocker out of the way.
describe('S-033 allowed image hosts on send', () => {
  it('S-033: sends a body with an image from every allowed host', async () => {
    const api = await as(a);
    const { id, version } = await ready(api, { tested: false });
    const images = IMAGE_HOSTS.map((h) => `<img src="https://${h}/a.png">`).join('');
    await q(`UPDATE email_templates SET body_html = $2 WHERE campaign_id = $1`, [id, `<p>Dear {{name}}</p>${images}`]);
    expect((await send(api, id, version, { sendWithoutTest: true })).status).toBe(202);
  });

  it('S-033: a stored body with a foreign image is blocked: no run, still a draft, no audit', async () => {
    const api = await as(a);
    const { id, version } = await ready(api, { tested: false });
    await q(`UPDATE email_templates SET body_html = $2 WHERE campaign_id = $1`, [id, '<p>Dear {{name}}</p><img src="https://evil.com/x.png">']);
    const res = await send(api, id, version, { sendWithoutTest: true });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ code: 'send_blocked', message: expect.any(String), blockers: [{ code: 'image_host_not_allowed', host: 'evil.com' }] });
    expect(await q(`SELECT count(*)::int AS n FROM campaign_runs WHERE campaign_id = $1`, [id])).toEqual([{ n: 0 }]);
    expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [id])).toEqual([{ status: 'draft' }]);
    expect(await audits(id)).toEqual([]);
  });
});

// Schedule, reschedule, cancel and the polled start (S-054; SA-60 §3-§5 as ruled in D-155 (2); L11-L18b).
describe('schedule (S-054)', () => {
  const HOUR = 3_600_000;
  /** SGT wall time with its offset, as the page sends it. */
  const sgt = (ms: number) => `${new Date(ms + 8 * HOUR).toISOString().slice(0, 19)}+08:00`;
  const schedule = (api: Api, id: number, version: number, scheduledAt: string, extra: object = {}) =>
    api('POST', `/api/campaigns/${id}/schedule`, { version, scheduledAt, ...extra });
  const row = async (id: number) => (await q(`SELECT status, scheduled_at, version FROM campaigns WHERE id = $1`, [id]))[0];
  const runs = async (id: number) => (await q(`SELECT id, status FROM campaign_runs WHERE campaign_id = $1`, [id])) as { id: string; status: string }[];
  const auditOf = (id: number, action: string) => q(`SELECT actor_user_id, details FROM audit_log WHERE action = $2 AND resource_id = $1 ORDER BY id`, [String(id), action]);
  const due = (id: number) => q(`UPDATE campaigns SET scheduled_at = now() - interval '1 second' WHERE id = $1`, [id]);
  const tick = (paused = false) => campaigns.startDue({ db: db.db, jobs, paused });

  it('schedule: every Send-now check first, then the time on the database clock; scheduled with no run (L14, L16)', async () => {
    const api = await as(a);
    const { id, version } = await ready(api, { tested: false });
    const later = sgt(Date.now() + 2 * HOUR);
    // The Send-now checks, in their order, before the time.
    expect(await read(await schedule(api, id, version, later))).toMatchObject({ code: 'send_blocked', blockers: [{ code: 'test_needed' }] });
    expect(await read(await schedule(api, id, version + 1, sgt(Date.now() - HOUR), { sendWithoutTest: true }))).toMatchObject({ code: 'version_conflict' });
    // The time: an offset is required; not in the past; at most a year ahead, which the page words from `latest`.
    expect((await schedule(api, id, version, later.slice(0, 19), { sendWithoutTest: true })).status).toBe(400);
    expect(await read(await schedule(api, id, version, sgt(Date.now() - 60_000), { sendWithoutTest: true }))).toMatchObject({ code: 'schedule_in_past' });
    const far = await read(await schedule(api, id, version, sgt(Date.now() + 367 * 24 * HOUR), { sendWithoutTest: true }));
    expect(far).toMatchObject({ code: 'schedule_too_far', latest: expect.any(String) });
    expect(Date.parse(far.latest as string) - Date.now()).toBeGreaterThan(364 * 24 * HOUR);
    expect(await row(id)).toMatchObject({ status: 'draft', scheduled_at: null });

    const res = await schedule(api, id, version, later, { sendWithoutTest: true });
    expect(res.status).toBe(200);
    const scheduledAt = new Date(Date.parse(later)).toISOString();
    expect(await res.json()).toEqual({ status: 'scheduled', scheduledAt });
    expect(await row(id)).toMatchObject({ status: 'scheduled', version });
    expect(await runs(id)).toEqual([]);
    expect((await api('GET', `/api/campaigns/${id}/run`)).status).toBe(404);
    expect(await read(await api('GET', `/api/campaigns/${id}`))).toMatchObject({ status: 'scheduled', scheduledAt });
    expect((await auditOf(id, 'campaign.scheduled')).map((r) => r.details)).toEqual([
      { scheduledAt, version, hash: expect.any(String), importId: expect.any(Number), listId: null, willReceive: 2, keepDuplicates: false, bccMe: false, test: 'none' },
    ]);
    // Only a draft can be sent or scheduled; there is no one-click Send now on a scheduled campaign (D-155 (2) Q-S4).
    expect(await read(await send(api, id, version, { sendWithoutTest: true }))).toMatchObject({ code: 'already_sent', status: 'scheduled' });
    expect(await read(await schedule(api, id, version, later, { sendWithoutTest: true }))).toMatchObject({ code: 'already_sent', status: 'scheduled' });
  });

  it('the database refuses a scheduled campaign with no time; a started one keeps it (0013 campaigns_scheduled_check)', async () => {
    const api = await as(a);
    const { id } = await ready(api);
    await expect(q(`UPDATE campaigns SET status = 'scheduled' WHERE id = $1`, [id])).rejects.toThrow(/campaigns_scheduled_check/);
    await q(`UPDATE campaigns SET status = 'sending', scheduled_at = now() WHERE id = $1`, [id]);
  });

  it('reschedule and cancel: only while scheduled; cancel is a draft again with its version, and can be sent (L13)', async () => {
    const api = await as(a);
    const { id, version } = await ready(api);
    const first = sgt(Date.now() + HOUR);
    const second = sgt(Date.now() + 3 * HOUR);
    expect((await api('PUT', `/api/campaigns/${id}/schedule`, { scheduledAt: second })).status).toBe(409); // a draft
    expect((await schedule(api, id, version, first)).status).toBe(200);
    expect(await read(await api('PUT', `/api/campaigns/${id}/schedule`, { scheduledAt: sgt(Date.now() - HOUR) }))).toMatchObject({ code: 'schedule_in_past' });
    expect(await read(await api('PUT', `/api/campaigns/${id}/schedule`, { scheduledAt: second }))).toEqual({ status: 'scheduled', scheduledAt: new Date(Date.parse(second)).toISOString() });
    expect((await auditOf(id, 'campaign.rescheduled')).map((r) => r.details)).toEqual([
      { from: new Date(Date.parse(first)).toISOString(), to: new Date(Date.parse(second)).toISOString() },
    ]);

    expect(await read(await api('DELETE', `/api/campaigns/${id}/schedule`))).toEqual({ status: 'draft', version });
    expect(await row(id)).toMatchObject({ status: 'draft', scheduled_at: null, version });
    expect((await auditOf(id, 'campaign.schedule_cancelled')).map((r) => r.details)).toEqual([{ scheduledAt: new Date(Date.parse(second)).toISOString() }]);
    expect(await read(await api('DELETE', `/api/campaigns/${id}/schedule`))).toMatchObject({ code: 'not_scheduled', status: 'draft' });
    expect((await send(api, id, version)).status).toBe(202);
    expect(await read(await api('DELETE', `/api/campaigns/${id}/schedule`))).toMatchObject({ code: 'already_started', status: 'sending' });
    expect(await read(await api('PUT', `/api/campaigns/${id}/schedule`, { scheduledAt: second }))).toMatchObject({ code: 'already_started' });
    // Another officer's campaign is a 404, as for Send.
    expect((await (await as(b))('DELETE', `/api/campaigns/${id}/schedule`)).status).toBe(404);
  });

  it('the poller starts a due campaign once: the run, sending, materialise added; scheduled_at kept; system audit (L11, L16)', async () => {
    const api = await as(a);
    const { id, version, importId } = await ready(api);
    const { id: notYet, version: v2 } = await ready(api);
    await schedule(api, id, version, sgt(Date.now() + HOUR));
    await schedule(api, notYet, v2, sgt(Date.now() + HOUR));
    await due(id);
    const [{ scheduled_at: at }] = await q(`SELECT scheduled_at FROM campaigns WHERE id = $1`, [id]);

    const result = await tick();
    expect(result).toMatchObject({ started: [{ campaignId: id, runId: expect.any(Number), lagMs: expect.any(Number) }], skipped: 0, failed: [], overdue: 0 });
    const { runId } = result.started[0]!;
    expect(result.started[0]!.lagMs).toBeGreaterThanOrEqual(1000);
    expect(await runs(id)).toEqual([{ id: String(runId), status: 'materialising' }]);
    expect(await row(id)).toMatchObject({ status: 'sending', scheduled_at: at });
    expect(await jobs.getJob(`materialise-${runId}`)).toMatchObject({ data: { runId } });
    expect(await auditOf(id, 'campaign.send_started')).toEqual([{ actor_user_id: null, details: { runId, importId, listId: null, scheduled: true } }]);
    // The run's created_at is the start, not the schedule (L16); the page reads it as Starting.
    expect(await read(await api('GET', `/api/campaigns/${id}/run`))).toMatchObject({ runId, status: 'materialising' });
    expect(await row(notYet)).toMatchObject({ status: 'scheduled' });
    expect((await tick()).started).toEqual([]);
  });

  it('overlapping ticks start a campaign once (L18a)', async () => {
    const api = await as(a);
    const { id, version } = await ready(api);
    await schedule(api, id, version, sgt(Date.now() + HOUR));
    await due(id);
    const results = await Promise.all([tick(), tick(), tick()]);
    expect(results.flatMap((r) => r.started)).toHaveLength(1);
    expect(results.flatMap((r) => r.failed)).toEqual([]);
    expect(await runs(id)).toHaveLength(1);
  });

  it('a lost materialise add still starts the campaign and is reported for the log (SA-63 note 1)', async () => {
    const api = await as(a);
    const { id, version } = await ready(api);
    await schedule(api, id, version, sgt(Date.now() + HOUR));
    await due(id);
    const down = { add: async () => Promise.reject(new Error('Redis down')) } as unknown as JobsQueue;
    const result = await campaigns.startDue({ db: db.db, jobs: down, paused: false });
    expect(result).toMatchObject({ started: [{ campaignId: id }], enqueueLost: [result.started[0]!.runId] });
    expect(await row(id)).toMatchObject({ status: 'sending' });
  });

  it('SEND_STARTS_PAUSED starts nothing; a campaign 2 minutes overdue is counted every tick (L18b, scheduled_overdue)', async () => {
    const api = await as(a);
    const { id, version } = await ready(api);
    await schedule(api, id, version, sgt(Date.now() + HOUR));
    await q(`UPDATE campaigns SET scheduled_at = now() - interval '3 minutes' WHERE id = $1`, [id]);
    expect(await tick(true)).toEqual({ started: [], skipped: 0, failed: [], enqueueLost: [], overdue: 1 });
    expect(await runs(id)).toEqual([]);
    expect(await tick()).toMatchObject({ started: [{ campaignId: id }], overdue: 0 });
  });

  it.each(['cancel', 'reschedule'] as const)('%s racing the start ends in exactly one state, no deadlock (L12)', async (action) => {
    const api = await as(a);
    const { id, version } = await ready(api);
    await schedule(api, id, version, sgt(Date.now() + HOUR));
    await due(id);
    // Both wait on the flip lock held here, then race for it on release.
    const flip = await pgc.client('server_user');
    let officer!: Response;
    try {
      await flip.query('BEGIN');
      await flip.query('SELECT pg_advisory_xact_lock(4002, $1)', [id]);
      const pending = Promise.all([
        action === 'cancel' ? api('DELETE', `/api/campaigns/${id}/schedule`) : api('PUT', `/api/campaigns/${id}/schedule`, { scheduledAt: sgt(Date.now() + 2 * HOUR) }),
        tick(),
      ]);
      await new Promise((r) => setTimeout(r, 300));
      await flip.query('COMMIT');
      const [res, result] = await pending;
      officer = res;
      expect(result.failed).toEqual([]);
    } finally {
      await flip.end();
    }
    const after = await row(id);
    if (officer.status === 200) {
      expect(await runs(id)).toEqual([]);
      expect(after.status).toBe(action === 'cancel' ? 'draft' : 'scheduled');
    } else {
      expect(await read(officer)).toMatchObject({ code: 'already_started' });
      expect(await runs(id)).toHaveLength(1);
      expect(after.status).toBe('sending');
    }
  });

  it('a start held by a lock past 5 s is skipped and taken next tick (L18a)', { timeout: 20_000 }, async () => {
    const api = await as(a);
    const { id, version } = await ready(api);
    await schedule(api, id, version, sgt(Date.now() + HOUR));
    await due(id);
    const holder = await pgc.client('server_user');
    try {
      await holder.query('BEGIN');
      await holder.query('SELECT pg_advisory_xact_lock(4002, $1)', [id]);
      expect(await tick()).toMatchObject({ started: [], skipped: 1, failed: [] });
      await holder.query('COMMIT');
    } finally {
      await holder.end();
    }
    expect((await tick()).started).toHaveLength(1);
  });

  it('an unsubscribe after scheduling and before the start skips that recipient (L15, D-153 (c))', async () => {
    const api = await as(a);
    const { id, version } = await ready(api);
    await schedule(api, id, version, sgt(Date.now() + HOUR));
    await suppression.unsubscribe(db.db, { scopeType: 'officer', scopeId: Number(a), campaignId: id, deliveryId: 1, recipient: 'lim.mei@example.com' }, 'link', null);
    await due(id);
    const { runId } = (await tick()).started[0]!;
    const sendQueue = { addBulk: async () => undefined } as unknown as SendQueue;
    await delivery.materialise({ db: db.db, send: sendQueue, chunkSize: 50 }, runId);
    expect(await q(`SELECT recipient, status FROM deliveries WHERE first_run_id = $1 ORDER BY import_row_no`, [runId])).toEqual([
      { recipient: 'tan.ah.kow@example.com', status: 'queued' },
      { recipient: 'lim.mei@example.com', status: 'skipped_unsubscribed' },
    ]);
  });
});
