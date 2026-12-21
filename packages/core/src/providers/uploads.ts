import type { Readable } from 'node:stream';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  GetObjectTaggingCommand,
  ListObjectVersionsCommand,
  PutObjectCommand,
  PutObjectTaggingCommand,
  S3Client,
  type S3ClientConfig,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Config } from '../config.js';

type S3Keys = Partial<Pick<Config, 'S3_ACCESS_KEY_ID' | 'S3_SECRET_ACCESS_KEY'>>;
type S3Config = Pick<Config, 'S3_BUCKET_UPLOADS' | 'S3_ENDPOINT' | 'S3_PRESIGN_ENDPOINT'> & S3Keys;
type FilesConfig = Pick<Config, 'S3_BUCKET_ATTACHMENTS' | 'S3_ENDPOINT' | 'S3_PRESIGN_ENDPOINT'> & S3Keys;

export interface Uploads {
  /** Presigned PUT into the uploads bucket that S3 accepts only with a body of exactly `size` bytes. */
  presignPut(key: string, size: number): Promise<{ url: string; expiresAt: Date }>;
}

/** The worker's side of the uploads bucket: it may GetObject and DeleteObject (infra.md §4.3). */
export interface UploadSource {
  /** The object as a stream, or null if there is none. */
  get(key: string): Promise<{ body: Readable; size: number; etag: string | null } | null>;
  delete(key: string): Promise<void>;
}

// Long enough to start a 200 MB upload (legacy used 180 s, upload.service.ts:55); SigV4 checks
// expiry when the request starts, so a slow upload in progress isn't cut off.
const UPLOAD_URL_TTL_S = 300;

/**
 * Region and credentials come from the SDK (AWS_REGION, task role); the endpoint only from config
 * (D-082), with path-style whenever it is set (SeaweedFS locally). Explicit, so the SDK's own
 * AWS_ENDPOINT_URL_S3 is never what decides. `requestChecksumCalculation: 'WHEN_REQUIRED'`, or the
 * SDK signs a CRC32 of the empty body into presigned PUTs and the browser gets BadDigest (infra.md §1).
 */
const s3Options = (endpoint: string | undefined, base: S3ClientConfig, keys: S3Keys): S3ClientConfig => ({
  ...base,
  // The demo's explicit key (S-166) when both are set; otherwise the SDK's default chain, as in AWS.
  ...(keys.S3_ACCESS_KEY_ID && keys.S3_SECRET_ACCESS_KEY && { credentials: { accessKeyId: keys.S3_ACCESS_KEY_ID, secretAccessKey: keys.S3_SECRET_ACCESS_KEY } }),
  endpoint,
  forcePathStyle: !!endpoint,
  requestChecksumCalculation: 'WHEN_REQUIRED',
});

/** For the demo's boot log (S-166): which credentials the S3 clients use, whether the platform passed the AWS key name
 * at all (true or false, never its value), and the region the SDK will read (not a secret). */
export const s3CredentialSource = (keys: S3Keys, env: NodeJS.ProcessEnv = process.env) => ({
  s3Credentials: keys.S3_ACCESS_KEY_ID && keys.S3_SECRET_ACCESS_KEY ? 'S3_ACCESS_KEY_ID' : 'default chain',
  awsAccessKeyIdInEnv: !!env.AWS_ACCESS_KEY_ID,
  awsRegion: env.AWS_REGION ?? null,
});

/**
 * The api's side of the CSV uploads bucket (S-040, infra.md §1.1): it only signs, for the host the
 * browser reaches (S3_PRESIGN_ENDPOINT locally, the regional endpoint in AWS). It has no
 * s3:GetObject on uploads, so the worker checks the object.
 */
export function createUploads(config: S3Config, base: S3ClientConfig = {}): Uploads {
  const presigner = new S3Client(s3Options(config.S3_PRESIGN_ENDPOINT ?? config.S3_ENDPOINT, base, config));
  const Bucket = config.S3_BUCKET_UPLOADS;
  return {
    async presignPut(Key, size) {
      // ContentLength becomes a signed header, which is how a presigned PUT enforces the size cap.
      // Content-Type isn't signed, so nothing may trust it (infra.md §1.1).
      const command = new PutObjectCommand({ Bucket, Key, ContentLength: size, ContentType: 'text/csv' });
      return { url: await getSignedUrl(presigner, command, { expiresIn: UPLOAD_URL_TTL_S }), expiresAt: new Date(Date.now() + UPLOAD_URL_TTL_S * 1000) };
    },
  };
}

/** jobs:import's reader (S-040, IE-20 step 3). */
export function createUploadSource(config: S3Config, base: S3ClientConfig = {}): UploadSource {
  const s3 = new S3Client(s3Options(config.S3_ENDPOINT, base, config));
  const Bucket = config.S3_BUCKET_UPLOADS;
  return {
    async get(Key) {
      try {
        const r = await s3.send(new GetObjectCommand({ Bucket, Key }));
        return { body: r.Body as Readable, size: r.ContentLength ?? 0, etag: r.ETag ?? null };
      } catch (err) {
        if ((err as { name?: string }).name === 'NoSuchKey') return null;
        throw err;
      }
    },
    async delete(Key) {
      await s3.send(new DeleteObjectCommand({ Bucket, Key }));
    },
  };
}

/** The api's side of the attachments bucket (S-036, S-138; infra.md §1.5 items 2-3): it signs, never reads. */
export interface FileUploads {
  /** Presigned PUT that S3 accepts only with exactly this length and Content-Type; the browser sends `headers`. */
  presignPut(key: string, size: number, contentType: string): Promise<{ url: string; headers: Record<string, string>; expiresAt: Date }>;
  /** A 5-minute download of an attachment, always application/octet-stream as an attachment under the officer's name. */
  presignDownload(key: string, filename: string): Promise<string>;
}

const DOWNLOAD_URL_TTL_S = 300; // infra.md §1.5 item 2

/** RFC 6266: an ASCII fallback plus the UTF-8 name, so no raw name reaches a header (legacy did, file-attachment.middleware.ts:150-154). */
export function attachmentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  const utf8 = encodeURIComponent(filename).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

export function createFileUploads(config: FilesConfig, base: S3ClientConfig = {}): FileUploads {
  const presigner = new S3Client(s3Options(config.S3_PRESIGN_ENDPOINT ?? config.S3_ENDPOINT, base, config));
  const Bucket = config.S3_BUCKET_ATTACHMENTS;
  return {
    async presignPut(Key, size, contentType) {
      // Content-Type signed too, unlike CSVs: S3 refuses a PUT of another type, so the stored type is the one served.
      const command = new PutObjectCommand({ Bucket, Key, ContentLength: size, ContentType: contentType });
      const url = await getSignedUrl(presigner, command, { expiresIn: UPLOAD_URL_TTL_S, signableHeaders: new Set(['content-type']) });
      return { url, headers: { 'content-type': contentType }, expiresAt: new Date(Date.now() + UPLOAD_URL_TTL_S * 1000) };
    },
    async presignDownload(Key, filename) {
      const command = new GetObjectCommand({
        Bucket,
        Key,
        ResponseContentType: 'application/octet-stream',
        ResponseContentDisposition: attachmentDisposition(filename),
      });
      return getSignedUrl(presigner, command, { expiresIn: DOWNLOAD_URL_TTL_S });
    },
  };
}

/** worker-jobs' side of the attachments bucket: the scan backstop, the signature check and deleting refused files. */
export interface FileStore {
  /** Whether the object has arrived. */
  exists(key: string): Promise<boolean>;
  /** Up to the first `n` bytes, or null if there is no object. */
  head(key: string, n: number): Promise<Buffer | null>;
  /** The GuardDuty scan tag, or null if there is none yet (or no object). */
  scanTag(key: string): Promise<string | null>;
  /** The fake scanner only: GuardDuty writes the tag in AWS, and the bucket policy lets nobody else (infra.md §1.5 item 4). */
  setScanTag(key: string, value: string): Promise<void>;
  /** Every version of the object (IE-58 item 5). */
  deleteAll(key: string): Promise<void>;
}

const missing = (err: unknown) => ['NoSuchKey', 'NotFound'].includes((err as { name?: string }).name ?? '');
export const SCAN_TAG_KEY = 'GuardDutyMalwareScanStatus';

export function createFileStore(config: FilesConfig, base: S3ClientConfig = {}): FileStore {
  const s3 = new S3Client(s3Options(config.S3_ENDPOINT, base, config));
  const Bucket = config.S3_BUCKET_ATTACHMENTS;
  return {
    // GetObjectTagging, not HeadObject: the bucket policy denies s3:GetObject (which HeadObject needs) on untagged objects to
    // all but GuardDuty (infra.md §1.5), and those are exactly the ones the backstop asks about (SA-73 P1-6, D-217 (5)).
    async exists(Key) {
      try {
        await s3.send(new GetObjectTaggingCommand({ Bucket, Key }));
        return true;
      } catch (err) {
        if (missing(err)) return false;
        throw err;
      }
    },
    async head(Key, n) {
      try {
        const r = await s3.send(new GetObjectCommand({ Bucket, Key, Range: `bytes=0-${n - 1}` }));
        return Buffer.from(await r.Body!.transformToByteArray());
      } catch (err) {
        if (missing(err)) return null;
        throw err;
      }
    },
    async scanTag(Key) {
      try {
        const r = await s3.send(new GetObjectTaggingCommand({ Bucket, Key }));
        return r.TagSet?.find((t) => t.Key === SCAN_TAG_KEY)?.Value ?? null;
      } catch (err) {
        if (missing(err)) return null;
        throw err;
      }
    },
    async setScanTag(Key, Value) {
      await s3.send(new PutObjectTaggingCommand({ Bucket, Key, Tagging: { TagSet: [{ Key: SCAN_TAG_KEY, Value }] } }));
    },
    async deleteAll(Key) {
      const r = await s3.send(new ListObjectVersionsCommand({ Bucket, Prefix: Key })).catch(() => null);
      const versions = [...(r?.Versions ?? []), ...(r?.DeleteMarkers ?? [])].filter((v) => v.Key === Key && v.VersionId && v.VersionId !== 'null');
      for (const v of versions) await s3.send(new DeleteObjectCommand({ Bucket, Key, VersionId: v.VersionId }));
      // An unversioned bucket (SeaweedFS locally) has only the plain object.
      if (!versions.length) await s3.send(new DeleteObjectCommand({ Bucket, Key }));
    },
  };
}
