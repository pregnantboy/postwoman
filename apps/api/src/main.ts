import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pino } from 'pino';
import { createDb, createFileUploads, createJobsQueue, createRedis, createSesMailer, createUploads, loadConfig, s3CredentialSource } from '@postwoman/core';
import { createApp } from './app.js';
import { unlockDeps } from './unlock/deps.js';
import { startSelfTest } from './unlock/selftest.js';

const config = loadConfig(process.env, 'api');
const logger = pino({ level: config.LOG_LEVEL });
const { db, dbRead, end } = createDb(config, logger);
const redis = createRedis(config.REDIS_URL);
// The demo's host decides which env names reach the app (S-166): say which S3 credentials are in use, never a value.
if (config.DEMO_MODE) logger.info(s3CredentialSource(config), 'demo: S3 credentials');
const uploads = createUploads(config);
const files = createFileUploads(config);
const jobs = createJobsQueue(redis);
// The CSP's connect-src takes the host from a real presigned URL, so it can't drift from the signed host
// (infra.md §1.1). Signing is offline.
const uploadsOrigin = new URL((await uploads.presignPut('csp-origin-probe', 1)).url).origin;
const filesUploadOrigin = new URL((await files.presignPut('csp-origin-probe', 1, 'image/png')).url).origin; // S-036, S-138
// The built web app (S-014): in the image always; skipped when the api runs without a web build.
const dir = fileURLToPath(new URL('../../web/dist', import.meta.url));
const spa = existsSync(`${dir}/index.html`) ? { dir, uploadsOrigin, filesUploadOrigin } : undefined;
// In production a missing build would pass health checks and 404 on every page (SA-27), so refuse to start.
if (!spa && config.NODE_ENV === 'production') throw new Error(`No web build at ${dir}`);
if (!spa) logger.warn({ dir }, 'no web build, serving the api only');
// Locally only (refused in production): the api serves unlock's routes too, as the ALB sends them to unlock in AWS (S-146).
const unlock = config.UNLOCK_IN_API && config.SINGPASS_VERIFIED_EMAIL ? unlockDeps(config, db, redis) : undefined; // not without E14 (S-158)
if (unlock) await startSelfTest(unlock.kms, config.KMS_CANARY_BLOB, logger);
const app = createApp({ logger, auth: { db, dbRead, redis, mailer: createSesMailer(config, redis), config }, uploads, files, jobs, spa, unlock });
const server = app.listen(config.PORT, () => {
  logger.info({ port: config.PORT }, 'api listening');
});

// The two log lines let anyone read a clean stop from the log alone (D-222 (10), the demo's shutdown check).
process.on('SIGTERM', () => {
  logger.info('SIGTERM: api shutting down');
  server.close(async () => {
    await jobs.close();
    redis.disconnect();
    await end();
    logger.info('api shut down');
  });
});
