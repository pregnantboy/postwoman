import { SendEmailCommand } from '@aws-sdk/client-sesv2';
import { startRedis } from '@postwoman/testkit';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createCampaignSes } from '../delivery/index.js';
import { buildEmail, createRealSes, createSesMailer } from '../providers/index.js';
import { createRedis } from '../redis.js';
import { DEMO_MAIL_KEY, DEMO_SES_EVENTS_KEY, demoOtpKey, type DemoMail, type SesSender } from './index.js';

// S-161 (SA-72 §3.2): under DEMO_MODE both SES factories hand out the demo transport, which keeps mail in Redis.
let stop: () => Promise<unknown>;
let redis: ReturnType<typeof createRedis>;
beforeAll(async () => {
  const r = await startRedis();
  stop = () => r.container.stop();
  redis = createRedis(r.url);
});
afterAll(async () => {
  redis?.disconnect();
  await stop?.();
});
beforeEach(async () => void (await redis.flushdb()));

const FROM = 'donotreply@postwoman-demo.invalid';
const campaign = { DEMO_MODE: true, SES_ENDPOINT: 'https://ses.demo.invalid', SEND_JOB_CONCURRENCY: 1, SEND_INFLIGHT_PER_JOB: 1 };
const other = { DEMO_MODE: true, MAIL_FROM: FROM, SES_OTHER_RATE_PER_S: 90, SES_ENDPOINT: 'https://ses.demo.invalid', SES_CONFIGURATION_SET_NO_TRACKING: 'pw-demo-no-tracking' };
const chunkMail = (to: string, runId: string, deliveryId: string) =>
  new SendEmailCommand({
    ...buildEmail(FROM, { to, subject: 'Flu jab', html: '<p>Dear Tan</p>', fromName: 'MOH', tags: { delivery_id: deliveryId, run_id: runId, kind: 'campaign' } }),
    ConfigurationSetName: 'pw-demo-tracking',
  });
const outbox = async () => (await redis.lrange(DEMO_MAIL_KEY, 0, -1)).map((m) => JSON.parse(m) as DemoMail);
const events = async () => (await redis.lrange(DEMO_SES_EVENTS_KEY, 0, -1)).map((e) => JSON.parse(e) as { eventType: string; mail: { tags: Record<string, string[]> } }).reverse();

describe('demo transport (S-161)', () => {
  it('campaign mail: the outbox gets it, and its SES events queue up for the consumer, first in first out', async () => {
    const ses = createCampaignSes(campaign, redis);
    const out = await ses.send(chunkMail('tan@example.gov.sg', '7', '101'));
    await ses.send(chunkMail('bounce@simulator.amazonses.com', '7', '102'));
    expect(out.MessageId).toMatch(/^[0-9a-f-]{36}$/);
    const [second, first] = await outbox();
    expect(first).toMatchObject({ messageId: out.MessageId, to: ['tan@example.gov.sg'], subject: 'Flu jab', html: '<p>Dear Tan</p>' });
    expect(first!.from).toContain(FROM);
    expect(second!.to).toEqual(['bounce@simulator.amazonses.com']);
    expect((await events()).map((e) => [e.eventType, e.mail.tags.delivery_id?.[0]])).toEqual([
      ['Delivery', '101'],
      ['Bounce', '102'],
    ]);
    expect(await redis.ttl(DEMO_MAIL_KEY)).toBeGreaterThan(6 * 24 * 3600);
    expect(await redis.ttl(DEMO_SES_EVENTS_KEY)).toBeGreaterThan(6 * 24 * 3600);
  });

  it('a sign-in code is kept by address for 10 minutes; the mailer still takes its rl:ses:other token', async () => {
    const mailer = createSesMailer(other, redis);
    await mailer.send({ to: 'Tester@Example.gov.sg', subject: 'One-Time Password (OTP) for Postman - ABCD2345', html: '<p>code</p>', displayName: 'Postman', tags: { kind: 'otp' } });
    expect(await redis.get(demoOtpKey('tester@example.gov.sg'))).toBe('ABCD2345');
    expect(await redis.ttl(demoOtpKey('tester@example.gov.sg'))).toBeLessThanOrEqual(600);
    expect(await redis.exists('rl:ses:other')).toBe(1);
    // Configuration set on all non-campaign mail too, so its events queue (D-101 (3)).
    expect((await events()).map((e) => e.eventType)).toEqual(['Delivery']);
    // Not every mail is a code: a test send's subject is never mistaken for one.
    await mailer.send({ to: 'tester@example.gov.sg', subject: 'Test: Your results - ABCD2345', html: '<p>x</p>', tags: { kind: 'test' } });
    expect(await redis.get(demoOtpKey('tester@example.gov.sg'))).toBe('ABCD2345');
    expect(await outbox()).toHaveLength(2);
  });

  it('keeps HTML for the first 50 of each run only; non-campaign mail always keeps it', async () => {
    const ses = createCampaignSes(campaign, redis);
    for (let i = 0; i < 52; i++) await ses.send(chunkMail(`t${i}@example.gov.sg`, '9', String(i)));
    await ses.send(chunkMail('other@example.gov.sg', '10', '1'));
    const mails = await outbox();
    expect(mails.filter((m) => m.tags.some((t) => t.Name === 'run_id' && t.Value === '9') && m.html)).toHaveLength(50);
    expect(mails[0]!.html).toBe('<p>Dear Tan</p>'); // run 10's first
  });

  it('the outbox keeps the newest 2,000', async () => {
    const mailer = createSesMailer({ ...other, SES_OTHER_RATE_PER_S: 100_000 }, redis);
    for (let i = 0; i < 2003; i += 100) await Promise.all(Array.from({ length: Math.min(100, 2003 - i) }, (_, j) => mailer.send({ to: `n${i + j}@example.gov.sg`, subject: 's', html: 'h' })));
    expect(await redis.llen(DEMO_MAIL_KEY)).toBe(2000);
  });

  it('no real client under DEMO_MODE; an injected client is used as given', async () => {
    expect(() => createRealSes({ DEMO_MODE: true, SES_ENDPOINT: undefined }, {})).toThrow(/DEMO_MODE/);
    expect(() => createCampaignSes(campaign)).toThrow(/needs Redis/);
    const sent: unknown[] = [];
    const injected: SesSender = { send: async (c) => (sent.push(c.input.Destination), { MessageId: 'x' }) };
    await createSesMailer(other, redis, injected).send({ to: 'a@example.gov.sg', subject: 's', html: 'h' });
    expect(sent).toEqual([{ ToAddresses: ['a@example.gov.sg'] }]);
    expect(await redis.exists(DEMO_MAIL_KEY)).toBe(0);
    // Off, the factories still build real clients (nothing sent here).
    expect(createCampaignSes({ ...campaign, DEMO_MODE: false, SES_ENDPOINT: 'http://127.0.0.1:1' })).toHaveProperty('config');
  });
});
