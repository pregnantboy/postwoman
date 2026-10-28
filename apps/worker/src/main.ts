import { parseArgs } from 'node:util';
import { pino } from 'pino';
import { createDb, createRedis, createSendQueue, createUploadSource, delivery, loadConfig } from '@postwoman/core';
import { createJobsWorker } from './jobs.js';
import { createSendWorker } from './send.js';

// `all` locally; `send` and `jobs` are the two ECS services (architecture.md §4.3).
const ROLES = { all: ['send', 'jobs'], send: ['send'], jobs: ['jobs'] } as const;

const { values } = parseArgs({ options: { role: { type: 'string', default: 'all' } } });
const role = values.role as keyof typeof ROLES;
if (!Object.hasOwn(ROLES, role)) throw new Error(`--role must be one of ${Object.keys(ROLES).join(', ')}`);

const config = loadConfig(process.env, 'worker');
const logger = pino({ level: config.LOG_LEVEL });
const connection = createRedis(config.REDIS_URL, { blocking: true });
const { db, pool, end } = createDb(config, logger);

const sendQueue = createSendQueue(connection);
const workers = ROLES[role].map((queue) =>
  queue === 'jobs'
    ? createJobsWorker({
        connection,
        imports: { db, pool, uploads: createUploadSource(config) },
        materialise: { db, send: sendQueue, chunkSize: config.SEND_CHUNK_SIZE },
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
          configurationSet: config.SES_CONFIGURATION_SET_TRACKING,
          allowlist: config.RECIPIENT_ALLOWLIST,
          chunkSize: config.SEND_CHUNK_SIZE,
          inflight: config.SEND_INFLIGHT_PER_JOB,
        },
      }),
);
logger.info({ role, queues: ROLES[role] }, 'worker started');

process.on('SIGTERM', async () => {
  await Promise.all(workers.map((w) => w.close()));
  connection.disconnect();
  await end();
});
