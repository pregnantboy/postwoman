import type { AddressInfo } from 'node:net';
import { GetQueueAttributesCommand, SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2';
import { createDb, createWriterDb, runMigrations, type JobsQueue } from '@postwoman/core';
import { createFakeSes, sesEvents, startElasticMq, startPostgres, type StoredMessage, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { handleBatch, startEventsConsumer } from './events.js';

const jobs = { add: async () => undefined } as unknown as JobsQueue; // the halt check's stop job

// FE-54 end to end: fake SES → ElasticMQ provider-events → the consumer → Postgres (infra.md §6.2, E5, E11).
let pgc: TestPostgres;
let mq: Awaited<ReturnType<typeof startElasticMq>>;
let app: ReturnType<typeof createDb>;
let fake: ReturnType<typeof createFakeSes>;
let sqs: SQSClient;
let ses: SESv2Client;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;

beforeAll(async () => {
  [pgc, mq] = await Promise.all([startPostgres(), startElasticMq()]);
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  fake = createFakeSes({ eventsQueueUrl: mq.queueUrl('provider-events') });
  fake.server.listen(0);
  const credentials = { accessKeyId: 'local', secretAccessKey: 'local' };
  sqs = new SQSClient({ region: 'ap-southeast-1', endpoint: mq.endpoint, credentials });
  ses = new SESv2Client({ region: 'ap-southeast-1', endpoint: `http://127.0.0.1:${(fake.server.address() as AddressInfo).port}`, credentials });
});

afterAll(async () => {
  fake?.server.close();
  await app?.end();
  await Promise.all([pgc?.container.stop(), mq?.container.stop()]);
});

const until = async (check: () => Promise<boolean>, ms = 20_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (await check()) return;
  throw new Error('timed out');
};

it('applies events from the queue, deletes them, leaves an unreadable one, and stops mid long poll', async () => {
  const [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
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
  for (const [i, to] of ['ok@example.com', 'bounce@simulator.amazonses.com'].entries()) {
    await ses.send(
      new SendEmailCommand({
        FromEmailAddress: 'info@mail.postman.gov.sg',
        Destination: { ToAddresses: [to] },
        Content: { Simple: { Subject: { Data: 's' }, Body: { Text: { Data: 't' } } } },
        EmailTags: [{ Name: 'delivery_id', Value: ids[i]! }, { Name: 'run_id', Value: String(run) }],
        ConfigurationSetName: 'pw-local-tracking',
      }),
    );
  }
  await fake.flushEvents();
  await sqs.send(new SendMessageCommand({ QueueUrl: mq.queueUrl('provider-events'), MessageBody: '{not json' }));

  const logs: string[] = [];
  const logger = pino({ level: 'debug' }, { write: (line: string) => void logs.push(line) });
  const consumer = startEventsConsumer({ db: app.db, sqs, queueUrl: mq.queueUrl('provider-events'), logger, jobs }, 2);
  await until(async () => (await q(`SELECT array_agg(status ORDER BY id) s FROM deliveries`))[0].s.join() === 'delivered,bounced');
  expect((await q(`SELECT recipient_normalised FROM email_blacklist`)).map((r) => r.recipient_normalised)).toEqual(['bounce@simulator.amazonses.com']);

  // Both loops are now in a 20 s long poll; stop returns without waiting it out.
  const started = Date.now();
  await consumer.stop();
  expect(Date.now() - started).toBeLessThan(5_000);

  // Only the unreadable message is left (in flight until its visibility runs out, then to the DLQ after 10 receives).
  const { Attributes } = await sqs.send(
    new GetQueueAttributesCommand({ QueueUrl: mq.queueUrl('provider-events'), AttributeNames: ['ApproximateNumberOfMessages', 'ApproximateNumberOfMessagesNotVisible'] }),
  );
  expect(Number(Attributes!.ApproximateNumberOfMessages) + Number(Attributes!.ApproximateNumberOfMessagesNotVisible)).toBe(1);

  const text = logs.join('');
  expect(text).toContain('"ses_events":1'); // EMF counts per type
  expect(text).toContain('unreadable message left on the queue');
  expect(text).not.toMatch(/ok@example\.com|bounce@simulator/); // never a body or an address in the logs
});

// S-057 (SA-54 §5 (1)): an ingest batch that crosses the bounce rule halts the run and adds its stop job.
it('a batch of hard bounces over the rule halts the running run and adds stop-<run>', async () => {
  const [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('halt@moh.gov.sg') RETURNING id`);
  const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, status) VALUES ($1, 'Halt', 'sending') RETURNING id`, [owner]);
  const [{ id: imp }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, 'k2', 'f.csv', 'ready', '{recipient}') RETURNING id`, [campaign]);
  const [{ id: run }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, status, import_id, recipient_count) VALUES ($1, 'initial', 'running', $2, 100) RETURNING id`, [campaign, imp]);
  const ids = (
    await q(
      `INSERT INTO deliveries (campaign_id, first_run_id, active_run_id, chunk_no, import_row_no, recipient, status, queued_at)
       SELECT $1, $2, $2, 0, g, 'bounce+' || g || '@simulator.amazonses.com', 'accepted', (SELECT created_at FROM campaign_runs WHERE id = $2) FROM generate_series(2, 13) g RETURNING id`,
      [campaign, run],
    )
  ).map((r) => String(r.id));
  await q(`INSERT INTO campaign_stats_shards (campaign_id, shard, accepted) VALUES ($1, 0, 12)`, [campaign]);
  // 11 hard bounces of 12 accepted: H > 10 and 20H > S.
  const bodies = ids.slice(0, 11).map((id, i) => {
    const m = { messageId: crypto.randomUUID(), receivedAt: new Date().toISOString(), from: 'f', to: [`bounce+${i + 2}@simulator.amazonses.com`], cc: [], bcc: [], replyTo: [], subject: 's', headers: [], configurationSet: 'pw-local-tracking',
      tags: [{ Name: 'delivery_id', Value: id }, { Name: 'run_id', Value: String(run) }] } satisfies StoredMessage;
    return JSON.stringify(sesEvents(m)[0]);
  });
  const added: string[] = [];
  const recorder = { add: async (_n: string, _d: unknown, o: { jobId: string }) => void added.push(o.jobId) } as unknown as JobsQueue;
  const stub = { send: async () => ({}) } as unknown as SQSClient;
  await handleBatch({ db: app.db, sqs: stub, queueUrl: 'q', logger: pino({ level: 'silent' }), jobs: recorder }, bodies.map((Body, i) => ({ MessageId: String(i), ReceiptHandle: String(i), Body })));
  expect(added).toEqual([`stop-${run}`]);
  expect(await q(`SELECT status FROM campaign_runs WHERE id = $1`, [run])).toEqual([{ status: 'halted' }]);
  expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ status: 'halted' }]);
});

// S-082 (SA-61 §4.9): an event tagged transactional_id moves its transactional row; Send sets SENT (Q-A2).
it('applies transactional events to transactional_emails', async () => {
  const [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('tx@moh.gov.sg') RETURNING id`);
  const [{ id }] = await q(`INSERT INTO transactional_emails (user_id, recipient, params, status) VALUES ($1, 'ok@example.com', '{}', 'ACCEPTED') RETURNING id::text AS id`, [owner]);
  const m = { messageId: crypto.randomUUID(), receivedAt: new Date().toISOString(), from: 'f', to: ['ok@example.com'], cc: [], bcc: [], replyTo: [], subject: 's', headers: [], configurationSet: 'pw-local-tx-tracking',
    tags: [{ Name: 'kind', Value: 'transactional' }, { Name: 'transactional_id', Value: id }] } satisfies StoredMessage;
  const delivered = sesEvents(m).find((e) => (e as unknown as { eventType: string }).eventType === 'Delivery')!;
  const sent = { eventType: 'Send', mail: (delivered as unknown as { mail: unknown }).mail, send: {} };
  const stub = { send: async () => ({}) } as unknown as SQSClient;
  const bodies = [JSON.stringify(sent), JSON.stringify(delivered)];
  await handleBatch({ db: app.db, sqs: stub, queueUrl: 'q', logger: pino({ level: 'silent' }), jobs }, bodies.map((Body, i) => ({ MessageId: String(i), ReceiptHandle: String(i), Body })));
  expect(await q(`SELECT status, sent_at IS NOT NULL AS sent, delivered_at IS NOT NULL AS delivered FROM transactional_emails WHERE id = $1`, [id])).toEqual([{ status: 'DELIVERED', sent: true, delivered: true }]);
});
