// Sends one email through the local fake SES with the AWS SDK SES v2 client, using the same
// endpoint the apps use (config SES_ENDPOINT, passed to the client), then checks it appears in the sink.
// Usage: docker compose up -d && pnpm smoke:email
import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2';

const endpoint = process.env.SES_ENDPOINT ?? `http://localhost:${process.env.SES_HOST_PORT ?? '47104'}`;

const ses = new SESv2Client({
  region: 'ap-southeast-1',
  endpoint,
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' }, // fake SES ignores them
});
const subject = `Postwoman smoke test ${new Date().toISOString()}`;
const { MessageId } = await ses.send(
  new SendEmailCommand({
    FromEmailAddress: 'donotreply@mail.postman.gov.sg',
    Destination: { ToAddresses: ['officer@open.gov.sg'] },
    Content: { Simple: { Subject: { Data: subject }, Body: { Html: { Data: '<p>It works.</p>' } } } },
  }),
);

const messages = await (await fetch(`${endpoint}/messages`)).json();
if (!messages.some((m) => m.messageId === MessageId && m.subject === subject)) {
  console.error(`FAIL: ${MessageId} not found in ${endpoint}/messages`);
  process.exit(1);
}
console.log(`OK: "${subject}" (MessageId ${MessageId}) is in the mail sink: ${endpoint}/`);
