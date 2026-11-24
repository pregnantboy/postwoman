import type { Request } from 'express';
import { AppError } from '@postwoman/core';

/**
 * One CloudWatch EMF log line per count (infra §7 alarms), through pino; no metrics library.
 * Namespace Postwoman, dimension service=api (+ limiter). Never an email or IP.
 */
export function metric(
  req: Request,
  name: 'otp_sent' | 'test_sent' | 'rate_limited' | 'ses_busy' | 'unsubscribe' | 'unsubscribe_rate_limited' | 'api_key_auth' | 'tx_email' | 'singpass_login' | 'singpass_open',
  dims: { limiter?: string; result?: string; via?: string } = {},
) {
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
