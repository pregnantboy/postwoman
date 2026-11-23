import { mkdtempSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deriveKeys, open, seal } from '@postwoman/crypto-protected';
import { createDb, createRedis, createWriterDb, loadConfig, runMigrations } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';

// The unlock routes and page over HTTP (S-044, SA-66 §6). Limits themselves: core protected/unlock.int.test.ts.
let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let db: ReturnType<typeof createDb>;
let redis: ReturnType<typeof createRedis>;
let server: Server;
let base: string;
let id: string;
let key: string;
let encKey: Awaited<ReturnType<typeof deriveKeys>>['encKey'];
const config = loadConfig({ DATABASE_URL: 'postgres://x@localhost/x', APP_ORIGIN: 'https://pw.example.gov.sg' });
const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows;
const logs: string[] = [];
const H = '<p>Your payslip</p>';
const spa = mkdtempSync(join(tmpdir(), 'pw-spa-'));
writeFileSync(join(spa, 'unlock.html'), '<!doctype html><meta name="pw-files-origin" content="%FILES_ORIGIN%"><title>Unlock</title>');
writeFileSync(join(spa, 'index.html'), '<!doctype html><title>Officer</title>');

beforeAll(async () => {
  pgc = await startPostgres();
  const r = await startRedis();
  stopRedis = () => r.container.stop();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  db = createDb({ DATABASE_URL: pgc.url('server_user'), DATABASE_READ_URL: pgc.url('server_user'), DB_POOL_MAX: 2, DB_READ_POOL_MAX: 1 });
  redis = createRedis(r.url);
  const [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
  const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, kind) VALUES ($1, 'Pay', 'protected') RETURNING id`, [owner]);
  const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, 'k', 'f.csv', 'ready', '{recipient,protectedlink}') RETURNING id`, [campaign]);
  const s = await seal('S1234567D', H);
  id = s.id;
  await q(`INSERT INTO protected_messages (id, campaign_id, import_id, payload, password_hash, kdf_params) VALUES ($1, $2, $3, $4, $5, $6)`, [
    s.id, campaign, importId, s.payload, s.verifier, { alg: 'PBKDF2-SHA256', iterations: s.iterations, salt: s.salt },
  ]);
  ({ key, encKey } = await deriveKeys('S1234567D', s));
  const mailer = { send: async () => {} };
  server = createApp({ logger: pino({ level: 'info' }, { write: (l: string) => void logs.push(l) }), auth: { db: db.db, dbRead: db.dbRead, redis, config, mailer }, spa: { dir: spa } }).listen(0);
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
  logs.length = 0;
});

const post = (path: string, body: unknown, csrf = true) =>
  fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(csrf && { 'x-postwoman-csrf': '1' }) }, body: JSON.stringify(body) });

describe('protected unlock routes (SA-66 §6.1)', () => {
  it('kdf then unlock gives the payload, which opens; no-store', async () => {
    const kdf = await post('/api/protected/kdf', { id });
    expect(kdf.status).toBe(200);
    expect(kdf.headers.get('cache-control')).toBe('no-store');
    expect((await kdf.json()) as unknown).toEqual({ kdf: { alg: 'PBKDF2-SHA256', iterations: 600_000, salt: expect.any(String) } });
    const res = await post('/api/protected/unlock', { id, key });
    expect(res.status).toBe(200);
    expect(await open(((await res.json()) as { payload: string }).payload, encKey, id)).toBe(H);
  });

  it('wrong key 403 with triesLeft; unknown id 404; no CSRF header 403', async () => {
    const wrong = await post('/api/protected/unlock', { id, key: 'A'.repeat(43) });
    expect([wrong.status, await wrong.json()]).toEqual([403, { code: 'wrong_password', message: expect.any(String), triesLeft: 4 }]);
    const unknown = await post('/api/protected/kdf', { id: '3f2504e0-4f89-41d3-9a0c-0305e82c3301' });
    expect(unknown.status).toBe(404);
    expect((await post('/api/protected/unlock', { id, key }, false)).status).toBe(403);
  });

  it('locked: 429 with retryAt and Retry-After', async () => {
    for (let i = 0; i < 5; i++) await post('/api/protected/unlock', { id, key: 'A'.repeat(43) });
    const res = await post('/api/protected/unlock', { id, key });
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(800);
    expect(await res.json()).toMatchObject({ code: 'locked', retryAt: expect.any(Number) });
  });

  it('M11: no log line carries the id, the key or the payload; the metric has only the result', async () => {
    await fetch(`${base}/p?id=${id}`);
    await post('/api/protected/kdf', { id });
    await post('/api/protected/unlock', { id, key: 'A'.repeat(43) });
    await post('/api/protected/unlock', { id, key });
    const all = logs.join('\n');
    expect(all).not.toContain(id);
    expect(all).not.toContain(key);
    expect(all).not.toContain('v2.');
    const results = logs.map((l) => JSON.parse(l) as { event?: string; result?: string }).filter((l) => l.event === 'protected_unlock').map((l) => l.result);
    expect(results).toEqual(['wrong', 'ok']);
  });

  it('GET /p is the unlock page, not the officer app, with its own CSP, no-store and no referrer', async () => {
    const res = await fetch(`${base}/p?id=${id}&utm_source=mail`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<title>Unlock</title>');
    expect(html).toContain(`content="${config.FILES_PUBLIC_ORIGIN}"`);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    const csp = res.headers.get('content-security-policy')!;
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("worker-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toMatch(/script-src[^;]*unsafe/);
    expect(csp).toContain(`${config.FILES_PUBLIC_ORIGIN}/`);
    expect(csp).not.toContain('data:');
  });
});
