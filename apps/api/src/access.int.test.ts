import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createDb, createRedis, createWriterDb, identity, loadConfig, runMigrations } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { idParam, ownApiKey, ownCampaign, ownList } from './access.js';
import { createApp } from './app.js';
import { SESSION_COOKIE } from './auth.js';
import { noBody, noQuery, route } from './route.js';

// S-013 as server_user: an owner reaches their campaign, list and key; another officer gets the
// same 404 as for an id that doesn't exist, on reads and on state-changing routes.
let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let db: ReturnType<typeof createDb>;
let redis: ReturnType<typeof createRedis>;
let server: Server;
let base: string;
const ids = { a: 0, b: 0, campaign: 0, deleted: 0, list: 0, deletedList: 0, key: 0 };

beforeAll(async () => {
  pgc = await startPostgres();
  const r = await startRedis();
  stopRedis = () => r.container.stop();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  db = createDb({ DATABASE_URL: pgc.url('server_user'), DATABASE_READ_URL: pgc.url('server_user'), DB_POOL_MAX: 2, DB_READ_POOL_MAX: 1 });
  redis = createRedis(r.url);
  const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows[0].id as number;
  ids.a = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
  ids.b = await q(`INSERT INTO users (email) VALUES ('b@moh.gov.sg') RETURNING id`);
  ids.campaign = await q(`INSERT INTO campaigns (owner_user_id, name) VALUES ($1, 'mine') RETURNING id`, [ids.a]);
  ids.deleted = await q(`INSERT INTO campaigns (owner_user_id, name, deleted_at) VALUES ($1, 'gone', now()) RETURNING id`, [ids.a]);
  ids.list = await q(`INSERT INTO mailing_lists (owner_user_id, name) VALUES ($1, 'l') RETURNING id`, [ids.a]);
  ids.deletedList = await q(`INSERT INTO mailing_lists (owner_user_id, name, deleted_at) VALUES ($1, 'gone', now()) RETURNING id`, [ids.a]);
  ids.key = await q(`INSERT INTO api_keys (user_id, label, client_id, secret_hash, last_five, valid_until) VALUES ($1, 'k', 'c1', 'h', '12345', now() + interval '6 months') RETURNING id`, [ids.a]);

  const config = loadConfig({ DATABASE_URL: pgc.url('server_user') });
  const app = createApp({
    logger: pino({ level: 'silent' }),
    auth: { db: db.db, dbRead: db.dbRead, redis, config, mailer: { send: async () => undefined } },
    routes: (app) => {
      const ok = { query: noQuery, body: noBody, handler: (_i: unknown, _r: unknown, res: { json: (b: unknown) => void }) => res.json({ ok: true }) };
      route(app, { method: 'get', path: '/api/campaigns/:campaignId', auth: 'session', access: ownCampaign, params: idParam('campaignId'), ...ok });
      route(app, { method: 'post', path: '/api/campaigns/:campaignId/cancel', auth: 'session', access: ownCampaign, params: idParam('campaignId'), ...ok });
      route(app, { method: 'get', path: '/api/lists/:listId', auth: 'session', access: ownList, params: idParam('listId'), ...ok });
      route(app, { method: 'get', path: '/api/keys/:keyId', auth: 'session', access: ownApiKey, params: idParam('keyId'), ...ok });
    },
  });
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server?.close();
  redis?.disconnect();
  await db?.end();
  await stopRedis?.();
  await pgc?.container.stop();
});

async function as(userId: number) {
  const { id } = await identity.createSession(redis, userId);
  return (method: string, path: string) =>
    fetch(`${base}${path}`, { method, headers: { cookie: `${SESSION_COOKIE}=${id}`, 'x-postwoman-csrf': '1' } });
}

describe('owner-only access (S-013)', () => {
  it('the owner reaches their campaign, list and key', async () => {
    const a = await as(ids.a);
    for (const [method, path] of [
      ['GET', `/api/campaigns/${ids.campaign}`],
      ['POST', `/api/campaigns/${ids.campaign}/cancel`],
      ['GET', `/api/lists/${ids.list}`],
      ['GET', `/api/keys/${ids.key}`],
    ]) expect((await a(method!, path!)).status, path).toBe(200);
  });

  it("another officer gets the same 404 as for a missing id, including on cancel", async () => {
    const b = await as(ids.b);
    const missing = await (await b('GET', '/api/campaigns/999999')).json();
    expect(missing).toEqual({ code: 'not_found', message: 'Not found' });
    for (const [method, path] of [
      ['GET', `/api/campaigns/${ids.campaign}`],
      ['POST', `/api/campaigns/${ids.campaign}/cancel`],
      ['GET', `/api/lists/${ids.list}`],
      ['GET', `/api/keys/${ids.key}`],
    ]) {
      const res = await b(method!, path!);
      expect(res.status, path).toBe(404);
      expect(await res.json()).toEqual(missing);
    }
  });

  it('a deleted campaign or list is a 404 for its owner too; a bad id is a 400; no session is a 401', async () => {
    const a = await as(ids.a);
    expect((await a('GET', `/api/campaigns/${ids.deleted}`)).status).toBe(404);
    expect((await a('GET', `/api/lists/${ids.deletedList}`)).status).toBe(404); // soft delete (SA-59 §8)
    for (const bad of ['abc', '0', '-1', '1.5', '99999999999999999999']) {
      expect((await a('GET', `/api/campaigns/${bad}`)).status, bad).toBe(400);
    }
    expect((await fetch(`${base}/api/campaigns/${ids.campaign}`)).status).toBe(401);
  });
});
