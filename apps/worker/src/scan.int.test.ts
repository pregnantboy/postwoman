import { GetQueueAttributesCommand, SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import { createDb, createWriterDb, runMigrations, uploads, type FileStore } from '@postwoman/core';
import { startElasticMq, startPostgres, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startScanConsumer } from './scan.js';

// Upload scans end to end with SCANNER=fake (infra.md §1.5 item 4): the fake tags an arrived object and puts a
// GuardDuty-shaped result on ElasticMQ scan-results; the consumer applies it; a redelivery changes nothing.
let pgc: TestPostgres;
let mq: Awaited<ReturnType<typeof startElasticMq>>;
let app: ReturnType<typeof createDb>;
let sqs: SQSClient;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const objects = new Map<string, { body: Buffer; tag: string | null }>();
const store: FileStore = {
  exists: async (k) => objects.has(k),
  head: async (k, n) => objects.get(k)?.body.subarray(0, n) ?? null,
  scanTag: async (k) => objects.get(k)?.tag ?? null,
  setScanTag: async (k, v) => void (objects.get(k)!.tag = v),
  deleteAll: async (k) => void objects.delete(k),
};

beforeAll(async () => {
  [pgc, mq] = await Promise.all([startPostgres(), startElasticMq()]);
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  sqs = new SQSClient({ region: 'ap-southeast-1', endpoint: mq.endpoint, credentials: { accessKeyId: 'local', secretAccessKey: 'local' } });
});

afterAll(async () => {
  await app?.end();
  await Promise.all([pgc?.container.stop(), mq?.container.stop()]);
});

const until = async (check: () => Promise<boolean>, ms = 20_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (await check()) return;
  throw new Error('timed out');
};

it('the fake scanner and the consumer take an upload from pending to ready, or infected; a redelivery changes nothing', async () => {
  const [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
  const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name) VALUES ($1, 'Flu') RETURNING id`, [owner]);
  const row = async (key: string, kind: string, type: string, name: string) =>
    (await q(`INSERT INTO files (owner_user_id, campaign_id, kind, original_name, size, content_type, s3_key) VALUES ($1, $2, $3, $4, 10, $5, $6) RETURNING id`, [owner, campaign, kind, name, type, key]))[0].id as string;
  const statusOf = async (id: string) => (await q(`SELECT status FROM files WHERE id = $1`, [id]))[0].status as string;
  const img = await row('images/a.png', 'image', 'image/png', 'crest.png');
  const virus = await row('files/b', 'attachment', 'application/octet-stream', 'eicar.txt');
  objects.set('images/a.png', { body: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), tag: null });
  objects.set('files/b', { body: Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'), tag: null });

  const queueUrl = mq.queueUrl('scan-results');
  const consumer = startScanConsumer({ db: app.db, sqs, queueUrl, store, bucket: 'attachments', logger: pino({ level: 'silent' }), fake: true });
  try {
    await until(async () => (await statusOf(img)) === 'ready' && (await statusOf(virus)) === 'infected');
    expect(objects.get('images/a.png')?.tag).toBe('NO_THREATS_FOUND');
    expect(objects.has('files/b')).toBe(false); // every version deleted
    // GuardDuty redelivers: nothing changes.
    await sqs.send(new SendMessageCommand({ QueueUrl: queueUrl, MessageBody: JSON.stringify(uploads.scanEvent('attachments', 'images/a.png', 'THREATS_FOUND')) }));
    await new Promise((r) => setTimeout(r, 1500));
    expect(await statusOf(img)).toBe('ready');
    // Another bucket's result, or another GuardDuty event, changes nothing and doesn't wait for the DLQ.
    const other = await row('images/c.png', 'image', 'image/png', 'c.png');
    await sqs.send(new SendMessageCommand({ QueueUrl: queueUrl, MessageBody: JSON.stringify(uploads.scanEvent('uploads', 'images/c.png', 'THREATS_FOUND')) }));
    await sqs.send(new SendMessageCommand({ QueueUrl: queueUrl, MessageBody: JSON.stringify({ source: 'aws.guardduty', 'detail-type': 'GuardDuty Finding', detail: {} }) }));
    const left = async () => {
      const { Attributes: a = {} } = await sqs.send(new GetQueueAttributesCommand({ QueueUrl: queueUrl, AttributeNames: ['ApproximateNumberOfMessages', 'ApproximateNumberOfMessagesNotVisible'] }));
      return Number(a.ApproximateNumberOfMessages) + Number(a.ApproximateNumberOfMessagesNotVisible);
    };
    await until(async () => (await left()) === 0);
    expect(await statusOf(other)).toBe('pending');
  } finally {
    await consumer.stop();
  }
});
