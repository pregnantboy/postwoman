import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createDb, createRedis, createWriterDb, loadConfig, runMigrations, suppression } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';

// The citizen unsubscribe URL against real Postgres and Redis (S-070, D-147 (1), SA-53 §4-§6). No
// cookie and no CSRF header anywhere: a citizen and a mail client have neither.
let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let db: ReturnType<typeof createDb>;
let redis: ReturnType<typeof createRedis>;
let server: Server;
let base: string;
let owner: number;
let campaign: number;
const config = loadConfig({ DATABASE_URL: 'postgres://x@localhost/x', APP_ORIGIN: 'https://pw.example.gov.sg' });
const keys = suppression.parseTokenKeys(config.UNSUBSCRIBE_TOKEN_KEYS);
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
  [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
  [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, status) VALUES ($1, 'Flu', 'sent') RETURNING id`, [owner]);
  const mailer = { send: async () => {} };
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
  await redis.flushall();
  await q(`DELETE FROM suppressions`);
});

const token = (recipient = 'tan@example.com') =>
  suppression.mintToken(keys, { scopeType: 'officer', scopeId: Number(owner), campaignId: Number(campaign), deliveryId: 5, recipient });
const url = (t: string) => `${base}/unsubscribe?t=${t}`;
const form = (t: string, fields: Record<string, string>) =>
  fetch(url(t), { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields).toString() });
const state = async (res: Response) => [res.status, /data-state="([^"]+)"/.exec(await res.text())?.[1]];
const active = async () => (await q(`SELECT via, reason, reason_detail FROM suppressions WHERE lifted_at IS NULL ORDER BY id`)) as { via: string }[];

describe('/unsubscribe (S-070)', () => {
  it('GET shows the page and changes nothing: landing, then already; HTML, no-store, noindex, no script', async () => {
    const t = token();
    const res = await fetch(`${url(t)}&utm_source=scanner`);
    expect(res.headers.get('content-type')).toMatch(/^text\/html/);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(res.headers.get('content-security-policy')).not.toContain('script-src');
    expect(await state(res)).toEqual([200, 'landing']);
    expect(await state(await fetch(url(t)))).toEqual([200, 'landing']);
    expect(await active()).toEqual([]);
    await form(t, { action: 'unsubscribe' });
    expect(await state(await fetch(url(t)))).toEqual([200, 'already']);
  });

  it('RFC 8058 one-click: any other POST body, no cookie, no CSRF, 200 text, never a redirect; repeats 200', async () => {
    const t = token();
    const click = await fetch(url(t), { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' });
    expect([click.status, click.headers.get('content-type')]).toEqual([200, 'text/plain; charset=utf-8']);
    expect(await active()).toEqual([{ via: 'one_click', reason: null, reason_detail: null }]);
    const multipart = new FormData();
    multipart.set('List-Unsubscribe', 'One-Click');
    expect((await fetch(url(t), { method: 'POST', body: multipart })).status).toBe(200);
    expect((await fetch(url(token('lim@example.com')), { method: 'POST' })).status).toBe(200);
    expect(await active()).toHaveLength(2);
    expect((await q(`SELECT action FROM audit_log WHERE action = 'citizen.one_click_unsubscribed'`)).length).toBeGreaterThanOrEqual(2);
  });

  it('the page: unsubscribe, the optional reason, subscribe me back, each answered by the next state (D-022)', async () => {
    const t = token();
    expect(await state(await form(t, { action: 'unsubscribe' }))).toEqual([200, 'unsubscribed']);
    expect(await state(await form(t, { action: 'unsubscribe' }))).toEqual([200, 'already']);
    expect(await active()).toEqual([{ via: 'link', reason: null, reason_detail: null }]);
    expect(await state(await form(t, { action: 'reason' }))).toEqual([400, 'reason-none']);
    expect(await state(await form(t, { action: 'reason', reason: 'bogus' }))).toEqual([400, 'reason-none']);
    expect(await state(await form(t, { action: 'reason', reason: 'other', other: '   ' }))).toEqual([400, 'reason-error']);
    expect(await state(await form(t, { action: 'reason', reason: 'other', other: 'x'.repeat(501) }))).toEqual([400, 'reason-error']);
    expect(await state(await form(t, { action: 'reason', reason: 'other', other: '  Twice a week ' }))).toEqual([200, 'reason-thanks']);
    expect(await active()).toEqual([{ via: 'link', reason: 'other', reason_detail: 'Twice a week' }]);
    expect(await state(await form(t, { action: 'resubscribe' }))).toEqual([200, 'subscribed']);
    expect(await state(await form(t, { action: 'resubscribe' }))).toEqual([200, 'subscribed']);
    expect(await active()).toEqual([]);
    // The old reason form after subscribing back (SA-53 §5).
    expect(await state(await form(t, { action: 'reason', reason: 'spam' }))).toEqual([409, 'subscribed']);
  });

  it('a bad or cut-off token is the invalid page (or 400 text for one-click), and 30 of them per IP per 15 min (SA-53 §6)', async () => {
    const t = token();
    expect(await state(await fetch(url(t.slice(0, -4))))).toEqual([400, 'invalid']);
    expect(await state(await fetch(`${base}/unsubscribe`))).toEqual([400, 'invalid']);
    expect(await state(await form('nope', { action: 'unsubscribe' }))).toEqual([400, 'invalid']);
    const click = await fetch(url('nope'), { method: 'POST', body: 'List-Unsubscribe=One-Click' });
    expect([click.status, click.headers.get('content-type')]).toEqual([400, 'text/plain; charset=utf-8']);
    for (let i = 4; i < 30; i++) await fetch(url('nope'));
    const limited = await fetch(url('nope'));
    expect(limited.headers.get('retry-after')).toMatch(/^\d+$/);
    expect(await state(limited)).toEqual([429, 'rate-limited']);
    expect(await active()).toEqual([]);
    // A good link still works for this IP.
    expect(await state(await fetch(url(t)))).toEqual([200, 'landing']);
  });

  it('page actions are limited per IP; valid one-click never is (Gmail and Yahoo post from shared IPs)', async () => {
    await redis.set('rl:unsub:ip:127.0.0.1', '300', 'PX', 60_000);
    await redis.set('rl:unsub:ip:::ffff:127.0.0.1', '300', 'PX', 60_000);
    const t = token();
    const res = await form(t, { action: 'unsubscribe' });
    expect(res.headers.get('retry-after')).toMatch(/^\d+$/);
    expect(await state(res)).toEqual([429, 'rate-limited']);
    expect(await active()).toEqual([]);
    expect((await fetch(url(t), { method: 'POST', body: 'List-Unsubscribe=One-Click' })).status).toBe(200);
    expect(await active()).toHaveLength(1);
  });

  it('/unsubscribe/test is a fixed page that writes nothing; other /unsubscribe paths are not the SPA', async () => {
    expect(await state(await fetch(`${base}/unsubscribe/test`))).toEqual([200, 'test']);
    expect((await fetch(`${base}/unsubscribe/v2`)).status).toBe(404);
    expect(await active()).toEqual([]);
  });
});
