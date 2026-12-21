import { mkdtempSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SendEmailCommand } from '@aws-sdk/client-sesv2';
import type { DemoMailDetail, DemoMailPage } from '@postwoman/contracts';
import { buildEmail, createDb, createDemoSes, createRedis, createSesMailer, createWriterDb, identity, loadConfig, runMigrations, type Config } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { SESSION_COOKIE } from './auth.js';

// S-163 (UX-75): the demo's routes, its unsubscribe page and its index.html, under DEMO_MODE; and none of it without.
let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let db: ReturnType<typeof createDb>;
let redis: ReturnType<typeof createRedis>;
const servers: Server[] = [];
const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows;
const APP = 'https://postwoman-demo.up.railway.app';
const spaDir = mkdtempSync(join(tmpdir(), 'pw-demo-spa-'));
writeFileSync(join(spaDir, 'index.html'), '<!doctype html><title>Postman</title><div id="root"></div>');

const demoEnv = { DEMO_MODE: 'true', RAILWAY_REPLICA_REGION: 'asia-southeast1-eqsg3a', APP_ORIGIN: APP, MAIL_FROM: 'donotreply@postwoman-demo.invalid', SES_ENDPOINT: 'https://ses.demo.invalid', OTP_IP_VERIFIES_PER_15_MIN: '20' };
function start(env: Record<string, string>) {
  const config: Config = loadConfig({ DATABASE_URL: pgc.url('server_user'), ...env });
  const server = createApp({
    logger: pino({ level: 'silent' }),
    auth: { db: db.db, dbRead: db.dbRead, redis, config, mailer: createSesMailer(config, redis) },
    spa: { dir: spaDir },
  }).listen(0);
  servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = (method: string, path: string, body?: unknown, cookie?: string) =>
    fetch(`${base}${path}`, {
      method,
      headers: { 'x-postwoman-csrf': '1', 'content-type': 'application/json', ...(cookie && { cookie: `${SESSION_COOKIE}=${cookie}` }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return { call, base };
}

beforeAll(async () => {
  pgc = await startPostgres();
  const r = await startRedis();
  stopRedis = () => r.container.stop();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  db = createDb({ DATABASE_URL: pgc.url('server_user'), DATABASE_READ_URL: pgc.url('server_user'), DB_POOL_MAX: 2, DB_READ_POOL_MAX: 1 });
  redis = createRedis(r.url);
});
afterAll(async () => {
  servers.forEach((s) => s.close());
  redis?.disconnect();
  await db?.end();
  await stopRedis?.();
  await pgc?.container.stop();
});
beforeEach(async () => void (await redis.flushdb()));

describe('demo routes (S-163)', () => {
  it('sign in with the code the login page reads: no email leaves, the code is the one stored', async () => {
    const { call } = start(demoEnv);
    expect(((await (await call('GET', '/api/auth/config')).json()) as { demo: boolean }).demo).toBe(true);
    expect((await call('POST', '/api/auth/otp', { email: 'Tan.Mei@example.gov.sg' })).status).toBe(200);
    const otp = await call('GET', `/api/demo/otp?email=${encodeURIComponent('tan.mei@EXAMPLE.gov.sg')}`);
    expect(otp.headers.get('cache-control')).toBe('no-store');
    const { code } = (await otp.json()) as { code: string };
    expect(code).toMatch(/^[A-Z2-9]{8}$/);
    expect((await call('POST', '/api/auth/login', { email: 'tan.mei@example.gov.sg', otp: code })).status).toBe(200);
    // No code for an address that asked for none, or isn't one.
    expect((await call('GET', '/api/demo/otp?email=lim@example.gov.sg')).status).toBe(404);
    expect((await call('GET', '/api/demo/otp?email=not-an-address')).status).toBe(404);
  });

  it('the code route is rate-limited per IP, like code checks', async () => {
    const { call } = start({ ...demoEnv, OTP_IP_VERIFIES_PER_15_MIN: '2' });
    for (let i = 0; i < 2; i++) expect((await call('GET', '/api/demo/otp?email=a@example.gov.sg')).status).toBe(404);
    const limited = await call('GET', '/api/demo/otp?email=a@example.gov.sg');
    expect(limited.status).toBe(429);
    expect(((await limited.json()) as { code: string }).code).toBe('rate_limited');
  });

  it('the shared inbox: newest first, no sign-in codes, campaign names, simulator outcomes; one message and its frame', async () => {
    const { call } = start(demoEnv);
    const [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('owner@example.gov.sg') RETURNING id`);
    const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, status) VALUES ($1, 'Flu jab', 'sending') RETURNING id`, [owner]);
    const [{ id: imp }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, 'k', 'f.csv', 'ready', '{recipient}') RETURNING id`, [campaign]);
    const [{ id: run }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, status, import_id, recipient_count) VALUES ($1, 'initial', 'running', $2, 2) RETURNING id`, [campaign, imp]);
    const ses = createDemoSes(redis);
    const send = (to: string, tags: Record<string, string>, headers?: Record<string, string>) =>
      ses.send(new SendEmailCommand({ ...buildEmail('donotreply@postwoman-demo.invalid', { to, subject: `To ${to}`, html: '<p>Dear Tan</p>', fromName: 'MOH', tags, headers }), ConfigurationSetName: 'pw-demo-tracking' }));
    await send('tan@example.gov.sg', { kind: 'campaign', run_id: String(run), delivery_id: '1' }, { 'List-Unsubscribe': `<${APP}/unsubscribe?t=abc>, <https://elsewhere.example/u>` });
    await send('bounce@simulator.amazonses.com', { kind: 'campaign', run_id: String(run), delivery_id: '2' });
    await send('owner@example.gov.sg', { kind: 'test', campaign: String(campaign) });
    await send('owner@example.gov.sg', { kind: 'completion', campaign: String(campaign), run: String(run) });
    await send('lim@example.gov.sg', { kind: 'transactional', transactional_id: '9' });
    await createSesMailer({ ...loadConfig({ DATABASE_URL: 'postgres://x@h/d', ...demoEnv }) }, redis).send({ to: 'x@example.gov.sg', subject: 'One-Time Password (OTP) for Postman - ABCD2345', html: 'c', tags: { kind: 'otp' } });

    const { id: session } = await identity.createSession(redis, Number(owner));
    expect((await call('GET', '/api/demo/mail')).status).toBe(401);
    const res = await call('GET', '/api/demo/mail', undefined, session);
    expect(res.status).toBe(200);
    const page = (await res.json()) as DemoMailPage;
    expect(page.more).toBe(false);
    expect(page.items.map((m) => [m.to, m.source, m.status])).toEqual([
      ['lim@example.gov.sg', { other: 'transactional' }, 'delivered'],
      ['owner@example.gov.sg', { other: 'officer_notice' }, 'delivered'],
      ['owner@example.gov.sg', { campaign: 'Flu jab', test: true }, 'delivered'],
      ['bounce@simulator.amazonses.com', { campaign: 'Flu jab', test: false }, 'bounced'],
      ['tan@example.gov.sg', { campaign: 'Flu jab', test: false }, 'delivered'],
    ]);

    const first = page.items.at(-1)!;
    const detail = (await (await call('GET', `/api/demo/mail/${first.id}`, undefined, session)).json()) as DemoMailDetail;
    expect(detail).toMatchObject({ subject: 'To tan@example.gov.sg', unsubscribeUrl: `${APP}/unsubscribe?t=abc`, hasHtml: true });
    expect(detail.from).toMatch(/^MOH via Postman <donotreply@postwoman-demo.invalid>$/); // unquoted for reading
    const html = await call('GET', `/api/demo/mail/${first.id}/html`, undefined, session);
    expect(await html.text()).toBe('<p>Dear Tan</p>');
    expect(html.headers.get('content-security-policy')).toMatch(/^default-src 'none'; img-src .*; style-src 'unsafe-inline'; frame-ancestors 'self'/);
    // No other site's unsubscribe link is offered.
    expect(((await (await call('GET', `/api/demo/mail/${page.items[1]!.id}`, undefined, session)).json()) as DemoMailDetail).unsubscribeUrl).toBeNull();
    expect((await call('GET', '/api/demo/mail/00000000-0000-4000-8000-000000000000', undefined, session)).status).toBe(404);
    expect((await call('GET', '/api/demo/mail/not-a-uuid', undefined, session)).status).toBe(400);
  });

  it('the unsubscribe page and index.html say Demo; no gov.sg masthead (D-220)', async () => {
    const { base } = start(demoEnv);
    const page = await (await fetch(`${base}/unsubscribe?t=bad`)).text();
    expect(page).toContain('<section class="demo" aria-label="Demo notice">');
    expect(page).toContain('This is not the real Postman. No email is sent, and all data is wiped every night at 3:00 am SGT.');
    expect(page).toMatch(/<title>Demo · [^<]+ - Postman<\/title>/);
    expect(page).not.toContain('A Singapore Government Agency Website');
    expect(await (await fetch(`${base}/campaigns`)).text()).toContain('<title>Demo · Postman</title>');
  });

  it('without DEMO_MODE: no demo routes, the masthead stays, index.html as built', async () => {
    const { call, base } = start({ APP_ORIGIN: APP });
    const { id: session } = await identity.createSession(redis, 1);
    for (const path of ['/api/demo/otp?email=a@example.gov.sg', '/api/demo/mail']) expect((await call('GET', path, undefined, session)).status, path).toBe(404);
    const page = await (await fetch(`${base}/unsubscribe?t=bad`)).text();
    expect(page).toContain('A Singapore Government Agency Website');
    expect(page).not.toContain('Demo notice');
    expect(await (await fetch(`${base}/campaigns`)).text()).toContain('<title>Postman</title>');
  });
});
