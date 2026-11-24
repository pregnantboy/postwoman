import type { Logger } from 'pino';
import { singpass } from '@postwoman/core';
import { unlockMetric } from '../metrics.js';

// The unlock self-test (S-157, ADR 0006 §9a, infra.md §1.6 c): decrypt the canary at start-up, so a deploy with a broken
// role or key policy fails its tasks and rolls back, then every 5 minutes as unlock_selftest{result} (2 fails in a row
// page). Not the health check: a KMS blip would then cycle every task at once.

export const SELFTEST_EVERY_MS = 5 * 60_000;

/** Resolves once the start-up check passes (throws if it doesn't); keeps checking until `stop()`. */
export async function startSelfTest(kms: singpass.SingpassKms, blob: string | undefined, log: Logger, every = SELFTEST_EVERY_MS): Promise<{ stop: () => void }> {
  if (!blob) {
    // Production config requires the blob; locally there may be none until the canary command has run.
    log.warn({ event: 'unlock_selftest_skipped' }, 'no KMS_CANARY_BLOB: the unlock self-test is off');
    return { stop: () => undefined };
  }
  await singpass.selfTest(kms, blob); // a failure here stops the task from starting
  unlockMetric(log, 'unlock_selftest', 'ok');
  const timer = setInterval(() => {
    singpass.selfTest(kms, blob).then(
      () => unlockMetric(log, 'unlock_selftest', 'ok'),
      (err: { name?: string }) => {
        unlockMetric(log, 'unlock_selftest', 'fail');
        log.error({ event: 'unlock_selftest_failed', errName: err.name }, 'unlock self-test failed');
      },
    );
  }, every);
  timer.unref();
  return { stop: () => clearInterval(timer) };
}
