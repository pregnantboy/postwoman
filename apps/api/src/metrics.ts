import type { Request } from 'express';
import type { Logger } from 'pino';
import { AppError } from '@postwoman/core';

/**
 * One CloudWatch EMF log line per count (infra §7 alarms), through pino; no metrics library.
 * Namespace Postwoman, dimension service=api (+ limiter). Never an email or IP.
 */
export function metric(
  req: Request,
  name: 'otp_sent' | 'test_sent' | 'rate_limited' | 'ses_busy' | 'unsubscribe' | 'unsubscribe_rate_limited' | 'api_key_auth' | 'tx_email',
  dims: { limiter?: string; result?: string; via?: string } = {},
) {
  emf(req.log, 'api', name, dims);
}

/**
 * The unlock service's own counts (ADR 0006 §6, §9a; infra.md §1.6 b, c): service=unlock, wherever its routes run
 * (locally the api serves them, UNLOCK_IN_API).
 */
export const unlockMetric = (log: Logger, name: 'singpass_login' | 'singpass_open' | 'unlock_selftest', result: string) => emf(log, 'unlock', name, { result });

function emf(log: Logger, service: 'api' | 'unlock', name: string, dims: Record<string, string>) {
  const dimensions = ['service', ...Object.keys(dims)];
  log.info(
    {
      _aws: { Timestamp: Date.now(), CloudWatchMetrics: [{ Namespace: 'Postwoman', Dimensions: [dimensions], Metrics: [{ Name: name, Unit: 'Count' }] }] },
      service,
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
  if (typeof limiter === 'string') metric(req, err instanceof AppError && (err.code === 'ses_busy' || err.code === 'service_unavailable') ? 'ses_busy' : 'rate_limited', { limiter });
}

/**
 * S-033 (SA-47 I5): one line when a test or send is blocked by a foreign image, with the campaign and
 * the host (the officer's own body), never the URL.
 */
export function logImageBlocker(req: Request, campaignId: number, err: unknown) {
  const blockers = err instanceof AppError ? (err.extra?.blockers as { code: string; host?: string }[] | undefined) : undefined;
  const found = blockers?.find((b) => b.code === 'image_host_not_allowed');
  if (found) req.log.info({ campaignId, host: found.host ?? null }, 'image_host_not_allowed');
}
