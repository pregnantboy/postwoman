import type { AddressInfo } from 'node:net';
import { SESv2Client } from '@aws-sdk/client-sesv2';
import { createFakeSes, startRedis } from '@postwoman/testkit';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppError } from '../errors.js';
import { acquireSesToken, createSesMailer, SES_OTHER_KEY } from './mail.js';

// rl:ses:other (arch §6.2, SA-23 P-10/D9) against real Redis 7.2, from two clients as two api tasks.
let container: Awaited<ReturnType<typeof startRedis>>['container'];
let a: Redis;
let b: Redis;

beforeAll(async () => {
  const redis = await startRedis();
  container = redis.container;
  a = new Redis(redis.url);
  b = new Redis(redis.url);
});
afterAll(async () => {
  a?.disconnect();
  b?.disconnect();
  await container?.stop();
});
beforeEach(() => a.flushall());

describe('rl:ses:other token bucket', () => {
  it('two clients share one rate: 20 tokens at 10/s take about a second (10 at once, then 10 more)', async () => {
    const started = Date.now();
    await Promise.all(Array.from({ length: 20 }, (_, i) => acquireSesToken(i % 2 ? a : b, 10)));
    const elapsed = Date.now() - started;
    expect(elapsed).toBeGreaterThanOrEqual(900);
    expect(elapsed).toBeLessThan(2000);
  });

  it('a caller still waiting after 2 s gets 503 ses_busy with Retry-After 1; the key always has a TTL', async () => {
    await acquireSesToken(a, 1); // the one token
    const results = await Promise.allSettled([acquireSesToken(a, 1), acquireSesToken(b, 1), acquireSesToken(a, 1), acquireSesToken(b, 1)]);
    const busy = results.filter((r) => r.status === 'rejected').map((r) => (r as PromiseRejectedResult).reason as AppError);
    expect(busy.length).toBeGreaterThan(0);
    for (const err of busy) {
      expect(err).toMatchObject({ status: 503, code: 'ses_busy', extra: { retryAfterSeconds: 1 }, limiter: 'ses_other' });
    }
    const ttl = await a.pttl(SES_OTHER_KEY);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(10_000);
  });
});

describe('createSesMailer', () => {
  it('takes a token, then sends the built message through the SDK (fake SES)', async () => {
    const { server, messages } = createFakeSes();
    server.listen(0);
    const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const ses = new SESv2Client({ region: 'ap-southeast-1', endpoint, credentials: { accessKeyId: 'l', secretAccessKey: 'l' }, maxAttempts: 1 });
      const mailer = createSesMailer({ MAIL_FROM: 'Postwoman <donotreply@postwoman.localhost>', SES_OTHER_RATE_PER_S: 90, SES_ENDPOINT: undefined, SES_CONFIGURATION_SET_NO_TRACKING: 'pw-local-no-tracking' }, a, ses);
      await mailer.send({ to: 'tan@example.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi', fromName: 'Agence de santé', replyTo: 'o@moh.gov.sg' });
      expect(messages[0]).toMatchObject({
        from: '=?UTF-8?B?QWdlbmNlIGRlIHNhbnTDqSB2aWEgUG9zdG1hbg==?= <donotreply@postwoman.localhost>',
        to: ['tan@example.com'],
        replyTo: ['o@moh.gov.sg'],
        html: '<p>Hi</p>',
        text: 'Hi',
        configurationSet: 'pw-local-no-tracking', // so its bounces reach the ingest (D-101 (3))
      });
      expect(await a.hget(SES_OTHER_KEY, 'tokens')).not.toBeNull();
    } finally {
      server.close();
    }
  });
});
