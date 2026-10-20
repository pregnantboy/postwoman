// Public interface of the providers module. Other modules import only this file (lint rule postwoman/module-boundaries).
import { PutObjectCommand, S3Client, type S3ClientConfig } from '@aws-sdk/client-s3';
import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Config } from '../config.js';

export interface Mailer {
  send(mail: { to: string; subject: string; html: string; tags?: Record<string, string> }): Promise<void>;
}

/**
 * System mail (OTP for now) from the one Postwoman sender (D-052). Region, credentials and the
 * local endpoint come from the SDK's own env vars (AWS_REGION, task role, AWS_ENDPOINT_URL_SESV2).
 * ponytail: no rl:ses:other bucket yet; OTP volume is capped by the D-056 ceiling. Add it with S-082.
 */
export function createSesMailer(config: Pick<Config, 'MAIL_FROM'>, ses = new SESv2Client({})): Mailer {
  return {
    async send({ to, subject, html, tags = {} }) {
      await ses.send(
        new SendEmailCommand({
          FromEmailAddress: config.MAIL_FROM,
          Destination: { ToAddresses: [to] },
          Content: { Simple: { Subject: { Data: subject }, Body: { Html: { Data: html } } } },
          EmailTags: Object.entries(tags).map(([Name, Value]) => ({ Name, Value })),
        }),
      );
    },
  };
}

export interface Uploads {
  /** Presigned PUT into the uploads bucket that S3 accepts only with a body of exactly `size` bytes. */
  presignPut(key: string, size: number): Promise<{ url: string; expiresAt: Date }>;
  /** Origin of the presigned URLs, for the CSP `connect-src` (infra.md §1.1). */
  browserOrigin(): Promise<string>;
}

// Long enough to start a 200 MB upload (legacy used 180 s, upload.service.ts:55); SigV4 checks
// expiry when the request starts, so a slow upload in progress isn't cut off.
const UPLOAD_URL_TTL_S = 300;

/**
 * The CSV uploads bucket (S-040, infra.md §1). Region, credentials and the server-side endpoint
 * come from the SDK's env vars (AWS_REGION, task role, AWS_ENDPOINT_URL_S3). URLs are signed for
 * the host the browser reaches: S3_BROWSER_ENDPOINT locally, the regional endpoint in AWS (infra.md
 * §1.1). The api only signs: it has no s3:GetObject on uploads, so the worker checks the object.
 * `requestChecksumCalculation: 'WHEN_REQUIRED'`, or the SDK signs a CRC32 of the empty body and
 * the browser's PUT fails with BadDigest (infra.md §1).
 */
export function createUploads(
  config: Pick<Config, 'S3_BUCKET_UPLOADS' | 'S3_BROWSER_ENDPOINT' | 'S3_FORCE_PATH_STYLE'>,
  base: S3ClientConfig = {},
): Uploads {
  const opts: S3ClientConfig = { ...base, forcePathStyle: config.S3_FORCE_PATH_STYLE, requestChecksumCalculation: 'WHEN_REQUIRED' };
  const presigner = new S3Client(config.S3_BROWSER_ENDPOINT ? { ...opts, endpoint: config.S3_BROWSER_ENDPOINT } : opts);
  const Bucket = config.S3_BUCKET_UPLOADS;
  // ContentLength becomes a signed header, which is how a presigned PUT enforces the size cap.
  // Content-Type isn't signed, so nothing may trust it (infra.md §1.1).
  const sign = (Key: string, size: number) =>
    getSignedUrl(presigner, new PutObjectCommand({ Bucket, Key, ContentLength: size, ContentType: 'text/csv' }), { expiresIn: UPLOAD_URL_TTL_S });
  return {
    async presignPut(Key, size) {
      return { url: await sign(Key, size), expiresAt: new Date(Date.now() + UPLOAD_URL_TTL_S * 1000) };
    },
    // Taken from a signed URL, so the CSP can't drift from the host the URLs point at.
    browserOrigin: async () => new URL(await sign('origin-check', 1)).origin,
  };
}
