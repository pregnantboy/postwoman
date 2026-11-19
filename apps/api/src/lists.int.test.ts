import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { ListDetail, ListImport, ListSummary, RecipientsReview, RecipientsState, UploadUrl } from '@postwoman/contracts';
import { createDb, createRedis, createWriterDb, identity, loadConfig, recipients, runMigrations, type JobsQueue, type Uploads } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { SESSION_COOKIE } from './auth.js';

// The lists API and a campaign's target as server_user (S-042, S-043; SA-59 §5-§8, L8). S3 and the
// jobs queue are fakes; the check and apply jobs run here by hand, as the worker would.
let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let db: ReturnType<typeof createDb>;
let redis: ReturnType<typeof createRedis>;
let server: Server;
let base: string;
let a: number;
let b: number;
const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows;

const added: { name: string; data: unknown; jobId?: string }[] = [];
const jobs = { add: async (name: string, data: unknown, opts: { jobId?: string }) => void added.push({ name, data, jobId: opts.jobId }) } as unknown as JobsQueue;
const uploads: Uploads = { presignPut: async (key) => ({ url: `http://s3.test/uploads/${key}`, expiresAt: new Date(Date.now() + 300_000) }) };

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
  server = createApp({ logger: pino({ level: 'silent' }), auth: { db: db.db, dbRead: db.dbRead, redis, config, mailer: { send: async () => undefined } }, uploads, jobs }).listen(0);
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
  added.length = 0;
  for (const t of ['import_rows', 'imports', 'mailing_list_members', 'campaigns', 'mailing_lists']) await q(`DELETE FROM ${t}`);
});

const sessionCookie = async (userId: number) => `${SESSION_COOKIE}=${(await identity.createSession(redis, userId)).id}`;

async function as(userId: number) {
  const { id } = await identity.createSession(redis, userId);
  return async <T = unknown>(method: string, path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { cookie: `${SESSION_COOKIE}=${id}`, 'content-type': 'application/json', 'x-postwoman-csrf': '1' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : null) as T };
  };
}

/** Upload and check a CSV through the API, running jobs:import as the worker would. */
async function uploadChecked(api: Awaited<ReturnType<typeof as>>, listId: number, csv: string) {
  const { body: url } = await api<UploadUrl>('POST', `/api/lists/${listId}/upload`, { filename: 'flu.csv', size: csv.length });
  const { status, body: started } = await api<{ id: number }>('POST', `/api/lists/${listId}/imports`, { key: url.key, filename: 'flu.csv' });
  expect(status).toBe(201);
  expect(added.at(-1)).toMatchObject({ name: 'import', jobId: `import-${started.id}` });
  const { Readable } = await import('node:stream');
  const source = { get: async () => ({ body: Readable.from([Buffer.from(csv)]), size: csv.length, etag: null }), delete: async () => undefined };
  await recipients.runImport({ db: db.db, pool: db.pool, uploads: source }, started.id);
  return (await api<ListImport>('GET', `/api/lists/${listId}/imports/${started.id}`)).body;
}

describe('/api/lists (S-042)', () => {
  it('create, index, detail, rename; names validated', async () => {
    const api = await as(a);
    expect((await api('POST', '/api/lists', { name: '  ' })).status).toBe(400);
    expect((await api('POST', '/api/lists', { name: 'x'.repeat(101) })).status).toBe(400);
    const { status, body } = await api<{ id: number }>('POST', '/api/lists', { name: ' Flu jab reminders ' });
    expect(status).toBe(201);
    expect((await api<ListSummary[]>('GET', '/api/lists')).body).toEqual([
      { id: body.id, name: 'Flu jab reminders', memberCount: 0, unsubscribedCount: 0, updatedAt: expect.any(String), columns: [], usedBy: [] },
    ]);
    expect((await api('PUT', `/api/lists/${body.id}/name`, { name: 'Flu 2026' })).status).toBe(200);
    expect((await api<ListDetail>('GET', `/api/lists/${body.id}`)).body).toMatchObject({ name: 'Flu 2026', recentCampaigns: [], applying: null });
  });

  it('upload, check, apply through the API; stale and unknown modes refused', async () => {
    const api = await as(a);
    const { body: list } = await api<{ id: number }>('POST', '/api/lists', { name: 'Flu' });
    const bad = await api('POST', `/api/lists/${list.id}/imports`, { key: `lists/${list.id + 1}/0b5c3b0e-3a5e-4b8e-9b0e-0b5c3b0e3a5e.csv`, filename: 'f.csv' });
    expect(bad.status).toBe(400);
    const imp = await uploadChecked(api, list.id, 'recipient,name\na@example.com,A\nb@example.com,B\n');
    expect(imp).toMatchObject({ status: 'ready', version: 1, diff: { new: 2, resultAdd: 2 } });
    expect((await api('POST', `/api/lists/${list.id}/imports/${imp.id}/apply`, { mode: 'merge', version: 1 })).status).toBe(400);
    expect((await api('POST', `/api/lists/${list.id}/imports/${imp.id}/apply`, { mode: 'add', version: 7 })).body).toMatchObject({ code: 'list_changed' });
    const res = await api('POST', `/api/lists/${list.id}/imports/${imp.id}/apply`, { mode: 'add', version: 1 });
    expect(res.status).toBe(202);
    expect(added.at(-1)).toEqual({ name: 'list-apply', data: { importId: imp.id }, jobId: `list-apply-${imp.id}` });
    expect((await api<ListDetail>('GET', `/api/lists/${list.id}`)).body.applying).toEqual({ importId: imp.id, mode: 'add' });
    const { lists } = await import('@postwoman/core');
    await lists.applyImport(db.db, imp.id);
    expect((await api<ListDetail>('GET', `/api/lists/${list.id}`)).body).toMatchObject({ memberCount: 2, applying: null, columns: ['recipient', 'name'] });
    expect((await api<{ members: unknown[] }>('GET', `/api/lists/${list.id}/members`)).body.members).toHaveLength(2);
    expect((await api('GET', `/api/lists/${list.id}/members?after=x&q=a@example.com`)).status).toBe(400);
    const bad2 = await uploadChecked(api, list.id, 'recipient,name\nnot-an-address,=cmd\nc@example.com,C\n');
    const csv = await fetch(`${base}/api/lists/${list.id}/imports/${bad2.id}/invalid`, { headers: { cookie: (await sessionCookie(a)) } });
    expect(await csv.text()).toBe("row,recipient,name,reason\r\n2,not-an-address,'=cmd,Not a valid email address\r\n");
  });

  it("another officer's list is the same 404 as a missing one, on every route (L8)", async () => {
    const api = await as(a);
    const { body: list } = await api<{ id: number }>('POST', '/api/lists', { name: 'Mine' });
    const other = await as(b);
    const missing = await other('GET', '/api/lists/999999');
    expect(missing).toEqual({ status: 404, body: { code: 'not_found', message: 'Not found' } });
    for (const [method, path, body] of [
      ['GET', `/api/lists/${list.id}`],
      ['PUT', `/api/lists/${list.id}/name`, { name: 'x' }],
      ['GET', `/api/lists/${list.id}/members`],
      ['GET', `/api/lists/${list.id}/unsubscribed`],
      ['POST', `/api/lists/${list.id}/upload`, { filename: 'f.csv', size: 10 }],
      ['POST', `/api/lists/${list.id}/imports`, { key: `lists/${list.id}/0b5c3b0e-3a5e-4b8e-9b0e-0b5c3b0e3a5e.csv`, filename: 'f.csv' }],
      ['GET', `/api/lists/${list.id}/imports/1`],
      ['POST', `/api/lists/${list.id}/imports/1/apply`, { mode: 'add', version: 1 }],
      ['DELETE', `/api/lists/${list.id}`],
    ] as const) {
      expect(await other(method, path, body), `${method} ${path}`).toEqual(missing);
    }
    expect((await other<ListSummary[]>('GET', '/api/lists')).body).toEqual([]);
    // Nor can they point a campaign at it.
    const [{ id: theirs }] = await q(`INSERT INTO campaigns (owner_user_id, name) VALUES ($1, 'Theirs') RETURNING id`, [b]);
    expect(await other('PUT', `/api/campaigns/${theirs}/recipients/target`, { type: 'list', listId: list.id })).toEqual(missing);
  });

  it('delete: 204 then gone, the purge job queued; 409 list_in_use names the scheduled campaign', async () => {
    const api = await as(a);
    const { body: list } = await api<{ id: number }>('POST', '/api/lists', { name: 'Flu' });
    const [{ id: c }] = await q(
      `INSERT INTO campaigns (owner_user_id, name, target_type, mailing_list_id, status, scheduled_at) VALUES ($1, 'Later', 'list', $2, 'scheduled', '2026-12-01T01:00:00Z') RETURNING id`,
      [a, list.id],
    );
    expect(await api('DELETE', `/api/lists/${list.id}`)).toEqual({
      status: 409,
      body: { code: 'list_in_use', message: "You can't delete this list yet", campaigns: [{ id: Number(c), name: 'Later', status: 'scheduled', scheduledAt: '2026-12-01T01:00:00.000Z' }] },
    });
    await q(`UPDATE campaigns SET status = 'draft', scheduled_at = NULL WHERE id = $1`, [c]);
    expect((await api('DELETE', `/api/lists/${list.id}`)).status).toBe(204);
    expect(added.at(-1)).toEqual({ name: 'list-purge', data: { listId: list.id }, jobId: `list-purge-${list.id}` });
    expect((await api('GET', `/api/lists/${list.id}`)).status).toBe(404);
  });
});

describe('a campaign’s target (S-043)', () => {
  it('pick a list: the state says so, Review reads its members, and back to the CSV', async () => {
    const api = await as(a);
    const { body: list } = await api<{ id: number }>('POST', '/api/lists', { name: 'Flu' });
    await q(`INSERT INTO mailing_list_members (list_id, recipient_normalised, params) VALUES ($1, 'a@example.com', '{"recipient":"a@example.com"}')`, [list.id]);
    await q(`UPDATE mailing_lists SET member_count = 1, columns = '{recipient}' WHERE id = $1`, [list.id]);
    const [{ id: c }] = await q(`INSERT INTO campaigns (owner_user_id, name) VALUES ($1, 'Flu') RETURNING id`, [a]);
    expect((await api('PUT', `/api/campaigns/${c}/recipients/target`, { type: 'list' })).status).toBe(400);
    expect((await api('PUT', `/api/campaigns/${c}/recipients/target`, { type: 'list', listId: list.id })).status).toBe(200);
    expect((await api<RecipientsState>('GET', `/api/campaigns/${c}/recipients`)).body.target).toEqual({ type: 'list', listId: list.id, name: 'Flu', memberCount: 1, deleted: false, columns: ['recipient'] });
    expect((await api<RecipientsReview>('GET', `/api/campaigns/${c}/recipients/review`)).body).toMatchObject({ importId: 0, listId: list.id, filename: 'Flu', counts: { willReceive: 1 } });
    expect((await api('PUT', `/api/campaigns/${c}/recipients/target`, { type: 'import' })).status).toBe(200);
    expect((await api<RecipientsState>('GET', `/api/campaigns/${c}/recipients`)).body.target).toEqual({ type: 'import' });
    expect((await api('GET', `/api/campaigns/${c}/recipients/review`)).status).toBe(404);
  });
});
