import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { CampaignDraft, CreatedCampaign } from '@postwoman/contracts';
import { createDb, createRedis, createWriterDb, identity, loadConfig, runMigrations } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { SESSION_COOKIE } from './auth.js';

// S-022 delete and duplicate, S-035 BCC me (SA-68 §3-5, D-164) against real Postgres and Redis, as server_user.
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
type Api = Awaited<ReturnType<typeof as>>;
const create = async (api: Api, name = 'Flu', kind = 'standard') => (await (await api('POST', '/api/campaigns', { name, kind })).json()) as CreatedCampaign;
const codeOf = async (res: Response) => [res.status, ((await res.json()) as { code: string }).code];

describe('DELETE /api/campaigns/:id (S-022, SA-68 §3)', () => {
  it('deletes a draft: 204, audited, then 404 everywhere and gone from the list', async () => {
    const api = await as(a);
    const { id } = await create(api, 'Old draft');
    expect((await api('DELETE', `/api/campaigns/${id}`)).status).toBe(204);
    expect(await q(`SELECT actor_user_id, details FROM audit_log WHERE action = 'campaign.deleted' AND resource_id = $1`, [String(id)])).toEqual([
      { actor_user_id: a, details: { status: 'draft', name: 'Old draft' } },
    ]);
    expect((await api('GET', `/api/campaigns/${id}`)).status).toBe(404);
    expect((await api('DELETE', `/api/campaigns/${id}`)).status).toBe(404);
    const list = (await (await api('GET', '/api/campaigns')).json()) as { items: { id: number }[] };
    expect(list.items.map((c) => c.id)).not.toContain(id);
    // Soft: the row and its message stay for citizens' links and redaction (D-022).
    expect(await q(`SELECT count(*)::int AS n FROM email_templates WHERE campaign_id = $1`, [id])).toEqual([{ n: 1 }]);
  });

  it('refuses scheduled and sending (409 not_deletable) and a run still stopping (409 still_stopping)', async () => {
    const api = await as(a);
    const { id } = await create(api);
    for (const status of ['scheduled', 'sending']) {
      await q(`UPDATE campaigns SET status = $2, scheduled_at = now() + interval '1 day' WHERE id = $1`, [id, status]);
      expect(await codeOf(await api('DELETE', `/api/campaigns/${id}`)), status).toEqual([409, 'not_deletable']);
    }
    const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status) VALUES ($1, 'k', 'f.csv', 'ready') RETURNING id`, [id]);
    const [{ id: runId }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id, status) VALUES ($1, 'initial', $2, 'stopped') RETURNING id`, [id, importId]);
    for (const status of ['stopped', 'halted']) {
      await q(`UPDATE campaigns SET status = $2 WHERE id = $1`, [id, status]);
      expect(await codeOf(await api('DELETE', `/api/campaigns/${id}`)), status).toEqual([409, 'still_stopping']);
    }
    expect(await q(`SELECT deleted_at FROM campaigns WHERE id = $1`, [id])).toEqual([{ deleted_at: null }]);
    // The stop job finished: a halted (or stopped) campaign can go, giving up Resume (D-164 Q-A4).
    await q(`UPDATE campaign_runs SET finished_at = now() WHERE id = $1`, [runId]);
    expect((await api('DELETE', `/api/campaigns/${id}`)).status).toBe(204);
  });

  it('deletes a sent campaign; another officer gets 404 and changes nothing', async () => {
    const api = await as(a);
    const { id } = await create(api);
    await q(`UPDATE campaigns SET status = 'sent' WHERE id = $1`, [id]);
    expect((await (await as(b))('DELETE', `/api/campaigns/${id}`)).status).toBe(404);
    expect(await q(`SELECT deleted_at FROM campaigns WHERE id = $1`, [id])).toEqual([{ deleted_at: null }]);
    expect((await api('DELETE', `/api/campaigns/${id}`)).status).toBe(204);
  });
});

describe('POST /api/campaigns/:id/duplicate (S-022, SA-68 §4)', () => {
  it('copies the message only, as "Copy of …", a new draft of the same kind; audited with duplicatedFrom', async () => {
    const api = await as(a);
    const { id } = await create(api, 'Flu jab');
    await q(`UPDATE campaigns SET kind = 'singpass', singpass_retention_days = 365 WHERE id = $1`, [id]); // not creatable until S-144
    await q(
      `UPDATE email_templates SET subject = 'Hi {{name}}', preview_text = 'Your jab', body_html = '<p>Dear {{name}}</p>', from_name = 'MOH', reply_to = 'flu@moh.gov.sg', params = '{name}' WHERE campaign_id = $1`,
      [id],
    );
    await q(
      `UPDATE campaigns SET status = 'sent', keep_duplicates = true, bcc_me = true, last_test_sent_hash = 'h', last_test_sent_at = now(), last_test_to = '{a@moh.gov.sg}', scheduled_at = now() WHERE id = $1`,
      [id],
    );
    const res = await api('POST', `/api/campaigns/${id}/duplicate`);
    expect(res.status).toBe(201);
    const copy = (await res.json()) as CreatedCampaign;
    expect(copy).toEqual({ id: expect.any(Number), name: 'Copy of Flu jab', kind: 'singpass', version: 1 });

    const draft = (await (await api('GET', `/api/campaigns/${copy.id}`)).json()) as CampaignDraft;
    const source = (await (await api('GET', `/api/campaigns/${id}`)).json()) as CampaignDraft;
    expect(draft.message).toEqual(source.message);
    expect(draft).toMatchObject({ status: 'draft', scheduledAt: null, bccMe: false, lastTest: { sentAt: null, to: [] } });
    expect(await q(`SELECT keep_duplicates, target_type, mailing_list_id FROM campaigns WHERE id = $1`, [copy.id])).toEqual([
      { keep_duplicates: false, target_type: 'import', mailing_list_id: null },
    ]);
    expect(await q(`SELECT params FROM email_templates WHERE campaign_id = $1`, [copy.id])).toEqual([{ params: ['name'] }]);
    expect(await q(`SELECT count(*)::int AS n FROM imports WHERE campaign_id = $1`, [copy.id])).toEqual([{ n: 0 }]);
    expect(await q(`SELECT details FROM audit_log WHERE action = 'campaign.created' AND resource_id = $1`, [String(copy.id)])).toEqual([
      { details: { kind: 'singpass', duplicatedFrom: id } },
    ]);
  });

  it('takes a name by the create rule; the default is cut to 100 characters; owner only; not a deleted one', async () => {
    const api = await as(a);
    const { id } = await create(api, 'x'.repeat(100));
    const cut = (await (await api('POST', `/api/campaigns/${id}/duplicate`, {})).json()) as CreatedCampaign;
    expect(cut.name).toBe(`Copy of ${'x'.repeat(92)}`);
    const named = (await (await api('POST', `/api/campaigns/${id}/duplicate`, { name: '  Flu 2027  ' })).json()) as CreatedCampaign;
    expect(named.name).toBe('Flu 2027');
    for (const name of ['   ', 'x'.repeat(101), 'a\u0000b']) expect((await api('POST', `/api/campaigns/${id}/duplicate`, { name })).status).toBe(400);
    expect((await (await as(b))('POST', `/api/campaigns/${id}/duplicate`)).status).toBe(404);
    await q(`UPDATE campaigns SET deleted_at = now() WHERE id = $1`, [id]);
    expect((await api('POST', `/api/campaigns/${id}/duplicate`)).status).toBe(404);
  });
});

describe('PUT /api/campaigns/:id/bcc (S-035, SA-68 §5)', () => {
  it('sets BCC me on a draft without a version bump; the draft shows it; drafts only; owner only', async () => {
    const api = await as(a);
    const { id, version } = await create(api);
    const res = await api('PUT', `/api/campaigns/${id}/bcc`, { bccMe: true });
    expect([res.status, await res.json()]).toEqual([200, { bccMe: true }]);
    const draft = (await (await api('GET', `/api/campaigns/${id}`)).json()) as CampaignDraft;
    expect([draft.bccMe, draft.version]).toEqual([true, version]);
    expect(await q(`SELECT count(*)::int AS n FROM audit_log WHERE resource_id = $1`, [String(id)])).toEqual([{ n: 1 }]); // created only
    for (const body of [{}, { bccMe: 'yes' }, { bccMe: true, x: 1 }]) expect((await api('PUT', `/api/campaigns/${id}/bcc`, body)).status).toBe(400);
    expect((await (await as(b))('PUT', `/api/campaigns/${id}/bcc`, { bccMe: false })).status).toBe(404);
    await q(`UPDATE campaigns SET status = 'sent' WHERE id = $1`, [id]);
    expect(await codeOf(await api('PUT', `/api/campaigns/${id}/bcc`, { bccMe: false }))).toEqual([409, 'not_editable']);
    expect(await q(`SELECT bcc_me FROM campaigns WHERE id = $1`, [id])).toEqual([{ bcc_me: true }]);
  });
});
