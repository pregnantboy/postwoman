import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { buildEmail, createDb, createRedis, createWriterDb, loadConfig, runMigrations, type Config, type Mail, type Mailer } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { SESSION_COOKIE } from './auth.js';

// S-010 / S-011 against real Postgres and Redis, as server_user. Mail goes to an in-memory mailer.
let pgc: TestPostgres;
let redisStop: () => Promise<unknown>;
let redisUrl: string;
let db: ReturnType<typeof createDb>;
let redis: ReturnType<typeof createRedis>;
let server: Server | undefined;
let logs: string[] = [];
const mail: Mail[] = [];

beforeAll(async () => {
  pgc = await startPostgres();
  const r = await startRedis();
  redisUrl = r.url;
  redisStop = () => r.container.stop();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  db = createDb({ DATABASE_URL: pgc.url('server_user'), DATABASE_READ_URL: pgc.url('server_user'), DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  redis = createRedis(redisUrl);
});

afterAll(async () => {
  redis?.disconnect();
  await db?.end();
  await redisStop?.();
  await pgc?.container.stop();
});

beforeEach(async () => {
  await redis.flushall();
  mail.length = 0;
  logs = [];
});
afterEach(() => server?.close());

function start(env: Record<string, string> = {}) {
  const config: Config = loadConfig({ DATABASE_URL: pgc.url('server_user'), ...env });
  const mailer: Mailer = { send: async (m) => void mail.push(m) };
  const logger = pino({ level: 'info' }, { write: (s: string) => logs.push(s) });
  server = createApp({ logger, auth: { db: db.db, dbRead: db.dbRead, redis, mailer, config } }).listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-postwoman-csrf': '1', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return { call, base };
}

const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows;
const lastCode = () => /<b>([A-Z2-9]{8})<\/b>/.exec(mail.at(-1)?.html ?? '')?.[1] ?? '';
const cookieOf = (res: Response) => /__Host-pw_sess=([^;]+)/.exec(res.headers.get('set-cookie') ?? '')?.[1] ?? '';
const withCookie = (id: string) => ({ cookie: `${SESSION_COOKIE}=${id}` });
const wrong = (code: string) => (code[0] === 'A' ? 'B' : 'A') + code.slice(1);

async function signIn(call: ReturnType<typeof start>['call'], email = 'officer@open.gov.sg') {
  expect((await call('POST', '/api/auth/otp', { email })).status).toBe(200);
  const res = await call('POST', '/api/auth/login', { email, otp: lastCode() });
  expect(res.status).toBe(200);
  return cookieOf(res);
}

describe('OTP login (S-010)', () => {
  it('happy path: code by mail, user row on first login, audit row, host-only Secure cookie', async () => {
    const { call } = start();
    const sent = await call('POST', '/api/auth/otp', { email: ' New.Officer@MOH.GOV.SG ' });
    expect(sent.status).toBe(200);
    expect(await sent.json()).toMatchObject({ email: 'new.officer@moh.gov.sg', resendAfterSeconds: 30 });
    expect(mail).toHaveLength(1);
    expect(mail[0]!.to).toBe('new.officer@moh.gov.sg');
    // D-089: the From line reads "Postman" at the one bare sender address.
    expect(buildEmail('donotreply@postman.gov.sg', mail[0]!).FromEmailAddress).toBe('"Postman" <donotreply@postman.gov.sg>');
    // D-092: the product is "Postman" in everything the officer reads (SA-29 S6).
    expect(mail[0]!.subject).toMatch(/^One-Time Password \(OTP\) for Postman - [A-Z0-9]{8}$/);
    expect(JSON.stringify(mail[0])).not.toMatch(/postwoman/i);
    // K3 (SA-58 G1): no List-Unsubscribe or List-Unsubscribe-Post on a sign-in code; only campaign mail has them.
    expect(buildEmail('donotreply@postman.gov.sg', mail[0]!).Content!.Simple!.Headers).toBeUndefined();
    const code = lastCode();
    expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);

    // Lower-case with spaces, as an officer may paste it (J13).
    const res = await call('POST', '/api/auth/login', { email: 'new.officer@moh.gov.sg', otp: ` ${code.slice(0, 4).toLowerCase()} ${code.slice(4)} ` });
    expect(res.status).toBe(200);
    const setCookie = res.headers.get('set-cookie')!;
    expect(setCookie).toMatch(/^__Host-pw_sess=[\w-]{43}; Path=\/; HttpOnly; Secure; SameSite=Lax$/);
    const { user } = (await res.json()) as { user: { id: number; email: string } };
    expect(user.email).toBe('new.officer@moh.gov.sg');

    const session = await call('GET', '/api/auth/session', undefined, withCookie(cookieOf(res)));
    expect(session.status).toBe(200);
    expect(session.headers.get('cache-control')).toBe('no-store');
    expect(await session.json()).toEqual({ user });
    expect(await q(`SELECT 1 FROM audit_log WHERE action = 'auth.login' AND actor_user_id = $1`, [user.id])).toHaveLength(1);
    expect(logs.join('')).not.toContain(code);
    expect(JSON.stringify(await redis.keys('*'))).not.toContain('moh.gov.sg'); // keys hold hashes (R-5)
  });

  it.each(['someone@evilgov.sg', 'a@gov.sg.example.com', 'x@moh.gov.sg.', 'a@b@moh.gov.sg', 'a@mоh.gov.sg', 'not-an-email'])(
    'refuses %s before any per-email key exists',
    async (email) => {
      const { call } = start();
      const res = await call('POST', '/api/auth/otp', { email });
      expect(res.status).toBe(400);
      expect(['invalid_email', 'not_gov_sg']).toContain(((await res.json()) as { code: string }).code);
      const keys = await redis.keys('*');
      expect(keys).toHaveLength(1);
      expect(keys[0]).toMatch(/^rl:otp:send:ip:/);
      expect(mail).toHaveLength(0);
    },
  );

  it('accepts gov.sg itself and any subdomain', async () => {
    const { call } = start();
    for (const email of ['a@gov.sg', 'b@x.y.gov.sg']) expect((await call('POST', '/api/auth/otp', { email })).status).toBe(200);
  });

  it('wrong code counts down 3, 2, 1, then the code is gone', async () => {
    const { call } = start();
    await call('POST', '/api/auth/otp', { email: 'a@moh.gov.sg' });
    const code = lastCode();
    const tries = [];
    for (let i = 0; i < 4; i++) tries.push(await (await call('POST', '/api/auth/login', { email: 'a@moh.gov.sg', otp: wrong(code) })).json());
    expect(tries).toMatchObject([
      { code: 'otp_wrong', triesLeft: 3 },
      { code: 'otp_wrong', triesLeft: 2 },
      { code: 'otp_wrong', triesLeft: 1 },
      { code: 'otp_expired' },
    ]);
    expect((await call('POST', '/api/auth/login', { email: 'a@moh.gov.sg', otp: code })).status).toBe(401);
    const failed = await q(`SELECT details FROM audit_log WHERE action = 'auth.login_failed' AND details->>'email' = 'a@moh.gov.sg'`);
    expect(failed.length).toBeGreaterThanOrEqual(4);
    expect(JSON.stringify(failed)).not.toContain(code);
  });

  it('20 parallel wrong guesses: at most 4 are evaluated (atomic tries, SA F3)', async () => {
    const { call } = start();
    await call('POST', '/api/auth/otp', { email: 'b@moh.gov.sg' });
    const code = lastCode();
    const results = await Promise.all(
      Array.from({ length: 20 }, async () => ((await (await call('POST', '/api/auth/login', { email: 'b@moh.gov.sg', otp: wrong(code) })).json()) as { code: string }).code),
    );
    expect(results.filter((c) => c === 'otp_wrong').length).toBeLessThanOrEqual(3);
    expect(results.every((c) => c === 'otp_wrong' || c === 'otp_expired')).toBe(true);
    expect((await call('POST', '/api/auth/login', { email: 'b@moh.gov.sg', otp: code })).status).toBe(401);
  });

  it('2 parallel correct submits give exactly one session', async () => {
    const { call } = start();
    await call('POST', '/api/auth/otp', { email: 'c@moh.gov.sg' });
    const code = lastCode();
    const statuses = await Promise.all([0, 1].map(async () => (await call('POST', '/api/auth/login', { email: 'c@moh.gov.sg', otp: code })).status));
    expect(statuses.sort()).toEqual([200, 401]);
  });

  it('resend waits 30 s; a new code replaces the old one', async () => {
    const { call } = start();
    await call('POST', '/api/auth/otp', { email: 'd@moh.gov.sg' });
    const first = lastCode();
    const again = await call('POST', '/api/auth/otp', { email: 'd@moh.gov.sg' });
    expect(again.status).toBe(429);
    expect(mail).toHaveLength(1); // no new mail for the early resend
    const body = (await again.json()) as { code: string; retryAfterSeconds: number; expiresAt: number };
    expect(body).toMatchObject({ code: 'otp_resend_wait', retryAfterSeconds: 30 });
    expect(body.expiresAt - Date.now()).toBeGreaterThan(9 * 60_000); // the earlier code's expiry (J13)
    expect(Number(again.headers.get('retry-after'))).toBe(30);
    // Age the code past the wait, then resend.
    const [key] = await redis.keys('otp:*');
    await redis.hset(key!, 'created', Date.now() - 31_000);
    expect((await call('POST', '/api/auth/otp', { email: 'd@moh.gov.sg' })).status).toBe(200);
    expect(lastCode()).not.toBe(first);
    expect((await call('POST', '/api/auth/login', { email: 'd@moh.gov.sg', otp: first })).status).toBe(401);
  });

  it('per email: 5 sends an hour, and failed checks count across codes', async () => {
    const { call } = start({ OTP_EMAIL_FAILS_PER_HOUR: '3' });
    const codes = [];
    for (let i = 0; i < 6; i++) {
      const [key] = await redis.keys('otp:*');
      if (key) await redis.hset(key, 'created', 0); // skip the 30 s wait
      codes.push((await call('POST', '/api/auth/otp', { email: 'e@moh.gov.sg' })).status);
    }
    expect(codes).toEqual([200, 200, 200, 200, 200, 429]);
    for (let i = 0; i < 3; i++) await call('POST', '/api/auth/login', { email: 'e@moh.gov.sg', otp: 'AAAAAAAA' });
    const blocked = await call('POST', '/api/auth/login', { email: 'e@moh.gov.sg', otp: lastCode() });
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toMatchObject({ code: 'rate_limited' });
  });

  it('per IP: a flood leaves no per-email or otp: keys, and a forged X-Forwarded-For is ignored', async () => {
    const { call } = start({ OTP_IP_SENDS_PER_15_MIN: '2' });
    expect((await call('POST', '/api/auth/otp', { email: 'f1@moh.gov.sg' })).status).toBe(200);
    expect((await call('POST', '/api/auth/otp', { email: 'f2@moh.gov.sg' })).status).toBe(200);
    const before = (await redis.keys('*')).sort();
    const res = await call('POST', '/api/auth/otp', { email: 'f3@moh.gov.sg' }, { 'x-forwarded-for': '198.51.100.7' });
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toMatch(/^\d+$/);
    expect((await redis.keys('*')).sort()).toEqual(before);
  });

  it('global ceiling (D-056) answers 429 for new sends', async () => {
    const { call } = start({ OTP_GLOBAL_SENDS_PER_10_MIN: '2' });
    const statuses = [];
    for (const email of ['g1@moh.gov.sg', 'g2@moh.gov.sg', 'g3@moh.gov.sg']) statuses.push((await call('POST', '/api/auth/otp', { email })).status);
    expect(statuses).toEqual([200, 200, 429]);
    // Structured lines for the infra §7 alarms: two sends, one ceiling hit; no address or IP in them.
    type Line = { event?: string; limiter?: string; service?: string; _aws?: { CloudWatchMetrics: { Namespace: string; Dimensions: string[][]; Metrics: { Name: string }[] }[] } };
    const lines = logs.map((l) => JSON.parse(l) as Line);
    expect(lines.filter((l) => l.event === 'otp_sent')).toHaveLength(2);
    const limited = lines.filter((l) => l.event === 'rate_limited');
    expect(limited).toMatchObject([
      { service: 'api', limiter: 'global', rate_limited: 1, _aws: { CloudWatchMetrics: [{ Namespace: 'Postwoman', Dimensions: [['service', 'limiter']], Metrics: [{ Name: 'rate_limited', Unit: 'Count' }] }] } },
    ]);
    expect(logs.join('')).not.toContain('g3@moh.gov.sg');
  });

  it('serves the contact and legal URLs the pages link to (D-058, D-077)', async () => {
    const { call } = start({ CONTACT_URL: 'https://go.gov.sg/postman-contact-us' });
    expect(await (await call('GET', '/api/auth/config')).json()).toEqual({
      contactUrl: 'https://go.gov.sg/postman-contact-us',
      termsUrl: 'https://go.gov.sg/postman-legal-tnc',
      privacyUrl: 'https://go.gov.sg/postman-privacy',
      feedbackUrl: 'https://form.gov.sg/6465cefc1e7d8b0012576d6a?6357af36c23cd700125f9d7c=',
      guideUrl: 'https://postman-v1.guides.gov.sg',
      recipientAllowlist: false,
      singpassVerifiedEmail: false, // S-158: off unless set
      demo: false, // S-160: off unless set
    });
    // An allowlist other than `*` turns on the send dialog's Test environment notice (D-102 (4)).
    for (const [RECIPIENT_ALLOWLIST, recipientAllowlist] of [['*@simulator.amazonses.com', true], ['*', false]] as const) {
      server?.close();
      const { call: env } = start({ RECIPIENT_ALLOWLIST });
      expect(await (await env('GET', '/api/auth/config')).json()).toMatchObject({ recipientAllowlist });
    }
  });

  it('clicks inside the resend wait use none of the hourly or global budget (SA S3)', async () => {
    const { call } = start();
    await call('POST', '/api/auth/otp', { email: 'v@moh.gov.sg' });
    for (let i = 0; i < 6; i++) expect((await call('POST', '/api/auth/otp', { email: 'v@moh.gov.sg' })).status).toBe(429);
    const [sends] = await redis.keys('rl:otp:send:email:*');
    expect(await redis.get(sends!)).toBe('1');
    expect(await redis.get('rl:otp:send:global')).toBe('1');
  });

  it('a resend-wait 429 is not counted as rate_limited', async () => {
    const { call } = start();
    await call('POST', '/api/auth/otp', { email: 'w@moh.gov.sg' });
    expect((await call('POST', '/api/auth/otp', { email: 'w@moh.gov.sg' })).status).toBe(429);
    expect(logs.filter((l) => l.includes('"event":"rate_limited"'))).toEqual([]);
  });

  it('checks the CSRF header on the pre-session routes too', async () => {
    const { base } = start();
    const res = await fetch(`${base}/api/auth/otp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'a@moh.gov.sg' }) });
    expect(res.status).toBe(403);
    expect(mail).toHaveLength(0);
  });

  it('a disabled user can not sign in (D-058: ops may set disabled_at by SQL)', async () => {
    const { call } = start();
    await q(`INSERT INTO users (email, disabled_at) VALUES ('gone@moh.gov.sg', now())`);
    await call('POST', '/api/auth/otp', { email: 'gone@moh.gov.sg' });
    const res = await call('POST', '/api/auth/login', { email: 'gone@moh.gov.sg', otp: lastCode() });
    expect(res.status).toBe(403);
    expect(res.headers.get('set-cookie')).toBeNull();
  });
});

describe('sessions and logout (S-011)', () => {
  it('login rotates the session id; the old one is dead (fixation, SA F13)', async () => {
    const { call } = start();
    const first = await signIn(call, 'h@moh.gov.sg');
    await call('POST', '/api/auth/otp', { email: 'h@moh.gov.sg' });
    const res = await call('POST', '/api/auth/login', { email: 'h@moh.gov.sg', otp: lastCode() }, withCookie(first));
    const second = cookieOf(res);
    expect(second).not.toBe(first);
    expect((await call('GET', '/api/auth/session', undefined, withCookie(first))).status).toBe(401);
    expect((await call('GET', '/api/auth/session', undefined, withCookie(second))).status).toBe(200);
  });

  it('polling does not extend the idle timeout; "Stay signed in" does (D-054 (3))', async () => {
    const { call } = start();
    const id = await signIn(call, 'i@moh.gov.sg');
    const [key] = await redis.keys('sess:*');
    await redis.hset(key!, 's', Date.now() - 20 * 60_000); // last activity 20 min ago
    const idleAt = async (method: string) =>
      Number((await call(method, '/api/auth/session', undefined, withCookie(id))).headers.get('x-session-idle-expires-at'));
    const polled = await idleAt('GET');
    expect(polled - Date.now()).toBeLessThan(11 * 60_000);
    expect(await redis.pttl(key!)).toBeGreaterThan(29 * 60_000); // TTL untouched by the poll
    await redis.pexpire(key!, polled - Date.now());
    expect(await redis.pttl(key!)).toBeLessThan(11 * 60_000);
    const stayed = await idleAt('POST');
    expect(stayed - Date.now()).toBeGreaterThan(29 * 60_000);
    expect(await redis.pttl(key!)).toBeGreaterThan(29 * 60_000);
  });

  it('ends after 30 minutes idle and after 12 hours however active', async () => {
    const { call } = start();
    const idle = await signIn(call, 'j@moh.gov.sg');
    const [idleKey] = await redis.keys('sess:*');
    await redis.hset(idleKey!, 's', Date.now() - 31 * 60_000);
    expect((await call('GET', '/api/auth/session', undefined, withCookie(idle))).status).toBe(401);

    const old = await signIn(call, 'k@moh.gov.sg');
    const [oldKey] = await redis.keys('sess:*');
    await redis.hset(oldKey!, 'c', Date.now() - 12 * 60 * 60_000 - 1000);
    const res = await call('POST', '/api/auth/session', undefined, withCookie(old)); // "Stay signed in" can't pass it
    expect(res.status).toBe(401);
  });

  it('caps the idle expiry at the 12-hour limit', async () => {
    const { call } = start();
    const id = await signIn(call, 'l@moh.gov.sg');
    const [key] = await redis.keys('sess:*');
    const created = Date.now() - 12 * 60 * 60_000 + 5 * 60_000;
    await redis.hset(key!, 'c', created);
    const res = await call('POST', '/api/auth/session', undefined, withCookie(id));
    expect(Number(res.headers.get('x-session-idle-expires-at'))).toBe(Number(res.headers.get('x-session-absolute-expires-at')));
    expect(Number(res.headers.get('x-session-absolute-expires-at'))).toBe(created + 12 * 60 * 60_000);
  });

  it('logout is a POST with the CSRF header, ends the session and clears the cookie', async () => {
    const { call, base } = start();
    const id = await signIn(call, 'm@moh.gov.sg');
    expect((await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: withCookie(id) })).status).toBe(403);
    expect((await fetch(`${base}/api/auth/logout`, { headers: withCookie(id) })).status).toBe(404);
    const res = await call('POST', '/api/auth/logout', undefined, withCookie(id));
    expect(res.status).toBe(204);
    expect(res.headers.get('set-cookie')).toMatch(/^__Host-pw_sess=; Path=\/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=Lax$/);
    expect((await call('GET', '/api/auth/session', undefined, withCookie(id))).status).toBe(401);
    expect(await redis.keys('sess:*')).toEqual([]);
  });

  it('logout ends this session only; there is no logout-everywhere (D-076)', async () => {
    const { call } = start();
    const a = await signIn(call, 'n@moh.gov.sg');
    const b = await signIn(call, 'n@moh.gov.sg'); // a second device
    expect((await call('POST', '/api/auth/logout-everywhere', undefined, withCookie(a))).status).toBe(404);
    expect((await call('POST', '/api/auth/logout', undefined, withCookie(a))).status).toBe(204);
    expect((await call('GET', '/api/auth/session', undefined, withCookie(a))).status).toBe(401);
    expect((await call('GET', '/api/auth/session', undefined, withCookie(b))).status).toBe(200);
  });

  it('a user disabled by ops SQL loses access on the next request (SA F19)', async () => {
    const { call } = start();
    const id = await signIn(call, 'p@moh.gov.sg');
    await q(`UPDATE users SET disabled_at = now() WHERE email = 'p@moh.gov.sg'`);
    expect((await call('GET', '/api/auth/session', undefined, withCookie(id))).status).toBe(401);
    expect(await redis.keys('sess:*')).toEqual([]);
  });
});
