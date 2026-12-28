import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createFakeSes, type FakeSesStats, type StoredMessage } from './fake-ses.js';

const { server } = createFakeSes();
server.listen(0);
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
afterAll(() => server.close());

it('never times out an idle connection, so a sender cannot reuse one as it closes', () => {
  expect(server.keepAliveTimeout).toBe(0);
});

it('accepts SES v2 SendEmail from the AWS SDK with an endpoint override, then lists it', async () => {
  const ses = new SESv2Client({
    region: 'ap-southeast-1',
    endpoint: base,
    credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
  });
  const { MessageId } = await ses.send(
    new SendEmailCommand({
      FromEmailAddress: 'Postwoman <donotreply@mail.postman.gov.sg>',
      Destination: { ToAddresses: ['citizen@example.com'] },
      Content: {
        Simple: {
          Subject: { Data: 'Hello <there>' },
          Body: { Html: { Data: '<p>Hi</p>' } },
          Headers: [{ Name: 'List-Unsubscribe-Post', Value: 'List-Unsubscribe=One-Click' }],
        },
      },
      EmailTags: [{ Name: 'delivery_id', Value: '123' }],
    }),
  );
  expect(MessageId).toMatch(/^[0-9a-f-]{36}$/);

  const listed = (await (await fetch(`${base}/messages`)).json()) as StoredMessage[];
  expect(listed[0]).toMatchObject({
    messageId: MessageId,
    to: ['citizen@example.com'],
    subject: 'Hello <there>',
    tags: [{ Name: 'delivery_id', Value: '123' }],
    headers: [{ Name: 'List-Unsubscribe-Post', Value: 'List-Unsubscribe=One-Click' }],
  });
  expect(await (await fetch(`${base}/messages/${MessageId}/html`)).text()).toBe('<p>Hi</p>');
  const index = await (await fetch(`${base}/`)).text();
  expect(index).toContain('Hello &lt;there&gt;');
});

it.each(['{"Content":{"Raw":{}}}', '{not json'])('rejects %s with the SES error shape and keeps serving', async (body) => {
  const res = await fetch(`${base}/v2/email/outbound-emails`, { method: 'POST', body });
  expect(res.status).toBe(400);
  expect(res.headers.get('x-amzn-errortype')).toBe('BadRequestException');
  expect((await fetch(`${base}/messages`)).ok).toBe(true);
});

type Ev = {
  eventType: string;
  mail: { messageId: string; tags: Record<string, string[]> };
  bounce?: { bounceType: string; bounceSubType: string };
  complaint?: object;
};

describe('events, throttle and stats (FE-53)', () => {
  const published: { target: string; body: { QueueUrl: string; Entries: { Id: string; MessageBody: string }[] } }[] = [];
  const sqs = createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += String(chunk);
    const body = JSON.parse(raw) as (typeof published)[number]['body'];
    published.push({ target: String(req.headers['x-amz-target']), body });
    res.writeHead(200).end(JSON.stringify({ Successful: body.Entries.map((e) => ({ Id: e.Id })) }));
  });
  sqs.listen(0);
  const queueUrl = `http://127.0.0.1:${(sqs.address() as AddressInfo).port}/000000000000/provider-events`;
  const fake = createFakeSes({ eventsQueueUrl: queueUrl });
  fake.server.listen(0);
  const sesBase = `http://127.0.0.1:${(fake.server.address() as AddressInfo).port}`;
  const ses = new SESv2Client({ region: 'ap-southeast-1', endpoint: sesBase, credentials: { accessKeyId: 'l', secretAccessKey: 'l' }, maxAttempts: 1 });
  const send = (to: string, deliveryId: string, configurationSet: string | null = 'pw-local-no-tracking') =>
    ses.send(
      new SendEmailCommand({
        FromEmailAddress: '"Agency via Postman" <info@mail.postman.gov.sg>',
        Destination: { ToAddresses: [to] },
        Content: { Simple: { Subject: { Data: 's' }, Body: { Html: { Data: 'h' } } } },
        EmailTags: [{ Name: 'delivery_id', Value: deliveryId }, { Name: 'run_id', Value: '7' }],
        ConfigurationSetName: configurationSet ?? undefined,
      }),
    );
  const events = () => published.flatMap((p) => p.body.Entries.map((e) => JSON.parse(e.MessageBody) as Ev));

  beforeEach(async () => {
    await fetch(`${sesBase}/messages`, { method: 'DELETE' });
    published.length = 0;
  });
  afterAll(() => {
    fake.server.close();
    sqs.close();
  });

  it('publishes SES event-publishing JSON per recipient, simulator addresses included', async () => {
    const ok = await send('citizen@example.com', '1');
    const bounced = await send('bounce+42@simulator.amazonses.com', '2');
    await send('complaint@simulator.amazonses.com', '3');
    await send('SuppressionList+x@simulator.amazonses.com', '4');
    await send('reject@simulator.amazonses.com', '5');
    await send('transientbounce+1@simulator.amazonses.com', '6');
    await send('complaintnotype@simulator.amazonses.com', '8');
    await fake.flushEvents();

    expect(published.every((p) => p.target === 'AmazonSQS.SendMessageBatch' && p.body.QueueUrl === queueUrl)).toBe(true);
    const all = events();
    expect(all.map((e) => `${e.mail.tags.delivery_id?.[0]}:${e.eventType}`).sort()).toEqual(
      ['1:Delivery', '2:Bounce', '3:Complaint', '3:Delivery', '4:Bounce', '5:Reject', '6:Bounce', '8:Complaint', '8:Delivery'],
    );
    const delivery = all.find((e) => e.mail.messageId === ok.MessageId)!;
    expect(delivery).toMatchObject({
      eventType: 'Delivery',
      mail: {
        destination: ['citizen@example.com'],
        tags: { delivery_id: ['1'], run_id: ['7'], 'ses:configuration-set': ['pw-local-no-tracking'], 'ses:from-domain': ['mail.postman.gov.sg'] },
      },
      delivery: { recipients: ['citizen@example.com'] },
    });
    expect(all.find((e) => e.mail.messageId === bounced.MessageId)).toMatchObject({
      bounce: { bounceType: 'Permanent', bounceSubType: 'General', bouncedRecipients: [{ emailAddress: 'bounce+42@simulator.amazonses.com' }] },
    });
    expect(all.find((e) => e.eventType === 'Complaint')).toMatchObject({
      complaint: { complainedRecipients: [{ emailAddress: 'complaint@simulator.amazonses.com' }], complaintFeedbackType: 'abuse' },
    });
    expect(all.find((e) => e.mail.tags.delivery_id?.[0] === '4')?.bounce?.bounceSubType).toBe('Suppressed');
    expect(all.find((e) => e.mail.tags.delivery_id?.[0] === '6')?.bounce?.bounceType).toBe('Transient');
    const noType = all.find((e) => e.mail.tags.delivery_id?.[0] === '8' && e.eventType === 'Complaint')!;
    expect(noType.complaint).toBeDefined();
    expect(noType.complaint).not.toHaveProperty('complaintFeedbackType');
  });

  it('publishes nothing without a configuration set, like real SES', async () => {
    await send('citizen@example.com', '1', null);
    await fake.flushEvents();
    expect(events()).toEqual([]);
  });

  it('throttle hook makes the SDK throw TooManyRequestsException, then turns off', async () => {
    expect((await fetch(`${sesBase}/hooks/throttle`, { method: 'PUT', body: '{"maxPerSecond":0}' })).ok).toBe(true);
    await expect(send('citizen@example.com', '1')).rejects.toMatchObject({ name: 'TooManyRequestsException', $metadata: { httpStatusCode: 429 } });
    expect((await fetch(`${sesBase}/hooks/throttle`, { method: 'PUT', body: '{"maxPerSecond":-1}' })).status).toBe(400);
    await fetch(`${sesBase}/hooks/throttle`, { method: 'PUT', body: '{}' });
    await send('citizen@example.com', '1');
    expect(await (await fetch(`${sesBase}/stats`)).json()).toMatchObject({ accepted: 1, throttled: 1 });
  });

  it('daily-quota variant fails every send with LimitExceededException "Daily message quota exceeded."', async () => {
    await fetch(`${sesBase}/hooks/throttle`, { method: 'PUT', body: '{"dailyQuotaExceeded":true}' });
    await expect(send('citizen@example.com', '1')).rejects.toMatchObject({ name: 'LimitExceededException', message: 'Daily message quota exceeded.' });
    expect((await fetch(`${sesBase}/hooks/throttle`, { method: 'PUT', body: '{"dailyQuotaExceeded":"yes"}' })).status).toBe(400);
    await fetch(`${sesBase}/hooks/throttle`, { method: 'PUT', body: '{}' });
    await send('citizen@example.com', '1');
  });

  it('latency hook: the call is recorded at once and answered later (a slow SES for the Stop measurement, SA-54 §3.4)', async () => {
    expect((await fetch(`${sesBase}/hooks/throttle`, { method: 'PUT', body: '{"latencyMs":-5}' })).status).toBe(400);
    await fetch(`${sesBase}/hooks/throttle`, { method: 'PUT', body: '{"latencyMs":300}' });
    const t0 = Date.now();
    await send('slow@example.com', '1');
    await fetch(`${sesBase}/hooks/throttle`, { method: 'PUT', body: '{}' });
    expect(Date.now() - t0).toBeGreaterThanOrEqual(300);
    const [m] = (await (await fetch(`${sesBase}/messages`)).json()) as StoredMessage[];
    expect(Date.parse(m!.receivedAt) - t0).toBeLessThan(300);
  });

  it('caps a rate per second', async () => {
    await fetch(`${sesBase}/hooks/throttle`, { method: 'PUT', body: '{"maxPerSecond":3}' });
    const results = await Promise.allSettled(Array.from({ length: 6 }, (_, i) => send('a@example.com', String(i))));
    await fetch(`${sesBase}/hooks/throttle`, { method: 'PUT', body: '{}' });
    // All six land in one or two one-second windows: 3 to 6 accepted.
    const accepted = results.filter((r) => r.status === 'fulfilled').length;
    expect(accepted).toBeGreaterThanOrEqual(3);
    expect(accepted + ((await (await fetch(`${sesBase}/stats`)).json()) as FakeSesStats).throttled).toBe(6);
  });

  it('counts past the stored cap and reports duplicate delivery ids', async () => {
    for (let i = 0; i < 1005; i++) await send('a@example.com', String(i), null);
    await send('a@example.com', '7', null);
    const stats = await (await fetch(`${sesBase}/stats`)).json();
    expect(stats).toMatchObject({ accepted: 1006, duplicateDeliveryIds: ['7'] });
    expect(((await (await fetch(`${sesBase}/messages`)).json()) as unknown[]).length).toBe(1000);
  });
});
