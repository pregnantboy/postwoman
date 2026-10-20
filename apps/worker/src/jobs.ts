import { WorkerPro, type JobPro } from '@taskforcesh/bullmq-pro';
import type { Logger } from 'pino';
import { JOBS_QUEUE, recipients, type Redis } from '@postwoman/core';

/**
 * The `jobs` queue worker (worker-jobs, arch §4.3): imports for now; materialise, exports and the
 * rest join as they land. Job data carries ids only; logs name the job, never rows or file names (IE-21).
 */
export function createJobsWorker({ connection, imports, logger }: { connection: Redis; imports: recipients.ImportDeps; logger: Logger }) {
  const worker = new WorkerPro(
    JOBS_QUEUE,
    async (job: JobPro) => {
      if (job.name === recipients.IMPORT_JOB) return recipients.runImport(imports, (job.data as { importId: number }).importId);
      logger.warn({ job: job.name }, 'no processor yet');
    },
    { connection },
  );
  worker.on('failed', async (job, err) => {
    logger.error({ job: job?.name, jobId: job?.id, attempt: job?.attemptsMade, err: err.message }, 'job failed');
    // Out of attempts: the import must not stay `processing` with nothing left to finish it.
    if (job?.name === recipients.IMPORT_JOB && job.attemptsMade >= (job.opts.attempts ?? 1)) {
      await recipients
        .abandonImport(imports, (job.data as { importId: number }).importId)
        .catch((e: Error) => logger.error({ err: e.message }, 'abandonImport failed'));
    }
  });
  return worker;
}
