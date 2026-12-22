import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { IMAGE_HOSTS, type CampaignDraft, type EmailPreview, type TestSendResult } from '@postwoman/contracts';
import { AppError, buildEmail, createDb, createFakeSes, createRedis, createSesMailer, createWriterDb, identity, loadConfig, runMigrations, type Mail } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { SESSION_COOKIE } from './auth.js';

// S-050 test send against real Postgres and Redis, as server_user (SA-23 D10-D15). Mail goes to an
// in-memory mailer that can be told to refuse an address.
let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let db: ReturnType<typeof createDb>;
let redis: ReturnType<typeof createRedis>;
let server: Server;
let base: string;
let a: number;
let b: number;
const mail: Mail[] = [];
const refuse = new Set<string>();
const busy = new Set<string>();
/** Runs inside the fake SES call, on another connection: what lands while a test is being sent. */
let duringSend: (() => Promise<unknown>) | null = null;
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
  // Every address these tests send to is on the allowlist, so the check runs throughout (D-101 (3)).
  const config = loadConfig({ DATABASE_URL: pgc.url('server_user'), APP_ORIGIN: 'https://pw.example.gov.sg', RECIPIENT_ALLOWLIST: '*@moh.gov.sg, *@x.sg' });
  const mailer = {
    send: async (m: Mail) => {
      if (refuse.has(m.to)) throw new Error('MessageRejected');
      if (busy.has(m.to)) throw new AppError(503, 'ses_busy', 'busy', undefined, { retryAfterSeconds: 1 });
      await duringSend?.();
      mail.push(m);
    },
  };
  server = createApp({ logger: pino({ level: 'silent' }), auth: { db: db.db, dbRead: db.dbRead, redis, config, mailer } }).listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server?.close();
  redis?.disconnect();
  await db?.end();
  await stopRedis?.();
  await pgc?.container.stop();
});

beforeEach(async () => {
  mail.length = 0;
  duringSend = null;
  refuse.clear();
  busy.clear();
  await redis.flushall();
  await q(`DELETE FROM import_rows`);
  await q(`DELETE FROM imports`);
  await q(`DELETE FROM email_templates`);
  await q(`DELETE FROM campaigns`);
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

/** A JSON response body, loosely typed for assertions. */
interface Body { id: number; version: number; code: string; row: unknown; fields: unknown; retryAt: number }
const read = async (res: Response) => (await res.json()) as Body;

const BODY = '<p>Dear {{name}}, your code is ready.</p>';
/** A draft with a message; returns its id and version. */
async function draft(api: Awaited<ReturnType<typeof as>>, message: Record<string, string | null> = {}) {
  const { id } = await read(await api('POST', '/api/campaigns', { name: 'Flu', kind: 'standard' }));
  const saved = await read(
    await api('PUT', `/api/campaigns/${id}/message`, { version: 1, fromName: 'Ministry of Health', subject: 'Hello {{name}}', bodyHtml: BODY, ...message }),
  );
  return { id, version: saved.version };
}

/** A checked file: row 2 invalid, rows 3 and 4 get the email. */
async function readyFile(campaignId: number, columns = ['recipient', 'name'], status = 'ready') {
  const [{ id }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns, row_count) VALUES ($1, $2, 'flu.csv', $3, $4, 3) RETURNING id`, [
    campaignId,
    `campaigns/${campaignId}/${crypto.randomUUID()}.csv`,
    status,
    columns,
  ]);
  if (status === 'ready') {
    await q(
      `INSERT INTO import_rows (import_id, row_no, recipient_normalised, params, problem, reason) VALUES
        ($1, 2, 'bad', '{"name":"Bad"}', 'invalid', 'invalid_email'),
        ($1, 3, 'tan.ah.kow@example.com', '{"name":"Tan Ah Kow"}', NULL, NULL),
        ($1, 4, 'lim.mei@example.com', '{"name":"Lim Mei"}', NULL, NULL)`,
      [id],
    );
  }
  return Number(id);
}

const testSend = (api: Awaited<ReturnType<typeof as>>, id: number, body: unknown) => api('POST', `/api/campaigns/${id}/test-send`, body);
// audit_log is append-only for server_user, so rows from earlier tests stay: read one campaign's.
const audits = (id: number) => q(`SELECT details FROM audit_log WHERE action = 'campaign.test_sent' AND resource_id = $1 ORDER BY id`, [String(id)]);

describe('POST /api/campaigns/:id/test-send (S-050)', () => {
  it('fills the fields from the first row that gets the email, one message per address, then hash + audit (D11, D12, P-8)', async () => {
    const api = await as(a);
    const { id, version } = await draft(api);
    const importId = await readyFile(id);
    const res = await testSend(api, id, { version, to: ['a@moh.gov.sg', ' Lim.WL@moh.gov.sg ', 'a@MOH.gov.sg'] });
    expect(res.status).toBe(200);
    const result = (await res.json()) as TestSendResult;
    expect(result).toMatchObject({ sent: ['a@moh.gov.sg', 'lim.wl@moh.gov.sg'], failed: [], row: { rowNo: 3, recipient: 'tan.ah.kow@example.com' } });
    expect(mail.map((m) => m.to)).toEqual(['a@moh.gov.sg', 'lim.wl@moh.gov.sg']);
    expect(mail[0]).toMatchObject({ subject: 'Hello Tan Ah Kow', fromName: 'Ministry of Health', replyTo: 'a@moh.gov.sg', tags: { kind: 'test', campaign: String(id) } });
    expect(mail[0]!.html).toContain('Dear Tan Ah Kow, your code is ready.');
    expect(mail[0]!.html).toContain('href="https://pw.example.gov.sg/unsubscribe/test"');
    expect(mail[0]!.text).toContain('Unsubscribe: https://pw.example.gov.sg/unsubscribe/test');
    // K3 (SA-58 G1): a test email has the footer link to the test page but no List-Unsubscribe headers.
    for (const m of mail) expect(buildEmail('donotreply@postman.gov.sg', m).Content!.Simple!.Headers).toBeUndefined();
    expect(JSON.stringify(mail)).not.toMatch(/postwoman/i); // D-092: citizens see "Postman" (SA-29 S6)

    const [{ last_test_sent_hash: hash }] = await q(`SELECT last_test_sent_hash FROM campaigns WHERE id = $1`, [id]);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    const [{ details }] = await audits(id);
    // D15: exactly the P-8 keys; nothing of the message.
    expect(details).toEqual({ hash, version, to: ['a@moh.gov.sg', 'lim.wl@moh.gov.sg'], failed: [], rowNo: 3, importId });
    expect(JSON.stringify(details)).not.toMatch(/Dear|Hello|Tan Ah Kow|Ministry|subject|body|params/);
  });

  it('the draft carries the last test for Review: none, current, then changed after an edit (D14, P-15)', async () => {
    const api = await as(a);
    const { id, version } = await draft(api);
    await readyFile(id);
    const lastTest = async () => ((await (await api('GET', `/api/campaigns/${id}`)).json()) as CampaignDraft).lastTest;
    expect(await lastTest()).toEqual({ status: 'none', sentAt: null, to: [], rowNo: null });
    const { sentAt } = (await (await testSend(api, id, { version, to: ['a@moh.gov.sg', 'lim.wl@moh.gov.sg'] })).json()) as TestSendResult;
    expect(await lastTest()).toEqual({ status: 'current', sentAt, to: ['a@moh.gov.sg', 'lim.wl@moh.gov.sg'], rowNo: 3 });
    // The save itself says the test is now out of date, so the page needn't reload (FE-42).
    const edited = await api('PUT', `/api/campaigns/${id}/message`, { version, subject: 'Hello again {{name}}' });
    expect(((await edited.json()) as { testStatus: string }).testStatus).toBe('changed');
    expect((await lastTest()).status).toBe('changed');
    // Filling in the default reply-to (the officer) after changing the subject back is no change.
    const restored = await api('PUT', `/api/campaigns/${id}/message`, { version: version + 1, subject: 'Hello {{name}}', replyTo: 'a@moh.gov.sg' });
    expect(((await restored.json()) as { testStatus: string }).testStatus).toBe('current');
    expect((await lastTest()).status).toBe('current');
  });

  it('outside production, an address off the allowlist is a 400 against its field, and nothing is sent (D-101 (3), D-102 (10))', async () => {
    const api = await as(a);
    const { id, version } = await draft(api);
    await readyFile(id);
    const res = await testSend(api, id, { version, to: ['a@moh.gov.sg', 'A@MOH.gov.sg', 'ian@gmail.com', 'x@moh.gov.sg.evil.com'] });
    expect(res.status).toBe(400);
    const message = "Not on this test environment's allowlist. Use an address that is.";
    // Indexes are into the de-duplicated list the client sends (a@moh.gov.sg once).
    expect(await res.json()).toEqual({
      code: 'not_allowlisted',
      message,
      fields: [
        { path: 'body.to.1', message },
        { path: 'body.to.2', message },
      ],
    });
    expect(mail).toHaveLength(0);
  });

  it('a chosen row fills the fields; a row that gets no email is 404 (P-13)', async () => {
    const api = await as(a);
    const { id, version } = await draft(api);
    await readyFile(id);
    expect((await read(await testSend(api, id, { version, to: ['a@moh.gov.sg'], rowNo: 4 }))).row).toEqual({ rowNo: 4, recipient: 'lim.mei@example.com' });
    expect(mail[0]!.subject).toBe('Hello Lim Mei');
    const invalid = await testSend(api, id, { version, to: ['a@moh.gov.sg'], rowNo: 2 });
    expect([invalid.status, (await read(invalid)).code]).toEqual([404, 'row_not_found']);
  });

  it('a blacklisted or unsubscribed row is 404, and the default row skips them (S-063, ADR-0003)', async () => {
    const api = await as(a);
    const { id, version } = await draft(api);
    await readyFile(id);
    await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ('tan.ah.kow@example.com', 'hard_bounce')`);
    await q(`INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, via) VALUES ('officer', $1, 'lim.mei@example.com', 'link')`, [a]);
    try {
      for (const rowNo of [3, 4]) expect((await testSend(api, id, { version, to: ['a@moh.gov.sg'], rowNo })).status).toBe(404);
      await q(`DELETE FROM suppressions`);
      expect((await read(await testSend(api, id, { version, to: ['a@moh.gov.sg'] }))).row).toEqual({ rowNo: 4, recipient: 'lim.mei@example.com' });
    } finally {
      await q(`DELETE FROM email_blacklist`);
      await q(`DELETE FROM suppressions`);
    }
  });

  it('a blacklisted test address is refused per address before SES, owner only; nothing is sent (S-063, D-147 (3))', async () => {
    const api = await as(a);
    const { id, version } = await draft(api);
    await readyFile(id);
    await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ('lim.wl@moh.gov.sg', 'complaint')`);
    try {
      const res = await testSend(api, id, { version, to: ['a@moh.gov.sg', 'Lim.WL@moh.gov.sg'] });
      expect(res.status).toBe(400);
      const body = (await res.json()) as { code: string; fields: unknown };
      const message = "Postman can't email this address. It bounced or was marked as spam before.";
      expect(body).toMatchObject({ code: 'blacklisted', fields: [{ path: 'body.to.1', message }] });
      expect(mail).toEqual([]);
      // Another officer learns nothing about the blacklist: 404 first.
      expect((await testSend(await as(b), id, { version, to: ['lim.wl@moh.gov.sg'] })).status).toBe(404);
    } finally {
      await q(`DELETE FROM email_blacklist`);
    }
  });

  it('no file: sends if the message has no fields (no row), else "Add recipients first" (D-086)', async () => {
    const api = await as(a);
    const plain = await draft(api, { subject: 'Hello', bodyHtml: '<p>No fields here.</p>' });
    const ok = (await (await testSend(api, plain.id, { version: plain.version, to: ['a@moh.gov.sg'] })).json()) as TestSendResult;
    expect(ok).toMatchObject({ sent: ['a@moh.gov.sg'], row: null });
    expect((await audits(plain.id))[0].details).toMatchObject({ rowNo: null, importId: null });

    const withFields = await draft(api);
    const res = await testSend(api, withFields.id, { version: withFields.version, to: ['a@moh.gov.sg'] });
    expect(res.status).toBe(409);
    expect(await read(res)).toMatchObject({ code: 'test_blocked', blockers: [{ code: 'recipients_needed' }] });
  });

  it('blocks on the Review problems: message, missing field, newer file still being checked (D11, P-14)', async () => {
    const api = await as(a);
    const empty = await draft(api, { fromName: '', subject: '  ', bodyHtml: '<p> </p>', replyTo: 'nope' });
    expect(await (await testSend(api, empty.id, { version: empty.version, to: ['a@moh.gov.sg'] })).json()).toMatchObject({
      blockers: [{ code: 'sender_name_missing' }, { code: 'subject_missing' }, { code: 'body_missing' }, { code: 'reply_to_invalid' }],
    });
    const missing = await draft(api);
    await readyFile(missing.id, ['recipient']);
    expect(await (await testSend(api, missing.id, { version: missing.version, to: ['a@moh.gov.sg'] })).json()).toMatchObject({
      blockers: [{ code: 'field_missing', field: 'name' }],
    });
    const checking = await draft(api);
    await readyFile(checking.id);
    await readyFile(checking.id, ['recipient', 'name'], 'processing');
    expect(await (await testSend(api, checking.id, { version: checking.version, to: ['a@moh.gov.sg'] })).json()).toMatchObject({
      blockers: [{ code: 'recipients_checking' }],
    });
    expect(mail).toHaveLength(0);
  });

  it('20 per officer per rolling hour, all or nothing, with when to retry (D13, P-9)', async () => {
    const api = await as(a);
    const { id, version } = await draft(api);
    await readyFile(id);
    const five = ['1@x.sg', '2@x.sg', '3@x.sg', '4@x.sg', '5@x.sg'];
    for (const to of [five, five, five, ['1@x.sg']]) expect((await testSend(api, id, { version, to })).status).toBe(200);
    expect(mail).toHaveLength(16);
    const over = await testSend(api, id, { version, to: five });
    expect(over.status).toBe(429);
    expect(Number(over.headers.get('retry-after'))).toBeGreaterThan(3500);
    const body = await read(over);
    expect(body).toMatchObject({ code: 'rate_limited', used: 16, limit: 20 });
    expect(body.retryAt).toBeGreaterThan(Date.now() + 3_500_000);
    expect(mail).toHaveLength(16); // nothing sent
    expect((await testSend(api, id, { version, to: five.slice(0, 4) })).status).toBe(200); // exactly fits
    expect((await testSend(api, id, { version, to: ['1@x.sg'] })).status).toBe(429);
    // The key holds no addresses and always has a TTL (IE-21).
    const members = await redis.zrange(`rl:test:user:${a}`, 0, -1);
    expect(members).toHaveLength(20);
    expect(members.join()).not.toContain('@');
    expect(await redis.pttl(`rl:test:user:${a}`)).toBeGreaterThan(0);
    // Another officer has their own allowance.
    const other = await as(b);
    const theirs = await draft(other);
    await readyFile(theirs.id);
    expect((await testSend(other, theirs.id, { version: theirs.version, to: five })).status).toBe(200);
  });

  it('a refused address is reported; all refused is 503 with no hash and no audit row (P-8)', async () => {
    const api = await as(a);
    const { id, version } = await draft(api);
    await readyFile(id);
    refuse.add('bounce@x.sg');
    expect(await (await testSend(api, id, { version, to: ['a@moh.gov.sg', 'bounce@x.sg'] })).json()).toMatchObject({
      sent: ['a@moh.gov.sg'],
      failed: [{ to: 'bounce@x.sg', code: 'send_failed' }],
    });
    expect((await audits(id))[0].details.failed).toEqual([{ to: 'bounce@x.sg', code: 'send_failed' }]);

    const other = await draft(api);
    await readyFile(other.id);
    const res = await testSend(api, other.id, { version: other.version, to: ['bounce@x.sg'] });
    expect([res.status, (await read(res)).code]).toEqual([503, 'test_send_failed']);
    expect((await q(`SELECT last_test_sent_hash FROM campaigns WHERE id = $1`, [other.id]))[0].last_test_sent_hash).toBeNull();
    expect(await audits(other.id)).toHaveLength(0);
  });

  it('preview text: saved on one line, blank is none, capped at 200 as typed; its fields fill per row and must be in the file (P-16, D-091)', async () => {
    const api = await as(a);
    const { id, version } = await draft(api);
    type Saved = { version: number; message: { previewText: string | null } };
    const save = (v: number, previewText: string | null) => api('PUT', `/api/campaigns/${id}/message`, { version: v, previewText });
    const saveOk = async (v: number, previewText: string | null) => (await (await save(v, previewText)).json()) as Saved;
    const saved = await saveOk(version, '  Your jab,\r\n  {{name}}\u0000  ');
    expect(saved.message.previewText).toBe('Your jab, {{name}}');
    expect((await saveOk(saved.version, '   ')).message.previewText).toBeNull();
    expect((await save(saved.version + 1, 'x'.repeat(201))).status).toBe(400);
    const withField = await saveOk(saved.version + 1, 'Ready at {{clinic}}, {{name}}');
    expect(withField.message.previewText).toBe('Ready at {{clinic}}, {{name}}');
    // Its fields are the message's fields (D-091): subject and body use name; clinic only here.
    expect((await q(`SELECT params FROM email_templates WHERE campaign_id = $1`, [id]))[0].params.sort()).toEqual(['clinic', 'name']);

    await readyFile(id); // columns recipient and name: no clinic
    const blocked = await testSend(api, id, { version: withField.version, to: ['a@moh.gov.sg'] });
    expect(await blocked.json()).toMatchObject({ code: 'test_blocked', blockers: [{ code: 'field_missing', field: 'clinic' }] });

    const fixed = await saveOk(withField.version, 'Ready for you, {{name}}');
    expect((await testSend(api, id, { version: fixed.version, to: ['a@moh.gov.sg'] })).status).toBe(200);
    expect(mail[0]!.html).toContain('overflow: hidden;">Ready for you, Tan Ah Kow</div>');
  });

  it('preview: the stored draft with the real theme for a row, no-store, owner only (P-17, S4)', async () => {
    const api = await as(a);
    const { id, version } = await draft(api, { previewText: 'For {{name}}' });
    const preview = (path = '') => api('GET', `/api/campaigns/${id}/preview${path}`);
    // No file: each field shows as a {{name}} chip.
    const none = await preview();
    expect(none.headers.get('cache-control')).toBe('no-store');
    const chips = (await none.json()) as EmailPreview;
    expect(chips).toMatchObject({ subject: 'Hello {{name}}', preheader: 'For {{name}}', row: null });
    expect(chips.html).toMatch(/Dear <span style="background-color:#e8edf7;[^"]*">\{\{name\}\}<\/span>, your code is ready\./);
    await readyFile(id);
    const first = (await (await preview()).json()) as EmailPreview;
    expect(first.subject).toBe('Hello Tan Ah Kow');
    expect(first.preheader).toBe('For Tan Ah Kow');
    expect(first.row).toEqual({ rowNo: 3, recipient: 'tan.ah.kow@example.com' });
    expect(first.html).toContain('Dear Tan Ah Kow, your code is ready.');
    expect(first.html).toContain('overflow: hidden;">For Tan Ah Kow</div>');
    expect(((await (await preview('?rowNo=4')).json()) as EmailPreview).subject).toBe('Hello Lim Mei');
    expect((await preview('?rowNo=2')).status).toBe(404);
    expect((await api('GET', `/api/campaigns/${id}/preview?rowNo=x`)).status).toBe(400);
    expect((await (await as(b))('GET', `/api/campaigns/${id}/preview`)).status).toBe(404);
    // A field that can't be parsed: 409, Review says why.
    expect((await api('PUT', `/api/campaigns/${id}/message`, { version, subject: 'Hi {{ name' })).status).toBe(200);
    expect((await preview()).status).toBe(409);
    expect(mail).toHaveLength(0); // previewing sends nothing
  });

  it('preview.html: the email as its own document with its own CSP, for the sandboxed iframe (S4)', async () => {
    const api = await as(a);
    const { id } = await draft(api, { bodyHtml: '<p>Dear {{name}}</p><p><img src="https://file.go.gov.sg/crest.png" alt="Crest"></p>' });
    await readyFile(id);
    const res = await api('GET', `/api/campaigns/${id}/preview.html?rowNo=4&v=3`); // v: the web's reload key, ignored
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/^text\/html/);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const csp = res.headers.get('content-security-policy')!;
    expect(csp).toContain("default-src 'none'");
    // IE-41, D-134 (6): APP_ORIGIN, the five hosts over https and uploaded images (S-138, SA-67 §6.1), nothing else (no https:, no data:).
    expect(csp).toContain('img-src https://pw.example.gov.sg https://file.go.gov.sg https://file.for.sg https://file.for.edu.sg https://postman.gov.sg https://api.postman.gov.sg http://localhost:8333/attachments/;');
    expect(csp).not.toContain('script-src'); // nothing may run (falls back to default-src 'none')
    const html = await res.text();
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('Dear Lim Mei');
    expect(html).toContain('<img src="https://file.go.gov.sg/crest.png" alt="Crest">');
    expect((await (await as(b))('GET', `/api/campaigns/${id}/preview.html`)).status).toBe(404);
  });

  it('preview after the send: a row the send wrote, even once that recipient unsubscribed', async () => {
    const api = await as(a);
    const { id } = await draft(api);
    const imp = await readyFile(id);
    const [{ id: run }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id, status) VALUES ($1, 'initial', $2, 'done') RETURNING id`, [id, imp]);
    await q(
      `INSERT INTO deliveries (campaign_id, first_run_id, active_run_id, chunk_no, import_row_no, recipient, params, status, queued_at)
       SELECT $1, $2, $2, c.chunk, c.row_no, c.recipient, c.params::jsonb, c.status, r.created_at FROM campaign_runs r,
       (VALUES (-1, 2, 'skipped@example.com', '{"name":"Skipped"}', 'skipped_unsubscribed'), (0, 3, 'tan.ah.kow@example.com', '{"name":"Tan Ah Kow"}', 'delivered'),
               (0, 4, 'lim.mei@example.com', '{"name":"Lim Mei"}', 'delivered')) c(chunk, row_no, recipient, params, status) WHERE r.id = $2`,
      [id, run],
    );
    // Both rows that got it unsubscribe after the send: the live list now has no one, the send still went to them.
    await q(`INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, via) VALUES ('officer', $1, 'tan.ah.kow@example.com', 'link'), ('officer', $1, 'lim.mei@example.com', 'link')`, [a]);
    const first = (await (await api('GET', `/api/campaigns/${id}/preview`)).json()) as EmailPreview;
    expect(first.row).toEqual({ rowNo: 3, recipient: 'tan.ah.kow@example.com' });
    const html = await api('GET', `/api/campaigns/${id}/preview.html?rowNo=4`);
    expect(html.status).toBe(200);
    expect(await html.text()).toContain('Lim Mei');
    expect((await api('GET', `/api/campaigns/${id}/preview.html?rowNo=2`)).status).toBe(404); // skipped: never sent
    // The iframe asks for HTML first: its error is a line of text, not JSON.
    const { id: sid } = await identity.createSession(redis, a);
    const frame = await fetch(`${base}/api/campaigns/${id}/preview.html?rowNo=2`, { headers: { cookie: `${SESSION_COOKIE}=${sid}`, accept: 'text/html,application/xhtml+xml,*/*;q=0.8' } });
    expect(frame.status).toBe(404);
    expect(frame.headers.get('content-type')).toMatch(/^text\/html/);
    expect(await frame.text()).toBe('<p style="font-family: sans-serif">That row is not one the email went to</p>');
    await q(`DELETE FROM suppressions`);
    await q(`DELETE FROM deliveries`);
    await q(`DELETE FROM campaign_runs`);
  });

  it('SES busy for every address: 503 with Retry-After 1 (SA-27)', async () => {
    const api = await as(a);
    const { id, version } = await draft(api);
    await readyFile(id);
    busy.add('a@moh.gov.sg');
    const res = await testSend(api, id, { version, to: ['a@moh.gov.sg'] });
    expect([res.status, res.headers.get('retry-after')]).toEqual([503, '1']);
    expect(await res.json()).toMatchObject({ code: 'test_send_failed', failed: [{ to: 'a@moh.gov.sg', code: 'ses_busy' }] });
  });

  it("through real SES calls (fake SES): only the test addresses are recipients, never the row's address (UX-27)", async () => {
    const { server: ses, messages } = createFakeSes();
    ses.listen(0);
    const endpoint = `http://127.0.0.1:${(ses.address() as AddressInfo).port}`;
    // The mailer as main.ts builds it: endpoint from config (SES_ENDPOINT), region and keys from the SDK's env.
    Object.assign(process.env, { AWS_REGION: 'ap-southeast-1', AWS_ACCESS_KEY_ID: 'local', AWS_SECRET_ACCESS_KEY: 'local' });
    const config = loadConfig({ DATABASE_URL: pgc.url('server_user'), MAIL_FROM: 'donotreply@postman.gov.sg', SES_ENDPOINT: endpoint });
    const app = createApp({
      logger: pino({ level: 'silent' }),
      auth: { db: db.db, dbRead: db.dbRead, redis, config, mailer: createSesMailer(config, redis) },
    }).listen(0);
    try {
      const { id: session } = await identity.createSession(redis, a);
      const api = (method: string, path: string, body?: unknown) =>
        fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${path}`, {
          method,
          headers: { cookie: `${SESSION_COOKIE}=${session}`, 'x-postwoman-csrf': '1', 'content-type': 'application/json' },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      const { id, version } = await draft(api as Awaited<ReturnType<typeof as>>);
      await readyFile(id);
      const res = await api('POST', `/api/campaigns/${id}/test-send`, { version, to: ['a@moh.gov.sg', 'lim.wl@moh.gov.sg'] });
      expect((await read(res)).row).toEqual({ rowNo: 3, recipient: 'tan.ah.kow@example.com' });
      expect(messages.map((m) => m.to).sort()).toEqual([['a@moh.gov.sg'], ['lim.wl@moh.gov.sg']]);
      for (const m of messages) {
        expect([...m.cc, ...m.bcc]).toEqual([]);
        expect(m.from).toBe('"Ministry of Health via Postman" <donotreply@postman.gov.sg>');
      }
      expect(JSON.stringify(messages.map((m) => [m.to, m.cc, m.bcc]))).not.toContain('tan.ah.kow@example.com');
    } finally {
      app.close();
      ses.close();
    }
  });

  it('version, status, addresses and ownership are checked (D10)', async () => {
    const api = await as(a);
    const { id, version } = await draft(api);
    await readyFile(id);
    const stale = await testSend(api, id, { version: version - 1, to: ['a@moh.gov.sg'] });
    expect([stale.status, (await read(stale)).code]).toEqual([409, 'version_conflict']);
    const bad = await testSend(api, id, { version, to: ['a@moh.gov.sg', 'ops@moh'] });
    expect(bad.status).toBe(400);
    expect((await read(bad)).fields).toEqual([{ path: 'body.to.1', message: 'Enter an email address in the format name@example.com' }]);
    expect((await testSend(api, id, { version, to: [] })).status).toBe(400);
    expect((await testSend(api, id, { version, to: ['1@x.sg', '2@x.sg', '3@x.sg', '4@x.sg', '5@x.sg', '6@x.sg'] })).status).toBe(400);
    expect((await testSend(await as(b), id, { version, to: ['b@moh.gov.sg'] })).status).toBe(404);
    await q(`UPDATE campaigns SET status = 'sending' WHERE id = $1`, [id]);
    const sent = await testSend(api, id, { version, to: ['a@moh.gov.sg'] });
    expect([sent.status, (await read(sent)).code]).toEqual([409, 'not_editable']);
    expect(mail).toHaveLength(0);
  });
});

// S-033 (D-134 (1), (2)): test-send checks the stored body, including one saved before the check
// (stored here with SQL), and the renderer removes any foreign image a row value adds (row R).
/** A Singpass-verified draft (ADR 0006): made standard and switched with SQL, since the create route refuses it until S-144. */
async function singpass(api: Awaited<ReturnType<typeof as>>) {
  const created = await read(await api('POST', '/api/campaigns', { name: 'Pay', kind: 'standard' }));
  await q(`UPDATE campaigns SET kind = 'singpass', singpass_retention_days = 365 WHERE id = $1`, [created.id]);
  return created;
}

describe('M8: a Singpass-verified test sent while a new file became ready is stale (SA-66 §8, ADR 0006 §8)', () => {
  it.each([
    ['no new file: current', false, 'current'],
    ['a new file flipped ready mid-send: changed', true, 'changed'],
  ])('%s', async (_, flip, status) => {
    const api = await as(a);
    const { id } = await singpass(api);
    const { version } = await read(await api('PUT', `/api/campaigns/${id}/message`, { version: 1, fromName: 'MOM', subject: 'For {{recipient}}', bodyHtml: '<p>{{protectedlink}}</p>' }));
    const first = await readyFile(id, ['recipient', 'protectedlink']);
    if (flip) {
      duringSend = async () => {
        await q(`UPDATE imports SET status = 'superseded' WHERE id = $1`, [first]);
        await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, 'k2', 'b.csv', 'ready', '{recipient,protectedlink}')`, [id]);
      };
    }
    expect((await testSend(api, id, { version, to: ['a@moh.gov.sg'] })).status).toBe(200);
    expect(((await (await api('GET', `/api/campaigns/${id}`)).json()) as CampaignDraft).lastTest.status).toBe(status);
  });
});

describe('S-147: a Singpass-verified test and preview link to the fixed /p/test page (ADR 0006 §8, D-184)', () => {
  it('fills {{protectedlink}} with APP_ORIGIN/p/test, never the row\'s own link; a standard campaign keeps the row value', async () => {
    const api = await as(a);
    const { id } = await singpass(api);
    const { version } = await read(await api('PUT', `/api/campaigns/${id}/message`, { version: 1, fromName: 'MOM', subject: 'For {{recipient}}', bodyHtml: '<p><a href="{{protectedlink}}">Open</a></p>' }));
    const importId = await readyFile(id, ['recipient', 'protectedlink']);
    await q(`UPDATE import_rows SET params = '{"protectedlink":"https://pw.example.gov.sg/p?id=8f14e45f-ceea-467a-9575-1b2c3d4e5f60"}' WHERE import_id = $1`, [importId]);
    mail.length = 0;
    expect((await testSend(api, id, { version, to: ['a@moh.gov.sg'] })).status).toBe(200);
    expect(mail[0]!.html).toContain('href="https://pw.example.gov.sg/p/test"');
    expect(mail[0]!.html + mail[0]!.text).not.toContain('8f14e45f');
    const preview = (await (await api('GET', `/api/campaigns/${id}/preview`)).json()) as { html: string };
    expect(preview.html).toContain('href="https://pw.example.gov.sg/p/test"');
    expect(preview.html).not.toContain('8f14e45f');
  });
});

describe('M6: the kind is fixed at create (SA-66 §3.1)', () => {
  it('no route takes kind: the message, name and BCC saves refuse it, and the campaign stays Singpass-verified', async () => {
    const api = await as(a);
    const { id } = await singpass(api);
    expect((await api('PUT', `/api/campaigns/${id}/message`, { version: 1, kind: 'standard' })).status).toBe(400);
    expect((await api('PUT', `/api/campaigns/${id}/name`, { name: 'Pay 2', kind: 'standard' })).status).toBe(400);
    expect((await api('PUT', `/api/campaigns/${id}/bcc`, { bccMe: true, kind: 'standard' })).status).toBe(400);
    expect(await q(`SELECT kind FROM campaigns WHERE id = $1`, [id])).toEqual([{ kind: 'singpass' }]);
  });
});

describe('M7: a Singpass-verified campaign takes only {{recipient}} and {{protectedlink}} (SA-66 §3.2, ADR 0006 §1)', () => {
  it('blocks without the link and for any other field, fallbacks included; not also field_missing', async () => {
    const api = await as(a);
    const { id } = await singpass(api);
    const { version } = await read(
      await api('PUT', `/api/campaigns/${id}/message`, { version: 1, fromName: 'MOM', subject: 'Hello {{name}}', previewText: '{{clinic|there}}', bodyHtml: '<p>Your payslip</p>' }),
    );
    await readyFile(id, ['recipient', 'protectedlink']);
    const res = await testSend(api, id, { version, to: ['a@moh.gov.sg'] });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { blockers: unknown[] }).blockers).toEqual([
      { code: 'protected_link_missing' },
      { code: 'protected_field_not_allowed', field: 'name' },
      { code: 'protected_field_not_allowed', field: 'clinic' },
    ]);
  });
});

describe('D-160 (2): a fallback in a link address is kept on save and blocks', () => {
  it('saves {{field|x}} in an href as typed, then refuses the test with the fallback and where', async () => {
    const api = await as(a);
    const link = '<a href="{{form_url|https://go.gov.sg/x}}">Form</a>';
    const { id, version } = await draft(api, { bodyHtml: BODY + link });
    await readyFile(id);
    expect(await q(`SELECT body_html FROM email_templates WHERE campaign_id = $1`, [id])).toEqual([{ body_html: BODY + link }]);
    const res = await testSend(api, id, { version, to: ['a@moh.gov.sg'] });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      code: 'test_blocked',
      message: expect.any(String),
      blockers: [{ code: 'fallback_in_attribute', fallback: '|https://go.gov.sg/x', place: 'link', label: 'Form' }],
    });
    expect(mail).toHaveLength(0);
  });
});

describe('S-033 allowed image hosts on test-send', () => {
  it('S-033: sends a body with an image from every allowed host', async () => {
    const api = await as(a);
    const { id, version } = await draft(api, { bodyHtml: BODY + IMAGE_HOSTS.map((h) => `<img src="https://${h}/a.png">`).join('') });
    await readyFile(id);
    expect((await testSend(api, id, { version, to: ['a@moh.gov.sg'] })).status).toBe(200);
    for (const h of IMAGE_HOSTS) expect(mail[0]!.html).toContain(`src="https://${h}/a.png"`);
  });

  it('S-033: a stored body with a foreign image is blocked: no mail, no test hash, no audit', async () => {
    const api = await as(a);
    const { id, version } = await draft(api);
    await readyFile(id);
    await q(`UPDATE email_templates SET body_html = $2 WHERE campaign_id = $1`, [id, `${BODY}<img src="https://evil.com/x.png">`]);
    const res = await testSend(api, id, { version, to: ['a@moh.gov.sg'] });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ code: 'test_blocked', message: expect.any(String), blockers: [{ code: 'image_host_not_allowed', host: 'evil.com' }] });
    expect(mail).toHaveLength(0);
    expect(await q(`SELECT last_test_sent_hash FROM campaigns WHERE id = $1`, [id])).toEqual([{ last_test_sent_hash: null }]);
    expect(await audits(id)).toEqual([]);
  });

  it('S-033 row R: a row value cannot add a foreign image to the test or the preview', async () => {
    const api = await as(a);
    const { id, version } = await draft(api, { bodyHtml: '<p>Dear {{name}}</p><img src="{{photo}}" alt="Photo"><img src="https://file.for.sg/ok.png">' });
    const importId = await readyFile(id, ['recipient', 'name', 'photo']);
    await q(`UPDATE import_rows SET params = $2 WHERE import_id = $1 AND row_no = 3`, [
      importId,
      { name: 'Tan <img src="https://evil.example/a.png">', photo: 'https://evil.example/b.png' },
    ]);
    expect((await testSend(api, id, { version, to: ['a@moh.gov.sg'] })).status).toBe(200);
    const preview = await (await api('GET', `/api/campaigns/${id}/preview.html?rowNo=3`)).text();
    for (const html of [mail[0]!.html, preview]) {
      expect(html).toContain('Dear Tan');
      expect(html).toContain('<img src="https://file.for.sg/ok.png">');
      expect(html).not.toContain('evil.example');
    }
  });
});
