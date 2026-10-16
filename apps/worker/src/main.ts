import { parseArgs } from 'node:util';
import { WorkerPro } from '@taskforcesh/bullmq-pro';
import { Redis } from 'ioredis';
import { pino } from 'pino';
import { loadConfig } from '@postwoman/core';

// `all` locally; `send` and `jobs` are the two ECS services (architecture.md §4.3).
const ROLES = { all: ['send', 'jobs'], send: ['send'], jobs: ['jobs'] } as const;

const { values } = parseArgs({ options: { role: { type: 'string', default: 'all' } } });
const role = values.role as keyof typeof ROLES;
if (!Object.hasOwn(ROLES, role)) throw new Error(`--role must be one of ${Object.keys(ROLES).join(', ')}`);

const config = loadConfig();
const logger = pino({ level: config.LOG_LEVEL });
// TLS and credentials come from the URL (rediss://user:pass@host), so prod needs no code change.
const connection = new Redis(config.REDIS_URL, { maxRetriesPerRequest: null });

// Processors are stubs until the send pipeline (S-05x) and jobs (S-06x) land.
const workers = ROLES[role].map(
  (queue) =>
    new WorkerPro(queue, async (job) => logger.warn({ queue, job: job.name }, 'no processor yet'), { connection }),
);
logger.info({ role, queues: ROLES[role] }, 'worker started');

process.on('SIGTERM', async () => {
  await Promise.all(workers.map((w) => w.close()));
  connection.disconnect();
});
