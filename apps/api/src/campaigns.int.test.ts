import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { CampaignListPage } from '@postwoman/contracts';
import { createDb, createRedis, createWriterDb, identity, loadConfig, runMigrations } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { SESSION_COOKIE } from './auth.js';

// S-021 create and S-020 list as server_user (SA checklist H).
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
  server = createApp({
    logger: pino({ level: 'silent' }),
    auth: { db: db.db, dbRead: db.dbRead, redis, config, mailer: { send: async () => undefined } },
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
  await q(`DELETE FROM email_templates`);
  await q(`DELETE FROM campaigns`);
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
const list = async (call: Awaited<ReturnType<typeof as>>, query = '') => (await (await call('GET', `/api/campaigns${query}`)).json()) as CampaignListPage;

describe('create campaign (S-021)', () => {
  it('creates a draft with an empty template (reply-to the officer) and an audit row', async () => {
    const call = await as(a);
    const res = await call('POST', '/api/campaigns', { name: '  Flu jab reminder  ', kind: 'protected' });
    expect(res.status).toBe(201);
    const created = (await res.json()) as { id: number };
    expect(created).toEqual({ id: expect.any(Number), name: 'Flu jab reminder', kind: 'protected', version: 1 });
    expect(await q(`SELECT owner_user_id, status, target_type FROM campaigns WHERE id = $1`, [created.id])).toEqual([
      { owner_user_id: String(a), status: 'draft', target_type: 'import' },
    ]);
    expect(await q(`SELECT reply_to, subject, body_html FROM email_templates WHERE campaign_id = $1`, [created.id])).toEqual([
      { reply_to: 'a@moh.gov.sg', subject: null, body_html: null },
    ]);
    expect(await q(`SELECT actor_user_id, action, details FROM audit_log WHERE resource_id = $1`, [String(created.id)])).toEqual([
      { actor_user_id: String(a), action: 'campaign.created', details: { kind: 'protected' } },
    ]);
  });

  it.each<[Record<string, string>, string]>([
    [{ name: '   ', kind: 'standard' }, 'empty name'],
    [{ name: 'x'.repeat(256), kind: 'standard' }, '256 characters'],
    [{ name: 'ok', kind: 'sms' }, 'unknown kind'],
    [{ name: 'ok', kind: 'standard', status: 'sent' }, 'extra key'],
  ])('refuses %j (%s)', async (body) => {
    const call = await as(a);
    expect((await call('POST', '/api/campaigns', body)).status).toBe(400);
  });

  it('a failure after the insert leaves no campaign and no audit row (one transaction)', async () => {
    const su = await pgc.client('postgres');
    await su.query(`REVOKE INSERT ON audit_log FROM server_user`);
    try {
      const call = await as(a);
      expect((await call('POST', '/api/campaigns', { name: 'doomed', kind: 'standard' })).status).toBe(500);
      expect(await q(`SELECT count(*)::int AS n FROM campaigns WHERE name = 'doomed'`)).toEqual([{ n: 0 }]);
      expect(await q(`SELECT count(*)::int AS n FROM email_templates`)).toEqual([{ n: 0 }]);
    } finally {
      await su.query(`GRANT INSERT ON audit_log TO server_user`);
      await su.end();
    }
  });
});

describe('campaign list (S-020)', () => {
  async function seed() {
    // created_at spread a day apart, oldest first; two sent, one scheduled.
    const rows: [number, string, string, string | null][] = [
      [a, 'Flu jab reminder, Sep', 'sent', '2026-09-15 08:00+08'],
      [a, 'Flu clinic change', 'halted', '2026-09-20 09:30+08'],
      [a, 'Dengue alert 100%_off', 'stopped', null],
      [a, 'flu results', 'scheduled', null],
      [a, 'Flu jab reminder, Oct', 'draft', null],
      [b, "B's flu campaign", 'draft', null],
    ];
    for (const [i, [owner, name, status, sentAt]] of rows.entries()) {
      await q(`INSERT INTO campaigns (owner_user_id, name, status, sent_at, created_at) VALUES ($1, $2, $3, $4, now() - make_interval(days => $5))`, [
        owner, name, status, sentAt, rows.length - i,
      ]);
    }
    await q(`INSERT INTO campaigns (owner_user_id, name, deleted_at) VALUES ($1, 'deleted flu', now())`, [a]);
  }
  const names = (page: CampaignListPage) => page.items.map((i) => i.name);

  it("shows only the officer's own, non-deleted campaigns, newest first", async () => {
    await seed();
    const page = await list(await as(a));
    expect(names(page)).toEqual(['Flu jab reminder, Oct', 'flu results', 'Dengue alert 100%_off', 'Flu clinic change', 'Flu jab reminder, Sep']);
    expect(page).toMatchObject({ total: 5, page: 1, pageSize: 10 });
    expect(page.items[0]).toEqual({ id: expect.any(Number), name: 'Flu jab reminder, Oct', kind: 'standard', status: 'draft', createdAt: expect.any(String), sentAt: null, scheduledAt: null });
    expect(names(await list(await as(b)))).toEqual(["B's flu campaign"]);
  });

  it('searches anywhere in the name, case-insensitive, with %, _ and \\ taken literally', async () => {
    await seed();
    const call = await as(a);
    expect(names(await list(call, '?q=%20FLU%20'))).toEqual(['Flu jab reminder, Oct', 'flu results', 'Flu clinic change', 'Flu jab reminder, Sep']);
    expect(names(await list(call, `?q=${encodeURIComponent('100%_')}`))).toEqual(['Dengue alert 100%_off']);
    expect((await list(call, `?q=${encodeURIComponent('%')}`)).total).toBe(1);
    expect((await list(call, `?q=${encodeURIComponent('_')}`)).total).toBe(1);
    expect((await list(call, `?q=${encodeURIComponent('\\')}`)).total).toBe(0);
  });

  it('filters by status and by "needs attention" (halted + stopped)', async () => {
    await seed();
    const call = await as(a);
    expect(names(await list(call, '?status=draft'))).toEqual(['Flu jab reminder, Oct']);
    expect(names(await list(call, '?status=attention'))).toEqual(['Dengue alert 100%_off', 'Flu clinic change']);
    expect((await call('GET', '/api/campaigns?status=cancelled')).status).toBe(400);
  });

  it('sorts by created or sent; never-sent last both ways', async () => {
    await seed();
    const call = await as(a);
    expect(names(await list(call, '?sort=created_asc'))[0]).toBe('Flu jab reminder, Sep');
    expect(names(await list(call, '?sort=sent_desc')).slice(0, 2)).toEqual(['Flu clinic change', 'Flu jab reminder, Sep']);
    expect(names(await list(call, '?sort=sent_asc')).slice(0, 2)).toEqual(['Flu jab reminder, Sep', 'Flu clinic change']);
    expect((await call('GET', '/api/campaigns?sort=name')).status).toBe(400);
  });

  it('pages 10 at a time with a total', async () => {
    for (let i = 0; i < 23; i++) await q(`INSERT INTO campaigns (owner_user_id, name) VALUES ($1, $2)`, [a, `c${i}`]);
    const call = await as(a);
    expect(await list(call, '?page=3')).toMatchObject({ total: 23, page: 3, items: { length: 3 } });
    expect((await call('GET', '/api/campaigns?page=0')).status).toBe(400);
    expect((await call('GET', '/api/campaigns?pageSize=1000')).status).toBe(400); // size is fixed
  });

  it('uses campaigns_owner_created_idx (default sort and with a search)', async () => {
    await seed();
    // Capture the SQL the list really runs on the reader, then EXPLAIN it with seq scans off
    // (tiny test tables would otherwise make the planner prefer one).
    const seen: { text: string; values: unknown[] }[] = [];
    const query = db.readPool.query.bind(db.readPool) as (...args: unknown[]) => unknown;
    db.readPool.query = ((cfg: { text: string; values: unknown[] }, ...rest: unknown[]) => {
      // drizzle passes the values either in the config or as the second argument
      if (typeof cfg === 'object' && cfg.text?.includes('"campaigns"')) seen.push({ text: cfg.text, values: cfg.values ?? (rest[0] as unknown[]) });
      return query(cfg, ...rest);
    }) as typeof db.readPool.query;
    try {
      const call = await as(a);
      await list(call);
      await list(call, '?q=flu');
    } finally {
      db.readPool.query = query as typeof db.readPool.query;
    }
    expect(seen).toHaveLength(2);
    const client = await db.pool.connect();
    try {
      for (const { text, values } of seen) {
        await client.query('BEGIN');
        await client.query('SET LOCAL enable_seqscan = off');
        const plan = (await client.query(`EXPLAIN ${text}`, values)).rows.map((r) => r['QUERY PLAN']).join('\n');
        await client.query('ROLLBACK');
        expect(plan).toContain('campaigns_owner_created_idx');
      }
    } finally {
      client.release();
    }
  });
});
