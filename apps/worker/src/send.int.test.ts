import type { AddressInfo } from 'node:net';
import { createDb, createJobsQueue, createRedis, createSendQueue, createWriterDb, delivery, runMigrations } from '@postwoman/core';
import { createFakeSes, startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createJobsWorker } from './jobs.js';
import { createSendWorker, limiterMax } from './send.js';

// worker-jobs and worker-send end to end on real Redis, Postgres and the fake SES (S-052a, S-052b;
// SA-30 R23, R25, R31): jobs:materialise adds the chunks, worker-send sends them through the limiter.
let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let app: ReturnType<typeof createDb>;
let redisUrl: string;
let owner: number;
let fake: ReturnType<typeof createFakeSes>;
let endpoint: string;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const logs: Record<string, unknown>[] = [];
const logger = pino({ level: 'info' }, { write: (line: string) => void logs.push(JSON.parse(line) as Record<string, unknown>) });

beforeAll(async () => {
  pgc = await startPostgres();
  const r = await startRedis();
  stopRedis = () => r.container.stop();
  redisUrl = r.url;
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 8, DB_READ_POOL_MAX: 1 });
  [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('officer@moh.gov.sg') RETURNING id`);
  fake = createFakeSes();
  fake.server.listen(0);
  endpoint = `http://127.0.0.1:${(fake.server.address() as AddressInfo).port}`;
  Object.assign(process.env, { AWS_REGION: 'ap-southeast-1', AWS_ACCESS_KEY_ID: 'local', AWS_SECRET_ACCESS_KEY: 'local' });
});

afterAll(async () => {
  fake?.server.close();
  await app?.end();
  await stopRedis?.();
  await pgc?.container.stop();
});

const hook = (body: object) => fetch(`${endpoint}/hooks/throttle`, { method: 'PUT', body: JSON.stringify(body) });
beforeEach(async () => {
  logs.length = 0;
  await fetch(`${endpoint}/messages`, { method: 'DELETE' });
  await hook({});
});

/** Both workers as main.ts wires them (role=all), on their own connections. */
async function stack(rate = 500) {
  const connection = createRedis(redisUrl, { blocking: true });
  const producer = createRedis(redisUrl);
  const send = createSendQueue(producer);
  await send.resume();
  const jobs = createJobsQueue(producer);
  const config = { SES_MAX_SEND_RATE: rate, SEND_CHUNK_SIZE: 50, SEND_JOB_CONCURRENCY: 8, SES_ENDPOINT: endpoint, SEND_INFLIGHT_PER_JOB: 10 };
  const workers = [
    createJobsWorker({ connection, logger, materialise: { db: app.db, send, chunkSize: 50 }, imports: { db: app.db, pool: app.pool, uploads: { get: async () => null, delete: async () => undefined } } }),
    createSendWorker({
      connection,
      queue: send,
      config,
      logger,
      send: { db: app.db, ses: delivery.createCampaignSes(config), mailFrom: 'info@mail.postman.gov.sg', appOrigin: 'https://pw.example.gov.sg', configurationSet: 'pw-local-tracking', allowlist: null, chunkSize: 50, inflight: 10 },
    }),
  ];
  return {
    send,
    jobs,
    async close() {
      await Promise.all(workers.map((w) => w.close()));
      await jobs.close();
      await send.close();
      connection.disconnect();
      producer.disconnect();
    },
  };
}

/** A campaign in `sending` with a materialising run of `n` recipients, as the send route leaves it. */
async function sent(n: number) {
  const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, status) VALUES ($1, 'Flu', 'sending') RETURNING id`, [owner]);
  await q(`INSERT INTO email_templates (campaign_id, subject, body_html, from_name) VALUES ($1, 'Hi {{name}}', '<p>Dear {{name}}</p>', 'MOH')`, [campaign]);
  const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, $2, 'f.csv', 'ready', '{recipient,name}') RETURNING id`, [
    campaign,
    `campaigns/${campaign}/${crypto.randomUUID()}.csv`,
  ]);
  await q(
    `INSERT INTO import_rows (import_id, row_no, recipient_normalised, params) SELECT $1, g, 'c' || $3 || 'r' || g || '@example.com', jsonb_build_object('name', 'N' || g) FROM generate_series(2, $2 + 1) g`,
    [importId, n, campaign],
  );
  const [{ id: run }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id) VALUES ($1, 'initial', $2) RETURNING id`, [campaign, importId]);
  return { campaign: Number(campaign), run: Number(run) };
}
const runState = async (run: number) => (await q(`SELECT status FROM campaign_runs WHERE id = $1`, [run]))[0].status as string;
const statuses = async (run: number) =>
  Object.fromEntries((await q(`SELECT status, count(*)::int n FROM deliveries WHERE first_run_id = $1 GROUP BY status`, [run])).map((r) => [r.status, r.n]));
const stats = async () => (await (await fetch(`${endpoint}/stats`)).json()) as { accepted: number; throttled: number; duplicateDeliveryIds: string[] };
async function until(check: () => Promise<boolean>, ms = 60_000) {
  const end = Date.now() + ms;
  while (!(await check())) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 100));
  }
}

describe('worker-send', () => {
  it('limiter: floor(0.72 × rate / C), never below 1 (D-103, IE-25)', () => {
    expect(limiterMax(500, 50)).toBe(7);
    expect(limiterMax(1000, 50)).toBe(14);
    expect(limiterMax(1, 50)).toBe(1);
    expect(limiterMax(250, 50)).toBe(3); // 3.6, not 3.5999…
  });

  it('a send runs end to end: materialise, every chunk once, run done, campaign sent (R31)', async () => {
    const s = await stack();
    try {
      const { run, campaign } = await sent(220);
      await delivery.enqueueMaterialise(s.jobs, run);
      await until(async () => (await runState(run)) === 'done');
      expect(await statuses(run)).toEqual({ accepted: 220 });
      expect(await stats()).toMatchObject({ accepted: 220, duplicateDeliveryIds: [] });
      expect(await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign])).toEqual([{ status: 'sent' }]);
      expect(logs.filter((l) => l.event === 'send_result').map((l) => l.class)).toEqual(Array(5).fill('accepted'));
    } finally {
      await s.close();
    }
  });

  it('SES throttling backs off through the limiter and never fails a row (R23)', async () => {
    const s = await stack();
    try {
      await hook({ maxPerSecond: 60 });
      const { run } = await sent(400);
      await delivery.enqueueMaterialise(s.jobs, run);
      await until(async () => (await runState(run)) === 'done');
      expect(await statuses(run)).toEqual({ accepted: 400 });
      const st = await stats();
      expect(st.throttled).toBeGreaterThan(0);
      expect(st).toMatchObject({ accepted: 400, duplicateDeliveryIds: [] });
    } finally {
      await s.close();
    }
  });

  it('a blocked account pauses the send queue with every row queued; resuming finishes the run (R25)', async () => {
    const s = await stack();
    try {
      await hook({ dailyQuotaExceeded: true });
      const { run } = await sent(60);
      await delivery.enqueueMaterialise(s.jobs, run);
      await until(async () => s.send.isPaused());
      expect(await statuses(run)).toEqual({ queued: 60 });
      expect(logs.some((l) => l.event === 'send_result' && l.class === 'account_blocked')).toBe(true);
      // What ops do once SES is cleared (README): resume the queue.
      await hook({});
      await s.send.resume();
      await until(async () => (await runState(run)) === 'done');
      expect(await statuses(run)).toEqual({ accepted: 60 });
      expect((await stats()).duplicateDeliveryIds).toEqual([]);
    } finally {
      await s.close();
    }
  });
});
