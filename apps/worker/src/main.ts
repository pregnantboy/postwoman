import { parseArgs } from 'node:util';
import { SQSClient } from '@aws-sdk/client-sqs';
import { pino } from 'pino';
import { createDb, createFileStore, createJobsQueue, createRedis, createSendQueue, createSesMailer, createUploadSource, delivery, loadConfig, singpass, suppression } from '@postwoman/core';
import { startEventsConsumer } from './events.js';
import { createJobsWorker, scheduleJobs } from './jobs.js';
import { startScanConsumer } from './scan.js';
import { createSendWorker } from './send.js';

// `all` locally; `send` and `jobs` are the two ECS services (architecture.md §4.3).
const ROLES = { all: ['send', 'jobs'], send: ['send'], jobs: ['jobs'] } as const;

const { values } = parseArgs({ options: { role: { type: 'string', default: 'all' } } });
const role = values.role as keyof typeof ROLES;
if (!Object.hasOwn(ROLES, role)) throw new Error(`--role must be one of ${Object.keys(ROLES).join(', ')}`);

const config = loadConfig(process.env, 'worker');
// SES events ingest on the jobs role (infra.md §6.2). Locally an unset queue means no ingest; in AWS
// worker-jobs must have it, or bounces and complaints would never reach the blacklist.
const jobsRole = (ROLES[role] as readonly string[]).includes('jobs');
if (jobsRole && config.NODE_ENV === 'production' && !config.SES_EVENTS_QUEUE_URL) throw new Error('Invalid config: SES_EVENTS_QUEUE_URL');
// Upload scan results (S-036, S-138; D-163): without them no upload ever becomes usable.
if (jobsRole && config.NODE_ENV === 'production' && !config.SCAN_RESULTS_QUEUE_URL) throw new Error('Invalid config: SCAN_RESULTS_QUEUE_URL');
const logger = pino({ level: config.LOG_LEVEL });
const connection = createRedis(config.REDIS_URL, { blocking: true });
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
          singpass: { kms: singpass.createSingpassKms(config, 'worker-jobs'), filesOrigin: config.FILES_PUBLIC_ORIGIN },
        },
        materialise: { db, send: sendQueue, chunkSize: config.SEND_CHUNK_SIZE },
        reconcile: { db, jobs: jobsQueue, send: sendQueue, startsPaused: config.SEND_STARTS_PAUSED },
        // System mail (the report digest, jobs:notify, key reminders): rl:ses:other on its own client, not the blocking one (S-062, S-058, S-081).
        retention: {
          mailer: createSesMailer(config, createRedis(config.REDIS_URL)),
          appOrigin: config.APP_ORIGIN,
          allowlist: config.RECIPIENT_ALLOWLIST,
          guideUrl: config.GUIDE_URL,
          filesOrigin: config.FILES_PUBLIC_ORIGIN,
        },
        logger,
      })
    : createSendWorker({
        connection,
        queue: sendQueue,
        config,
        logger,
        send: {
          db,
          ses: delivery.createCampaignSes(config),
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
const events =
  jobsRole && config.SES_EVENTS_QUEUE_URL
    ? startEventsConsumer({ db, sqs: new SQSClient({ endpoint: config.SQS_ENDPOINT }), queueUrl: config.SES_EVENTS_QUEUE_URL, logger, jobs: jobsQueue })
    : null;
const scans =
  jobsRole && config.SCAN_RESULTS_QUEUE_URL
    ? startScanConsumer({
        db,
        sqs: new SQSClient({ endpoint: config.SQS_ENDPOINT }),
        queueUrl: config.SCAN_RESULTS_QUEUE_URL,
        store: createFileStore(config),
        bucket: config.S3_BUCKET_ATTACHMENTS,
        logger,
        fake: config.SCANNER === 'fake',
      })
    : null;
if (jobsRole) await scheduleJobs(jobsQueue); // the reconciler, scheduled starts, partition maintenance, redaction, digest
// Again every 5 minutes: a Redis flush without a restart would otherwise lose every scheduler (SA-60 §3).
const reupsert = jobsRole
  ? setInterval(() => scheduleJobs(jobsQueue).catch((err: Error) => logger.error({ err: err.message }, 'scheduleJobs failed')), 300_000)
  : undefined;
if (config.SEND_STARTS_PAUSED) logger.warn('SEND_STARTS_PAUSED: no scheduled starts, no re-added send chunks');
logger.info({ role, queues: ROLES[role], sesEvents: !!events, scans: scans ? config.SCANNER : null }, 'worker started');

process.on('SIGTERM', async () => {
  clearInterval(reupsert);
  await Promise.all([...workers.map((w) => w.close()), events?.stop(), scans?.stop()]);
  connection.disconnect();
  await end();
});
