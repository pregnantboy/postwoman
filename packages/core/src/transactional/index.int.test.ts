import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppError } from '../errors.js';
import { createDb, createWriterDb, runMigrations, type Mail } from '../index.js';
import { applyEvents, redactBodies, send, type SendRequest, type TxEvent } from './index.js';

// S-082 send outcomes, idempotent replays and the 30-day body removal (SA-61 §4.5, §4.7, §4.10) as server_user.
let pgc: TestPostgres;
let app: ReturnType<typeof createDb>;
let user: number;
let key: number;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const sent: Mail[] = [];
/** What the next mailer.send does; default: accept. */
let next: () => Promise<void> = async () => {};
const mailer = { send: async (m: Mail) => (await next(), void sent.push(m)) };

beforeAll(async () => {
  pgc = await startPostgres();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 6, DB_READ_POOL_MAX: 1 });
  [{ id: user }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id::int AS id`);
  [{ id: key }] = await q(
    `INSERT INTO api_keys (user_id, label, client_id, secret_hash, last_five, valid_until) VALUES ($1, 'k', 'c', 'h', '12345', now() + interval '1 day') RETURNING id::int AS id`,
    [user],
  );
});

afterAll(async () => {
  await app?.end();
  await pgc?.container.stop();
});

beforeEach(async () => {
  sent.length = 0;
  next = async () => {};
  await q(`DELETE FROM transactional_emails`);
});

const request: SendRequest = {
  recipient: 'r@agency.gov.sg', subject: 'Hi', body: '<p>Hi</p>', from: 'Postman <info@mail.postman.gov.sg>', replyTo: null,
  classification: null, tag: null, cc: [], bcc: [], disableTracking: false,
};
const go = (idempotencyKey: string | null = 'k1') =>
  send({ db: app.db, mailer, allowlist: null }, { userId: user, userEmail: 'a@moh.gov.sg', apiKeyId: key, idempotencyKey, request });
const sesError = (name: string, extra: object = {}) => Object.assign(new Error(name), { name, ...extra });
const row = async () => (await q(`SELECT status, error_code, api_key_id::int AS key FROM transactional_emails`))[0];

describe('SES outcomes (SA-61 §4.7)', () => {
  it('accepted: ACCEPTED with the key that sent it; tags and reply_to default', async () => {
    const res = await go(null);
    expect(res.status).toBe('ACCEPTED');
    expect(await row()).toStrictEqual({ status: 'ACCEPTED', error_code: null, key });
    expect(sent[0]).toMatchObject({ replyTo: 'a@moh.gov.sg', tags: { kind: 'transactional', transactional_id: res.id }, transactional: { disableTracking: false } });
  });

  it.each([
    ['ses_busy (no token in 2 s)', new AppError(503, 'ses_busy', 'busy')],
    ['throttled', sesError('TooManyRequestsException')],
    ['SES 5xx', sesError('InternalFailure', { $metadata: { httpStatusCode: 500 } })],
    ['connection refused', sesError('Error', { code: 'ECONNREFUSED' })],
  ])('%s: 503 service_unavailable, row "Error 503: Not sent"', async (_name, err) => {
    next = () => Promise.reject(err);
    await expect(go()).rejects.toMatchObject({ status: 503, code: 'service_unavailable', extra: { retryAfterSeconds: 1 } });
    expect(await row()).toMatchObject({ status: 'UNSENT', error_code: 'Error 503: Not sent' });
  });

  it('rejected for good: 500, row names the SES error; a replay is the same 500 and never sends', async () => {
    next = () => Promise.reject(sesError('MessageRejected'));
    await expect(go()).rejects.toThrow('transactional send failed');
    expect(await row()).toMatchObject({ error_code: 'Error 500: MessageRejected' });
    next = async () => {};
    await expect(go()).rejects.toThrow('transactional send failed');
    expect(sent).toHaveLength(0);
  });

  it('ambiguous (request timeout): 500 Unconfirmed, never retried by a replay', async () => {
    next = () => Promise.reject(sesError('TimeoutError', { code: 'ETIMEDOUT' }));
    await expect(go()).rejects.toThrow('transactional send failed');
    expect(await row()).toMatchObject({ status: 'UNSENT', error_code: 'Error 500: Unconfirmed' });
    next = async () => {};
    await expect(go()).rejects.toThrow('transactional send failed');
    expect(sent).toHaveLength(0);
  });
});

it('ses_busy keeps its limiter for the ses_busy metric', async () => {
  next = () => Promise.reject(Object.assign(new AppError(503, 'ses_busy', 'busy'), { limiter: 'ses_tx' }));
  await expect(go()).rejects.toMatchObject({ status: 503, code: 'service_unavailable', limiter: 'ses_tx' });
});

describe('Idempotency-Key replays (SA-61 §4.5; L24)', () => {
  it('a replay of "Not sent" sends again on the same row', async () => {
    next = () => Promise.reject(new AppError(503, 'ses_busy', 'busy'));
    await expect(go()).rejects.toMatchObject({ status: 503 });
    next = async () => {};
    const res = await go();
    expect(res.status).toBe('ACCEPTED');
    expect(sent).toHaveLength(1);
    expect(await q(`SELECT 1 FROM transactional_emails`)).toHaveLength(1);
  });

  it('two concurrent replays of a "Not sent" row: exactly one sends, the other is 409 in progress', async () => {
    next = () => Promise.reject(new AppError(503, 'ses_busy', 'busy'));
    await expect(go()).rejects.toMatchObject({ status: 503 });
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    next = () => held;
    const results = Promise.allSettled([go(), go()]);
    await new Promise((r) => setTimeout(r, 200));
    release();
    const [a, b] = await results;
    const outcomes = [a, b].map((r) => (r.status === 'fulfilled' ? 'sent' : (r.reason as AppError).code)).sort();
    expect(outcomes).toStrictEqual(['idempotency_in_progress', 'sent']);
    expect(sent).toHaveLength(1);
  });

  it('many concurrent first requests with one key: one row, one send (L24)', async () => {
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => go()));
    expect(sent).toHaveLength(1);
    expect(await q(`SELECT 1 FROM transactional_emails`)).toHaveLength(1);
    for (const r of results) if (r.status === 'rejected') expect((r.reason as AppError).code).toBe('idempotency_in_progress');
  });

  it('without a key, the same request twice is two emails (legacy)', async () => {
    await go(null);
    await go(null);
    expect(sent).toHaveLength(2);
  });
});

describe('redactBodies (D-022, SA-61 §4.10; L27)', () => {
  it('removes subject and body from rows older than 30 days, in batches; addresses and the rest stay', async () => {
    const params = JSON.stringify({ subject: 's', body: 'b', from: 'Postman <info@mail.postman.gov.sg>', reply_to: 'x@y.com' });
    for (const days of [31, 31, 31, 29]) {
      await q(`INSERT INTO transactional_emails (user_id, recipient, params, status, created_at) VALUES ($1, 'r@x.com', $2, 'DELIVERED', now() - make_interval(days => $3))`, [user, params, days]);
    }
    expect(await redactBodies(app.db, 2)).toBe(3);
    const rows = await q(`SELECT params, recipient, body_deleted_at IS NOT NULL AS gone FROM transactional_emails ORDER BY created_at`);
    for (const r of rows.slice(0, 3)) expect(r).toStrictEqual({ params: { from: 'Postman <info@mail.postman.gov.sg>', reply_to: 'x@y.com' }, recipient: 'r@x.com', gone: true });
    expect(rows[3]).toMatchObject({ params: { subject: 's', body: 'b' }, gone: false });
    expect(await redactBodies(app.db)).toBe(0);
  });
});

describe('applyEvents (SA-61 §4.9)', () => {
  let n = 0;
  const ev = (id: number, type: string, extra: Partial<TxEvent> = {}): TxEvent => ({
    type, transactionalId: id, providerEventId: `${type}:${++n}`, occurredAt: new Date(Date.now() + n * 1000), raw: {}, recipients: ['r@agency.gov.sg'], ...extra,
  });
  const at = async (id: number) => (await q(`SELECT status, error_code, error_sub_type, sent_at IS NOT NULL AS sent, delivered_at IS NOT NULL AS delivered FROM transactional_emails WHERE id = $1`, [id]))[0];
  const accepted = async () => Number((await go(null)).id);

  it('Send, Delivery, Open move forward; a late Delivery never undoes a Bounce', async () => {
    const id = await accepted();
    await applyEvents(app.db, [ev(id, 'Send'), ev(id, 'Delivery')]);
    expect(await at(id)).toMatchObject({ status: 'DELIVERED', sent: true, delivered: true });
    await applyEvents(app.db, [ev(id, 'Open')]);
    expect((await at(id)).status).toBe('OPENED');
    const b = await accepted();
    const r = await applyEvents(app.db, [ev(b, 'Bounce', { bounceType: 'Permanent', subType: 'General' }), ev(b, 'Delivery')]);
    // Who sent it, for tx_hard_bounce (SA-61 §4.7).
    expect(r.hardBounced).toStrictEqual([{ userId: user, apiKeyId: key }]);
    expect(await at(b)).toMatchObject({ status: 'BOUNCED', error_code: 'Hard bounce', error_sub_type: 'General' });
  });

  it('Delivery, Bounce and Complaint count only for the main recipient; Open not after an error', async () => {
    const id = await accepted();
    await applyEvents(app.db, [ev(id, 'Bounce', { bounceType: 'Transient', recipients: ['cc@agency.gov.sg'] })]);
    expect((await at(id)).status).toBe('ACCEPTED');
    expect((await applyEvents(app.db, [ev(id, 'Complaint', { feedbackType: 'abuse', subType: null })])).complained).toStrictEqual([{ userId: user, apiKeyId: key }]);
    expect(await at(id)).toMatchObject({ status: 'COMPLAINT', error_code: 'abuse' });
  });

  it('an event settles an Unconfirmed row; a replayed event changes nothing', async () => {
    next = () => Promise.reject(sesError('TimeoutError'));
    await expect(go('u1')).rejects.toThrow();
    const [{ id }] = await q(`SELECT id::int AS id FROM transactional_emails`);
    const delivered = ev(id, 'Delivery');
    await applyEvents(app.db, [delivered]);
    expect(await at(id)).toMatchObject({ status: 'DELIVERED', error_code: null });
    await q(`UPDATE transactional_emails SET status = 'ACCEPTED'`);
    await applyEvents(app.db, [delivered]);
    expect((await at(id)).status).toBe('ACCEPTED');
  });

  it('a row never sent (a 400 code) or missing is unmatched', async () => {
    const [{ id }] = await q(`INSERT INTO transactional_emails (user_id, recipient, params, status, error_code) VALUES ($1, 'r@agency.gov.sg', '{}', 'UNSENT', 'Error 400: Blacklisted recipient') RETURNING id::int AS id`, [user]);
    expect(await applyEvents(app.db, [ev(id, 'Delivery'), ev(999_999, 'Delivery')])).toStrictEqual({ unmatched: 2, hardBounced: [], complained: [] });
    expect((await at(id)).status).toBe('UNSENT');
  });
});
