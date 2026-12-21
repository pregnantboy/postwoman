export { loadConfig, type Config, type Service } from './config.js';
export { AppError } from './errors.js';
export { allows, type Allowlist } from './allowlist.js';
export { createRedis } from './redis.js';
export { createJobsQueue, createSendQueue, JOBS_QUEUE, SEND_QUEUE, type JobsQueue, type SendQueue } from './queues.js';
export type { Redis } from 'ioredis';
export * as admin from './admin/index.js';
export * as identity from './identity/index.js';
export * as apiKeys from './api-keys/index.js';
export {
  buildEmail,
  createFileStore,
  createFileUploads,
  createSesMailer,
  createUploadSource,
  createUploads,
  s3CredentialSource,
  type FileStore,
  type FileUploads,
  type Mail,
  type Mailer,
  type UploadSource,
  type Uploads,
} from './providers/index.js';
// The demo's transport and the fake SES it shares code with (S-161); the fake still serves compose and tests.
export {
  createDemoSes,
  createFakeSes,
  DEMO_MAIL_KEY,
  DEMO_SES_EVENTS_KEY,
  demoMailSources,
  demoOtpKey,
  resetDemo,
  sesEvents,
  type DemoMail,
  type FakeSesStats,
  type SesSender,
  type StoredMessage,
} from './demo/index.js';
export { createDb, createWriterDb, withTx, type Db, type DbWriter } from './db/index.js';
// Not in db/index.ts: schema files import that, and drizzle-kit can't load migrate.ts's top-level await.
export { runMigrations } from './db/migrate.js';
export * as campaigns from './campaigns/index.js';
export * as recipients from './recipients/index.js';
export * as lists from './lists/index.js';
export * as uploads from './uploads/index.js';
export * as delivery from './delivery/index.js';
export * as suppression from './suppression/index.js';
export * as transactional from './transactional/index.js';
export * as notifications from './notifications/index.js';
export * as singpass from './singpass/index.js';
