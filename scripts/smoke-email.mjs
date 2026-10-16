// Sends one email through the local fake SES with the AWS SDK SES v2 client, using the same
// endpoint override the apps use (AWS_ENDPOINT_URL_SESV2), then checks it appears in the sink.
// Usage: docker compose up -d && pnpm smoke:email
import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2';

process.env.AWS_ENDPOINT_URL_SESV2 ??= 'http://localhost:8005';
const endpoint = process.env.AWS_ENDPOINT_URL_SESV2;

const ses = new SESv2Client({
  region: 'ap-southeast-1',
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
