import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createDb, createRedis, createWriterDb, loadConfig, runMigrations, suppression, type DbWriter, type Redis } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { unsubscribeRoutes } from './unsubscribe.js';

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
const logs: string[] = [];
type Line = { event?: string; via?: string; result?: string; _aws?: { CloudWatchMetrics: { Dimensions: string[][] }[] } };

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
  // Logs kept for the metric lines (infra.md §7), as auth.int.test.ts.
  server = createApp({ logger: pino({ level: 'info' }, { write: (s: string) => void logs.push(s) }), auth: { db: db.db, dbRead: db.dbRead, redis, config, mailer } }).listen(0);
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
    // K23 (SA-58 G4): the whole policy as ruled (infra.md §1.3), so no directive can be added or loosened unseen.
    expect(res.headers.get('content-security-policy')).toBe("default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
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

  it('counts unsubscribe{via, result} on one-click and the page, with no address or token in the line (D-147 (9))', async () => {
    logs.length = 0;
    const t = token('metric@example.com');
    await fetch(url(t), { method: 'POST' });
    await fetch(url(t), { method: 'POST' });
    await form(token('metric2@example.com'), { action: 'unsubscribe' });
    const lines = logs.map((l) => JSON.parse(l) as Line).filter((l) => l.event === 'unsubscribe');
    expect(lines.map((l) => [l.via, l.result])).toEqual([
      ['one_click', 'unsubscribed'],
      ['one_click', 'already'],
      ['link', 'unsubscribed'],
    ]);
    expect(lines[0]!._aws!.CloudWatchMetrics[0]!.Dimensions).toEqual([['service', 'via', 'result']]);
    expect(JSON.stringify(lines)).not.toMatch(/metric2?@example\.com|t=/);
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

  it('the page: same-origin stylesheet and textures (cacheable), no inline style or script, the sender escaped, never the address (D-148)', async () => {
    await q(`DELETE FROM email_templates`);
    await q(`INSERT INTO email_templates (campaign_id, from_name) VALUES ($1, '<b>Ministry & Co</b>')`, [campaign]);
    const html = await (await fetch(url(token()))).text();
    expect(html).toContain('<title>Unsubscribe from these emails? - Postman</title>');
    expect(html).toContain('You’ll stop getting emails from the &#60;b&#62;Ministry &#38; Co&#60;/b&#62; team that sent you this one.');
    expect(html).not.toContain('tan@example.com');
    expect(html).not.toMatch(/<script|<style|style="/);
    const css = /<link rel="stylesheet" href="([^"]+)">/.exec(html)![1]!;
    expect(css).toMatch(/^\/unsubscribe\/page\.css\?v=[0-9a-f]{12}$/);
    const sheet = await fetch(`${base}${css}`);
    expect([sheet.status, sheet.headers.get('content-type'), sheet.headers.get('cache-control')]).toEqual([200, 'text/css; charset=utf-8', 'public, max-age=31536000, immutable']);
    const body = await sheet.text();
    expect(body).not.toMatch(/Bricolage|data:/); // system fonts; textures same-origin (D-147, img-src 'self')
    for (const svg of ['fibre', 'grain']) {
      expect(body).toContain(`/unsubscribe/${svg}.svg`);
      const res = await fetch(`${base}/unsubscribe/${svg}.svg`);
      expect([res.status, res.headers.get('content-type'), res.headers.get('cache-control')]).toEqual([200, 'image/svg+xml', 'public, max-age=86400']);
    }
    // A blank From name drops the name (D-148 (2)).
    await q(`UPDATE email_templates SET from_name = '  ' WHERE campaign_id = $1`, [campaign]);
    expect(await (await fetch(url(token()))).text()).toContain('You’ll stop getting emails from the team that sent you this one.');
    const thanks = await (await form(token(), { action: 'unsubscribe' })).text();
    expect(thanks).toContain('You won’t get more emails through Postman from the team that sent this one.');
    expect(thanks).toContain('It helps the sender send better emails.');
  });

  it('a re-rendered reason keeps what was sent, escaped; the error is tied to the box', async () => {
    const t = token();
    await form(t, { action: 'unsubscribe' });
    const html = await (await form(t, { action: 'reason', reason: 'other', other: '<i>' + 'x'.repeat(501) })).text();
    expect(html).toContain('value="other" checked');
    expect(html).toContain('&#60;i&#62;xxx');
    expect(html).toContain('aria-describedby="other-err other-hint" aria-invalid="true"');
    expect(html).toContain('Write your reason, or choose another option.');
  });

  it('/unsubscribe/test is a fixed page that writes nothing; other /unsubscribe paths are not the SPA', async () => {
    expect(await state(await fetch(`${base}/unsubscribe/test`))).toEqual([200, 'test']);
    // S-147: where a Singpass-verified test email's link goes; nothing to log in to, nothing read or written.
    const sp = await fetch(`${base}/p/test`);
    expect(sp.headers.get('content-security-policy')).toContain("default-src 'none'");
    const html = await sp.text();
    expect([sp.status, /data-state="([^"]+)"/.exec(html)?.[1]]).toEqual([200, 'singpass-test']);
    expect(html).toContain('This is a test page.');
    expect(html).toContain('aria-disabled="true" aria-describedby="test-why">Log in with Singpass</button>');
    expect((await fetch(`${base}/unsubscribe/v2`)).status).toBe(404);
    expect(await active()).toEqual([]);
  });
});

describe('/unsubscribe when Redis or the database fails: a page, never JSON (SA-57)', () => {
  const broken = async (deps: { db?: DbWriter; redis?: Redis }) => {
    const s = createApp({
      logger: pino({ level: 'silent' }),
      routes: (a) => unsubscribeRoutes(a, { db: db.db, redis, tokenKeys: config.UNSUBSCRIBE_TOKEN_KEYS, links: { contact: 'c', terms: 't', privacy: 'p' }, ...deps }),
    }).listen(0);
    return { at: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, close: () => s.close() };
  };
  const down = () => Promise.reject(new Error('down'));
  const deadRedis = { eval: down, get: down, pttl: down } as unknown as Redis;
  const deadDb = { execute: down, transaction: down } as unknown as DbWriter;
  const post = (at: string, t: string, fields: Record<string, string>) =>
    fetch(`${at}/unsubscribe?t=${t}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields).toString() });

  it('Redis down: a page action is the error page and writes nothing; a bad token is still invalid; one-click still works', async () => {
    const s = await broken({ redis: deadRedis });
    try {
      const res = await post(s.at, token(), { action: 'unsubscribe' });
      expect(res.headers.get('content-type')).toMatch(/^text\/html/);
      expect(await state(res)).toEqual([500, 'error']);
      expect(await active()).toEqual([]);
      expect(await state(await fetch(`${s.at}/unsubscribe?t=nope`))).toEqual([400, 'invalid']);
      expect((await fetch(`${s.at}/unsubscribe?t=${token()}`, { method: 'POST', body: 'List-Unsubscribe=One-Click' })).status).toBe(200);
    } finally {
      s.close();
    }
  });

  it('the database down: GET and each action answer their failure page; one-click a 500 in text', async () => {
    const s = await broken({ db: deadDb });
    try {
      // A failed GET only offers a reload: no form, so nothing can unsubscribe from it (FE-105).
      const t = token();
      const shown = await fetch(`${s.at}/unsubscribe?t=${t}`);
      const page = await shown.text();
      expect([shown.status, /data-state="([^"]+)"/.exec(page)?.[1]]).toEqual([500, 'load-failed']);
      expect(page).toContain('<title>We couldn’t load this page - Postman</title>');
      expect(page).not.toMatch(/<form|name="action"/);
      expect(page).toContain(`<a class="btn btn--primary btn--lg btn--block" href="/unsubscribe?t=${t}">Try again</a>`);
      expect(await state(await post(s.at, token(), { action: 'unsubscribe' }))).toEqual([500, 'error']);
      expect(await state(await post(s.at, token(), { action: 'resubscribe' }))).toEqual([500, 'back-failed']);
      const reason = await post(s.at, token(), { action: 'reason', reason: 'other', other: 'Too many' });
      const html = await reason.text();
      expect([reason.status, /data-state="([^"]+)"/.exec(html)?.[1]]).toEqual([500, 'reason-failed']);
      expect(html).toContain('>Too many</textarea>');
      const click = await fetch(`${s.at}/unsubscribe?t=${token()}`, { method: 'POST', body: 'List-Unsubscribe=One-Click' });
      expect([click.status, click.headers.get('content-type')]).toEqual([500, 'text/plain; charset=utf-8']);
    } finally {
      s.close();
    }
  });
});
