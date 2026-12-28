import { createHash, randomBytes } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createDb, createRedis, createWriterDb, loadConfig, runMigrations, type Mail } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';

// S-082 contract fixtures (FE-118, SA-61 §4.8), from
// legacy/backend/src/email/routes/tests/email-transactional.routes.test.ts (line numbers per case) and
// legacy/bruno/postman-email/Transactional email/. Status and `code` always match legacy; `message` matches
// byte for byte where the legacy test pins it. Keys are inserted by SQL in the SA-61 §3.1 format, so these
// tests hold the contract whatever the key module looks like. Skipped until FE-120 builds the routes.

let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let db: ReturnType<typeof createDb>;
let redis: ReturnType<typeof createRedis>;
let server: Server;
let base: string;
let user: number;
let other: number;
let apiKey: string;
let otherKey: string;
const mail: Mail[] = [];
/** When set, the mailer waits on it: a send held "in flight". */
let hold: Promise<void> | null = null;
const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows;

const USER_EMAIL = 'user@agency.gov.sg';
const ENDPOINT = '/v1/transactional/email';
const SEND = `${ENDPOINT}/send`;
const DEFAULT_FROM = 'Postman <info@mail.postman.gov.sg>';
const VALID = { recipient: 'recipient@agency.gov.sg', subject: 'subject', body: '<p>body</p>', from: DEFAULT_FROM, reply_to: USER_EMAIL };
// Pinned by the legacy tests.
const UNAUTHENTICATED = 'Unauthenticated request. Please try again with correct authentication';
const BODY_TOO_LARGE = 'body is a required string whose size must be less than or equal to 1MB in UTF-8 encoding';
// legacy/backend/src/email/middlewares/email.middleware.ts:32-33
const INVALID_FROM =
  "Invalid 'from' email address, which must be either the default info@mail.postman.gov.sg or the user's email (which requires setup with Postman team). Contact us to learn more.";
// legacy/backend/src/core/errors/transactional.errors.ts; legacy/backend/src/email/services/email-transactional.service.ts:32-34
const EMPTY_MESSAGE_ERROR_CODE = 'Error 400: Email subject and/or body empty after removing invalid HTML tags';
const BLACKLISTED_RECIPIENT_ERROR_CODE = 'Error 400: Blacklisted recipient';
// legacy/backend/src/core/middlewares/file-attachment.middleware.ts:75
const ATTACHMENTS_NOT_ALLOWED = 'Attachments are not allowed for Postman default from email address';

/** A key in the SA-61 §3.1 format, stored as SHA-256 of its secret. */
async function makeKey(userId: number, opts: { validUntil?: string; deleted?: boolean } = {}) {
  const clientId = randomBytes(8).toString('hex');
  const secret = randomBytes(32).toString('hex');
  const key = `pw_${clientId}_${secret}`;
  await q(
    `INSERT INTO api_keys (user_id, label, client_id, secret_hash, last_five, valid_until, deleted_at)
     VALUES ($1, 'test api key', $2, $3, $4, $5, $6)`,
    [userId, clientId, createHash('sha256').update(secret).digest('hex'), key.slice(-5), opts.validUntil ?? new Date(Date.now() + 86_400_000).toISOString(), opts.deleted ? new Date().toISOString() : null],
  );
  return key;
}

type Body = Record<string, unknown>;
type Opts = { key?: string; as?: 'json' | 'form' | 'multipart'; files?: { name: string; data: Buffer }[]; headers?: Record<string, string> };

function send(body: Body, { key = apiKey, as = 'json', files = [], headers = {} }: Opts = {}) {
  let payload: string | URLSearchParams | FormData;
  const h: Record<string, string> = { authorization: `Bearer ${key}`, ...headers };
  if (as === 'json') {
    payload = JSON.stringify(body);
    h['content-type'] = 'application/json';
  } else if (as === 'form') {
    payload = new URLSearchParams(Object.entries(body).map(([k, v]): [string, string] => [k, String(v)]));
  } else {
    const form = new FormData();
    for (const [k, v] of Object.entries(body)) form.append(k, typeof v === 'string' ? v : JSON.stringify(v));
    for (const f of files) form.append('attachments', new Blob([new Uint8Array(f.data)]), f.name);
    payload = form;
  }
  return fetch(`${base}${SEND}`, { method: 'POST', headers: h, body: payload });
}
const get = (path: string, key = apiKey) => fetch(`${base}${path}`, { headers: { authorization: `Bearer ${key}` } });
const json = async (res: Response) => (await res.json()) as Record<string, unknown>;
const rows = (userId = user) => q(`SELECT * FROM transactional_emails WHERE user_id = $1 ORDER BY id`, [userId]);

beforeAll(async () => {
  pgc = await startPostgres();
  const r = await startRedis();
  stopRedis = () => r.container.stop();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  db = createDb({ DATABASE_URL: pgc.url('server_user'), DATABASE_READ_URL: pgc.url('server_user'), DB_POOL_MAX: 8, DB_READ_POOL_MAX: 1 });
  redis = createRedis(r.url);
  // Outside production every recipient here is allowed except outside@elsewhere.com (D-101).
  const config = loadConfig({ DATABASE_URL: pgc.url('server_user'), RECIPIENT_ALLOWLIST: '*@agency.gov.sg,*@baddomain.com,*@gmail.com' });
  const mailer = {
    send: async (m: Mail) => {
      if (hold) await hold;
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
  hold = null;
  await redis.flushall();
  for (const t of ['transactional_email_recipients', 'transactional_emails', 'email_blacklist', 'api_keys', 'users']) await q(`DELETE FROM ${t}`);
  // Legacy's tests use a limit of 1/s; most fixtures here send more than once a second, so only #17 lowers it.
  [{ id: user }, { id: other }] = await q(`INSERT INTO users (email, rate_limit_per_s) VALUES ($1, 100), ('user_2@agency.gov.sg', 100) RETURNING id`, [USER_EMAIL]);
  apiKey = await makeKey(user);
  otherKey = await makeKey(other);
});

describe('POST /v1/transactional/email/send (S-082 contract, SA-61 §4.8)', () => {
  it('#1 an invalid key is 401 with legacy message (101)', async () => {
    const res = await send({}, { key: `invalid-${apiKey}` });
    expect(res.status).toBe(401);
    expect(await json(res)).toStrictEqual({ code: 'unauthenticated', message: UNAUTHENTICATED });
  });

  it('#2 a valid key with an empty payload is 400 (110)', async () => {
    const res = await send({});
    expect(res.status).toBe(400);
    expect((await json(res)).code).toBe('api_validation');
    expect(await rows()).toHaveLength(0);
  });

  it('#3 a valid send is 201, id a string, row ACCEPTED with params as sent (119)', async () => {
    const res = await send(VALID);
    expect(res.status).toBe(201);
    const body = await json(res);
    expect(typeof body.id).toBe('string');
    expect(mail).toHaveLength(1);
    const [row] = await rows();
    expect(row).toMatchObject({ recipient: VALID.recipient, from: VALID.from, status: 'ACCEPTED', error_code: null });
    expect(row.params).toMatchObject({ subject: VALID.subject, body: VALID.body, from: VALID.from, reply_to: VALID.reply_to });
    expect(row.accepted_at).not.toBeNull();
    // §4.3: every legacy response key, timestamps as ISO strings or null.
    expect(Object.keys(body).sort()).toStrictEqual(
      ['id', 'from', 'recipient', 'params', 'attachments_metadata', 'status', 'error_code', 'error_sub_type', 'accepted_at', 'sent_at', 'delivered_at', 'opened_at', 'created_at', 'updated_at', 'classification', 'tag', 'cc', 'bcc'].sort(),
    );
    expect(body).toMatchObject({ status: 'ACCEPTED', sent_at: null, cc: [], bcc: [] });
  });

  it('#4 a custom from name with the default address is stored and echoed (150)', async () => {
    const from = 'Hello <info@mail.postman.gov.sg>';
    const res = await send({ ...VALID, from });
    expect(res.status).toBe(201);
    expect((await json(res)).from).toBe(from);
    const [row] = await rows();
    expect(row).toMatchObject({ from, status: 'ACCEPTED', error_code: null });
    expect(row.params).toMatchObject({ from });
    // Sent from MAIL_FROM with the name as given, no "via Postman" (SA-61 §4.1).
    expect(mail[0]).toMatchObject({ displayName: 'Hello' });
  });

  it("#4b legacy's old default donotreply@mail.postman.gov.sg is still accepted", async () => {
    expect((await send({ ...VALID, from: 'Agency <donotreply@mail.postman.gov.sg>' })).status).toBe(201);
  });

  it("#5 the officer's own address as from is 400 invalid_from_address, row UNSENT with the error (189, 232, 257; D-052)", async () => {
    for (const from of [`Hello <${USER_EMAIL}>`, 'Hello <invalid@agency.gov.sg>']) {
      const res = await send({ ...VALID, from });
      expect(res.status).toBe(400);
      expect(await json(res)).toStrictEqual({ code: 'invalid_from_address', message: INVALID_FROM });
    }
    expect(mail).toHaveLength(0);
    const stored = await rows();
    expect(stored).toHaveLength(2);
    for (const row of stored) expect(row).toMatchObject({ status: 'UNSENT', error_code: `Error 400: ${INVALID_FROM}` });
  });

  it('#5b a display name alone is 400 api_validation (legacy fromAddressValidator)', async () => {
    const res = await send({ ...VALID, from: 'Just a name' });
    expect(res.status).toBe(400);
    expect((await json(res)).code).toBe('api_validation');
  });

  it('#6 subject and body empty after sanitising: 400, no send, raw params stored, empty-message code (285)', async () => {
    const res = await send({ ...VALID, subject: '\n\n\n', body: '<script></script>' });
    expect(res.status).toBe(400);
    expect((await json(res)).code).toBe('invalid_template');
    expect(mail).toHaveLength(0);
    const [row] = await rows();
    expect(row).toMatchObject({ recipient: VALID.recipient, from: VALID.from, status: 'UNSENT', error_code: EMPTY_MESSAGE_ERROR_CODE });
    expect(row.params).toMatchObject({ subject: '\n\n\n', body: '<script></script>', from: VALID.from, reply_to: VALID.reply_to });
  });

  it('#7 a body that is not empty after sanitising is sent sanitised; params keep the raw body (322)', async () => {
    const res = await send({ ...VALID, subject: 'HELLO', body: '<script>alert("hello")</script>' });
    expect(res.status).toBe(201);
    expect(mail[0]).toMatchObject({ to: VALID.recipient, subject: 'HELLO', html: 'alert("hello")', replyTo: VALID.reply_to });
    const [row] = await rows();
    expect(row).toMatchObject({ status: 'ACCEPTED', error_code: null });
    expect(row.params).toMatchObject({ subject: 'HELLO', body: '<script>alert("hello")</script>' });
  });

  it('#8 a body over 1 MB is 400 api_validation with the pinned message, JSON and urlencoded (376-438)', async () => {
    for (const as of ['json', 'form'] as const) {
      for (const mb of [5, 2]) {
        const res = await send({ ...VALID, body: 'a'.repeat(1024 * 1024 * mb) }, { as });
        expect(res.status).toBe(400);
        expect(await json(res)).toStrictEqual({ code: 'api_validation', message: BODY_TOO_LARGE });
      }
    }
    expect(mail).toHaveLength(0);
    expect(await rows()).toHaveLength(0);
  });

  it('#9 a body over 1 MB as multipart is 400, also when far over (truncated) (445, 460)', async () => {
    for (const mb of [5, 15]) {
      const res = await send({ ...VALID, body: 'a'.repeat(1024 * 1024 * mb) }, { as: 'multipart' });
      expect(res.status).toBe(400);
      expect(await json(res)).toStrictEqual({ code: 'api_validation', message: BODY_TOO_LARGE });
    }
    expect(mail).toHaveLength(0);
    expect(await rows()).toHaveLength(0);
  });

  it('#9b multipart over 20 fields is 413, no row (SA-63)', async () => {
    const extra = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`x${i}`, 'y']));
    const res = await send({ ...VALID, ...extra }, { as: 'multipart' });
    expect(res.status).toBe(413);
    expect(await rows()).toHaveLength(0);
  });

  it('#10 an attachment with the default from is 403 unauthorized, no row (476)', async () => {
    const res = await send(VALID, { as: 'multipart', files: [{ name: 'hi.txt', data: Buffer.from('hello') }] });
    expect(res.status).toBe(403);
    expect(await json(res)).toStrictEqual({ code: 'unauthorized', message: ATTACHMENTS_NOT_ALLOWED });
    expect(mail).toHaveLength(0);
    expect(await rows()).toHaveLength(0);
  });

  // #11, #13, #14 (491, 578-866): legacy accepted attachments only from an officer's own verified address. D-155 (4)
  // rules Q-A1 (a): the shared sender is the only sender, so every file part is the 403 (attachments move to S-090),
  // oversized ones included (legacy's 413 needed a verified sender first).
  it('#11/#13/#14 any attachment is 403, whatever the from, size or count (D-155 (4))', async () => {
    const cases: Opts['files'][] = [
      [{ name: 'invalid.exe', data: Buffer.alloc(1024 * 1024, '.') }],
      [{ name: 'hi.txt', data: Buffer.from('a') }, { name: 'hey.txt', data: Buffer.from('b') }],
      Array.from({ length: 6 }, (_, i) => ({ name: `attachment${i + 1}`, data: Buffer.alloc(1.9 * 1024 * 1024, '.') })),
    ];
    for (const files of cases) {
      for (const from of [DEFAULT_FROM, `User <${USER_EMAIL}>`]) {
        const res = await send({ ...VALID, from, body: `${VALID.body}<img src="cid:0">` }, { as: 'multipart', files });
        expect(res.status).toBe(403);
        expect((await json(res)).code).toBe('unauthorized');
      }
    }
    expect(mail).toHaveLength(0);
  });

  it('#14 one file of 10 MB or more is legacy\'s 413 attachment_limit, before the sender check (729)', async () => {
    const res = await send(VALID, { as: 'multipart', files: [{ name: 'too big.txt', data: Buffer.alloc(10 * 1024 * 1024, '.') }] });
    expect(res.status).toBe(413);
    expect(await json(res)).toStrictEqual({ code: 'attachment_limit', message: 'Size of one or more attachments exceeds limit' });
    expect(mail).toHaveLength(0);
    expect(await rows()).toHaveLength(0);
  });

  it('#11b JSON `attachments` is 400 attachment_format (legacy FileAttachmentMiddleware.preprocessPotentialIncomingFile)', async () => {
    const res = await send({ ...VALID, attachments: [{ name: 'x' }] });
    expect(res.status).toBe(400);
    expect((await json(res)).code).toBe('attachment_format');
  });

  it('#12 a blacklisted recipient is 400, no send, row UNSENT with the blacklist code (541; S-063, D-146 (c))', async () => {
    await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ('blacklisted@baddomain.com', 'hard_bounce')`);
    const res = await send({ ...VALID, recipient: 'blacklisted@baddomain.com' });
    expect(res.status).toBe(400);
    expect(await json(res)).toStrictEqual({ code: 'invalid_template', message: 'Recipient email is blacklisted' });
    expect(mail).toHaveLength(0);
    const [row] = await rows();
    expect(row).toMatchObject({ recipient: 'blacklisted@baddomain.com', from: VALID.from, status: 'UNSENT', error_code: BLACKLISTED_RECIPIENT_ERROR_CODE });
    expect(row.params).toMatchObject({ from: VALID.from, reply_to: VALID.reply_to });
  });

  it('#12b L23: a blacklisted cc or bcc is dropped from the send and the response, its row marked', async () => {
    await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ('gone@agency.gov.sg', 'complaint')`);
    const res = await send({ ...VALID, cc: ['cc@agency.gov.sg', 'gone@agency.gov.sg'], bcc: ['gone@agency.gov.sg'] });
    expect(res.status).toBe(201);
    expect(await json(res)).toMatchObject({ cc: ['cc@agency.gov.sg'], bcc: [] });
    expect(JSON.stringify(mail[0])).not.toContain('gone@agency.gov.sg');
    const marked = await q(`SELECT email, kind, error_code FROM transactional_email_recipients ORDER BY kind, email`);
    expect(marked).toStrictEqual([
      { email: 'gone@agency.gov.sg', kind: 'bcc', error_code: BLACKLISTED_RECIPIENT_ERROR_CODE },
      { email: 'cc@agency.gov.sg', kind: 'cc', error_code: null },
      { email: 'gone@agency.gov.sg', kind: 'cc', error_code: BLACKLISTED_RECIPIENT_ERROR_CODE },
    ]);
  });

  const ccValid: (string[] | string)[] = [
    ['cc-recipient@agency.gov.sg'],
    ['cc-recipient@agency.gov.sg', 'cc-recipient-2@agency.gov.sg'],
    JSON.stringify(['cc-recipient@agency.gov.sg']),
    JSON.stringify(['cc-recipient@agency.gov.sg', 'cc-recipient-2@agency.gov.sg']),
  ];
  it.each(ccValid)('#15 cc as an array or a stringified array, JSON (877): %j', async (cc) => {
    const res = await send({ ...VALID, cc });
    expect(res.status).toBe(201);
    const expected = Array.isArray(cc) ? cc : (JSON.parse(cc) as string[]);
    expect(((await json(res)).cc as string[]).sort()).toStrictEqual([...expected].sort());
    expect(mail).toHaveLength(1);
    expect((await rows())[0]).toMatchObject({ status: 'ACCEPTED', error_code: null });
  });
  it.each(ccValid)('#15 cc as an array or a stringified array, form-data (910): %j', async (cc) => {
    const ccSend = Array.isArray(cc) && cc.length === 1 ? JSON.stringify(cc) : cc;
    const res = await send({ ...VALID, cc: ccSend }, { as: 'multipart' });
    expect(res.status).toBe(201);
    const expected = Array.isArray(cc) ? cc : (JSON.parse(cc) as string[]);
    expect(((await json(res)).cc as string[]).sort()).toStrictEqual([...expected].sort());
    const stored = await q(`SELECT email FROM transactional_email_recipients WHERE kind = 'cc' AND error_code IS NULL ORDER BY email`);
    expect(stored.map((r) => r.email)).toStrictEqual([...expected].sort());
  });

  const ccInvalid = [
    { cc: 'cc-recipient@agency.gov.sg', message: '"cc" failed custom validation because cc must be a valid array or stringified array.' },
    { cc: JSON.stringify('cc-recipient@agency.gov.sg'), message: '"cc" failed custom validation because cc must be a valid stringified array' },
    { cc: JSON.stringify({ key: 'cc', email: 'cc-recipient@agency.gov.sg' }), message: '"cc" failed custom validation because cc must be a valid stringified array' },
  ];
  for (const as of ['json', 'multipart'] as const) {
    it.each(ccInvalid)(`#16 an invalid cc is 400 api_validation with the pinned message, ${as} (979, 1003): $cc`, async ({ cc, message }) => {
      const res = await send({ ...VALID, cc }, { as });
      expect(res.status).toBe(400);
      expect(await json(res)).toStrictEqual({ code: 'api_validation', message });
      expect(mail).toHaveLength(0);
    });
  }

  it('#17 over the per-officer limit is 429 with no row, then 201 after the window (1028, 1068; L25)', async () => {
    await q(`UPDATE users SET rate_limit_per_s = 1 WHERE id = $1`, [user]);
    expect((await send(VALID)).status).toBe(201);
    const limited = await send(VALID);
    expect(limited.status).toBe(429);
    expect(await json(limited)).toStrictEqual({ code: 'rate_limit', message: 'Too many requests. Please try again later.' });
    expect(limited.headers.get('retry-after')).toBe('1');
    expect(limited.headers.get('ratelimit-limit')).toBe('1');
    expect(limited.headers.get('ratelimit-remaining')).toBe('0');
    expect(limited.headers.get('ratelimit-reset')).not.toBeNull();
    expect(await rows()).toHaveLength(1);
    expect(mail).toHaveLength(1);
    // Per officer, not per key (SA-61 §4.6): a second key of the same officer shares the window.
    expect((await send(VALID, { key: await makeKey(user) })).status).toBe(429);
    await new Promise((r) => setTimeout(r, 1100));
    expect((await send(VALID)).status).toBe(201);
    expect(await rows()).toHaveLength(2);
  });

  it('#17b the per-officer recipient cap: 30/s, burst 50, the same 429 and no row (SA-61 §4.7)', async () => {
    const many = (p: string, n: number) => Array.from({ length: n }, (_, i) => `${p}${i}@agency.gov.sg`);
    expect((await send({ ...VALID, cc: many('c', 49) })).status).toBe(201); // 50 recipients: the whole burst
    // A full burst again, about 1.7 s of refill: one recipient is due after 33 ms, which a slow first send outlasts.
    const capped = await send({ ...VALID, cc: many('c', 49) });
    expect(capped.status).toBe(429);
    expect(await json(capped)).toStrictEqual({ code: 'rate_limit', message: 'Too many requests. Please try again later.' });
    expect(await rows()).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 100)); // 3 tokens back at 30/s
    expect((await send(VALID)).status).toBe(201);
  });

  it('#20 cc + bcc over 49 is 400 too_many_recipients, no row (legacy checkCcLimit)', async () => {
    const many = (p: string, n: number) => Array.from({ length: n }, (_, i) => `${p}${i}@agency.gov.sg`);
    const res = await send({ ...VALID, cc: many('c', 25), bcc: many('b', 25) });
    expect(res.status).toBe(400);
    expect(await json(res)).toStrictEqual({ code: 'too_many_recipients', message: 'Maximum of 50 recipients allowed' });
    expect(await rows()).toHaveLength(0);
    expect((await send({ ...VALID, cc: many('c', 25), bcc: many('b', 24) })).status).toBe(201);
  });

  it('#20 a deleted, expired or disabled-officer key is 401 on the next request (L20)', async () => {
    const deleted = await makeKey(user, { deleted: true });
    const expired = await makeKey(user, { validUntil: new Date(Date.now() - 1000).toISOString() });
    for (const key of [deleted, expired]) {
      const res = await send(VALID, { key });
      expect(res.status).toBe(401);
      expect(await json(res)).toStrictEqual({ code: 'unauthenticated', message: UNAUTHENTICATED });
    }
    expect((await send(VALID)).status).toBe(201);
    await q(`UPDATE api_keys SET deleted_at = now() WHERE user_id = $1`, [user]);
    expect((await send(VALID)).status).toBe(401);
    await q(`UPDATE api_keys SET deleted_at = NULL WHERE user_id = $1`, [user]);
    await q(`UPDATE users SET disabled_at = now() WHERE id = $1`, [user]);
    expect((await send(VALID)).status).toBe(401);
  });

  it('#20 a right client id with a wrong secret is 401', async () => {
    const forged = `${apiKey.slice(0, 20)}${'0'.repeat(64)}`;
    expect((await send(VALID, { key: forged })).status).toBe(401);
  });

  it('#20 an address outside the non-production allowlist is 400 invalid_recipient, no send (D-101)', async () => {
    for (const body of [{ recipient: 'outside@elsewhere.com' }, { cc: ['outside@elsewhere.com'] }, { bcc: ['outside@elsewhere.com'] }]) {
      const res = await send({ ...VALID, ...body });
      expect(res.status).toBe(400);
      expect((await json(res)).code).toBe('invalid_recipient');
    }
    expect(mail).toHaveLength(0);
  });

  it('#20 L26: no List-Unsubscribe header; tagged transactional with the row id', async () => {
    const res = await send({ ...VALID, cc: ['cc@agency.gov.sg'] });
    const { id } = await json(res);
    expect(mail[0]!.headers?.['List-Unsubscribe']).toBeUndefined();
    expect(mail[0]!.tags).toMatchObject({ kind: 'transactional', transactional_id: id });
  });

  it('#20 classification is upper-cased and stored; tag stored; both returned', async () => {
    const res = await send({ ...VALID, classification: 'for_info', tag: 'otp' });
    expect(res.status).toBe(201);
    expect(await json(res)).toMatchObject({ classification: 'FOR_INFO', tag: 'otp' });
    expect((await send({ ...VALID, classification: 'SECRET' })).status).toBe(400);
  });

  it('#20 reply_to defaults to the officer at send time; params keep it as given', async () => {
    const noReplyTo: Body = { ...VALID };
    delete noReplyTo.reply_to;
    expect((await send(noReplyTo)).status).toBe(201);
    expect(mail[0]!.replyTo).toBe(USER_EMAIL);
    expect((await rows())[0]!.params.reply_to).toBeUndefined();
  });
});

describe('Idempotency-Key (SA-61 §4.5; L24, L26a)', () => {
  const IDEM = { 'idempotency-key': 'order-123' };

  it('a replay with the same key and request returns the same row and sends once', async () => {
    const first = await send(VALID, { headers: IDEM });
    expect(first.status).toBe(201);
    const again = await send(VALID, { headers: IDEM });
    expect(again.status).toBe(201);
    expect((await json(again)).id).toBe((await json(first)).id);
    expect(mail).toHaveLength(1);
    expect(await rows()).toHaveLength(1);
  });

  it('the same key with a different request is 409 idempotency_key_reused', async () => {
    expect((await send(VALID, { headers: IDEM })).status).toBe(201);
    const res = await send({ ...VALID, subject: 'other' }, { headers: IDEM });
    expect(res.status).toBe(409);
    expect((await json(res)).code).toBe('idempotency_key_reused');
  });

  it('keys are per officer: another officer may use the same key', async () => {
    expect((await send(VALID, { headers: IDEM })).status).toBe(201);
    expect((await send(VALID, { headers: IDEM, key: otherKey })).status).toBe(201);
    expect(mail).toHaveLength(2);
  });

  it('a replay while the first is still sending is 409 idempotency_in_progress with Retry-After 1', async () => {
    let release!: () => void;
    hold = new Promise((r) => (release = r));
    const first = send(VALID, { headers: IDEM });
    await expect.poll(async () => (await rows()).length).toBe(1);
    const res = await send(VALID, { headers: IDEM });
    expect(res.status).toBe(409);
    expect((await json(res)).code).toBe('idempotency_in_progress');
    expect(res.headers.get('retry-after')).toBe('1');
    release();
    expect((await first).status).toBe(201);
    expect(mail).toHaveLength(1);
  });

  it('a send stuck over 60 s reads as Unconfirmed (500); its late result still wins (L26a, §4.7)', async () => {
    let release!: () => void;
    hold = new Promise((r) => (release = r));
    const first = send(VALID, { headers: IDEM });
    await expect.poll(async () => (await rows()).length).toBe(1);
    await q(`UPDATE transactional_emails SET created_at = now() - interval '61 seconds', updated_at = now() - interval '61 seconds'`);
    const res = await send(VALID, { headers: IDEM });
    expect(res.status).toBe(500);
    expect((await rows())[0]).toMatchObject({ status: 'UNSENT', error_code: 'Error 500: Unconfirmed' });
    release();
    expect((await first).status).toBe(201);
    expect((await rows())[0]).toMatchObject({ status: 'ACCEPTED', error_code: null });
    expect(mail).toHaveLength(1);
  });

  it('an error after the insert replays as the same error, one row', async () => {
    await q(`INSERT INTO email_blacklist (recipient_normalised, reason) VALUES ('recipient@agency.gov.sg', 'hard_bounce')`);
    for (let i = 0; i < 2; i++) {
      const res = await send(VALID, { headers: IDEM });
      expect(res.status).toBe(400);
      expect((await json(res)).message).toBe('Recipient email is blacklisted');
    }
    expect(await rows()).toHaveLength(1);
  });

  it('an invalid Idempotency-Key header is 400 api_validation', async () => {
    for (const key of ['', 'x'.repeat(256), 'naïve']) {
      expect((await send(VALID, { headers: { 'idempotency-key': key } })).status).toBe(400);
    }
  });
});

describe('GET /v1/transactional/email (S-082 contract, 1132-1487)', () => {
  const delivered = { recipient: 'recipient3@agency.gov.sg', status: 'DELIVERED' };
  const accepted = { recipient: 'recipient@gmail.com', status: 'ACCEPTED' };
  const sent = { recipient: 'recipient@agency.gov.sg', status: 'SENT' };
  /** Rows as legacy's tests create them, `createdAt` optional; returns ids as strings. */
  async function insert(m: { recipient: string; status: string }, createdAt?: Date, userId = user) {
    const [row] = await q(
      `INSERT INTO transactional_emails (user_id, "from", recipient, params, status, created_at)
       VALUES ($1, $2, $3, $4, $5, coalesce($6, now())) RETURNING id::text AS id, created_at`,
      [userId, DEFAULT_FROM, m.recipient, { from: DEFAULT_FROM, subject: 'Test', body: 'Test Body' }, m.status, createdAt ?? null],
    );
    return row as { id: string; created_at: Date };
  }
  const list = async (query = '') => {
    const res = await get(`${ENDPOINT}${query}`);
    return { status: res.status, body: (await res.json()) as { has_more: boolean; data: Record<string, unknown>[] } };
  };

  it('empty: 200 with has_more false and no data', async () => {
    expect(await list()).toStrictEqual({ status: 200, body: { has_more: false, data: [] } });
  });

  it('newest first by default, params included', async () => {
    const a = await insert(delivered);
    const b = await insert(accepted);
    const { body } = await list();
    expect(body.data.map((m) => m.id)).toStrictEqual([b.id, a.id]);
    expect(body.data[0]).toMatchObject({ recipient: accepted.recipient, from: DEFAULT_FROM, status: 'ACCEPTED', params: { subject: 'Test', body: 'Test Body' } });
  });

  it('bad query params are 400', async () => {
    for (const query of [
      '?limit=invalid', '?limit=1001', '?offset=blahblah', '?offset=-1', '?status=blacksheep', '?status=sent&status=delivered',
      '?created_at=haveyouanywool', '?created_at[gte]=20200101', '?sort_by=threebagsfull', `?sort_by=${encodeURIComponent('*created_at')}`,
      '?sort_by=created_at&sort_by=%2Bcreated_at',
    ]) {
      expect((await list(query)).status, query).toBe(400);
    }
  });

  it('limit and offset default to 10 and 0', async () => {
    for (let i = 0; i < 15; i++) await insert(delivered);
    const cases: [string, boolean, number][] = [['', true, 10], ['?offset=10', false, 5], ['?offset=15', false, 0], ['?limit=5', true, 5], ['?limit=15', false, 15]];
    for (const [query, hasMore, n] of cases) {
      const { body } = await list(query);
      expect([body.has_more, body.data.length], query).toStrictEqual([hasMore, n]);
    }
  });

  it('status filter is case-insensitive', async () => {
    for (const m of [delivered, accepted, sent]) for (let i = 0; i < 5; i++) await insert(m);
    for (const [query, status] of [['delivered', 'DELIVERED'], ['aCcEPteD', 'ACCEPTED'], ['SENT', 'SENT']]) {
      const { body } = await list(`?status=${query}`);
      expect(body.data).toHaveLength(5);
      for (const m of body.data) expect(m.status).toBe(status);
    }
  });

  it('created_at range filters; gt/lt win over gte/lte; repeated operators are 400', async () => {
    const now = Date.now();
    const m: Awaited<ReturnType<typeof insert>>[] = [];
    for (let i = 0; i < 10; i++) m.push(await insert(delivered, new Date(now - 100_000 + i * 1000)));
    const iso = (i: number) => m[i]!.created_at.toISOString();
    expect((await list(`?created_at[gte]=${iso(0)}&created_at[lte]=${iso(4)}`)).body.data).toHaveLength(5);
    expect((await list(`?created_at[gt]=${iso(0)}&created_at[lt]=${iso(4)}`)).body.data).toHaveLength(3);
    expect((await list(`?created_at[gte]=${iso(0)}&created_at[lte]=${iso(4)}&created_at[gte]=${iso(0)}`)).status).toBe(400);
    expect((await list(`?created_at[gt]=${iso(0)}&created_at[lt]=${iso(4)}&created_at[gte]=${iso(0)}`)).body.data).toHaveLength(3);
  });

  it('sort_by created_at is descending unless prefixed +', async () => {
    const now = Date.now();
    const m: Awaited<ReturnType<typeof insert>>[] = [];
    for (let i = 0; i < 10; i++) m.push(await insert(delivered, new Date(now - 100_000 + i * 1000)));
    for (const [query, first] of [['?sort_by=created_at', 9], [`?sort_by=${encodeURIComponent('+created_at')}`, 0], ['?sort_by=-created_at', 9]] as const) {
      const { body } = await list(query);
      expect(body.data[0]!.id, query).toBe(m[first]!.id);
    }
  });

  it('filters combine', async () => {
    const now = Date.now();
    const m: Awaited<ReturnType<typeof insert>>[] = [];
    for (let i = 0; i < 15; i++) m.push(await insert([delivered, sent, accepted][i % 3]!, new Date(now - 100_000 + i * 1000)));
    const r1 = await list(`?created_at[gte]=${m[0]!.created_at.toISOString()}&created_at[lte]=${m[4]!.created_at.toISOString()}&sort_by=created_at`);
    expect(r1.body.data.map((x) => x.id)).toStrictEqual([4, 3, 2, 1, 0].map((i) => m[i]!.id));
    const r2 = await list(`?status=delivered&sort_by=${encodeURIComponent('+created_at')}&limit=4`);
    expect([r2.body.has_more, r2.body.data.length]).toStrictEqual([true, 4]);
    expect(new Date(r2.body.data[3]!.created_at as string).getTime()).toBeGreaterThan(new Date(r2.body.data[2]!.created_at as string).getTime());
  });

  it('exclude_params leaves params out; tag filters', async () => {
    const { id } = await insert(delivered);
    await q(`UPDATE transactional_emails SET tag = 'otp' WHERE id = $1`, [id]);
    await insert(accepted);
    const { body } = await list('?exclude_params=true&tag=otp');
    expect(body.data).toHaveLength(1);
    expect(body.data[0]).not.toHaveProperty('params');
  });

  it("another officer's rows are not listed (L21)", async () => {
    await insert(delivered, undefined, other);
    expect((await list()).body.data).toHaveLength(0);
  });
});

describe('GET /v1/transactional/email/:emailId (1489-1548)', () => {
  const insert = async (userId: number) =>
    (
      await q(
        `INSERT INTO transactional_emails (user_id, "from", recipient, params, status) VALUES ($1, $2, 'recipient@agency.gov.sg', '{}', 'DELIVERED') RETURNING id::text AS id`,
        [userId, DEFAULT_FROM],
      )
    )[0]!.id as string;

  it("returns the officer's own message", async () => {
    const id = await insert(user);
    const res = await get(`${ENDPOINT}/${id}`);
    expect(res.status).toBe(200);
    expect((await json(res)).id).toBe(id);
  });

  it('404 with the pinned message when missing', async () => {
    const res = await get(`${ENDPOINT}/69`);
    expect(res.status).toBe(404);
    expect(await json(res)).toStrictEqual({ code: 'not_found', message: 'Email message with ID 69 not found.' });
  });

  it("404 for another officer's message (L21)", async () => {
    const id = await insert(user);
    const res = await get(`${ENDPOINT}/${id}`, otherKey);
    expect(res.status).toBe(404);
    expect((await json(res)).message).toBe(`Email message with ID ${id} not found.`);
  });

  it('a non-numeric id is 400 api_validation', async () => {
    const res = await get(`${ENDPOINT}/abc`);
    expect(res.status).toBe(400);
    expect((await json(res)).code).toBe('api_validation');
  });
});
