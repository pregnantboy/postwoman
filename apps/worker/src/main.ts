import { parseArgs } from 'node:util';
import { WorkerPro } from '@taskforcesh/bullmq-pro';
import { pino } from 'pino';
import { createDb, createRedis, createSendQueue, createUploadSource, loadConfig } from '@postwoman/core';
import { createJobsWorker } from './jobs.js';

// `all` locally; `send` and `jobs` are the two ECS services (architecture.md §4.3).
const ROLES = { all: ['send', 'jobs'], send: ['send'], jobs: ['jobs'] } as const;

const { values } = parseArgs({ options: { role: { type: 'string', default: 'all' } } });
const role = values.role as keyof typeof ROLES;
if (!Object.hasOwn(ROLES, role)) throw new Error(`--role must be one of ${Object.keys(ROLES).join(', ')}`);

const config = loadConfig(process.env, 'worker');
const logger = pino({ level: config.LOG_LEVEL });
const connection = createRedis(config.REDIS_URL, { blocking: true });
const { db, pool, end } = createDb(config, logger);

// The send processor lands with S-052a.
const workers = ROLES[role].map((queue) =>
  queue === 'jobs'
    ? createJobsWorker({
        connection,
        imports: { db, pool, uploads: createUploadSource(config) },
        materialise: { db, send: createSendQueue(connection), chunkSize: config.SEND_CHUNK_SIZE },
        logger,
      })
    : new WorkerPro(queue, async (job) => logger.warn({ queue, job: job.name }, 'no processor yet'), { connection }),
);
logger.info({ role, queues: ROLES[role] }, 'worker started');

process.on('SIGTERM', async () => {
  await Promise.all(workers.map((w) => w.close()));
  connection.disconnect();
  await end();
});
