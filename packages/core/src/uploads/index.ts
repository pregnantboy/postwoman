// Public interface of the uploads module. Other modules import only this file (lint rule postwoman/module-boundaries).
import { randomUUID } from 'node:crypto';
import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { imageSrcs } from '@postwoman/templating';
import type { FileKind, FileState, FileStatus, FileUnusableReason, FileUpload, SendBlocker } from '@postwoman/contracts';
import * as admin from '../admin/index.js';
import { type DbWriter, withTx } from '../db/index.js';
import { AppError } from '../errors.js';
import type { FileStore, FileUploads } from '../providers/index.js';
import { acceptFile, matchesSignature, type FileRequest } from './rules.js';
import { SCAN_RESULTS, scanEvent, statusForScan, type ScanResult } from './scan.js';
import { files } from './schema.js';

// Uploaded images (S-138) and attachments (S-036): SA-67 as ruled in D-164, infra.md §1.5 items 1-5. The browser PUTs
// straight to the attachments bucket; GuardDuty scans; only a `ready` file is usable, linked or sent (D-163, M15).
// Every upload is kept (Q-U3); deleting or duplicating a campaign never touches a file (M21).

export { acceptFile, cleanFilename, matchesSignature, type FileRequest } from './rules.js';
export { parseScanEvent, scanEvent, SCAN_RESULTS, statusForScan, type ScanResult } from './scan.js';

/** FILES_PUBLIC_ORIGIN (images) and APP_ORIGIN (attachment links, /a/<id>). */
export interface Origins {
  files: string;
  app: string;
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Where a file is once ready: the image on the public files origin, the attachment behind /a/<id> (SA-67 §6). */
export const publicUrl = (f: { id: string; kind: string; s3Key: string }, origins: Origins) =>
  f.kind === 'image' ? `${origins.files}/${f.s3Key}` : `${origins.app}/a/${f.id}`;

// Per officer per rolling 24 h (SA-67 §3.1, IE-58): 100 images, 20 attachments, 1 GiB declared. A stolen session
// can't turn this into free public hosting. Members are random ids with the size; the key never holds a name.
const LIMITS: Record<FileKind, number> = { image: 100, attachment: 20 };
const DAY_BYTES = 1024 ** 3;
const TAKE_UPLOAD = `
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
local day = 86400000
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - day)
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', now - day)
local used = redis.call('ZCARD', KEYS[1])
if used + 1 > tonumber(ARGV[1]) then
  local oldest = redis.call('ZRANGE', KEYS[1], used - tonumber(ARGV[1]), used - tonumber(ARGV[1]), 'WITHSCORES')
  return {tonumber(oldest[2]) + day - now, now}
end
local size = tonumber(ARGV[4])
local entries = redis.call('ZRANGE', KEYS[2], 0, -1, 'WITHSCORES')
local bytes = 0
for i = 1, #entries, 2 do bytes = bytes + tonumber(string.match(entries[i], ':(%d+)$')) end
if bytes + size > tonumber(ARGV[2]) then
  for i = 1, #entries, 2 do
    bytes = bytes - tonumber(string.match(entries[i], ':(%d+)$'))
    if bytes + size <= tonumber(ARGV[2]) then return {tonumber(entries[i + 1]) + day - now, now} end
  end
  return {day, now}
end
redis.call('ZADD', KEYS[1], now, ARGV[3])
redis.call('ZADD', KEYS[2], now, ARGV[3] .. ':' .. size)
redis.call('PEXPIRE', KEYS[1], day)
redis.call('PEXPIRE', KEYS[2], day)
return {0, now}`;

async function takeUpload(redis: Redis, userId: number, kind: FileKind, size: number): Promise<void> {
  const keys = [`rl:files:${kind === 'image' ? 'img' : 'att'}:user:${userId}`, `rl:files:bytes:user:${userId}`];
  const [waitMs, now] = (await redis.eval(TAKE_UPLOAD, 2, ...keys, LIMITS[kind], DAY_BYTES, randomUUID(), size)) as [number, number];
  if (!waitMs) return;
  throw Object.assign(
    new AppError(429, 'rate_limited', 'Too many uploads today', undefined, { retryAfterSeconds: Math.max(1, Math.ceil(waitMs / 1000)), retryAt: now + waitMs }),
    { limiter: 'files' },
  );
}

/**
 * Presign (SA-67 §3 steps 1-2): a draft the officer owns, the rules (400 `fields`), the daily limits (429), then
 * the `pending` row and `file.uploaded` in one transaction, then a 300 s PUT with the length and type signed.
 */
export async function createFile(
  deps: { db: DbWriter; redis: Redis; uploads: FileUploads; origins: Origins },
  input: { campaignId: number; owner: { id: number }; request: FileRequest; ip: string | null },
): Promise<FileUpload> {
  const { rows } = await deps.db.execute(sql`
    SELECT status FROM campaigns WHERE id = ${input.campaignId} AND owner_user_id = ${input.owner.id} AND deleted_at IS NULL`);
  const campaign = rows[0] as { status: string } | undefined;
  if (!campaign) throw new AppError(404, 'not_found', 'Not found');
  if (campaign.status !== 'draft') throw new AppError(409, 'not_editable', 'Only drafts can be edited');
  // One id for the row, the key and the public URL, so a URL in a body names its row (SA-67 §7).
  const id = randomUUID();
  const accepted = acceptFile(input.request, id);
  if (!accepted.ok) throw new AppError(400, 'validation_error', 'Check the file', accepted.fields);
  const { file } = accepted;
  await takeUpload(deps.redis, input.owner.id, file.kind, file.size);
  const row = await withTx(deps.db, async (tx) => {
    const [created] = await tx
      .insert(files)
      .values({ id, ownerUserId: input.owner.id, campaignId: input.campaignId, kind: file.kind, originalName: file.name, size: file.size, contentType: file.contentType, s3Key: file.key })
      .returning({ id: files.id, kind: files.kind, s3Key: files.s3Key });
    await admin.audit(tx, {
      action: 'file.uploaded',
      actorUserId: input.owner.id,
      actorIp: input.ip,
      resourceType: 'file',
      resourceId: created!.id,
      details: { fileId: created!.id, kind: file.kind, campaignId: input.campaignId, filename: file.name, size: file.size },
    });
    return created!;
  });
  const put = await deps.uploads.presignPut(file.key, file.size, file.contentType);
  return { fileId: row.id, url: put.url, headers: put.headers, expiresAt: put.expiresAt.toISOString(), publicUrl: publicUrl(row, deps.origins) };
}

/** Owner policy for /api/files/:fileId (SA-67 §3 step 5): the officer's own file, not taken down. */
export async function ownsFile(db: DbWriter, id: string, userId: number): Promise<boolean> {
  const rows = await db.select({ id: files.id }).from(files).where(and(eq(files.id, id), eq(files.ownerUserId, userId), ne(files.status, 'removed')));
  return rows.length === 1;
}

/** The file as the editor polls it while `pending`. */
export async function getFile(db: DbWriter, id: string, origins: Origins): Promise<FileState | null> {
  const [row] = await db
    .select({ id: files.id, kind: files.kind, name: files.originalName, size: files.size, status: files.status, s3Key: files.s3Key })
    .from(files)
    .where(eq(files.id, id));
  if (!row) return null;
  return { id: row.id, kind: row.kind as FileKind, name: row.name, size: row.size, status: row.status as FileStatus, publicUrl: publicUrl(row, origins) };
}

/**
 * /a/<id> (SA-67 §6, M16): a ready attachment is a 5-minute presigned download; pending, unknown or an image is 404;
 * any other state 410. Read on the writer (arch §5.4), so a file that just became ready is never a 404.
 */
export async function attachmentDownload(db: DbWriter, uploads: FileUploads, id: string): Promise<{ url: string } | 404 | 410> {
  if (!new RegExp(`^${UUID}$`).test(id)) return 404;
  const [row] = await db.select({ kind: files.kind, status: files.status, s3Key: files.s3Key, name: files.originalName }).from(files).where(eq(files.id, id));
  if (!row || row.kind !== 'attachment' || row.status === 'pending') return 404;
  if (row.status !== 'ready') return 410;
  return { url: await uploads.presignDownload(row.s3Key, row.name) };
}

type Final = Exclude<FileStatus, 'pending'>;

/**
 * One scan result for one object (SA-67 §5): updates only a `pending` row, so a replayed event changes nothing
 * (M15). Clean is `ready` only if the first 4 KiB match the declared type, else `wrong_type`; infected is audited.
 * Every refused object is deleted, every version. Returns the new status, or null if no pending row has the key.
 */
export async function applyScan(deps: { db: DbWriter; store: FileStore }, key: string, result: ScanResult): Promise<Final | null> {
  const [row] = await deps.db
    .select({ id: files.id, kind: files.kind, contentType: files.contentType, name: files.originalName, ownerUserId: files.ownerUserId })
    .from(files)
    .where(and(eq(files.s3Key, key), eq(files.status, 'pending')));
  if (!row) return null;
  let status: Final | null = statusForScan(result);
  if (!status) {
    // In AWS this read goes through the bucket's tag gate, and the tag can land after the event: a 403 means "not
    // tagged yet", so the row stays pending for the backstop, never wrong_type (infra.md §1.5 item 4).
    const head = await deps.store.head(key, 4096).catch((err: unknown) => {
      if ((err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 403) return 'denied' as const;
      throw err;
    });
    if (head === 'denied') return null;
    status = head && matchesSignature({ kind: row.kind as FileKind, contentType: row.contentType, name: row.name }, head) ? 'ready' : 'wrong_type';
  }
  const updated = await withTx(deps.db, async (tx) => {
    const done = await tx
      .update(files)
      .set({ status: status!, statusAt: sql`now()` })
      .where(and(eq(files.id, row.id), eq(files.status, 'pending')))
      .returning({ id: files.id });
    if (done.length && status === 'infected') {
      await admin.audit(tx, { action: 'file.infected', actorUserId: null, actorIp: null, resourceType: 'file', resourceId: row.id, details: { fileId: row.id } });
    }
    return done.length > 0;
  });
  if (!updated) return null;
  if (status !== 'ready') await deps.store.deleteAll(key);
  return status;
}

const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

/**
 * SCANNER=fake (local and tests; production refuses it): for each pending object that has arrived and has no tag yet,
 * tag it as GuardDuty would and publish the same scan-result event, so worker-jobs runs the AWS path (IE-59).
 * EICAR content is THREATS_FOUND, a name containing "unsupported" UNSUPPORTED, anything else NO_THREATS_FOUND.
 */
export async function fakeScan(deps: { db: DbWriter; store: FileStore; bucket: string; publish: (body: string) => Promise<void> }): Promise<number> {
  const pending = await deps.db
    .select({ key: files.s3Key, name: files.originalName })
    .from(files)
    .where(and(eq(files.status, 'pending'), sql`${files.createdAt} > now() - interval '1 hour'`))
    .limit(100);
  let n = 0;
  for (const f of pending) {
    if (!(await deps.store.exists(f.key)) || (await deps.store.scanTag(f.key))) continue;
    const head = (await deps.store.head(f.key, 4096)) ?? Buffer.alloc(0);
    const result: ScanResult = head.toString('latin1').includes(EICAR) ? 'THREATS_FOUND' : f.name.toLowerCase().includes('unsupported') ? 'UNSUPPORTED' : 'NO_THREATS_FOUND';
    await deps.store.setScanTag(f.key, result);
    await deps.publish(JSON.stringify(scanEvent(deps.bucket, f.key, result)));
    n++;
  }
  return n;
}

/**
 * The backstop (SA-67 §3 step 4): a row pending over 5 minutes takes the tag if GuardDuty wrote one (a lost event);
 * with an object and no tag 20 minutes after presign it is `scan_failed` (D-163: a missing scan is not clean; the
 * PUT URL lasts 5 minutes, so that is at least 15 after it arrived); with no object after an hour, `abandoned`.
 */
export async function reconcileFiles(deps: { db: DbWriter; store: FileStore }): Promise<Partial<Record<Final, number>>> {
  const out: Partial<Record<Final, number>> = {};
  const count = (s: Final | null) => s && (out[s] = (out[s] ?? 0) + 1);
  const rows = await deps.db
    .select({ id: files.id, key: files.s3Key, old: sql<boolean>`${files.createdAt} < now() - interval '20 minutes'`, abandoned: sql<boolean>`${files.createdAt} < now() - interval '1 hour'` })
    .from(files)
    .where(and(eq(files.status, 'pending'), sql`${files.createdAt} < now() - interval '5 minutes'`))
    .orderBy(files.createdAt)
    .limit(500);
  for (const r of rows) {
    const tag = await deps.store.scanTag(r.key);
    if (tag) {
      count(await applyScan(deps, r.key, ((SCAN_RESULTS as readonly string[]).includes(tag) ? tag : 'FAILED') as ScanResult));
      continue;
    }
    const stale: Final | null = r.abandoned && !(await deps.store.exists(r.key)) ? 'abandoned' : r.old && (await deps.store.exists(r.key)) ? 'scan_failed' : null;
    if (!stale) continue;
    const done = await deps.db.update(files).set({ status: stale, statusAt: sql`now()` }).where(and(eq(files.id, r.id), eq(files.status, 'pending'))).returning({ id: files.id });
    if (done.length) {
      count(stale);
      if (stale === 'scan_failed') await deps.store.deleteAll(r.key);
    }
  }
  return out;
}

/**
 * The files a body references (SA-67 §7, M17): images by isUploadedImageSrc's pattern in an <img src> (xss's parser),
 * attachments by `<APP_ORIGIN>/a/<uuid>` anywhere in the stored body. Each not `ready` is a blocker: `file_checking` while pending, else
 * `file_unusable`; another officer's file (not the campaign owner's) or an unknown id is `not_found`, as the 404 rule.
 */
// ponytail: attachment links by a regex over the stored (sanitised) body, not a parser: it can only find too many (a URL
// in the text), and one it misses costs only the officer, since /a/<id> is 404 or 410 until ready (SA-67 §7.1 gate 2).
export async function fileBlockers(db: DbWriter, campaignId: number, html: string, origins: Origins): Promise<SendBlocker[]> {
  // Each reference names its row exactly: an image by its key (an attachment's id, or the wrong extension, under
  // images/ would pass here and then not load), an attachment link by an attachment row (SA-70 on FE-138).
  const refs = new Map<string, { id: string; key: string | null }>();
  for (const src of imageSrcs(html)) {
    const m = image(origins).exec(src);
    if (m) refs.set(`i:${m[1]}.${m[2]}`, { id: m[1]!, key: `images/${m[1]}.${m[2]}` });
  }
  for (const m of html.matchAll(new RegExp(`${esc(origins.app)}/a/(${UUID})(?![0-9a-f-])`, 'g'))) refs.set(`a:${m[1]}`, { id: m[1]!, key: null });
  if (!refs.size) return [];
  const byId = await ownRows(db, campaignId, [...refs.values()].map((r) => r.id));
  return [...refs.values()].flatMap(({ id, key }): SendBlocker[] => {
    const f = byId.get(id);
    // fileId is the id already in the officer's own body, so the page can name the file from its link or alt text.
    if (!f || (key ? f.s3Key !== key : f.kind !== 'attachment')) return [{ code: 'file_unusable', fileId: id, reason: 'not_found' }];
    if (f.status === 'ready') return [];
    if (f.status === 'pending') return [{ code: 'file_checking', fileId: id, name: f.name }];
    return [{ code: 'file_unusable', fileId: id, name: f.name, reason: f.status as FileUnusableReason }];
  });
}

const image = (origins: Origins) => new RegExp(`^${esc(origins.files)}/images/(${UUID})\\.(png|jpg|gif)$`);

/** The campaign owner's files among `ids`, by id; another officer's aren't there (the 404 rule). */
async function ownRows(db: DbWriter, campaignId: number, ids: string[]) {
  const rows = await db
    .select({ id: files.id, kind: files.kind, s3Key: files.s3Key, name: files.originalName, status: files.status })
    .from(files)
    .where(and(inArray(files.id, ids), sql`${files.ownerUserId} = (SELECT owner_user_id FROM campaigns WHERE id = ${campaignId})`));
  return new Map(rows.map((r) => [r.id, r]));
}

/**
 * The uploaded images in a body that aren't ready, by URL, for the preview's placeholder (UX-72): a pending image's
 * URL answers 403 until it is clean, so the preview shows its name instead of a broken image. Another officer's
 * image has no name here (as the 404 rule).
 */
export async function unreadyImages(db: DbWriter, campaignId: number, html: string, origins: Origins): Promise<{ url: string; name: string | null; status: FileStatus | 'not_found' }[]> {
  const found = [...new Set(imageSrcs(html))].flatMap((url) => {
    const m = image(origins).exec(url);
    return m ? [{ url, id: m[1]!, key: `images/${m[1]}.${m[2]}` }] : [];
  });
  if (!found.length) return [];
  const byId = await ownRows(db, campaignId, found.map((f) => f.id));
  return found.flatMap(({ url, id, key }) => {
    const f = byId.get(id);
    const mine = f?.s3Key === key ? f : undefined;
    if (mine?.status === 'ready') return [];
    return [{ url, name: mine?.name ?? null, status: (mine?.status ?? 'not_found') as FileStatus | 'not_found' }];
  });
}
