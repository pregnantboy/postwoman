import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { RenamedCampaign } from '@postwoman/contracts';
import { createDb, createRedis, createWriterDb, identity, loadConfig, runMigrations } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { SESSION_COOKIE } from './auth.js';

// D-096 rename against real Postgres and Redis, as server_user.
let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let db: ReturnType<typeof createDb>;
let redis: ReturnType<typeof createRedis>;
let server: Server;
let base: string;
let a: number;
let b: number;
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
  const config = loadConfig({ DATABASE_URL: pgc.url('server_user') });
  server = createApp({ logger: pino({ level: 'silent' }), auth: { db: db.db, dbRead: db.dbRead, redis, config, mailer: { send: async () => undefined } } }).listen(0);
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
  return (method: string, path: string, body?: unknown) =>
    fetch(`${base}${path}`, {
      method,
      headers: { cookie: `${SESSION_COOKIE}=${id}`, 'x-postwoman-csrf': '1', 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
}

describe('PUT /api/campaigns/:id/name (D-096)', () => {
  it('renames a draft under the version check, bumps the version, audits, and the draft shows it', async () => {
    const api = await as(a);
    const { id, version } = (await (await api('POST', '/api/campaigns', { name: 'Flu', kind: 'standard' })).json()) as { id: number; version: number };
    const res = await api('PUT', `/api/campaigns/${id}/name`, { version, name: '  Flu jab reminder, Oct 2026  ' });
    expect(res.status).toBe(200);
    const renamed = (await res.json()) as RenamedCampaign;
    expect(renamed).toMatchObject({ version: version + 1, name: 'Flu jab reminder, Oct 2026' });
    expect(await (await api('GET', `/api/campaigns/${id}`)).json()).toMatchObject({ name: 'Flu jab reminder, Oct 2026', version: version + 1 });
    expect(await q(`SELECT details FROM audit_log WHERE action = 'campaign.renamed' AND resource_id = $1`, [String(id)])).toEqual([
      { details: { name: 'Flu jab reminder, Oct 2026' } },
    ]);
    // The message save sees the new version: the old one is a conflict, the new one saves.
    expect((await api('PUT', `/api/campaigns/${id}/message`, { version, subject: 'x' })).status).toBe(409);
    expect((await api('PUT', `/api/campaigns/${id}/message`, { version: renamed.version, subject: 'x' })).status).toBe(200);
  });

  it('a stale version is a conflict; names follow the create rule; only the owner; any state but deleted (D-164 Q-A6)', async () => {
    const api = await as(a);
    const { id, version } = (await (await api('POST', '/api/campaigns', { name: 'Flu', kind: 'standard' })).json()) as { id: number; version: number };
    const stale = await api('PUT', `/api/campaigns/${id}/name`, { version: version + 5, name: 'New' });
    expect([stale.status, ((await stale.json()) as { code: string }).code]).toEqual([409, 'version_conflict']);
    for (const name of ['   ', 'x'.repeat(101), 'a\u0000b']) expect((await api('PUT', `/api/campaigns/${id}/name`, { version, name })).status).toBe(400);
    expect((await (await as(b))('PUT', `/api/campaigns/${id}/name`, { version, name: 'Mine' })).status).toBe(404);
    // Legacy parity (campaign.routes.ts:76-81): sending and sent campaigns rename too, still under the version check.
    let v = version;
    for (const status of ['sending', 'sent']) {
      await q(`UPDATE campaigns SET status = $2 WHERE id = $1`, [id, status]);
      const res = await api('PUT', `/api/campaigns/${id}/name`, { version: v, name: `Late ${status}` });
      expect(res.status, status).toBe(200);
      v = ((await res.json()) as RenamedCampaign).version;
    }
    expect(await q(`SELECT name, status FROM campaigns WHERE id = $1`, [id])).toEqual([{ name: 'Late sent', status: 'sent' }]);
    await q(`UPDATE campaigns SET deleted_at = now() WHERE id = $1`, [id]);
    expect((await api('PUT', `/api/campaigns/${id}/name`, { version: v, name: 'Gone' })).status).toBe(404);
  });
});
