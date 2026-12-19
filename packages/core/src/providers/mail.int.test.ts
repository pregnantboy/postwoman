import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { SESv2Client } from '@aws-sdk/client-sesv2';
import { startRedis } from '@postwoman/testkit';
import { createFakeSes } from '../demo/index.js';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppError } from '../errors.js';
import { classifySendError } from '../delivery/index.js';
import { acquireSesToken, createSesMailer, SES_OTHER_KEY, SES_TX_KEY } from './mail.js';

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

// S-082 (SA-61 §4.7, IE-54): SES counts recipients, so a transactional send takes 1 + cc + bcc tokens from
// rl:ses:other and from its own rl:ses:tx inside it, all or nothing, so OTP keeps the rest (L26).
describe('transactional tokens and sends', () => {
  const tokens = async (key: string) => Number(await a.hget(key, 'tokens'));

  it('takes n tokens from both buckets at once', async () => {
    await acquireSesToken(a, 90, { n: 50, txRatePerS: 60 });
    expect(await tokens(SES_OTHER_KEY)).toBeGreaterThanOrEqual(40);
    expect(await tokens(SES_OTHER_KEY)).toBeLessThan(42);
    expect(await tokens(SES_TX_KEY)).toBeGreaterThanOrEqual(10);
    expect(await tokens(SES_TX_KEY)).toBeLessThan(12);
  });

  it('all or nothing: a send the tx bucket can not cover yet takes nothing, and OTP still gets its token', async () => {
    await acquireSesToken(a, 90, { n: 50, txRatePerS: 60 });
    const busy = await acquireSesToken(a, 90, { n: 50, txRatePerS: 60 }).catch((e: unknown) => e);
    // 40 more tx tokens take about 0.7 s at 60/s, within the 2 s wait; so it waits, then succeeds.
    expect(busy).toBeUndefined();
    await a.flushall();
    await acquireSesToken(a, 90, { n: 60, txRatePerS: 60 }); // the whole tx bucket
    const otp = Date.now();
    await acquireSesToken(a, 90); // OTP: rl:ses:other still has 30
    expect(Date.now() - otp).toBeLessThan(200);
  });

  it('a send held over 2 s is 503 ses_busy with limiter ses_tx, having taken nothing', async () => {
    await acquireSesToken(a, 90, { n: 50, txRatePerS: 50 });
    await a.hset(SES_TX_KEY, 'tokens', '-200'); // far behind: 5 s to refill
    const before = await tokens(SES_OTHER_KEY);
    const err = await acquireSesToken(a, 90, { n: 10, txRatePerS: 50 }).catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 503, code: 'ses_busy', limiter: 'ses_tx' });
    expect(await tokens(SES_OTHER_KEY)).toBeGreaterThanOrEqual(before);
  });

  it('sends cc and bcc, with the tx configuration set by tracking choice', async () => {
    const { server, messages } = createFakeSes();
    server.listen(0);
    const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const ses = new SESv2Client({ region: 'ap-southeast-1', endpoint, credentials: { accessKeyId: 'l', secretAccessKey: 'l' }, maxAttempts: 1 });
      const config = {
        MAIL_FROM: 'info@mail.postman.gov.sg', SES_OTHER_RATE_PER_S: 90, SES_ENDPOINT: undefined, SES_CONFIGURATION_SET_NO_TRACKING: 'nt',
        SES_TX_RATE_PER_S: 60, SES_CONFIGURATION_SET_TX_TRACKING: 'tx-t', SES_CONFIGURATION_SET_TX_NO_TRACKING: 'tx-nt',
      };
      const mailer = createSesMailer(config, a, ses);
      const mail = { to: 'r@x.com', cc: ['c@x.com'], bcc: ['b@x.com'], subject: 's', html: 'h', displayName: 'Agency' };
      await mailer.send({ ...mail, transactional: { disableTracking: false } });
      await mailer.send({ ...mail, transactional: { disableTracking: true } });
      // The fake keeps newest first.
      expect(messages[1]).toMatchObject({ from: '"Agency" <info@mail.postman.gov.sg>', to: ['r@x.com'], cc: ['c@x.com'], bcc: ['b@x.com'], configurationSet: 'tx-t' });
      expect(messages[0]!.configurationSet).toBe('tx-nt');
      expect(await tokens(SES_TX_KEY)).toBeLessThan(57); // 60 less 2 × 3, plus a little refill
    } finally {
      server.close();
    }
  });

  it('L26c: the default client gives up on a hung SendEmail after 10 s, classified ambiguous', { timeout: 20_000 }, async () => {
    const hung = createServer(() => {}).listen(0);
    try {
      process.env.AWS_REGION ??= 'ap-southeast-1';
      process.env.AWS_ACCESS_KEY_ID ??= 'l';
      process.env.AWS_SECRET_ACCESS_KEY ??= 'l';
      const endpoint = `http://127.0.0.1:${(hung.address() as AddressInfo).port}`;
      const mailer = createSesMailer({ MAIL_FROM: 'info@mail.postman.gov.sg', SES_OTHER_RATE_PER_S: 90, SES_ENDPOINT: endpoint, SES_CONFIGURATION_SET_NO_TRACKING: 'nt' }, a);
      const started = Date.now();
      const err = await mailer.send({ to: 'r@x.com', subject: 's', html: 'h' }).catch((e: unknown) => e);
      expect(Date.now() - started).toBeGreaterThanOrEqual(9_500);
      expect(Date.now() - started).toBeLessThan(15_000);
      expect(classifySendError(err)).toBe('ambiguous');
    } finally {
      hung.closeAllConnections();
      hung.close();
    }
  });
});
