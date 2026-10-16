import type { AddressInfo } from 'node:net';
import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2';
import { afterAll, expect, it } from 'vitest';
import { createFakeSes, type StoredMessage } from './fake-ses.js';

const { server } = createFakeSes();
server.listen(0);
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
afterAll(() => server.close());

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
