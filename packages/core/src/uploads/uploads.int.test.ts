import { policyBucket, startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { campaigns, createDb, createFileStore, createFileUploads, createRedis, createWriterDb, runMigrations, uploads, type FileStore } from '../index.js';

// S-036, S-138 as server_user (SA-67 §3-§7, D-163, D-164): presign, the scan state machine, the backstop,
// the fake scanner, downloads and the test/send blockers. A Map stands in for the attachments bucket.
let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let app: ReturnType<typeof createDb>;
let redis: ReturnType<typeof createRedis>;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const origins = { files: 'https://files.pw.example.gov.sg', app: 'https://pw.example.gov.sg' };
const files = createFileUploads(
  { S3_BUCKET_ATTACHMENTS: 'attachments', S3_ENDPOINT: undefined, S3_PRESIGN_ENDPOINT: 'http://localhost:8333' },
  { region: 'ap-southeast-1', credentials: { accessKeyId: 'local', secretAccessKey: 'localsecret' } },
);

/** The bucket: objects by key with their tag; `deleted` records deleteAll calls. */
function fakeStore() {
  const objects = new Map<string, { body: Buffer; tag: string | null }>();
  const deleted: string[] = [];
  const store: FileStore = {
    exists: async (k) => objects.has(k),
    head: async (k, n) => objects.get(k)?.body.subarray(0, n) ?? null,
    scanTag: async (k) => objects.get(k)?.tag ?? null,
    setScanTag: async (k, v) => void (objects.get(k)!.tag = v),
    deleteAll: async (k) => void (objects.delete(k), deleted.push(k)),
  };
  return { store, objects, deleted };
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
let owner: { id: number; email: string };
let campaignId: number;
const deps = () => ({ db: app.db, redis, uploads: files, origins });
const image = (filename = 'crest.png') => ({ kind: 'image' as const, filename, size: PNG.length, contentType: 'image/png' });

beforeAll(async () => {
  pgc = await startPostgres();
  const r = await startRedis();
  stopRedis = () => r.container.stop();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  redis = createRedis(r.url);
});

afterAll(async () => {
  redis?.disconnect();
  await app?.end();
  await stopRedis?.();
  await pgc?.container.stop();
});

let n = 0;
beforeEach(async () => {
  const email = `o${++n}@moh.gov.sg`;
  const [{ id }] = await q(`INSERT INTO users (email) VALUES ($1) RETURNING id`, [email]);
  owner = { id: Number(id), email };
  campaignId = (await campaigns.createCampaign(app.db, { owner, name: 'Flu', kind: 'standard', ip: null })).id;
});

describe('presign (SA-67 §3, M14, M19, M20)', () => {
  it('makes a pending row and a file.uploaded audit row, signs a PUT, and answers the public URL', async () => {
    const up = await uploads.createFile(deps(), { campaignId, owner, request: image('Tan Ah Kow.png'), ip: '10.0.0.1' });
    expect(up.publicUrl).toBe(`${origins.files}/images/${up.fileId}.png`);
    expect(up.headers).toEqual({ 'content-type': 'image/png' });
    expect(new URL(up.url).pathname).toBe(`/attachments/images/${up.fileId}.png`); // the key holds no name (M20)
    expect(await q(`SELECT owner_user_id, campaign_id, kind, original_name, size, content_type, status, s3_key FROM files WHERE id = $1`, [up.fileId])).toEqual([
      { owner_user_id: String(owner.id), campaign_id: String(campaignId), kind: 'image', original_name: 'Tan Ah Kow.png', size: String(PNG.length), content_type: 'image/png', status: 'pending', s3_key: `images/${up.fileId}.png` },
    ]);
    expect(await q(`SELECT actor_ip, details FROM audit_log WHERE action = 'file.uploaded' AND resource_id = $1`, [up.fileId])).toEqual([
      { actor_ip: '10.0.0.1', details: { fileId: up.fileId, kind: 'image', campaignId, filename: 'Tan Ah Kow.png', size: PNG.length } },
    ]);
    const att = await uploads.createFile(deps(), { campaignId, owner, request: { kind: 'attachment', filename: 'form.pdf', size: 10, contentType: 'application/pdf' }, ip: null });
    expect(att.publicUrl).toBe(`${origins.app}/a/${att.fileId}`);
    expect(att.headers).toEqual({ 'content-type': 'application/octet-stream' });
  });

  it('refuses a bad request (400 fields), a non-draft (409), someone else (404), and creates nothing', async () => {
    const before = await q(`SELECT count(*)::int AS n FROM files`);
    await expect(uploads.createFile(deps(), { campaignId, owner, request: { ...image(), contentType: 'image/svg+xml' }, ip: null })).rejects.toMatchObject({ status: 400, code: 'validation_error', fields: [{ path: 'contentType' }] });
    await expect(uploads.createFile(deps(), { campaignId, owner, request: { kind: 'attachment', filename: 'a.exe', size: 1, contentType: '' }, ip: null })).rejects.toMatchObject({ status: 400 });
    await expect(uploads.createFile(deps(), { campaignId, owner: { id: owner.id + 1000 }, request: image(), ip: null })).rejects.toMatchObject({ status: 404 });
    await q(`UPDATE campaigns SET status = 'sent' WHERE id = $1`, [campaignId]);
    await expect(uploads.createFile(deps(), { campaignId, owner, request: image(), ip: null })).rejects.toMatchObject({ status: 409, code: 'not_editable' });
    expect(await q(`SELECT count(*)::int AS n FROM files`)).toEqual(before);
  });

  it('the 21st attachment in a day is 429 with retryAt and makes no row; the 1 GiB total counts across kinds', async () => {
    const att = { kind: 'attachment' as const, filename: 'a.pdf', size: 1, contentType: '' };
    for (let i = 0; i < 20; i++) await uploads.createFile(deps(), { campaignId, owner, request: att, ip: null });
    await expect(uploads.createFile(deps(), { campaignId, owner, request: att, ip: null })).rejects.toMatchObject({ status: 429, code: 'rate_limited', extra: { retryAt: expect.any(Number) } });
    expect(await q(`SELECT count(*)::int AS n FROM files WHERE owner_user_id = $1`, [owner.id])).toEqual([{ n: 20 }]);
    // Images still have their own 100; bytes: 20 x 50 MiB fits, the next 50 MiB would pass 1 GiB.
    await uploads.createFile(deps(), { campaignId, owner, request: image(), ip: null });
    await redis.del(`rl:files:att:user:${owner.id}`, `rl:files:bytes:user:${owner.id}`);
    const big = { ...att, size: 50 * 1024 * 1024 };
    for (let i = 0; i < 20; i++) await uploads.createFile(deps(), { campaignId, owner, request: big, ip: null }).catch((e) => expect(i, String(e)).toBe(20));
    await redis.del(`rl:files:att:user:${owner.id}`);
    await expect(uploads.createFile(deps(), { campaignId, owner, request: big, ip: null })).rejects.toMatchObject({ status: 429 });
  });
});

describe('scan results (SA-67 §5, M15, M22)', () => {
  const upload = async (request: uploads.FileRequest = image()) => {
    const up = await uploads.createFile(deps(), { campaignId, owner, request, ip: null });
    const [{ s3_key: key }] = await q(`SELECT s3_key FROM files WHERE id = $1`, [up.fileId]);
    return { ...up, key: key as string };
  };
  const statusOf = async (id: string) => (await q(`SELECT status FROM files WHERE id = $1`, [id]))[0].status;

  it('clean and the right signature is ready; a replay changes nothing', async () => {
    const { store, objects } = fakeStore();
    const f = await upload();
    objects.set(f.key, { body: PNG, tag: null });
    expect(await uploads.applyScan({ db: app.db, store }, f.key, 'NO_THREATS_FOUND')).toBe('ready');
    expect(await statusOf(f.fileId)).toBe('ready');
    expect(await uploads.applyScan({ db: app.db, store }, f.key, 'THREATS_FOUND')).toBeNull();
    expect(await statusOf(f.fileId)).toBe('ready');
    expect(objects.has(f.key)).toBe(true);
  });

  it('clean but the wrong bytes is wrong_type; infected is audited; unsupported and failed are final; each is deleted', async () => {
    const { store, objects, deleted } = fakeStore();
    const cases = [
      ['NO_THREATS_FOUND', Buffer.from('<svg onload=alert(1)>'), 'wrong_type'],
      ['THREATS_FOUND', PNG, 'infected'],
      ['UNSUPPORTED', PNG, 'unsupported'],
      ['ACCESS_DENIED', PNG, 'scan_failed'],
      ['FAILED', PNG, 'scan_failed'],
    ] as const;
    for (const [result, body, status] of cases) {
      const f = await upload();
      objects.set(f.key, { body, tag: result });
      expect(await uploads.applyScan({ db: app.db, store }, f.key, result), result).toBe(status);
      expect(await statusOf(f.fileId)).toBe(status);
      expect(deleted).toContain(f.key);
      const audit = await q(`SELECT actor_user_id, details FROM audit_log WHERE action = 'file.infected' AND resource_id = $1`, [f.fileId]);
      expect(audit).toEqual(status === 'infected' ? [{ actor_user_id: null, details: { fileId: f.fileId } }] : []);
    }
  });

  it('clean, but the first-bytes read is refused (the tag not landed yet, AWS): stays pending for the backstop', async () => {
    const { store, objects } = fakeStore();
    const f = await upload();
    objects.set(f.key, { body: PNG, tag: null });
    const denied: FileStore = { ...store, head: async () => Promise.reject(Object.assign(new Error('AccessDenied'), { $metadata: { httpStatusCode: 403 } })) };
    expect(await uploads.applyScan({ db: app.db, store: denied }, f.key, 'NO_THREATS_FOUND')).toBeNull();
    expect(await statusOf(f.fileId)).toBe('pending');
    expect(objects.has(f.key)).toBe(true);
    expect(await uploads.applyScan({ db: app.db, store }, f.key, 'NO_THREATS_FOUND')).toBe('ready');
  });

  it('the fake scanner tags arrived objects and publishes GuardDuty events that applyScan takes', async () => {
    const { store, objects } = fakeStore();
    const clean = await upload();
    const eicar = await upload({ kind: 'attachment', filename: 'eicar.txt', size: 68, contentType: '' });
    const locked = await upload({ kind: 'attachment', filename: 'unsupported.pdf', size: 5, contentType: '' });
    const notYet = await upload();
    objects.set(clean.key, { body: PNG, tag: null });
    objects.set(eicar.key, { body: Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'), tag: null });
    objects.set(locked.key, { body: Buffer.from('%PDF-'), tag: null });
    const sent: string[] = [];
    expect(await uploads.fakeScan({ db: app.db, store, bucket: 'attachments', publish: async (b) => void sent.push(b) })).toBe(3);
    expect(objects.get(eicar.key)?.tag).toBe('THREATS_FOUND');
    for (const body of sent) {
      const e = uploads.parseScanEvent(body)!;
      await uploads.applyScan({ db: app.db, store }, e.key, e.result);
    }
    expect([await statusOf(clean.fileId), await statusOf(eicar.fileId), await statusOf(locked.fileId), await statusOf(notYet.fileId)]).toEqual(['ready', 'infected', 'unsupported', 'pending']);
    // Tagged objects aren't scanned twice.
    expect(await uploads.fakeScan({ db: app.db, store, bucket: 'attachments', publish: async () => undefined })).toBe(0);
  });

  it('the backstop: a lost event is healed from the tag; no tag after 20 min is scan_failed; no object after 1 h abandoned (M22b)', async () => {
    const { store, objects } = fakeStore();
    const lost = await upload();
    const noScan = await upload();
    const never = await upload();
    const fresh = await upload();
    objects.set(lost.key, { body: PNG, tag: 'NO_THREATS_FOUND' });
    objects.set(noScan.key, { body: PNG, tag: null });
    objects.set(fresh.key, { body: PNG, tag: null });
    await q(`UPDATE files SET created_at = now() - interval '6 minutes' WHERE id = $1`, [lost.fileId]);
    await q(`UPDATE files SET created_at = now() - interval '21 minutes' WHERE id = $1`, [noScan.fileId]);
    await q(`UPDATE files SET created_at = now() - interval '61 minutes' WHERE id = $1`, [never.fileId]);
    expect(await uploads.reconcileFiles({ db: app.db, store })).toEqual({ ready: 1, scan_failed: 1, abandoned: 1 });
    expect([await statusOf(lost.fileId), await statusOf(noScan.fileId), await statusOf(never.fileId), await statusOf(fresh.fileId)]).toEqual(['ready', 'scan_failed', 'abandoned', 'pending']);
    expect(objects.has(noScan.key)).toBe(false);
  });

  it('the backstop runs under the AWS bucket policy, which refuses reads of unscanned objects (SA-73 P1-6, D-217 (5))', async () => {
    const bucket = policyBucket();
    const store = createFileStore(
      { S3_BUCKET_ATTACHMENTS: 'pw-attachments', S3_ENDPOINT: undefined, S3_PRESIGN_ENDPOINT: undefined },
      { region: 'ap-southeast-1', credentials: { accessKeyId: 'local', secretAccessKey: 'localsecret' }, requestHandler: bucket.requestHandler },
    );
    const noScan = await upload();
    const never = await upload();
    bucket.objects.set(noScan.key, null);
    await q(`UPDATE files SET created_at = now() - interval '21 minutes' WHERE id = $1`, [noScan.fileId]);
    await q(`UPDATE files SET created_at = now() - interval '61 minutes' WHERE id = $1`, [never.fileId]);
    expect(await uploads.reconcileFiles({ db: app.db, store })).toEqual({ scan_failed: 1, abandoned: 1 });
    expect([await statusOf(noScan.fileId), await statusOf(never.fileId)]).toEqual(['scan_failed', 'abandoned']);
    expect(bucket.objects.has(noScan.key)).toBe(false);
    expect(bucket.requests.some((r) => r.startsWith('HEAD '))).toBe(false);
  });
});

describe('downloads and blockers (SA-67 §6, §7, M16, M17)', () => {
  it('/a/<id>: ready attachment presigns an octet-stream download; pending, unknown, image 404; refused 410', async () => {
    const att = await uploads.createFile(deps(), { campaignId, owner, request: { kind: 'attachment', filename: 'Form 1.pdf', size: 5, contentType: '' }, ip: null });
    const img = await uploads.createFile(deps(), { campaignId, owner, request: image(), ip: null });
    expect(await uploads.attachmentDownload(app.db, files, att.fileId)).toBe(404);
    await q(`UPDATE files SET status = 'ready'`);
    const out = (await uploads.attachmentDownload(app.db, files, att.fileId)) as { url: string };
    expect(new URL(out.url).searchParams.get('response-content-disposition')).toBe(`attachment; filename="Form 1.pdf"; filename*=UTF-8''Form%201.pdf`);
    expect(await uploads.attachmentDownload(app.db, files, img.fileId)).toBe(404);
    expect(await uploads.attachmentDownload(app.db, files, '0b6f2a4e-8c1d-4f3a-9e2b-7d5c6a1b2c3d')).toBe(404);
    expect(await uploads.attachmentDownload(app.db, files, 'not-a-uuid')).toBe(404);
    for (const status of ['infected', 'unsupported', 'wrong_type', 'scan_failed', 'abandoned', 'removed']) {
      await q(`UPDATE files SET status = $2 WHERE id = $1`, [att.fileId, status]);
      expect(await uploads.attachmentDownload(app.db, files, att.fileId), status).toBe(410);
    }
  });

  it('a test or send is blocked while a referenced file is pending or unusable, or isn’t the owner’s', async () => {
    const img = await uploads.createFile(deps(), { campaignId, owner, request: image('crest.png'), ip: null });
    const att = await uploads.createFile(deps(), { campaignId, owner, request: { kind: 'attachment', filename: 'form.pdf', size: 5, contentType: '' }, ip: null });
    const body = `<p><img src="${img.publicUrl}" alt=""> <a href="${att.publicUrl}">form.pdf</a></p>`;
    expect(await uploads.fileBlockers(app.db, campaignId, body, origins)).toEqual([
      { code: 'file_checking', fileId: img.fileId, name: 'crest.png' },
      { code: 'file_checking', fileId: att.fileId, name: 'form.pdf' },
    ]);
    await q(`UPDATE files SET status = 'ready' WHERE id = $1`, [img.fileId]);
    await q(`UPDATE files SET status = 'infected' WHERE id = $1`, [att.fileId]);
    expect(await uploads.fileBlockers(app.db, campaignId, body, origins)).toEqual([{ code: 'file_unusable', fileId: att.fileId, name: 'form.pdf', reason: 'infected' }]);
    // A ref of the wrong kind names no row (SA-70): the attachment's id as an image, the image's id as /a/, another extension.
    await q(`UPDATE files SET status = 'ready'`);
    const crossed = `<img src="${origins.files}/images/${att.fileId}.png"><img src="${origins.files}/images/${img.fileId}.jpg"><a href="${origins.app}/a/${img.fileId}">x</a>`;
    expect(await uploads.fileBlockers(app.db, campaignId, crossed, origins)).toEqual([
      { code: 'file_unusable', fileId: att.fileId, reason: 'not_found' },
      { code: 'file_unusable', fileId: img.fileId, reason: 'not_found' },
      { code: 'file_unusable', fileId: img.fileId, reason: 'not_found' },
    ]);
    expect((await uploads.unreadyImages(app.db, campaignId, crossed, origins)).map((i) => i.status)).toEqual(['not_found', 'not_found']);
    await q(`UPDATE files SET status = 'infected' WHERE id = $1`, [att.fileId]);
    // Another officer's campaign pasting the same links: not_found, no name.
    const [{ id: other }] = await q(`INSERT INTO users (email) VALUES ($1) RETURNING id`, [`x${n}@moh.gov.sg`]);
    const theirs = (await campaigns.createCampaign(app.db, { owner: { id: Number(other), email: 'x' }, name: 'X', kind: 'standard', ip: null })).id;
    expect(await uploads.fileBlockers(app.db, theirs, body, origins)).toEqual([
      { code: 'file_unusable', fileId: img.fileId, reason: 'not_found' },
      { code: 'file_unusable', fileId: att.fileId, reason: 'not_found' },
    ]);
  });
});
