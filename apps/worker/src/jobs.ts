import { WorkerPro, type JobPro } from '@taskforcesh/bullmq-pro';
import type { Logger } from 'pino';
import { delivery, JOBS_QUEUE, recipients, type JobsQueue, type Redis } from '@postwoman/core';
import { metric } from './metrics.js';

/**
 * The `jobs` queue worker (worker-jobs, arch §4.3): imports, materialise, the reconciler, stop-run and
 * the nightly redaction and weekly report digest (S-055, S-062); the rest join as they land. Job data carries ids only; logs name the job, never rows or
 * file names (IE-21).
 */
export function createJobsWorker({
  connection,
  imports,
  materialise,
  reconcile,
  retention,
  logger,
}: {
  connection: Redis;
  imports: recipients.ImportDeps;
  materialise: delivery.MaterialiseDeps;
  reconcile: delivery.ReconcileDeps;
  /** The report digest's mail; absent, the digest isn't processed (tests that don't need it). */
  retention?: Omit<Parameters<typeof delivery.sendReportDigest>[0], 'db'>;
  logger: Logger;
}) {
  const worker = new WorkerPro(
    JOBS_QUEUE,
    async (job: JobPro) => {
      if (job.name === recipients.IMPORT_JOB) return recipients.runImport(imports, (job.data as { importId: number }).importId);
      if (job.name === delivery.MATERIALISE_JOB) return delivery.materialise(materialise, (job.data as { runId: number }).runId);
      if (job.name === delivery.RECONCILE_JOB) return reconcileTick(reconcile, logger);
      if (job.name === delivery.STOP_JOB) {
        const { runId } = job.data as { runId: number };
        if ((await delivery.stopRun({ db: reconcile.db, send: reconcile.send }, runId)).finished) logger.info({ runId }, 'run stopped');
        return;
      }
      if (job.name === delivery.REDACTION_JOB) {
        const redacted = await delivery.redact(reconcile.db);
        if (redacted.length) logger.info({ campaigns: redacted.length }, 'recipient data deleted after 30 days');
        return metric(logger, 'worker-jobs', 'job_heartbeat', 1, { job: 'redaction' });
      }
      if (job.name === delivery.REPORT_DIGEST_JOB && retention) {
        const { sent, failed } = await delivery.sendReportDigest({ db: reconcile.db, ...retention });
        if (sent) logger.info({ officers: sent }, 'report digest sent');
        // Counts only: an officer's address never goes in a log (IE-21). They're left for next Monday.
        if (failed) logger.error({ officers: failed }, 'report digest: some sends failed');
        return metric(logger, 'worker-jobs', 'job_heartbeat', 1, { job: 'report_digest' });
      }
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
 * reconciler every minute (SA-30 P-10), partition maintenance every hour (its heartbeat alarms after 2 h),
 * redaction at 03:00 and the report digest Mondays 09:00, in SGT (infra.md §1.3 item 7).
 */
export async function scheduleJobs(jobs: JobsQueue) {
  const opts = { removeOnComplete: true, removeOnFail: true };
  const sgt = (pattern: string) => ({ pattern, tz: 'Asia/Singapore' });
  await jobs.upsertJobScheduler('reconciler', { every: 60_000 }, { name: delivery.RECONCILE_JOB, opts });
  await jobs.upsertJobScheduler('partition-maintenance', { every: 3_600_000 }, { name: PARTITION_JOB, opts });
  await jobs.upsertJobScheduler('redaction', sgt('0 3 * * *'), { name: delivery.REDACTION_JOB, opts });
  await jobs.upsertJobScheduler('report-digest', sgt('0 9 * * 1'), { name: delivery.REPORT_DIGEST_JOB, opts });
}

/** One tick plus its metrics (infra.md §7.1); the heartbeat only after it succeeded, so a missing one alarms. */
async function reconcileTick(deps: delivery.ReconcileDeps, logger: Logger) {
  const r = await delivery.reconcile(deps);
  const m = (name: string, value: number, dims: Record<string, string> = {}, props: object = {}) => metric(logger, 'worker-jobs', name, value, dims, props);
  if (r.reenqueued) m('reconciler_reenqueued', r.reenqueued);
  if (r.unconfirmed) m('unconfirmed_marked', r.unconfirmed);
  for (const runId of r.halted) m('runs_halted', 1, {}, { runId });
  for (const runId of r.finished) m('run_unconfirmed_pct', await delivery.unconfirmedPct(deps.db, runId), {}, { runId });
  const counts = await deps.send.getJobCounts('waiting', 'active', 'delayed');
  m('runs_running', r.running);
  m('runs_stalled', r.stalled);
  for (const state of ['waiting', 'active', 'delayed'] as const) m(`send_${state}`, counts[state] ?? 0);
  m('job_heartbeat', 1, { job: 'reconciler' });
  if (r.stalled) logger.warn({ ...r }, 'reconciler found stalled runs');
}
