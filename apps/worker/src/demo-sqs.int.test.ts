import { DeleteMessageBatchCommand, ReceiveMessageCommand, SendMessageCommand } from '@aws-sdk/client-sqs';
import { SendEmailCommand } from '@aws-sdk/client-sesv2';
import { buildEmail, createDb, createRedis, createWriterDb, delivery, runMigrations, type JobsQueue } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createDemoSqs } from './demo-sqs.js';
import { startEventsConsumer } from './events.js';

// S-162 (SA-72 §3.4): the demo transport's SES events reach the unchanged events consumer through Redis lists.
let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let redisUrl: string;
let redis: ReturnType<typeof createRedis>;
let app: ReturnType<typeof createDb>;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const jobs = { add: async () => undefined } as unknown as JobsQueue;
const until = async (check: () => Promise<boolean>, ms = 20_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (await check()) return;
  throw new Error('timed out');
};

beforeAll(async () => {
  const r = await startRedis();
  pgc = await startPostgres();
  stopRedis = () => r.container.stop();
  redisUrl = r.url;
  redis = createRedis(r.url);
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
});
afterAll(async () => {
  redis?.disconnect();
  await app?.end();
  await Promise.all([pgc?.container.stop(), stopRedis?.()]);
});

it('demo transport → demo:q:ses-events → the events consumer → Postgres, and stop ends a blocked receive', async () => {
  const [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@example.gov.sg') RETURNING id`);
  const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, status) VALUES ($1, 'Flu', 'sending') RETURNING id`, [owner]);
  const [{ id: imp }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, 'k', 'f.csv', 'ready', '{recipient}') RETURNING id`, [campaign]);
  const [{ id: run }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, status, import_id, recipient_count) VALUES ($1, 'initial', 'running', $2, 2) RETURNING id`, [campaign, imp]);
  const ids = (
    await q(
      `INSERT INTO deliveries (campaign_id, first_run_id, active_run_id, chunk_no, import_row_no, recipient, status, queued_at)
       SELECT $1, $2, $2, 0, g, 'r' || g, 'sending', (SELECT created_at FROM campaign_runs WHERE id = $2) FROM generate_series(2, 3) g RETURNING id`,
      [campaign, run],
    )
  ).map((r) => String(r.id));
  const ses = delivery.createCampaignSes({ DEMO_MODE: true, SES_ENDPOINT: 'https://ses.demo.invalid', SEND_JOB_CONCURRENCY: 1, SEND_INFLIGHT_PER_JOB: 1 }, redis);
  for (const [i, to] of ['tan@example.gov.sg', 'bounce@simulator.amazonses.com'].entries()) {
    const mail = buildEmail('donotreply@postwoman-demo.invalid', { to, subject: 's', html: '<p>t</p>', tags: { delivery_id: ids[i]!, run_id: String(run), kind: 'campaign' } });
    await ses.send(new SendEmailCommand({ ...mail, ConfigurationSetName: 'pw-demo-tracking' }));
  }

  const sqs = createDemoSqs(redisUrl);
  const consumer = startEventsConsumer({ db: app.db, sqs, queueUrl: 'https://demo.invalid/ses-events', logger: pino({ level: 'silent' }), jobs }, 1);
  await until(async () => (await q(`SELECT array_agg(status ORDER BY id) s FROM deliveries`))[0].s.join() === 'delivered,bounced');
  expect((await q(`SELECT recipient_normalised FROM email_blacklist`)).map((r) => r.recipient_normalised)).toEqual(['bounce@simulator.amazonses.com']);
  expect(await redis.llen('demo:q:ses-events')).toBe(0);
  // The loop is now in a 20 s BRPOP; stop aborts it, which drops its connection.
  const started = Date.now();
  await consumer.stop();
  expect(Date.now() - started).toBeLessThan(5_000);
  sqs.close();
});

it('send, receive up to 10 and delete: what the fake scanner and the scan consumer call', async () => {
  const sqs = createDemoSqs(redisUrl);
  const QueueUrl = 'https://demo.invalid/scan-results';
  for (let i = 0; i < 12; i++) await sqs.send(new SendMessageCommand({ QueueUrl, MessageBody: `m${i}` }));
  expect(await redis.ttl('demo:q:scan-results')).toBeGreaterThan(0);
  const first = await sqs.send(new ReceiveMessageCommand({ QueueUrl, MaxNumberOfMessages: 10, WaitTimeSeconds: 1 }));
  expect(first.Messages?.map((m) => m.Body)).toEqual(Array.from({ length: 10 }, (_, i) => `m${i}`)); // first in, first out
  expect(first.Messages?.every((m) => m.MessageId && m.ReceiptHandle)).toBe(true);
  expect(await sqs.send(new DeleteMessageBatchCommand({ QueueUrl, Entries: [{ Id: '0', ReceiptHandle: 'demo' }] }))).toEqual({});
  expect((await sqs.send(new ReceiveMessageCommand({ QueueUrl, MaxNumberOfMessages: 10, WaitTimeSeconds: 1 }))).Messages?.map((m) => m.Body)).toEqual(['m10', 'm11']);
  expect((await sqs.send(new ReceiveMessageCommand({ QueueUrl, MaxNumberOfMessages: 10, WaitTimeSeconds: 1 }))).Messages).toEqual([]);
  sqs.close();
});
