import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Writable } from 'node:stream';
import type { ApiKey, CreatedApiKey } from '@postwoman/contracts';
import { createDb, createRedis, createWriterDb, identity, loadConfig, runMigrations } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { SESSION_COOKIE } from './auth.js';
import { noBody, noParams, noQuery, publicAccess, route } from './route.js';

// S-080 as server_user (SA-61 §3; L19-L21): officer routes, and `auth: 'apiKey'` through a probe route.
let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let db: ReturnType<typeof createDb>;
let redis: ReturnType<typeof createRedis>;
let server: Server;
let base: string;
let a: number;
let b: number;
let logs = '';
const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows;

beforeAll(async () => {
  pgc = await startPostgres();
  const r = await startRedis();
  stopRedis = () => r.container.stop();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  db = createDb({ DATABASE_URL: pgc.url('server_user'), DATABASE_READ_URL: pgc.url('server_user'), DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  redis = createRedis(r.url);
  [{ id: a }, { id: b }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg'), ('b@moh.gov.sg') RETURNING id::int AS id`);
  const config = loadConfig({ DATABASE_URL: pgc.url('server_user') });
  const sink = new Writable({ write: (chunk, _enc, done) => ((logs += String(chunk)), done()) });
  const mailer = { send: async () => {} };
  server = createApp({
    logger: pino({ level: "info" }, sink),
    auth: { db: db.db, dbRead: db.dbRead, redis, config, mailer },
    // A probe for `auth: 'apiKey'` until /v1/transactional lands (FE-120).
    routes: (app) =>
      route(app, {
        method: 'get', path: '/v1/probe', auth: 'apiKey', access: publicAccess, params: noParams, query: noQuery, body: noBody,
        handler: (_i, req, res) => res.json({ userId: req.user!.id, apiKeyId: req.apiKeyId }),
      }),
  }).listen(0);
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
  logs = '';
  await redis.flushall();
  await q(`DELETE FROM api_keys`);
  await q(`UPDATE users SET disabled_at = NULL`);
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
const probe = (key: string, ip?: string) =>
  fetch(`${base}/v1/probe`, { headers: { authorization: `Bearer ${key}`, ...(ip && { 'x-forwarded-for': ip }) } });
async function create(userId = a, body: object = { label: 'Agency system', notificationContacts: ['ops@vendor.com'] }) {
  const res = await (await as(userId))('POST', '/api/api-keys', body);
  expect(res.status).toBe(201);
  return (await res.json()) as CreatedApiKey;
}

describe('officer routes (SA-61 §3.2)', () => {
  it('create returns the key once, no-store; only its hash is stored; list and audit never hold it (L19)', async () => {
    const api = await as(a);
    const res = await api('POST', '/api/api-keys', { label: '  Agency system  ', notificationContacts: ['Ops@Vendor.com', 'ops@vendor.com', 'b@moh.gov.sg'] });
    expect(res.status).toBe(201);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const created = (await res.json()) as CreatedApiKey;
    expect(created.key).toMatch(/^pw_[0-9a-f]{16}_[0-9a-f]{64}$/);
    expect(created).toMatchObject({ label: 'Agency system', lastFive: created.key.slice(-5), lastUsedAt: null, notificationContacts: ['ops@vendor.com', 'b@moh.gov.sg'] });
    // 6 months (legacy api-key.service.ts:41-48).
    const months = (Date.parse(created.validUntil) - Date.parse(created.createdAt)) / (86_400_000 * 30);
    expect(months).toBeGreaterThan(5.9);
    expect(months).toBeLessThan(6.2);

    const secret = created.key.split('_')[2]!;
    const [row] = await q(`SELECT client_id, secret_hash FROM api_keys`);
    expect(row.client_id).toBe(created.key.split('_')[1]);
    expect(row.secret_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.secret_hash).not.toContain(secret);

    const listed = await (await api('GET', '/api/api-keys')).text();
    expect(listed).not.toContain(secret);
    const audit = await q(`SELECT action, actor_user_id, details FROM audit_log WHERE action LIKE 'api_key.%' AND resource_id = $1`, [String(created.id)]);
    expect(audit).toStrictEqual([{ action: 'api_key.created', actor_user_id: String(a), details: { keyId: created.id, label: 'Agency system', contacts: 2 } }]);
    expect(JSON.stringify(audit)).not.toContain(secret);
    expect((await probe(created.key)).status).toBe(200);
    expect(logs).not.toContain(secret);
  });

  it('validates label and contacts', async () => {
    const api = await as(a);
    for (const body of [
      { label: '   ', notificationContacts: ['a@x.com'] },
      { label: 'x'.repeat(256), notificationContacts: ['a@x.com'] },
      { label: 'ok', notificationContacts: [] },
      { label: 'ok', notificationContacts: ['not an email'] },
      { label: 'ok', notificationContacts: Array.from({ length: 11 }, (_, i) => `c${i}@x.com`) },
      { label: 'ok', notificationContacts: ['a@x.com'], extra: 1 },
    ]) {
      const res = await api('POST', '/api/api-keys', body);
      expect(res.status, JSON.stringify(body).slice(0, 60)).toBe(400);
    }
    expect(await q(`SELECT 1 FROM api_keys`)).toHaveLength(0);
  });

  it('lists only the officer’s non-deleted keys, newest first, expired ones included', async () => {
    const first = await create();
    const second = await create();
    await create(b);
    await q(`UPDATE api_keys SET valid_until = now() - interval '1 day' WHERE id = $1`, [first.id]);
    const third = await create();
    await (await as(a))('DELETE', `/api/api-keys/${third.id}`);
    const keys = (await (await (await as(a))('GET', '/api/api-keys')).json()) as ApiKey[];
    expect(keys.map((k) => k.id)).toStrictEqual([second.id, first.id]);
    expect(keys[0]).not.toHaveProperty('key');
  });

  it('replaces contacts, audited without the addresses', async () => {
    const { id } = await create();
    const res = await (await as(a))('PUT', `/api/api-keys/${id}/contacts`, { notificationContacts: ['new@vendor.com'] });
    expect(res.status).toBe(200);
    expect(((await res.json()) as ApiKey).notificationContacts).toStrictEqual(['new@vendor.com']);
    const [row] = await q(`SELECT details FROM audit_log WHERE action = 'api_key.contacts_changed' AND resource_id = $1`, [String(id)]);
    expect(row.details).toStrictEqual({ keyId: id, contacts: 1 });
  });

  it('delete is soft, audited, and the key fails on the very next request (L20)', async () => {
    const { id, key } = await create();
    expect((await probe(key)).status).toBe(200);
    const res = await (await as(a))('DELETE', `/api/api-keys/${id}`);
    expect(res.status).toBe(204);
    expect((await q(`SELECT deleted_at FROM api_keys WHERE id = $1`, [id]))[0].deleted_at).not.toBeNull();
    expect(await q(`SELECT 1 FROM audit_log WHERE action = 'api_key.deleted' AND resource_id = $1`, [String(id)])).toHaveLength(1);
    expect((await probe(key)).status).toBe(401);
    expect((await (await as(a))('DELETE', `/api/api-keys/${id}`)).status).toBe(404);
  });

  it("another officer's key is 404 on every key route (L21)", async () => {
    const { id, key } = await create(b);
    const api = await as(a);
    expect((await api('PUT', `/api/api-keys/${id}/contacts`, { notificationContacts: ['x@y.com'] })).status).toBe(404);
    expect((await api('DELETE', `/api/api-keys/${id}`)).status).toBe(404);
    expect((await probe(key)).status).toBe(200);
  });

  it('needs a session and the CSRF header', async () => {
    expect((await fetch(`${base}/api/api-keys`)).status).toBe(401);
    const { id } = await identity.createSession(redis, a);
    const res = await fetch(`${base}/api/api-keys`, {
      method: 'POST',
      headers: { cookie: `${SESSION_COOKIE}=${id}`, 'content-type': 'application/json' },
      body: JSON.stringify({ label: 'x', notificationContacts: ['a@x.com'] }),
    });
    expect(res.status).toBe(403);
  });
});

describe("auth: 'apiKey' (SA-61 §3.1)", () => {
  const UNAUTHENTICATED = { code: 'unauthenticated', message: 'Unauthenticated request. Please try again with correct authentication' };

  it('a good key sets the officer and the key id', async () => {
    const { id, key } = await create();
    expect(await (await probe(key)).json()).toStrictEqual({ userId: a, apiKeyId: id });
  });

  it('malformed, unknown, wrong-secret, expired and disabled-officer keys are the same 401 (L20)', async () => {
    const { key } = await create();
    const [, clientId] = key.split('_');
    const expired = await create();
    await q(`UPDATE api_keys SET valid_until = now() WHERE id = $1`, [expired.id]);
    for (const bad of ['', 'nonsense', `${key}x`, key.toUpperCase(), `pw_${'0'.repeat(16)}_${'0'.repeat(64)}`, `pw_${clientId}_${'0'.repeat(64)}`, expired.key]) {
      const res = await probe(bad);
      expect(res.status, bad.slice(0, 24)).toBe(401);
      expect(await res.json()).toStrictEqual(UNAUTHENTICATED);
    }
    expect((await fetch(`${base}/v1/probe`, { headers: { authorization: key } })).status).toBe(401); // no "Bearer "
    await q(`UPDATE users SET disabled_at = now() WHERE id = $1`, [a]);
    expect((await probe(key)).status).toBe(401);
    // The logs name the failed check and the key id, never the key.
    expect(logs).toContain('"result":"bad_secret"');
    expect(logs).not.toContain(key.split('_')[2]);
  });

  it('a session cookie does not authenticate an apiKey route', async () => {
    const { id } = await identity.createSession(redis, a);
    expect((await fetch(`${base}/v1/probe`, { headers: { cookie: `${SESSION_COOKIE}=${id}` } })).status).toBe(401);
  });

  it('30 failures of one client id from an IP refuse that client id there before any lookup; other keys on the IP still work', async () => {
    const { key } = await create();
    const other = await create();
    const [, clientId] = key.split('_');
    const forged = `pw_${clientId}_${'0'.repeat(64)}`;
    for (let i = 0; i < 30; i++) expect((await probe(forged)).status).toBe(401);
    expect(Number(await redis.get(`rl:apikey:bad:::ffff:127.0.0.1:${clientId}`))).toBe(30);
    const limited = await probe(key); // the right secret too: refused without a read
    expect(limited.status).toBe(401);
    expect(logs).toContain('"result":"limited"');
    expect((await probe(other.key)).status).toBe(200);
    // Malformed keys cost no read and aren't counted.
    for (let i = 0; i < 40; i++) await probe('nonsense');
    expect(await redis.keys('rl:apikey:bad:*')).toHaveLength(1);
  });

  it('last_used_at is written at most once a minute', async () => {
    const { id, key } = await create();
    await probe(key);
    const [{ last_used_at: first }] = await q(`SELECT last_used_at FROM api_keys WHERE id = $1`, [id]);
    expect(first).not.toBeNull();
    await probe(key);
    expect((await q(`SELECT last_used_at FROM api_keys WHERE id = $1`, [id]))[0].last_used_at).toStrictEqual(first);
    await q(`UPDATE api_keys SET last_used_at = now() - interval '2 minutes' WHERE id = $1`, [id]);
    await probe(key);
    expect((await q(`SELECT last_used_at FROM api_keys WHERE id = $1`, [id]))[0].last_used_at.getTime()).toBeGreaterThan(first.getTime());
  });

  it('first use from an IP each day is audited once, with the key as actor', async () => {
    const { id, key } = await create();
    await probe(key);
    await probe(key);
    const rows = await q(`SELECT actor_user_id, actor_api_key_id, actor_ip, details FROM audit_log WHERE action = 'api_key.first_use_new_ip' AND resource_id = $1`, [String(id)]);
    expect(rows).toStrictEqual([{ actor_user_id: String(a), actor_api_key_id: String(id), actor_ip: '::ffff:127.0.0.1', details: { keyId: id } }]);
  });
});
