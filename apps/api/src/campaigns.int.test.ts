import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { IMAGE_HOSTS, type CampaignListPage } from '@postwoman/contracts';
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
  const config = loadConfig({ DATABASE_URL: pgc.url('server_user'), SINGPASS_VERIFIED_EMAIL: 'true' });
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

describe('Singpass-verified email switched off (S-158)', () => {
  it('the type is refused, its routes are 404, the site config says off; a standard campaign is made as before', async () => {
    const off = createApp({
      logger: pino({ level: 'silent' }),
      auth: { db: db.db, dbRead: db.dbRead, redis, config: loadConfig({ DATABASE_URL: pgc.url('server_user') }), mailer: { send: async () => undefined } },
    }).listen(0);
    try {
      const { id: session } = await identity.createSession(redis, a);
      const at = `http://127.0.0.1:${(off.address() as AddressInfo).port}`;
      const call = (method: string, path: string, body?: unknown) =>
        fetch(`${at}${path}`, { method, headers: { cookie: `${SESSION_COOKIE}=${session}`, 'x-postwoman-csrf': '1', 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
      expect(((await (await call('GET', '/api/auth/config')).json()) as { singpassVerifiedEmail: boolean }).singpassVerifiedEmail).toBe(false);
      expect((await call('POST', '/api/campaigns', { name: 'Pay', kind: 'singpass' })).status).toBe(400);
      const made = (await (await call('POST', '/api/campaigns', { name: 'Pay', kind: 'standard' })).json()) as { id: number; kind: string };
      expect(made.kind).toBe('standard');
      // Existing Singpass-verified data stays as it is; only the routes go.
      const [{ id: old }] = await q(`INSERT INTO campaigns (owner_user_id, name, kind, singpass_retention_days) VALUES ($1, 'Old', 'singpass', 365) RETURNING id`, [a]);
      for (const [method, path, body] of [
        ['PUT', `/api/campaigns/${old}/singpass-retention`, { retentionDays: 30 }],
        ['GET', `/api/campaigns/${old}/opens`],
        ['GET', `/api/campaigns/${old}/opens.csv`],
      ] as const) expect((await call(method, path, body)).status, path).toBe(404);
      expect(await q(`SELECT kind, singpass_retention_days FROM campaigns WHERE id = $1`, [old])).toEqual([{ kind: 'singpass', singpass_retention_days: 365 }]);
    } finally {
      off.close();
    }
  });
});

describe('create campaign (S-021)', () => {
  it('creates a draft with an empty template (reply-to the officer) and an audit row', async () => {
    const call = await as(a);
    const res = await call('POST', '/api/campaigns', { name: '  Flu jab reminder  ', kind: 'standard' });
    expect(res.status).toBe(201);
    const created = (await res.json()) as { id: number };
    expect(created).toEqual({ id: expect.any(Number), name: 'Flu jab reminder', kind: 'standard', version: 1 });
    expect(await q(`SELECT owner_user_id, status, target_type FROM campaigns WHERE id = $1`, [created.id])).toEqual([
      { owner_user_id: String(a), status: 'draft', target_type: 'import' },
    ]);
    expect(await q(`SELECT reply_to, subject, body_html FROM email_templates WHERE campaign_id = $1`, [created.id])).toEqual([
      { reply_to: 'a@moh.gov.sg', subject: null, body_html: null },
    ]);
    expect(await q(`SELECT actor_user_id, action, details FROM audit_log WHERE resource_id = $1`, [String(created.id)])).toEqual([
      { actor_user_id: String(a), action: 'campaign.created', details: { kind: 'standard' } },
    ]);
  });

  it('S-144: creates a Singpass-verified draft with its expiry (1 year if none); the draft carries it; it changes until sending starts', async () => {
    const call = await as(a);
    const one = (await (await call('POST', '/api/campaigns', { name: 'Pay', kind: 'singpass' })).json()) as { id: number; kind: string };
    expect(one.kind).toBe('singpass');
    const two = (await (await call('POST', '/api/campaigns', { name: 'Pay 2', kind: 'singpass', singpassRetentionDays: 90 })).json()) as { id: number };
    const draft = async (id: number) => ((await (await call('GET', `/api/campaigns/${id}`)).json()) as { singpass: unknown }).singpass;
    expect(await draft(one.id)).toEqual({ retentionDays: 365, openUntil: null });
    expect(await draft(two.id)).toEqual({ retentionDays: 90, openUntil: null });
    expect((await call('PUT', `/api/campaigns/${one.id}/singpass-retention`, { retentionDays: 30 })).status).toBe(200);
    expect(await draft(one.id)).toEqual({ retentionDays: 30, openUntil: null });
    expect((await call('PUT', `/api/campaigns/${one.id}/singpass-retention`, { retentionDays: 31 })).status).toBe(400);
    // Fixed once sending starts; the last full SGT day shows from then.
    await q(`UPDATE campaigns SET status = 'sent', sent_at = '2026-11-24T02:00:00Z' WHERE id = $1`, [one.id]);
    expect((await call('PUT', `/api/campaigns/${one.id}/singpass-retention`, { retentionDays: 90 })).status).toBe(409);
    expect(await draft(one.id)).toEqual({ retentionDays: 30, openUntil: '2026-12-24' });
    const standard = (await (await call('POST', '/api/campaigns', { name: 'Flu', kind: 'standard' })).json()) as { id: number };
    expect(await draft(standard.id)).toBeNull();
    expect((await call('PUT', `/api/campaigns/${standard.id}/singpass-retention`, { retentionDays: 30 })).status).toBe(400);
    expect((await (await as(b))('PUT', `/api/campaigns/${two.id}/singpass-retention`, { retentionDays: 30 })).status).toBe(404);
    expect((await q(`SELECT details FROM audit_log WHERE action = 'campaign.singpass_retention_set' ORDER BY id`)).map((r) => r.details)).toEqual([{ retentionDays: 30 }]);
  });

  it.each<[Record<string, string>, string]>([
    [{ name: '   ', kind: 'standard' }, 'empty name'],
    [{ name: 'x'.repeat(101), kind: 'standard' }, '101 characters'],
    [{ name: 'ok', kind: 'sms' }, 'unknown kind'],
    [{ name: 'ok', kind: 'protected' }, 'the removed password kind (D-177)'],
    [{ name: 'ok', kind: 'standard', singpassRetentionDays: 365 } as unknown as Record<string, string>, 'an expiry on a standard campaign'],
    [{ name: 'ok', kind: 'singpass', singpassRetentionDays: 60 } as unknown as Record<string, string>, 'an expiry not in D-186'],
    [{ name: 'ok', kind: 'standard', status: 'sent' }, 'extra key'],
    [{ name: 'a\u0000b', kind: 'standard' }, 'a NUL character'],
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
      // A scheduled campaign has its time (0013 campaigns_scheduled_check).
      await q(`INSERT INTO campaigns (owner_user_id, name, status, sent_at, created_at, scheduled_at)
        VALUES ($1, $2, $3, $4, now() - make_interval(days => $5), CASE WHEN $3 = 'scheduled' THEN now() + interval '1 day' END)`, [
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
    expect(page.items[0]).toEqual({ id: expect.any(Number), name: 'Flu jab reminder, Oct', kind: 'standard', status: 'draft', createdAt: expect.any(String), sentAt: null, scheduledAt: null, finishedAt: null, problems: null, stopping: false });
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

  it('flags a stopped or halted row whose stop job hasn’t finished (D-167, delete waits)', async () => {
    const call = await as(a);
    const [{ id }] = await q(`INSERT INTO campaigns (owner_user_id, name, status) VALUES ($1, 'Stopping row', 'stopped') RETURNING id`, [a]);
    const [{ id: imp }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status) VALUES ($1, 'k', 'f.csv', 'ready') RETURNING id`, [id]);
    await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id, status, finished_at) VALUES ($1, 'initial', $2, 'done', now())`, [id, imp]);
    const [{ id: run }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id, status) VALUES ($1, 'retry', $2, 'stopped') RETURNING id`, [id, imp]);
    const row = async () => (await list(call, '?q=Stopping%20row')).items[0]!.stopping;
    expect(await row()).toBe(true); // the latest run, not any earlier finished one
    await q(`UPDATE campaign_runs SET finished_at = now() WHERE id = $1`, [run]);
    expect(await row()).toBe(false);
    expect((await list(call)).items.every((i) => typeof i.stopping === 'boolean')).toBe(true);
    // beforeEach deletes every campaign, so take the run and import rows that point at this one with it.
    await q(`DELETE FROM campaign_runs WHERE campaign_id = $1`, [id]);
    await q(`DELETE FROM imports WHERE campaign_id = $1`, [id]);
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

describe('draft load and message save (S-030, S-023 server side)', () => {
  async function draft(owner = a) {
    const call = await as(owner);
    const { id } = (await (await call('POST', '/api/campaigns', { name: 'Draft', kind: 'standard' })).json()) as { id: number };
    return { call, id };
  }

  it('loads the draft from the writer with the fixed sender and the officer address', async () => {
    const { call, id } = await draft();
    const res = await call('GET', `/api/campaigns/${id}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      id, name: 'Draft', kind: 'standard', status: 'draft', version: 1, updatedAt: expect.any(String), scheduledAt: null, bccMe: false,
      message: { fromName: null, subject: null, previewText: null, bodyHtml: null, replyTo: 'a@moh.gov.sg' },
      sender: { address: 'donotreply@postwoman.localhost', via: 'via Postman' },
      filesOrigin: 'http://localhost:8333/attachments',
      officerEmail: 'a@moh.gov.sg',
      lastTest: { status: 'none', sentAt: null, to: [], rowNo: null }, // FE-38, P-15
      singpass: null,
    });
    const other = await as(b);
    expect((await other('GET', `/api/campaigns/${id}`)).status).toBe(404);
    expect((await other('PUT', `/api/campaigns/${id}/message`, { version: 1, subject: 'x' })).status).toBe(404);
  });

  it('sanitises body and subject on the server, stores what it sanitised, derives fields', async () => {
    const { call, id } = await draft();
    const res = await call('PUT', `/api/campaigns/${id}/message`, {
      version: 1,
      subject: 'Hi {{Name}}\n<b>now</b><script>x</script>',
      bodyHtml:
        '<p onclick="steal()">Dear {{name}}</p><script>alert(1)</script><iframe src="https://evil"></iframe>' +
        '<a href="javascript:alert(1)">x</a><p style="background:url(https://evil)">at {{clinic}}</p>' +
        '<table><tbody><tr><th colspan="2">H</th></tr></tbody></table>',
      fromName: 'Ministry\r\nof Health',
      replyTo: '  Help@MOH.gov.sg ',
    });
    expect(res.status).toBe(200);
    const saved = await res.json();
    expect(saved).toEqual({
      version: 2,
      updatedAt: expect.any(String),
      message: {
        subject: 'Hi {{Name}}<br /><b>now</b>x',
        previewText: null,
        bodyHtml: '<p>Dear {{name}}</p>alert(1)<a href>x</a><p style>at {{clinic}}</p><table><tbody><tr><th colspan="2">H</th></tr></tbody></table>',
        fromName: 'Ministry  of Health',
        replyTo: 'help@moh.gov.sg',
      },
      testStatus: 'none', // FE-42: whether the last test still matches
    });
    expect(await q(`SELECT params FROM email_templates WHERE campaign_id = $1`, [id])).toEqual([{ params: ['name', 'clinic'] }]);
    expect(await q(`SELECT count(*)::int AS n FROM audit_log WHERE resource_id = $1 AND action <> 'campaign.created'`, [String(id)])).toEqual([{ n: 0 }]);
  });

  it('keeps incomplete drafts: empty fields, broken template syntax, blank reply-to (D-067)', async () => {
    const { call, id } = await draft();
    const res = await call('PUT', `/api/campaigns/${id}/message`, { version: 1, subject: '', bodyHtml: '<p>{{ unclosed</p>', replyTo: '  ', fromName: 'MOH!' });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { message: unknown }).message).toEqual({ subject: '', previewText: null, bodyHtml: '<p>{{ unclosed</p>', replyTo: null, fromName: 'MOH!' });
    expect(await q(`SELECT params FROM email_templates WHERE campaign_id = $1`, [id])).toEqual([{ params: [] }]);
  });

  it('version check: same version twice, exactly one wins; a retry of a landed save gets 409', async () => {
    const { call, id } = await draft();
    const results = await Promise.all([1, 2].map((n) => call('PUT', `/api/campaigns/${id}/message`, { version: 1, subject: `writer ${n}` })));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const conflict = await results.find((r) => r.status === 409)!.json();
    expect(conflict).toEqual({ code: 'version_conflict', message: expect.any(String), currentVersion: 2, updatedAt: expect.any(String) });
    expect((await call('PUT', `/api/campaigns/${id}/message`, { version: 1, subject: 'retry' })).status).toBe(409);
    expect((await call('PUT', `/api/campaigns/${id}/message`, { version: 2, subject: 'next' })).status).toBe(200);
  });

  it('only drafts are editable (409 not_editable)', async () => {
    const { call, id } = await draft();
    await q(`UPDATE campaigns SET status = 'scheduled', scheduled_at = now() + interval '1 day' WHERE id = $1`, [id]);
    const res = await call('PUT', `/api/campaigns/${id}/message`, { version: 1, subject: 'x' });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ code: 'not_editable', message: 'Only drafts can be edited' });
  });

  it('autosave does not extend the session (D-059)', async () => {
    const { id } = await draft();
    const { id: sessionId } = await identity.createSession(redis, a);
    // Last activity 10 minutes ago, on every session, including this one.
    const before = Date.now() - 10 * 60_000;
    for (const k of await redis.keys('sess:*')) await redis.hset(k, 's', before);
    const res = await fetch(`${base}/api/campaigns/${id}/message`, {
      method: 'PUT',
      headers: { cookie: `${SESSION_COOKIE}=${sessionId}`, 'x-postwoman-csrf': '1', 'content-type': 'application/json' },
      body: JSON.stringify({ version: 1, subject: 'x' }),
    });
    expect(res.status).toBe(200);
    expect(Number(res.headers.get('x-session-idle-expires-at'))).toBe(before + 30 * 60_000);
  });

  it('caps the body and says so; needs a version and a field', async () => {
    const { call, id } = await draft();
    const big = await call('PUT', `/api/campaigns/${id}/message`, { version: 1, bodyHtml: 'x'.repeat(1_000_001) });
    expect(big.status).toBe(400);
    expect(((await big.json()) as { message: string }).message).toMatch(/up to 1,000,000 characters/);
    expect((await call('PUT', `/api/campaigns/${id}/message`, { subject: 'x' })).status).toBe(400);
    expect((await call('PUT', `/api/campaigns/${id}/message`, { version: 1 })).status).toBe(400);
  });

  it('drops NUL from draft fields instead of failing (Postgres text cannot hold it)', async () => {
    const { call, id } = await draft();
    const res = await call('PUT', `/api/campaigns/${id}/message`, { version: 1, subject: 'a\u0000b', bodyHtml: '<p>c\u0000d</p>', fromName: 'e\u0000f', replyTo: 'g\u0000@x.gov.sg' });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { message: unknown }).message).toEqual({ subject: 'ab', previewText: null, bodyHtml: '<p>cd</p>', fromName: 'ef', replyTo: 'g@x.gov.sg' });
    expect((await call('GET', `/api/campaigns?q=${encodeURIComponent('a\u0000')}`)).status).toBe(400);
  });
});

// S-033 (D-134 (1), SA-47 §3, §7): a body with a foreign image saves like any draft (D-067), and
// test-send is blocked (send, with the same blocker list, in send.int.test.ts). This route is also the API caller's path: nothing but the editor
// checks before it. The predicate's whole table is in packages/contracts/src/images.test.ts.
describe('S-033 allowed image hosts: save keeps, test blocks', () => {
  const img = (src: string) => `<p>Dear {{name}}</p><img src="${src}" alt="Poster">`;
  async function save(bodyHtml: string) {
    const call = await as(a);
    const { id } = (await (await call('POST', '/api/campaigns', { name: 'Draft', kind: 'standard' })).json()) as { id: number };
    const res = await call('PUT', `/api/campaigns/${id}/message`, { version: 1, bodyHtml });
    return { call, id, res };
  }
  /** The image blocker test-send reports, or undefined (send's is in send.int.test.ts: this app has no jobs queue). */
  async function imageBlocker(call: Awaited<ReturnType<typeof as>>, id: number) {
    const res = await call('POST', `/api/campaigns/${id}/test-send`, { version: 2, to: ['a@moh.gov.sg'] });
    expect(res.status).toBe(409); // no file here, so something always blocks
    return ((await res.json()) as { blockers: { code: string }[] }).blockers.find((b) => b.code === 'image_host_not_allowed');
  }

  it.each(IMAGE_HOSTS)('S-033: saves an image from %s, and it does not block', async (host) => {
    const { call, id, res } = await save(img(`https://${host}/poster.png`));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { message: { bodyHtml: string } }).message.bodyHtml).toContain(`src="https://${host}/poster.png"`);
    expect(await imageBlocker(call, id)).toBeUndefined();
  });

  it.each([
    ['a field', img('{{photo}}')],
    ['cid:', img('cid:logo')],
    ['an allowed host in upper case', img('https://FILE.GO.GOV.SG/a.png')],
    ['an allowed host with :443', img('https://file.go.gov.sg:443/a.png')],
    ['a scheme the sanitiser empties', img('HTTPS://EVIL.COM/x.png')],
  ])('S-033: %s does not block', async (_label, bodyHtml) => {
    const { call, id, res } = await save(bodyHtml);
    expect(res.status).toBe(200);
    expect(await imageBlocker(call, id)).toBeUndefined();
  });

  // Each src survives the sanitiser, so the check reads the sanitised body: an entity-encoded host is
  // decoded, and an <img> inside a stripped tag stays.
  it.each<[string, string, string | undefined]>([
    ['a foreign host', img('https://evil.com/x.png'), 'evil.com'],
    ['an allowed host as a prefix', img('https://file.go.gov.sg.evil.com/x.png'), 'file.go.gov.sg.evil.com'],
    ['an allowed host as userinfo', img('https://file.go.gov.sg@evil.com/x.png'), 'evil.com'],
    ['a subdomain of an allowed host', img('https://x.file.go.gov.sg/x.png'), 'x.file.go.gov.sg'],
    ['an allowed host on another port', img('https://file.go.gov.sg:8443/x.png'), 'file.go.gov.sg:8443'],
    ['http: on an allowed host', img('http://file.go.gov.sg/x.png'), 'file.go.gov.sg'],
    ['a protocol-relative foreign host', img('//evil.com/x.png'), undefined],
    ['a relative src', img('/x.png'), undefined],
    ['a data: URI', img('data:image/png;base64,iVBO'), undefined],
    ['an entity-encoded foreign host', img('https://&#101;vil.com/x.png'), 'evil.com'],
    ['leading spaces', img('  https://evil.com/x.png'), 'evil.com'],
    ['an image inside a stripped tag', '<p>Hi</p><iframe><img src="https://evil.com/x.png"></iframe>', 'evil.com'],
    ['a repeated src, foreign first', '<p>Hi</p><img src="https://evil.com/x.png" src="https://file.go.gov.sg/a.png">', 'evil.com'],
    ['a repeated src, foreign last', '<p>Hi</p><img src="https://file.go.gov.sg/a.png" src="https://evil.com/x.png">', 'evil.com'],
    ['one foreign image among allowed ones', img('https://file.go.gov.sg/a.png') + img('https://evil.com/x.png'), 'evil.com'],
  ])('S-033: %s saves, then blocks test-send', async (_label, bodyHtml, host) => {
    const { call, id, res } = await save(bodyHtml);
    expect(res.status).toBe(200);
    expect(await q(`SELECT c.version FROM campaigns c WHERE c.id = $1`, [id])).toEqual([{ version: 2 }]);
    const blocker = host ? { code: 'image_host_not_allowed', host } : { code: 'image_host_not_allowed' };
    expect(await imageBlocker(call, id)).toEqual(blocker);
  });

  it('S-033: hosts only the dev editor page allows are blocked too (SA-47 §3)', async () => {
    const { call, id } = await save(img('https://api-staging.postman.gov.sg/x.png'));
    expect(await imageBlocker(call, id)).toEqual({ code: 'image_host_not_allowed', host: 'api-staging.postman.gov.sg' });
  });
});
