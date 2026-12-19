// FE-51 local load test (S-052b): N recipients through the compose stack against the fake SES, with
// injected throttling and one worker kill mid-run. Reports duplicates, failures, duration, peak Redis
// memory and the worker's peak memory and CPU. Needs the stack built from this tree and running:
//   pnpm run setup && pnpm tsc -b
//   node --env-file-if-exists=.env scripts/load-test.mjs [recipients=100000] [--restart=kill|graceful|none] [--no-throttle]
// Writes nothing outside its own campaign; run `curl -X DELETE localhost:47104/messages` (SES_HOST_PORT) to clear the sink after.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout } from 'node:timers';
import { setTimeout as sleep } from 'node:timers/promises';
// eslint-disable-next-line no-restricted-imports -- the root has no workspace links; this runs the built core
import { createDb, createJobsQueue, createRedis, delivery } from '../packages/core/dist/index.js';

const n = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 100_000);
const restart = (process.argv.find((a) => a.startsWith('--restart=')) ?? '--restart=kill').split('=')[1];
const throttle = !process.argv.includes('--no-throttle');
const port = process.env.POSTGRES_HOST_PORT ?? '47102';
const url = process.env.DATABASE_URL ?? `postgres://server_user:server_user@localhost:${port}/postwoman`;
const { pool: db, end } = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 2, DB_READ_POOL_MAX: 1 });
const redis = createRedis(process.env.REDIS_URL ?? `redis://localhost:${process.env.REDIS_HOST_PORT ?? '47103'}`);
const ses = process.env.SES_ENDPOINT ?? `http://localhost:${process.env.SES_HOST_PORT ?? '47104'}`;
const q = async (text, params = []) => (await db.query(text, params)).rows;
// The ingest logs every event batch, so worker logs run to tens of MB.
const compose = (...args) => execFileSync('docker', ['compose', ...args], { encoding: 'utf8', maxBuffer: 1 << 30 });
const log = (msg, extra = {}) => console.log(JSON.stringify({ t: Math.round((Date.now() - started) / 1000), msg, ...extra }));

// The fake SES: clear it, no throttle.
await fetch(`${ses}/messages`, { method: 'DELETE' });
await fetch(`${ses}/hooks/throttle`, { method: 'PUT', body: '{}' });
// Redis memory is sampled each tick (used_memory_peak survives CONFIG RESETSTAT, so it can't be scoped to a run).
const redisUsed = async () => Number(/used_memory:(\d+)/.exec(await redis.info('memory'))[1]);
let peakRedis = await redisUsed();

// A sending campaign with a materialising run, as the send route leaves it (the route itself is covered by tests).
const [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('load-test@open.gov.sg') ON CONFLICT ((lower(email))) DO UPDATE SET email = EXCLUDED.email RETURNING id`);
const [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, status, sent_at) VALUES ($1, $2, 'sending', now()) RETURNING id`, [owner, `Load test ${n}`]);
await q(`INSERT INTO email_templates (campaign_id, subject, body_html, from_name) VALUES ($1, 'Load test {{name}}', '<p>Dear {{name}}, this is load test mail.</p>', 'Load test')`, [campaign]);
const [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns, row_count) VALUES ($1, $2, 'load.csv', 'ready', '{recipient,name}', $3) RETURNING id`, [
  campaign,
  `campaigns/${campaign}/${randomUUID()}.csv`,
  n,
]);
await q(
  `INSERT INTO import_rows (import_id, row_no, recipient_normalised, params)
   SELECT $1, g, 'lt' || $3 || '-' || g || '@example.com', jsonb_build_object('name', 'N' || g) FROM generate_series(2, $2 + 1) g`,
  [importId, n, campaign],
);
const [{ id: run }] = await q(`INSERT INTO campaign_runs (campaign_id, kind, import_id) VALUES ($1, 'initial', $2) RETURNING id`, [campaign, importId]);

const started = Date.now();
const jobs = createJobsQueue(redis);
await delivery.enqueueMaterialise(jobs, Number(run));
log('started', { campaign: Number(campaign), run: Number(run), recipients: n, restart });

const worker = () => compose('ps', '-q', 'worker').trim();
let peakWorkerMiB = 0;
let peakWorkerCpu = 0;
const cpuSamples = [];
let throttleAt = null;
let restartedAt = null;
for (;;) {
  const [r] = await q(`SELECT status, recipient_count, materialised_at FROM campaign_runs WHERE id = $1`, [run]);
  const counts = Object.fromEntries((await q(`SELECT status, count(*)::int n FROM deliveries WHERE first_run_id = $1 GROUP BY status`, [run])).map((x) => [x.status, x.n]));
  // Sent = every row that left queued/sending: the ingest moves accepted rows to delivered within seconds.
  const accepted = Object.entries(counts).reduce((a, [st, c]) => (st === 'queued' || st === 'sending' ? a : a + c), 0);
  peakRedis = Math.max(peakRedis, await redisUsed());
  const id = worker();
  try {
    // Best effort: `docker stats` sometimes fails mid-restart (or with EOF on OrbStack); that tick is skipped.
    const [mem, cpu] = execFileSync('docker', ['stats', '--no-stream', '--format', '{{.MemUsage}}|{{.CPUPerc}}', id], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('|');
    const [v, unit] = /([\d.]+)\s*([KMG]i?B)/.exec(mem).slice(1);
    peakWorkerMiB = Math.max(peakWorkerMiB, Number(v) * ({ KiB: 1 / 1024, MiB: 1, GiB: 1024 }[unit] ?? 1));
    peakWorkerCpu = Math.max(peakWorkerCpu, parseFloat(cpu));
    cpuSamples.push(parseFloat(cpu));
  } catch {
    // no sample this tick
  }
  // Injected throttling: SES allows 200/s for 15 s once a fifth is sent.
  if (throttle && !throttleAt && accepted >= n / 5) {
    throttleAt = (Date.now() - started) / 1000;
    await fetch(`${ses}/hooks/throttle`, { method: 'PUT', body: JSON.stringify({ maxPerSecond: 200 }) });
    log('throttle on (200/s)', counts);
    setTimeout(() => fetch(`${ses}/hooks/throttle`, { method: 'PUT', body: '{}' }).then(() => log('throttle off')), 15_000);
  }
  // One worker restart mid-run: SIGKILL mid-chunk (rows left `sending` become `unconfirmed` once the run
  // stalls and their 180 s lease is over), or a graceful stop (in-flight chunks finish).
  if (restart !== 'none' && !restartedAt && accepted >= n / 2) {
    restartedAt = (Date.now() - started) / 1000;
    // `docker kill` on the container, not `docker compose kill`: compose takes a second or two, long
    // enough for the chunks in flight to finish, and then nothing is left mid-chunk to strand.
    const sendingBefore = (await q(`SELECT count(*)::int n FROM deliveries WHERE first_run_id = $1 AND status = 'sending'`, [run]))[0].n;
    if (restart === 'kill') execFileSync('docker', ['kill', '--signal', 'KILL', id]);
    else compose('stop', 'worker');
    const sendingAtKill = (await q(`SELECT count(*)::int n FROM deliveries WHERE first_run_id = $1 AND status = 'sending'`, [run]))[0].n;
    log(`worker ${restart}`, { ...counts, sendingBefore, sendingAtKill });
    compose('start', 'worker');
  }
  if (r.status === 'done') break;
  if (Date.now() - started > 45 * 60_000) throw new Error('not done after 45 minutes');
  log('progress', counts);
  await sleep(5_000);
}

const seconds = (Date.now() - started) / 1000;
const counts = Object.fromEntries((await q(`SELECT status, count(*)::int n FROM deliveries WHERE first_run_id = $1 GROUP BY status`, [run])).map((x) => [x.status, x.n]));
const failed = await q(`SELECT error_class, error_code, count(*)::int n FROM deliveries WHERE first_run_id = $1 AND status = 'failed' GROUP BY 1, 2`, [run]);
const stats = await (await fetch(`${ses}/stats`)).json();
const logs = compose('logs', '--no-log-prefix', '--since', `${Math.ceil(seconds) + 30}s`, 'worker');
const stalls = (logs.match(/reconciler found stalled runs/g) ?? []).length;
const reenqueued = [...logs.matchAll(/"reconciler_reenqueued":(\d+)/g)].reduce((a, m) => a + Number(m[1]), 0);
// From the rows themselves, not the 5 s poll.
const [times] = await q(
  `SELECT extract(epoch FROM r.materialised_at - r.created_at)::float AS materialise, extract(epoch FROM max(d.sent_at) - min(d.sent_at))::float AS sending,
     count(d.sent_at)::int AS sent
   FROM campaign_runs r LEFT JOIN deliveries d ON d.first_run_id = r.id WHERE r.id = $1 GROUP BY r.id`,
  [run],
);
const result = {
  recipients: n,
  seconds,
  materialiseSeconds: times.materialise,
  sendingSeconds: times.sending,
  sendRatePerSecond: Math.round(times.sent / times.sending),
  statuses: counts,
  failed,
  fakeSes: { accepted: stats.accepted, throttled: stats.throttled, duplicateDeliveryIds: stats.duplicateDeliveryIds.length },
  redisPeakMiB: Math.round(peakRedis / 1048576),
  workerPeakMiB: Math.round(peakWorkerMiB),
  workerPeakCpuPercent: peakWorkerCpu,
  workerMedianCpuPercent: cpuSamples.sort((a, b) => a - b)[Math.floor(cpuSamples.length / 2)] ?? null,
  throttleAt,
  restart,
  restartedAt,
  reconcilerStalls: stalls,
  reconcilerReenqueued: reenqueued,
};
console.log(JSON.stringify(result, null, 2));
const ok = stats.duplicateDeliveryIds.length === 0 && !failed.some((f) => f.error_class === 'throttled');
await jobs.close();
redis.disconnect();
await end();
process.exit(ok ? 0 : 1);
