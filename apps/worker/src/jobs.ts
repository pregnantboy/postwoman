import { WorkerPro, type JobPro } from '@taskforcesh/bullmq-pro';
import type { Logger } from 'pino';
import { delivery, JOBS_QUEUE, recipients, type JobsQueue, type Redis } from '@postwoman/core';
import { metric } from './metrics.js';

/**
 * The `jobs` queue worker (worker-jobs, arch §4.3): imports, materialise and the reconciler for now;
 * exports and the rest join as they land. Job data carries ids only; logs name the job, never rows or
 * file names (IE-21).
 */
export function createJobsWorker({
  connection,
  imports,
  materialise,
  reconcile,
  logger,
}: {
  connection: Redis;
  imports: recipients.ImportDeps;
  materialise: delivery.MaterialiseDeps;
  reconcile: delivery.ReconcileDeps;
  logger: Logger;
}) {
  const worker = new WorkerPro(
    JOBS_QUEUE,
    async (job: JobPro) => {
      if (job.name === recipients.IMPORT_JOB) return recipients.runImport(imports, (job.data as { importId: number }).importId);
      if (job.name === delivery.MATERIALISE_JOB) return delivery.materialise(materialise, (job.data as { runId: number }).runId);
      if (job.name === delivery.RECONCILE_JOB) return reconcileTick(reconcile, logger);
      if (job.name === PARTITION_JOB) {
        // pg_partman makes the coming deliveries/delivery_events partitions ahead (arch §5.2, infra.md §9).
        await imports.pool.query('SELECT ops.run_partition_maintenance()');
        return metric(logger, 'worker-jobs', 'job_heartbeat', 1, { job: 'partition_maintenance' });
      }
      logger.warn({ job: job.name }, 'no processor yet');
    },
    { connection },
  );
  worker.on('failed', async (job, err) => {
    logger.error({ job: job?.name, jobId: job?.id, attempt: job?.attemptsMade, err: err.message }, 'job failed');
    metric(logger, 'worker-jobs', 'job_failed', 1, { queue: JOBS_QUEUE, job: job?.name ?? 'unknown' }); // SA-30 R26
    // Out of attempts: the import must not stay `processing` with nothing left to finish it.
    if (job?.name === recipients.IMPORT_JOB && job.attemptsMade >= (job.opts.attempts ?? 1)) {
      await recipients
        .abandonImport(imports, (job.data as { importId: number }).importId)
        .catch((e: Error) => logger.error({ err: e.message }, 'abandonImport failed'));
    }
  });
  return worker;
}

export const PARTITION_JOB = 'partition_maintenance';

/**
 * BullMQ job schedulers (arch §7.2), one per type, upserted when a jobs-role worker starts: the
 * reconciler every minute (SA-30 P-10) and partition maintenance every hour (its heartbeat alarms after 2 h).
 */
export async function scheduleJobs(jobs: JobsQueue) {
  const opts = { removeOnComplete: true, removeOnFail: true };
  await jobs.upsertJobScheduler('reconciler', { every: 60_000 }, { name: delivery.RECONCILE_JOB, opts });
  await jobs.upsertJobScheduler('partition-maintenance', { every: 3_600_000 }, { name: PARTITION_JOB, opts });
}

/** One tick plus its metrics (infra.md §7.1); the heartbeat only after it succeeded, so a missing one alarms. */
async function reconcileTick(deps: delivery.ReconcileDeps, logger: Logger) {
  const r = await delivery.reconcile(deps);
  const m = (name: string, value: number, dims: Record<string, string> = {}, props: object = {}) => metric(logger, 'worker-jobs', name, value, dims, props);
  if (r.reenqueued) m('reconciler_reenqueued', r.reenqueued);
  if (r.unconfirmed) m('unconfirmed_marked', r.unconfirmed);
  for (const runId of r.finished) m('run_unconfirmed_pct', await delivery.unconfirmedPct(deps.db, runId), {}, { runId });
  const counts = await deps.send.getJobCounts('waiting', 'active', 'delayed');
  m('runs_running', r.running);
  m('runs_stalled', r.stalled);
  for (const state of ['waiting', 'active', 'delayed'] as const) m(`send_${state}`, counts[state] ?? 0);
  m('job_heartbeat', 1, { job: 'reconciler' });
  if (r.stalled) logger.warn({ ...r }, 'reconciler found stalled runs');
}
