import type { Request } from 'express';
import { AppError } from '@postwoman/core';

/**
 * One CloudWatch EMF log line per count (infra §7 alarms), through pino; no metrics library.
 * Namespace Postwoman, dimension service=api (+ limiter). Never an email or IP.
 */
export function metric(req: Request, name: 'otp_sent' | 'test_sent' | 'rate_limited' | 'ses_busy', dims: { limiter?: string } = {}) {
  const dimensions = ['service', ...Object.keys(dims)];
  req.log.info(
    {
      _aws: { Timestamp: Date.now(), CloudWatchMetrics: [{ Namespace: 'Postwoman', Dimensions: [dimensions], Metrics: [{ Name: name, Unit: 'Count' }] }] },
      service: 'api',
      ...dims,
      [name]: 1,
      event: name,
    },
    name,
  );
}

/**
 * One rate_limited count per 429 from a limiter (ip | email | global, global being the D-056 ceiling;
 * test_send, P-9), or one ses_busy count when rl:ses:other had no token (limiter ses_other, IE-21).
 * The OTP resend wait isn't one.
 */
export function logRateLimit(req: Request, err: unknown) {
  const limiter = (err as { limiter?: unknown }).limiter;
  if (typeof limiter === 'string') metric(req, err instanceof AppError && err.code === 'ses_busy' ? 'ses_busy' : 'rate_limited', { limiter });
}
