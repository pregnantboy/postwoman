import { WorkerPro, type JobPro } from '@taskforcesh/bullmq-pro';
import type { Logger } from 'pino';
import { campaigns, delivery, JOBS_QUEUE, lists, notifications, recipients, singpass, transactional, type JobsQueue, type Redis } from '@postwoman/core';
import { metric } from './metrics.js';

/**
 * The `jobs` queue worker (worker-jobs, arch §4.3): imports, materialise, the reconciler, scheduled starts
 * (S-054), stop-run, the nightly redaction and weekly report digest (S-055, S-062) and system emails (S-058, S-081); the rest join as they land. Job data carries ids only; logs name the job, never rows or
 * file names (IE-21).
 */
export function createJobsWorker({
  connection,
  imports,
  materialise,
  reconcile,
  retention,
  demoReset,
  logger,
}: {
  connection: Redis;
  imports: recipients.ImportDeps;
  materialise: delivery.MaterialiseDeps;
  reconcile: delivery.ReconcileDeps;
  /** System mail (the report digest, jobs:notify); absent, neither is processed (tests that don't need it). */
  retention?: Omit<Parameters<typeof delivery.sendReportDigest>[0], 'db'> & { guideUrl: string; filesOrigin: string };
  /** The demo's nightly wipe (S-164), only under DEMO_MODE: empty the tables and Redis, then end the process. */
  demoReset?: { run: () => Promise<{ tables: number }>; exit: () => void };
  logger: Logger;
}) {
  const worker = new WorkerPro(
    JOBS_QUEUE,
    async (job: JobPro) => {
      if (job.name === recipients.IMPORT_JOB) return recipients.runImport(imports, (job.data as { importId: number }).importId);
      if (job.name === delivery.MATERIALISE_JOB) {
        const { snapshot } = await delivery.materialise(materialise, (job.data as { runId: number }).runId);
        // A list campaign's copy of the list at send start (SA-59 §6.4, IE-54): rows as a property, never ids as dimensions.
        if (snapshot) metric(logger, 'worker-jobs', 'list_snapshot_ms', snapshot.ms, {}, { rows: snapshot.rows });
        return;
      }
      if (job.name === lists.LIST_APPLY_JOB) {
        const t0 = Date.now();
        const done = await lists.applyImport(reconcile.db, (job.data as { importId: number }).importId);
        if (done) metric(logger, 'worker-jobs', 'list_apply_ms', Date.now() - t0, {}, done);
        return;
      }
      if (job.name === lists.LIST_PURGE_JOB) return void (await lists.purgeList(reconcile.db, (job.data as { listId: number }).listId));
      if (job.name === delivery.RECONCILE_JOB) return reconcileTick(reconcile, logger);
      if (job.name === campaigns.SCHEDULED_SENDS_JOB) return scheduledTick(reconcile, logger);
      if (job.name === delivery.STOP_JOB) {
        const { runId } = job.data as { runId: number };
        if ((await delivery.stopRun({ db: reconcile.db, send: reconcile.send }, runId)).finished) logger.info({ runId }, 'run stopped');
        return;
      }
      if (job.name === delivery.REDACTION_JOB) {
        const redacted = await delivery.redact(reconcile.db);
        if (redacted.length) logger.info({ campaigns: redacted.length }, 'recipient data deleted after 30 days');
        // Transactional API bodies too (S-082, SA-61 §4.10, L27); addresses stay (D-155 (4) Q-A3).
        const bodies = await transactional.redactBodies(reconcile.db);
        if (bodies) logger.info({ transactional: bodies }, 'transactional subjects and bodies deleted after 30 days');
        // Singpass-verified messages past their expiry become tombstones; tombstones go a year later (S-148, ADR 0006 §7).
        const messages = await singpass.expireMessages(reconcile.db);
        if (messages.expired || messages.deleted) logger.info(messages, 'singpass messages expired and tombstones deleted');
        const expired = await lists.expireUploads(reconcile.db);
        if (expired) logger.info({ uploads: expired }, 'list uploads nobody saved, failed after 7 days');
        return metric(logger, 'worker-jobs', 'job_heartbeat', 1, { job: 'redaction' });
      }
      if (job.name === delivery.REPORT_DIGEST_JOB && retention) {
        const { sent, failed } = await delivery.sendReportDigest({ db: reconcile.db, ...retention });
        if (sent) logger.info({ officers: sent }, 'report digest sent');
        // Counts only: an officer's address never goes in a log (IE-21). They're left for next Monday.
        if (failed) logger.error({ officers: failed }, 'report digest: some sends failed');
        return metric(logger, 'worker-jobs', 'job_heartbeat', 1, { job: 'report_digest' });
      }
      if (job.name === notifications.NOTIFY_JOB && retention) return notifyTick({ db: reconcile.db, pool: imports.pool, ...retention }, logger);
      if (job.name === notifications.API_KEY_EXPIRY_JOB && retention) {
        const { sent, failed } = await notifications.sendExpiryReminders({ db: reconcile.db, ...retention });
        for (const [stage, n] of Object.entries(sent)) metric(logger, 'worker-jobs', 'api_key_reminders_sent', n, { stage });
        // Counts only, no address or key (IE-21). Those keys are tried again tomorrow.
        if (failed) logger.error({ keys: failed }, 'api key expiry reminders: some sends failed');
        return metric(logger, 'worker-jobs', 'job_heartbeat', 1, { job: 'api_key_expiry' });
      }
      if (job.name === DEMO_RESET_JOB && demoReset) {
        // Not obliterate: this job is on the queue it would empty (FE-148 P1-7). FLUSHDB takes this job with the rest,
        // and the restarted worker Daemon migrates, seeds and re-adds the schedulers (SA-72 §5.3, its command in vercel.json).
        const { tables } = await demoReset.run();
        logger.warn({ tables }, 'demo reset: tables and Redis emptied; exiting for a fresh start');
        return demoReset.exit();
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
    // An apply out of attempts fails its upload; the list is untouched, as the work is one transaction (SA-59 §6.4).
    if (job?.name === lists.LIST_APPLY_JOB && job.attemptsMade >= (job.opts.attempts ?? 1)) {
      await lists.abandonApply(reconcile.db, (job.data as { importId: number }).importId).catch((e: Error) => logger.error({ err: e.message }, 'abandonApply failed'));
    }
  });
  return worker;
}

export const PARTITION_JOB = 'partition_maintenance';
export const DEMO_RESET_JOB = 'demo_reset';

/**
 * BullMQ job schedulers (arch §7.2), one per type, upserted when a jobs-role worker starts and every 5 minutes
 * after (main.ts), so a Redis flush heals without a restart (SA-60 §3): the reconciler every minute (SA-30
 * P-10), scheduled starts every 15 s (S-054), partition maintenance every hour (its heartbeat alarms after
 * 2 h), redaction at 03:00, API key expiry reminders at 08:00 and the report digest Mondays 09:00, in SGT (infra.md
 * §1.3 item 7, §1.5 item 9), and jobs:notify every minute (SA-68 §7).
 */
export async function scheduleJobs(jobs: JobsQueue, { demo = false }: { demo?: boolean } = {}) {
  const opts = { removeOnComplete: true, removeOnFail: true };
  const sgt = (pattern: string) => ({ pattern, tz: 'Asia/Singapore' });
  await jobs.upsertJobScheduler('reconciler', { every: 60_000 }, { name: delivery.RECONCILE_JOB, opts });
  await jobs.upsertJobScheduler('scheduled-sends', { every: 15_000 }, { name: campaigns.SCHEDULED_SENDS_JOB, opts });
  await jobs.upsertJobScheduler('partition-maintenance', { every: 3_600_000 }, { name: PARTITION_JOB, opts });
  await jobs.upsertJobScheduler('redaction', sgt('0 3 * * *'), { name: delivery.REDACTION_JOB, opts });
  await jobs.upsertJobScheduler('report-digest', sgt('0 9 * * 1'), { name: delivery.REPORT_DIGEST_JOB, opts });
  await jobs.upsertJobScheduler('notify', { every: 60_000 }, { name: notifications.NOTIFY_JOB, opts });
  await jobs.upsertJobScheduler('api-key-expiry', sgt('0 8 * * *'), { name: notifications.API_KEY_EXPIRY_JOB, opts });
  // The demo's nightly wipe at 03:00 SGT (S-164, D-214). Retried: redaction runs in the same minute, and a
  // TRUNCATE waiting on its lock hits lock_timeout (SA-72 §5.3).
  if (demo) await jobs.upsertJobScheduler('demo-reset', sgt('0 3 * * *'), { name: DEMO_RESET_JOB, opts: { ...opts, attempts: 3, backoff: { type: 'exponential', delay: 30_000 } } });
}

/**
 * One jobs:notify tick (S-058, S-035; SA-68 §7): completion emails, failed starts and BCC copies. The heartbeat
 * after every tick, one that found the lock taken or nothing due included; it alarms when missing 5 minutes (IE-59).
 */
async function notifyTick(deps: notifications.NotifyDeps, logger: Logger) {
  const r = await notifications.notifyTick(deps);
  if (r.sent || r.skipped) logger.info({ sent: r.sent, skipped: r.skipped }, 'notify: system emails');
  // Counts only: an officer's address never goes in a log (IE-21). Failed ones are tried again next tick.
  if (r.failed) logger.warn({ failed: r.failed }, 'notify: some sends failed');
  if (r.gaveUp) {
    logger.error({ gaveUp: r.gaveUp }, 'notify: gave up after 2 days of failed sends');
    metric(logger, 'worker-jobs', 'notify_gave_up', r.gaveUp);
  }
  metric(logger, 'worker-jobs', 'job_heartbeat', 1, { job: 'notify' });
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

/**
 * One poll for due scheduled campaigns plus its metrics (SA-60 §3, infra.md §1.4 item 2): the lag per start,
 * the overdue gauge every tick (0 when none), the heartbeat only after it succeeded.
 */
async function scheduledTick(deps: delivery.ReconcileDeps, logger: Logger) {
  const r = await campaigns.startDue({ db: deps.db, jobs: deps.jobs, paused: !!deps.startsPaused });
  for (const s of r.started) {
    logger.info({ campaignId: s.campaignId, runId: s.runId }, 'scheduled campaign started');
    metric(logger, 'worker-jobs', 'scheduled_start_lag_ms', s.lagMs, {}, { campaignId: s.campaignId });
  }
  if (r.skipped) logger.warn({ skipped: r.skipped }, 'scheduled starts held by a lock; next tick');
  for (const f of r.failed) logger.error({ campaignId: f.campaignId, err: f.err }, 'scheduled start failed');
  for (const runId of r.enqueueLost) logger.warn({ runId }, 'could not enqueue jobs:materialise; the reconciler re-adds it');
  metric(logger, 'worker-jobs', 'scheduled_overdue', r.overdue);
  metric(logger, 'worker-jobs', 'job_heartbeat', 1, { job: 'scheduled_sends' });
}
