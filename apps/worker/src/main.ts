import { parseArgs } from 'node:util';
import { SQSClient } from '@aws-sdk/client-sqs';
import { pino } from 'pino';
import { createDb, resetDemo, createFileStore, createJobsQueue, createRedis, createSendQueue, createSesMailer, createUploadSource, delivery, loadConfig, s3CredentialSource, singpass, suppression } from '@postwoman/core';
import { createDemoSqs } from './demo-sqs.js';
import { startEventsConsumer } from './events.js';
import { createJobsWorker, scheduleJobs } from './jobs.js';
import { startScanConsumer } from './scan.js';
import { createSendWorker } from './send.js';

// `all` locally; `send` and `jobs` are the two ECS services (architecture.md §4.3).
const ROLES = { all: ['send', 'jobs'], send: ['send'], jobs: ['jobs'] } as const;

const { values } = parseArgs({ options: { role: { type: 'string', default: 'all' } } });
const role = values.role as keyof typeof ROLES;
if (!Object.hasOwn(ROLES, role)) throw new Error(`--role must be one of ${Object.keys(ROLES).join(', ')}`);

// Each role is checked as its ECS service; `all` (local) as both (config.ts, D-217).
const config = loadConfig(process.env, ROLES[role].map((q) => `worker-${q}` as const));
// Locally an unset queue means no SES events ingest or scan consumer; production worker-jobs needs both (config.ts).
const jobsRole = (ROLES[role] as readonly string[]).includes('jobs');
const logger = pino({ level: config.LOG_LEVEL });
// The demo's host decides which env names reach the app (S-166): say which S3 credentials are in use, never a value.
if (config.DEMO_MODE) logger.info(s3CredentialSource(config), 'demo: S3 credentials');
const connection = createRedis(config.REDIS_URL, { blocking: true });
// Non-blocking commands: rl:ses:other, and the demo outbox under DEMO_MODE (S-161). Not the blocking BullMQ client.
const mailRedis = createRedis(config.REDIS_URL);
const { db, pool, end } = createDb(config, logger);

const sendQueue = createSendQueue(connection);
const jobsQueue = createJobsQueue(connection);
const workers = ROLES[role].map((queue) =>
  queue === 'jobs'
    ? createJobsWorker({
        connection,
        imports: {
          db,
          pool,
          uploads: createUploadSource(config),
          appOrigin: config.APP_ORIGIN,
          // Singpass-verified files (ADR 0006 §2): KMS as worker-jobs, the only role allowed GenerateDataKey and the MAC (§5).
          // None with E14 off (S-158): no KMS client, and a Singpass file's import fails without touching KMS.
          singpass: config.SINGPASS_VERIFIED_EMAIL ? { kms: singpass.createSingpassKms(config, 'worker-jobs'), filesOrigin: config.FILES_PUBLIC_ORIGIN } : undefined,
        },
        materialise: { db, send: sendQueue, chunkSize: config.SEND_CHUNK_SIZE },
        reconcile: { db, jobs: jobsQueue, send: sendQueue, startsPaused: config.SEND_STARTS_PAUSED },
        // System mail (the report digest, jobs:notify, key reminders): rl:ses:other on its own client, not the blocking one (S-062, S-058, S-081).
        retention: {
          mailer: createSesMailer(config, mailRedis),
          appOrigin: config.APP_ORIGIN,
          allowlist: config.RECIPIENT_ALLOWLIST,
          guideUrl: config.GUIDE_URL,
          filesOrigin: config.FILES_PUBLIC_ORIGIN,
        },
        // Only under DEMO_MODE, with the migrator login the reset needs (S-164). Exit 0: Vercel starts the Daemon again, and
        // its command in vercel.json migrates and seeds (D-226; the setup page's reset check confirms the restart).
        demoReset:
          config.DEMO_MODE && config.MIGRATOR_DATABASE_URL
            ? { run: () => resetDemo({ ...config, MIGRATOR_DATABASE_URL: config.MIGRATOR_DATABASE_URL! }, mailRedis), exit: () => process.exit(0) }
            : undefined,
        logger,
      })
    : createSendWorker({
        connection,
        queue: sendQueue,
        config,
        logger,
        send: {
          db,
          ses: delivery.createCampaignSes(config, mailRedis),
          mailFrom: config.MAIL_FROM,
          appOrigin: config.APP_ORIGIN,
          filesOrigin: config.FILES_PUBLIC_ORIGIN,
          tokenKeys: suppression.parseTokenKeys(config.UNSUBSCRIBE_TOKEN_KEYS),
          configurationSet: config.SES_CONFIGURATION_SET_TRACKING,
          allowlist: config.RECIPIENT_ALLOWLIST,
          chunkSize: config.SEND_CHUNK_SIZE,
          inflight: config.SEND_INFLIGHT_PER_JOB,
        },
      }),
);
// Under DEMO_MODE both consumers read Redis lists instead of SQS, each loop on its own blocking connection (S-162).
const demoSqs: ReturnType<typeof createDemoSqs>[] = [];
const sqsClient = () => {
  if (!config.DEMO_MODE) return new SQSClient({ endpoint: config.SQS_ENDPOINT });
  const client = createDemoSqs(config.REDIS_URL);
  demoSqs.push(client);
  return client;
};
const events =
  jobsRole && config.SES_EVENTS_QUEUE_URL
    ? startEventsConsumer({ db, sqs: sqsClient(), queueUrl: config.SES_EVENTS_QUEUE_URL, logger, jobs: jobsQueue }, config.DEMO_MODE ? 1 : undefined)
    : null;
const scans =
  jobsRole && config.SCAN_RESULTS_QUEUE_URL
    ? startScanConsumer({
        db,
        sqs: sqsClient(),
        queueUrl: config.SCAN_RESULTS_QUEUE_URL,
        store: createFileStore(config),
        bucket: config.S3_BUCKET_ATTACHMENTS,
        logger,
        fake: config.SCANNER === 'fake',
      })
    : null;
const schedule = () => scheduleJobs(jobsQueue, { demo: config.DEMO_MODE && !!config.MIGRATOR_DATABASE_URL });
if (jobsRole) await schedule(); // the reconciler, scheduled starts, partition maintenance, redaction, digest
// Again every 5 minutes: a Redis flush without a restart would otherwise lose every scheduler (SA-60 §3).
const reupsert = jobsRole
  ? setInterval(() => schedule().catch((err: Error) => logger.error({ err: err.message }, 'scheduleJobs failed')), 300_000)
  : undefined;
if (config.SEND_STARTS_PAUSED) logger.warn('SEND_STARTS_PAUSED: no scheduled starts, no re-added send chunks');
logger.info({ role, queues: ROLES[role], sesEvents: !!events, scans: scans ? config.SCANNER : null }, 'worker started');

// The two log lines let anyone read a clean stop from the log alone (D-222 (10), the demo's shutdown check).
process.on('SIGTERM', async () => {
  logger.info('SIGTERM: worker shutting down');
  clearInterval(reupsert);
  await Promise.all([...workers.map((w) => w.close()), events?.stop(), scans?.stop()]);
  demoSqs.forEach((c) => c.close());
  connection.disconnect();
  mailRedis.disconnect();
  await end();
  logger.info('worker shut down');
});
