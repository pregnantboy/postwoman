import { WorkerPro, type JobPro } from '@taskforcesh/bullmq-pro';
import type { Logger } from 'pino';
import { delivery, SEND_QUEUE, type Config, type Redis, type SendQueue } from '@postwoman/core';
import { metric } from './metrics.js';

/** Chunk jobs per second: floor(0.8 × 0.9 × rate / C), at least 1 so a sandbox rate of 1 still sends (D-028, D-103, IE-25). */
export const limiterMax = (rate: number, chunkSize: number) => Math.max(1, Math.floor((72 * rate) / (100 * chunkSize)));

// The metric's `class` is one of the six §7.1 classes (IE-25); a P-12 backstop refusal counts as rejected.
const METRIC_CLASS: Record<string, string | undefined> = { not_allowlisted: 'rejected_permanent', not_attempted: undefined };

/**
 * worker-send (arch §4.3, §6.2): the `send` queue, one global limiter from config on every task, one
 * group per run (round-robin). A throttle or a blocked account backs every run off through the global
 * limiter (`rateLimit` + RateLimitError, not counted as an attempt; FE-47 B1, SA-31); a blocked account
 * also pauses the queue until ops resume it. A not-sent transient error retries the job with backoff.
 */
export function createSendWorker({
  connection,
  send,
  queue,
  config,
  logger,
}: {
  connection: Redis;
  send: delivery.SendDeps;
  queue: SendQueue;
  config: Pick<Config, 'SES_MAX_SEND_RATE' | 'SEND_CHUNK_SIZE' | 'SEND_JOB_CONCURRENCY'>;
  logger: Logger;
}) {
  const worker: WorkerPro = new WorkerPro(
    SEND_QUEUE,
    async (job: JobPro) => {
      const { runId, chunkNo } = job.data as { runId: number; chunkNo: number };
      // P-7: attemptsMade counts earlier finished attempts (bullmq job.js moveToFailed), so this is the last one.
      const lastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
      const result = await delivery.sendChunk(send, { runId, chunkNo, lastAttempt });
      const classes: Record<string, number> = {};
      for (const [cls, n] of Object.entries(result.classes)) {
        const m = cls in METRIC_CLASS ? METRIC_CLASS[cls] : cls;
        if (m) classes[m] = (classes[m] ?? 0) + n!;
      }
      for (const [cls, n] of Object.entries(classes)) metric(logger, 'worker-send', 'send_result', n, { class: cls }, { runId, chunkNo });
      // S-033 row R (IE-42, note I5): the count only; a row value's host can be personal, so no host or URL.
      if (result.imagesDropped) metric(logger, 'worker-send', 'images_dropped', result.imagesDropped, {}, { runId, chunkNo });
      if (result.stop) logger.warn({ runId, chunkNo, stop: result.stop, classes: result.classes }, 'chunk stopped early');
      // D-147 (6): this job's last SES call after the Stop or halt; the 5 s p95 alarm reads it (infra.md §1.3 item 9).
      if (result.stopLatencyMs !== undefined) metric(logger, 'worker-send', 'stop_latency_ms', result.stopLatencyMs, {}, { runId, chunkNo });
      if (result.finished) {
        logger.info({ runId }, 'run done');
        metric(logger, 'worker-send', 'run_unconfirmed_pct', await delivery.unconfirmedPct(send.db, runId), {}, { runId });
      }

      if (result.stop === 'account_blocked') {
        // Ops clear the cause, then resume the `send` queue (README, FE-52). The alarm reads send_result{class=account_blocked}.
        await queue.pause();
        logger.error({ runId, chunkNo }, 'SES account blocked: send queue paused');
      }
      if (result.stop === 'throttled' || result.stop === 'account_blocked') {
        await worker.rateLimit(1_000);
        throw WorkerPro.RateLimitError();
      }
      if (result.stop === 'not_sent_transient' && !lastAttempt) throw new Error('SES did not take the message; rows back to queued');
    },
    { connection, concurrency: config.SEND_JOB_CONCURRENCY, limiter: { max: limiterMax(config.SES_MAX_SEND_RATE, config.SEND_CHUNK_SIZE), duration: 1_000 } },
  );
  // removeOnFail drops failed jobs, so the log line and metric are the record (SA-30 R26).
  worker.on('failed', (job, err) => {
    logger.error({ job: job?.name, jobId: job?.id, attempt: job?.attemptsMade, err: err.message }, 'job failed');
    metric(logger, 'worker-send', 'job_failed', 1, { queue: SEND_QUEUE, job: job?.name ?? 'unknown' });
  });
  return worker;
}
