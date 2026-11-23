import { Readable } from 'node:stream';
import { QueuePro } from '@taskforcesh/bullmq-pro';
import { createDb, createJobsQueue, createRedis, createSendQueue, createWriterDb, JOBS_QUEUE, notifications, recipients, runMigrations } from '@postwoman/core';
import { startPostgres, startRedis, type TestPostgres } from '@postwoman/testkit';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createJobsWorker, PARTITION_JOB, scheduleJobs } from './jobs.js';

// The jobs worker end to end on real Redis and Postgres (SA-23 R3, R5; IE-22 A7, A8): jobs added by
// the api's enqueueImport run, and a job out of attempts fails its import.
let pgc: TestPostgres;
let stopRedis: () => Promise<unknown>;
let app: ReturnType<typeof createDb>;
let redisUrl: string;
let campaign: number;
const q = async (text: string, params: unknown[] = []) => (await app.pool.query(text, params)).rows;
const files = new Map<string, string>();
let broken = false;
let brokenReads = 0;

beforeAll(async () => {
  pgc = await startPostgres();
  const r = await startRedis();
  stopRedis = () => r.container.stop();
  redisUrl = r.url;
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 1 });
  await runMigrations(m.db);
  await m.end();
  const url = pgc.url('server_user');
  app = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 4, DB_READ_POOL_MAX: 1 });
  const [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
  [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name) VALUES ($1, 'Flu') RETURNING id`, [owner]);
});

afterAll(async () => {
  await app?.end();
  await stopRedis?.();
  await pgc?.container.stop();
});

async function upload(content: string) {
  const key = `campaigns/${campaign}/${crypto.randomUUID()}.csv`;
  files.set(key, content);
  const [{ id }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename) VALUES ($1, $2, 'list.csv') RETURNING id`, [campaign, key]);
  return Number(id);
}
const status = async (id: number) => (await q(`SELECT status, error FROM imports WHERE id = $1`, [id]))[0];
async function until(check: () => Promise<boolean>) {
  for (let i = 0; i < 200 && !(await check()); i++) await new Promise((r) => setTimeout(r, 50));
}

describe('jobs worker', () => {
  it('runs every import enqueued, including a second upload for the same campaign; a job out of attempts fails its import', async () => {
    const connection = createRedis(redisUrl, { blocking: true });
    const producer = createRedis(redisUrl);
    const jobs = createJobsQueue(producer);
    const worker = createJobsWorker({
      connection,
      logger: pino({ level: 'silent' }),
      materialise: { db: app.db, send: createSendQueue(producer), chunkSize: 50 },
      reconcile: { db: app.db, jobs, send: createSendQueue(producer) },
      imports: {
        db: app.db,
        pool: app.pool,
        uploads: {
          get: async (key) => {
            if (broken) {
              brokenReads++;
              throw new Error('S3 unavailable');
            }
            const f = files.get(key);
            return f === undefined ? null : { body: Readable.from([Buffer.from(f)]), size: f.length, etag: null };
          },
          delete: async () => undefined,
        },
      },
    });
    try {
      const first = await upload('recipient\na@b.sg\n');
      const second = await upload('recipient\nb@b.sg\n');
      await recipients.enqueueImport(jobs, first);
      await recipients.enqueueImport(jobs, second);
      await until(async () => (await status(first)).status !== 'processing' && (await status(second)).status !== 'processing');
      expect([await status(first), await status(second)]).toEqual([
        { status: 'superseded', error: null },
        { status: 'ready', error: null },
      ]);

      // A plain error (not a file problem) retries; after the last attempt the handler fails the import.
      broken = true;
      const doomed = await upload('recipient\nc@b.sg\n');
      await new QueuePro(JOBS_QUEUE, { connection: producer }).add(recipients.IMPORT_JOB, { importId: doomed }, { jobId: `import-${doomed}`, attempts: 2 });
      await until(async () => (await status(doomed)).status !== 'processing');
      expect(await status(doomed)).toEqual({ status: 'failed', error: 'internal' });
      expect(brokenReads).toBe(2); // failed only after the last of its 2 attempts
    } finally {
      await worker.close();
      await jobs.close();
      connection.disconnect();
      producer.disconnect();
    }
  });

  it('schedules the reconciler (every minute), scheduled starts (15 s), partition maintenance (hourly), redaction, the report digest and key expiry reminders (SGT), notify (every minute); a maintenance run heartbeats (FE-50, IE-25, S-062, S-058, S-081)', { timeout: 60_000 }, async () => {
    const connection = createRedis(redisUrl, { blocking: true });
    const producer = createRedis(redisUrl);
    const jobs = createJobsQueue(producer);
    const lines: Record<string, unknown>[] = [];
    const logger = pino({ level: 'info' }, { write: (l: string) => void lines.push(JSON.parse(l) as Record<string, unknown>) });
    const send = createSendQueue(producer);
    const worker = createJobsWorker({
      connection,
      logger,
      materialise: { db: app.db, send, chunkSize: 50 },
      reconcile: { db: app.db, jobs, send },
      imports: { db: app.db, pool: app.pool, uploads: { get: async () => null, delete: async () => undefined } },
      retention: { mailer: { send: async () => undefined }, appOrigin: 'https://pw.example.gov.sg', allowlist: null, guideUrl: 'https://guide.example.gov.sg', filesOrigin: 'https://files.example.gov.sg' },
    });
    try {
      await scheduleJobs(jobs);
      const cronNext = async () => (await jobs.getJobSchedulers()).filter((j) => j.pattern).map((j) => [j.key, j.next]);
      const before = await cronNext();
      // Upserted, not duplicated, on every start and every 5 minutes (SA-60 §3): the cron ones keep their next run.
      await scheduleJobs(jobs);
      expect(await cronNext()).toEqual(before);
      expect((await jobs.getDelayed()).filter((j) => /redaction|report-digest|api-key-expiry/.test(j.repeatJobKey ?? ''))).toHaveLength(3);
      const schedulers = await jobs.getJobSchedulers();
      expect(schedulers.map((j) => [j.key, j.every ?? `${j.pattern} ${j.tz}`]).sort()).toEqual([
        ['api-key-expiry', '0 8 * * * Asia/Singapore'],
        ['notify', 60_000],
        ['partition-maintenance', 3_600_000],
        ['reconciler', 60_000],
        ['redaction', '0 3 * * * Asia/Singapore'],
        ['report-digest', '0 9 * * 1 Asia/Singapore'],
        ['scheduled-sends', 15_000],
      ]);
      await jobs.add(PARTITION_JOB, {}, { removeOnComplete: true });
      await until(async () => lines.some((l) => l.event === 'job_heartbeat' && l.job === 'partition_maintenance'));
      expect(lines.some((l) => l.event === 'job_heartbeat' && l.job === 'partition_maintenance')).toBe(true);
      // The reconciler ran too (its first scheduled run is immediate) and beat.
      await until(async () => lines.some((l) => l.event === 'job_heartbeat' && l.job === 'reconciler'));
      // notify's first run is immediate too, and beats with nothing due (its alarm is 5 minutes missing, IE-59).
      await until(async () => lines.some((l) => l.event === 'job_heartbeat' && l.job === 'notify'));
      expect(lines.some((l) => l.event === 'job_heartbeat' && l.job === 'notify')).toBe(true);
      await jobs.add(notifications.API_KEY_EXPIRY_JOB, {}, { removeOnComplete: true });
      await until(async () => lines.some((l) => l.event === 'job_heartbeat' && l.job === 'api_key_expiry'));
      expect(lines.some((l) => l.event === 'job_heartbeat' && l.job === 'api_key_expiry')).toBe(true);
      expect(lines.filter((l) => l.msg === 'job failed')).toEqual([]);
    } finally {
      await worker.close();
      await jobs.removeJobScheduler('reconciler');
      await jobs.removeJobScheduler('partition-maintenance');
      await jobs.removeJobScheduler('redaction');
      await jobs.removeJobScheduler('report-digest');
      await jobs.removeJobScheduler('notify');
      await jobs.removeJobScheduler('api-key-expiry');
      await jobs.close();
      await send.close();
      connection.disconnect();
      producer.disconnect();
    }
  });
});
