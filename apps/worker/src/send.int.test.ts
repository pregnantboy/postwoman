import type { AddressInfo } from 'node:net';
import { createDb, createJobsQueue, createRedis, createSendQueue, createWriterDb, delivery, runMigrations, suppression } from '@postwoman/core';
import { createFakeSes, startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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

// R30 after every test: per campaign, the counters equal the rows, and recipient_count − counted = queued + sending.
afterEach(async () => {
  const rows = await q(`
    SELECT c.id,
      (SELECT coalesce(jsonb_object_agg(status, n), '{}') FROM (SELECT status, count(*)::int n FROM deliveries WHERE campaign_id = c.id AND status NOT IN ('queued', 'sending') GROUP BY status) x) AS rows,
      (SELECT jsonb_strip_nulls(jsonb_build_object('accepted', nullif(sum(accepted), 0), 'failed', nullif(sum(failed), 0), 'unconfirmed', nullif(sum(unconfirmed), 0))) FROM campaign_stats_shards WHERE campaign_id = c.id) AS counted,
      (SELECT coalesce(sum(recipient_count), 0)::int FROM campaign_runs WHERE campaign_id = c.id AND kind = 'initial') - (SELECT count(*)::int FROM deliveries WHERE campaign_id = c.id AND status IN ('queued', 'sending'))
        - (SELECT coalesce(sum(accepted + failed + unconfirmed), 0)::int FROM campaign_stats_shards WHERE campaign_id = c.id) AS gap
    FROM campaigns c`);
  for (const r of rows) {
    expect(r.counted ?? {}, `campaign ${r.id}`).toEqual(r.rows);
    expect(r.gap, `campaign ${r.id}`).toBe(0);
  }
});

/** Both workers as main.ts wires them (role=all), on their own connections. */
async function stack(rate = 500, sesEndpoint = endpoint) {
  const connection = createRedis(redisUrl, { blocking: true });
  const producer = createRedis(redisUrl);
  const send = createSendQueue(producer);
  await send.resume();
  const jobs = createJobsQueue(producer);
  const config = { SES_MAX_SEND_RATE: rate, SEND_CHUNK_SIZE: 50, SEND_JOB_CONCURRENCY: 12, SES_ENDPOINT: sesEndpoint, SEND_INFLIGHT_PER_JOB: 10 };
  const workers = [
    createJobsWorker({ connection, logger, materialise: { db: app.db, send, chunkSize: 50 }, reconcile: { db: app.db, jobs, send }, imports: { db: app.db, pool: app.pool, uploads: { get: async () => null, delete: async () => undefined } } }),
    createSendWorker({
      connection,
      queue: send,
      config,
      logger,
      send: { db: app.db, ses: delivery.createCampaignSes(config), mailFrom: 'info@mail.postman.gov.sg', appOrigin: 'https://pw.example.gov.sg', tokenKeys: suppression.parseTokenKeys(`1:${Buffer.alloc(32, 1).toString('base64')}`), configurationSet: 'pw-local-tracking', allowlist: null, chunkSize: 50, inflight: 10 },
    }),
  ];
  return {
    send,
    jobs,
    producer,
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

  it('a send runs end to end: materialise, every chunk once, run done, campaign sent (R31)', { timeout: 120_000 }, async () => {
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

  it('S-033 row R: images the renderer removed are one images_dropped count per chunk, with no host or URL (IE-42)', { timeout: 120_000 }, async () => {
    const s = await stack();
    try {
      const { run, campaign } = await sent(3);
      await q(`UPDATE email_templates SET body_html = '<p>Dear {{name}}</p><img src="https://evil.example/x.png">' WHERE campaign_id = $1`, [campaign]);
      await delivery.enqueueMaterialise(s.jobs, run);
      await until(async () => (await runState(run)) === 'done');
      const lines = logs.filter((l) => l.event === 'images_dropped');
      expect(lines.map((l) => [l.images_dropped, l.runId])).toEqual([[3, run]]);
      expect(JSON.stringify(logs)).not.toContain('evil.example');
    } finally {
      await s.close();
    }
  });

  it('SES throttling backs off through the limiter and never fails a row (R23)', { timeout: 120_000 }, async () => {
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

  it('a blocked account pauses the send queue with every row queued; resuming finishes the run (R25)', { timeout: 120_000 }, async () => {
    const s = await stack();
    try {
      await hook({ dailyQuotaExceeded: true });
      const { run } = await sent(60);
      await delivery.enqueueMaterialise(s.jobs, run);
      // Paused, and the other chunk in flight at that moment has put its rows back too.
      await until(async () => (await s.send.isPaused()) && JSON.stringify(await statuses(run)) === '{"queued":60}');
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

  it('Redis flushed mid-run: the reconciler re-adds the lost chunks and the run completes with no duplicates (R29)', { timeout: 120_000 }, async () => {
    const s = await stack();
    try {
      const { run } = await sent(1500); // 30 chunks, about five limiter windows
      await delivery.enqueueMaterialise(s.jobs, run);
      await until(async () => ((await statuses(run)).accepted ?? 0) >= 300);
      await s.producer.flushall(); // every job, the limiter and the groups are gone (ElastiCache failover without AOF)
      await until(async () => {
        await delivery.reconcile({ db: app.db, jobs: s.jobs, send: s.send, stallMs: 1_500 });
        return (await runState(run)) === 'done';
      }, 120_000);
      expect(await statuses(run)).toEqual({ accepted: 1500 });
      expect(await stats()).toMatchObject({ accepted: 1500, duplicateDeliveryIds: [] });
    } finally {
      await s.close();
    }
  });

  // FE-94, before S-055/S-057 (SA-54): a chunk job whose run isn't running completes quietly, with no retry.
  it.each(['stopped', 'halted'])('a %s run: its chunk jobs complete with nothing sent, no retry, every row still queued', { timeout: 60_000 }, async (state) => {
    const s = await stack();
    try {
      const { run } = await sent(60);
      const recorder = { addBulk: async () => undefined } as unknown as typeof s.send;
      await delivery.materialise({ db: app.db, send: recorder, chunkSize: 50 }, run);
      await q(`UPDATE campaign_runs SET status = $2 WHERE id = $1`, [run, state]);
      await delivery.enqueueChunks(s.send, run, [0, 1]);
      await until(async () => !(await s.send.getJob(`send-${run}-0`)) && !(await s.send.getJob(`send-${run}-1`))); // removeOnComplete
      expect(logs.filter((l) => l.msg === 'job failed')).toEqual([]);
      expect(fake.messages).toHaveLength(0);
      expect(await statuses(run)).toEqual({ queued: 60 });
      expect(await runState(run)).toBe(state);
    } finally {
      await s.close();
    }
  });

  // S-055 end to end (SA-54 §3, §4): Stop holds the rest, the stop job finishes the run, Resume sends the rest once.
  it('Stop mid-run, then Resume: every recipient gets exactly one email', { timeout: 120_000 }, async () => {
    const s = await stack();
    try {
      const { campaign, run } = await sent(2000);
      await delivery.enqueueMaterialise(s.jobs, run);
      await until(async () => ((await statuses(run)).accepted ?? 0) >= 200);
      const officer = { owner: { id: owner }, ip: null };
      await delivery.stopCampaign(app.db, { campaignId: campaign, ...officer });
      await delivery.enqueueStop(s.jobs, run);
      await until(async () => (await q(`SELECT finished_at FROM campaign_runs WHERE id = $1`, [run]))[0].finished_at !== null);
      const held = await statuses(run);
      expect(held.queued ?? 0).toBe(0);
      expect(held.sending ?? 0).toBe(0);
      expect((held.accepted ?? 0) + (held.unsent ?? 0)).toBe(2000);
      expect(held.unsent).toBeGreaterThan(0);
      expect(fake.messages).toHaveLength(held.accepted!); // nothing reached SES unrecorded
      expect(logs.filter((l) => l.event === 'stop_latency_ms').every((l) => (l.stop_latency_ms as number) < 5_000)).toBe(true);

      const { runId } = await delivery.resumeCampaign(app.db, { campaignId: campaign, ...officer });
      await delivery.enqueueMaterialise(s.jobs, runId);
      await until(async () => (await q(`SELECT status FROM campaigns WHERE id = $1`, [campaign]))[0].status === 'sent');
      expect(await statuses(run)).toEqual({ accepted: 2000 });
      expect(await stats()).toMatchObject({ accepted: 2000, duplicateDeliveryIds: [] });
      expect(await runState(runId)).toBe('done');
    } finally {
      await s.close();
    }
  });

  it('not sent: rows go back to queued and the job retries; on its last attempt they fail (P-7: attemptsMade counts finished attempts)', { timeout: 120_000 }, async () => {
    const s = await stack(500, 'http://127.0.0.1:1'); // nothing listens: ECONNREFUSED, the request never went out
    try {
      const { run } = await sent(3);
      const recorder = { addBulk: async () => undefined } as unknown as typeof s.send;
      await delivery.materialise({ db: app.db, send: recorder, chunkSize: 50 }, run);
      await s.send.add('send', { runId: run, chunkNo: 0 }, { jobId: `send-${run}-0`, group: { id: String(run) }, attempts: 2, backoff: { type: 'fixed', delay: 50 }, removeOnComplete: true, removeOnFail: true });
      await until(async () => ((await statuses(run)).failed ?? 0) > 0);
      // Attempt 1 (attemptsMade 0) threw with its rows back to queued; attempt 2 (attemptsMade 1 = attempts - 1) failed
      // the row it tried and completed. The rows it never reached stay queued for the reconciler.
      expect(logs.filter((l) => l.msg === 'job failed').map((l) => l.attempt)).toEqual([1]);
      expect(await statuses(run)).toEqual({ failed: 1, queued: 2 });
      expect(await q(`SELECT attempt, error_class FROM deliveries WHERE first_run_id = $1 AND status = 'failed'`, [run])).toEqual([{ attempt: 2, error_class: 'not_sent_transient' }]);
    } finally {
      await s.close();
    }
  });
});
