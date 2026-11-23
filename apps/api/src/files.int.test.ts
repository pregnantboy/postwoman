import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { CampaignDraft, CreatedCampaign, FileState, FileUpload } from '@postwoman/contracts';
import { createDb, createFileUploads, createRedis, createWriterDb, identity, loadConfig, runMigrations } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { SESSION_COOKIE } from './auth.js';

// S-036, S-138 routes (SA-67 §3, §6, §7) against real Postgres and Redis, as server_user. Signing is offline.
let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let db: ReturnType<typeof createDb>;
let redis: ReturnType<typeof createRedis>;
let server: Server;
let base: string;
let a: number;
let b: number;
const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows;
const FILES = 'https://files.pw.example.gov.sg';
const sent: unknown[] = [];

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
  const config = loadConfig({ DATABASE_URL: pgc.url('server_user'), FILES_PUBLIC_ORIGIN: FILES, S3_PRESIGN_ENDPOINT: 'http://localhost:8333' });
  const files = createFileUploads(config, { region: 'ap-southeast-1', credentials: { accessKeyId: 'local', secretAccessKey: 'localsecret' } });
  server = createApp({
    logger: pino({ level: 'silent' }),
    auth: { db: db.db, dbRead: db.dbRead, redis, config, mailer: { send: async (m: unknown) => void sent.push(m) } },
    files,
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

async function as(userId: number) {
  const { id } = await identity.createSession(redis, userId);
  return (method: string, path: string, body?: unknown) =>
    fetch(`${base}${path}`, {
      method,
      redirect: 'manual',
      headers: { cookie: `${SESSION_COOKIE}=${id}`, 'x-postwoman-csrf': '1', 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
}
const png = { kind: 'image', filename: 'crest.png', size: 1000, contentType: 'image/png' };

describe('POST /api/campaigns/:id/files and GET /api/files/:id (SA-67 §3)', () => {
  it('presigns for the owner’s draft; the owner polls it; another officer gets 404 on both', async () => {
    const api = await as(a);
    const { id } = (await (await api('POST', '/api/campaigns', { name: 'Flu', kind: 'standard' })).json()) as CreatedCampaign;
    const res = await api('POST', `/api/campaigns/${id}/files`, png);
    expect(res.status).toBe(201);
    const up = (await res.json()) as FileUpload;
    expect(up).toMatchObject({ headers: { 'content-type': 'image/png' }, publicUrl: `${FILES}/images/${up.fileId}.png` });
    expect(new URL(up.url).searchParams.get('X-Amz-SignedHeaders')).toBe('content-length;content-type;host');
    const state = (await (await api('GET', `/api/files/${up.fileId}`)).json()) as FileState;
    expect(state).toEqual({ id: up.fileId, kind: 'image', name: 'crest.png', size: 1000, status: 'pending', publicUrl: up.publicUrl });
    const other = await as(b);
    expect((await other('POST', `/api/campaigns/${id}/files`, png)).status).toBe(404);
    expect((await other('GET', `/api/files/${up.fileId}`)).status).toBe(404);
    expect((await api('GET', '/api/files/not-a-uuid')).status).toBe(400);
    for (const body of [{ ...png, size: 6 * 1024 * 1024 }, { ...png, contentType: 'image/svg+xml' }, { ...png, extra: 1 }]) {
      expect((await api('POST', `/api/campaigns/${id}/files`, body)).status).toBe(400);
    }
  });

  it('the draft carries FILES_PUBLIC_ORIGIN; the app and preview CSPs allow it for images', async () => {
    const api = await as(a);
    const { id } = (await (await api('POST', '/api/campaigns', { name: 'Flu', kind: 'standard' })).json()) as CreatedCampaign;
    const res = await api('GET', `/api/campaigns/${id}`);
    expect(((await res.json()) as CampaignDraft).filesOrigin).toBe(FILES);
    expect(res.headers.get('content-security-policy')?.split(';').find((d) => d.startsWith('img-src'))).toContain(` ${FILES}/`);
    const preview = (await api('GET', `/api/campaigns/${id}/preview.html`)).headers.get('content-security-policy') ?? '';
    expect(preview).toMatch(new RegExp(`img-src [^;]* ${FILES}/;`));
  });
});

describe('GET /a/:id (SA-67 §6, M16)', () => {
  it('a ready attachment is a no-store 302 to an octet-stream download; pending 404; refused 410; no session needed', async () => {
    const api = await as(a);
    const { id } = (await (await api('POST', '/api/campaigns', { name: 'Flu', kind: 'standard' })).json()) as CreatedCampaign;
    const up = (await (await api('POST', `/api/campaigns/${id}/files`, { kind: 'attachment', filename: 'Form 1.pdf', size: 10, contentType: 'application/pdf' })).json()) as FileUpload;
    expect(up.publicUrl).toBe(`http://localhost:3000/a/${up.fileId}`);
    const get = () => fetch(`${base}/a/${up.fileId}`, { redirect: 'manual' });
    expect((await get()).status).toBe(404);
    await q(`UPDATE files SET status = 'ready' WHERE id = $1`, [up.fileId]);
    const ok = await get();
    expect(ok.status).toBe(302);
    expect([ok.headers.get('cache-control'), ok.headers.get('referrer-policy'), ok.headers.get('x-content-type-options')]).toEqual(['no-store', 'no-referrer', 'nosniff']);
    const to = new URL(ok.headers.get('location')!);
    expect(to.pathname).toBe(`/attachments/files/${up.fileId}`);
    expect(to.searchParams.get('response-content-type')).toBe('application/octet-stream');
    await q(`UPDATE files SET status = 'infected' WHERE id = $1`, [up.fileId]);
    expect((await get()).status).toBe(410);
    expect((await fetch(`${base}/a/0b6f2a4e-8c1d-4f3a-9e2b-7d5c6a1b2c3d`)).status).toBe(404);
  });
});

describe('test send blockers (SA-67 §7, M17)', () => {
  it('blocks a test while an uploaded image is being checked; a ready one passes and isn’t taken for a foreign host', async () => {
    const api = await as(a);
    const { id } = (await (await api('POST', '/api/campaigns', { name: 'Flu', kind: 'standard' })).json()) as CreatedCampaign;
    const up = (await (await api('POST', `/api/campaigns/${id}/files`, png)).json()) as FileUpload;
    const { version } = (await (await api('PUT', `/api/campaigns/${id}/message`, {
      version: 1, fromName: 'MOH', subject: 'Hi', bodyHtml: `<p>Hello</p><p><img src="${up.publicUrl}" alt="Crest"></p>`,
    })).json()) as { version: number };
    const blocked = await api('POST', `/api/campaigns/${id}/test-send`, { version, to: ['a@moh.gov.sg'] });
    expect(blocked.status).toBe(409);
    expect(((await blocked.json()) as { blockers: unknown[] }).blockers).toEqual([{ code: 'file_checking', fileId: up.fileId, name: 'crest.png' }]);
    // While checking, the preview shows the file's name in a box, never the image's (403) URL (UX-72).
    const pending = await (await api('GET', `/api/campaigns/${id}/preview.html`)).text();
    expect(pending).toContain('Checking crest.png for viruses…');
    expect(pending).not.toContain(up.publicUrl);
    await q(`UPDATE files SET status = 'infected' WHERE id = $1`, [up.fileId]);
    const flagged = await (await api('GET', `/api/campaigns/${id}/preview.html`)).text();
    expect(flagged).toMatch(/border:1\.5px dashed #a12a1c[^>]*><svg[^]*<\/svg>crest\.png<\/span>/);
    await q(`UPDATE files SET status = 'pending' WHERE id = $1`, [up.fileId]);
    await q(`UPDATE files SET status = 'ready' WHERE id = $1`, [up.fileId]);
    const ok = await api('POST', `/api/campaigns/${id}/test-send`, { version, to: ['a@moh.gov.sg'] });
    expect(ok.status).toBe(200);
    // The renderer keeps the uploaded image (S-138, M18), in the test email and the preview.
    expect(JSON.stringify(sent.at(-1))).toContain(up.publicUrl);
    expect(await (await api('GET', `/api/campaigns/${id}/preview.html`)).text()).toContain(up.publicUrl);
  });
});
