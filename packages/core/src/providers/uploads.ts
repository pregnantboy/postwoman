import type { Readable } from 'node:stream';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client, type S3ClientConfig } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Config } from '../config.js';

type S3Config = Pick<Config, 'S3_BUCKET_UPLOADS' | 'S3_ENDPOINT' | 'S3_PRESIGN_ENDPOINT'>;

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
const s3Options = (endpoint: string | undefined, base: S3ClientConfig): S3ClientConfig => ({
  ...base,
  endpoint,
  forcePathStyle: !!endpoint,
  requestChecksumCalculation: 'WHEN_REQUIRED',
});

/**
 * The api's side of the CSV uploads bucket (S-040, infra.md §1.1): it only signs, for the host the
 * browser reaches (S3_PRESIGN_ENDPOINT locally, the regional endpoint in AWS). It has no
 * s3:GetObject on uploads, so the worker checks the object.
 */
export function createUploads(config: S3Config, base: S3ClientConfig = {}): Uploads {
  const presigner = new S3Client(s3Options(config.S3_PRESIGN_ENDPOINT ?? config.S3_ENDPOINT, base));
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
  const s3 = new S3Client(s3Options(config.S3_ENDPOINT, base));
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
