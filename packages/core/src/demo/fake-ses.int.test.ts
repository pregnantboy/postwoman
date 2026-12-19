import type { AddressInfo } from 'node:net';
import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2';
import { afterAll, expect, it } from 'vitest';
import { startElasticMq } from '@postwoman/testkit';
import { createFakeSes } from './fake-ses.js';

const mq = await startElasticMq();
const queueUrl = mq.queueUrl('provider-events');
const fake = createFakeSes({ eventsQueueUrl: queueUrl });
fake.server.listen(0);
afterAll(async () => {
  fake.server.close();
  await mq.container.stop();
});

it('puts SES events on ElasticMQ provider-events, body = the raw event (SNS raw delivery)', async () => {
  const ses = new SESv2Client({
    region: 'ap-southeast-1',
    endpoint: `http://127.0.0.1:${(fake.server.address() as AddressInfo).port}`,
    credentials: { accessKeyId: 'l', secretAccessKey: 'l' },
  });
  const { MessageId } = await ses.send(
    new SendEmailCommand({
      FromEmailAddress: 'info@mail.postman.gov.sg',
      Destination: { ToAddresses: ['complaint@simulator.amazonses.com'] },
      Content: { Simple: { Subject: { Data: 's' }, Body: { Text: { Data: 't' } } } },
      EmailTags: [{ Name: 'delivery_id', Value: '9' }],
      ConfigurationSetName: 'pw-local-tracking',
    }),
  );
  await fake.flushEvents();

  const res = await fetch(mq.endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/x-amz-json-1.0', 'x-amz-target': 'AmazonSQS.ReceiveMessage' },
    body: JSON.stringify({ QueueUrl: queueUrl, MaxNumberOfMessages: 10, WaitTimeSeconds: 1 }),
  });
  const { Messages } = (await res.json()) as { Messages: { Body: string }[] };
  const received = Messages.map((m) => JSON.parse(m.Body) as { eventType: string; mail: { messageId: string; tags: Record<string, string[]> } });
  expect(received.map((e) => e.eventType).sort()).toEqual(['Complaint', 'Delivery']);
  expect(received.every((e) => e.mail.messageId === MessageId && e.mail.tags.delivery_id?.[0] === '9')).toBe(true);
  expect(fake.stats.eventsPublished).toBe(2);
});
