import { parseArgs } from 'node:util';
import { WorkerPro, type JobPro } from '@taskforcesh/bullmq-pro';
import { pino } from 'pino';
import { createDb, createRedis, createUploadSource, JOBS_QUEUE, loadConfig, recipients } from '@postwoman/core';

// `all` locally; `send` and `jobs` are the two ECS services (architecture.md §4.3).
const ROLES = { all: ['send', 'jobs'], send: ['send'], jobs: ['jobs'] } as const;

const { values } = parseArgs({ options: { role: { type: 'string', default: 'all' } } });
const role = values.role as keyof typeof ROLES;
if (!Object.hasOwn(ROLES, role)) throw new Error(`--role must be one of ${Object.keys(ROLES).join(', ')}`);

const config = loadConfig(process.env, 'worker');
const logger = pino({ level: config.LOG_LEVEL });
const connection = createRedis(config.REDIS_URL, { blocking: true });
const { db, pool, end } = createDb(config, logger);
const importDeps: recipients.ImportDeps = { db, pool, uploads: createUploadSource(config) };

// Job data carries ids only; logs name the job, never rows or file names (IE-21).
async function runJob(job: JobPro) {
  if (job.name === recipients.IMPORT_JOB) return recipients.runImport(importDeps, (job.data as { importId: number }).importId);
  logger.warn({ job: job.name }, 'no processor yet');
}

// The send processor lands with S-052a.
const workers = ROLES[role].map((queue) => {
  const worker = new WorkerPro(queue, queue === JOBS_QUEUE ? runJob : async (job) => logger.warn({ queue, job: job.name }, 'no processor yet'), {
    connection,
  });
  worker.on('failed', async (job, err) => {
    logger.error({ queue, job: job?.name, jobId: job?.id, err: err.message }, 'job failed');
    // Out of attempts: the import must not stay `processing` with nothing left to finish it.
    if (job?.name === recipients.IMPORT_JOB && job.attemptsMade >= (job.opts.attempts ?? 1)) {
      await recipients.abandonImport(importDeps, (job.data as { importId: number }).importId).catch((e: Error) => logger.error({ err: e.message }, 'abandonImport'));
    }
  });
  return worker;
});
logger.info({ role, queues: ROLES[role] }, 'worker started');

process.on('SIGTERM', async () => {
  await Promise.all(workers.map((w) => w.close()));
  connection.disconnect();
  await end();
});
