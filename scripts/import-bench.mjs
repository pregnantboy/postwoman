// jobs:import memory and time on a big file (FE-29 DoD, SA-23 R9, IE-22 A10): writes an N-row CSV,
// uploads it to local S3 (SeaweedFS) once per run, and imports it in this process, `concurrency`
// imports at a time. Prints peak RSS and wall time. Needs the compose stack and a build (`tsc -b`).
// Usage: node scripts/import-bench.mjs [rows=1000000] [concurrency=1]
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { clearInterval, setInterval } from 'node:timers';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
// eslint-disable-next-line no-restricted-imports -- the root has no workspace links; this runs the built core
import { createDb, createUploadSource, recipients } from '../packages/core/dist/index.js';

const config = { S3_BUCKET_UPLOADS: 'uploads', S3_ENDPOINT: process.env.S3_ENDPOINT ?? `http://localhost:${process.env.S3_HOST_PORT ?? '47107'}`, S3_PRESIGN_ENDPOINT: undefined };
const aws = { region: 'ap-southeast-1', credentials: { accessKeyId: 'local', secretAccessKey: 'localsecret' } };

if (process.env.BENCH_IDS) {
  const url = process.env.DATABASE_URL;
  const ids = process.env.BENCH_IDS.split(',').map(Number);
  const { db, pool, end } = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 2 + 2 * ids.length, DB_READ_POOL_MAX: 1 });
  const deps = { db, pool, uploads: createUploadSource(config, aws) };
  const mb = (n) => Math.round(n / 1048576);
  const baseRssMB = mb(process.memoryUsage().rss);
  let peak = 0;
  const sample = setInterval(() => (peak = Math.max(peak, process.memoryUsage().rss)), 50);
  const start = Date.now();
  await Promise.all(ids.map((id) => recipients.runImport(deps, id)));
  clearInterval(sample);
  console.log(JSON.stringify({ seconds: (Date.now() - start) / 1000, baseRssMB, peakRssMB: mb(peak), maxRssMB: Math.round(process.resourceUsage().maxRSS / 1024) }));
  await end();
  process.exit(0);
}

const rows = Number(process.argv[2] ?? 1_000_000);
const concurrency = Number(process.argv[3] ?? 1);
const port = process.env.POSTGRES_HOST_PORT ?? '47102';
const url = process.env.DATABASE_URL ?? `postgres://server_user:server_user@localhost:${port}/postwoman`;

// About 70 bytes a row: a valid address, three fields, 1% invalid and 1% repeated addresses.
const file = join(tmpdir(), `postwoman-bench-${rows}.csv`);
const out = createWriteStream(file);
out.write('recipient,name,clinic,date\n');
for (let i = 0; i < rows; i++) {
  const email = i % 100 === 0 ? 'not-an-email' : i % 100 === 1 ? 'repeat@example.com' : `person${i}@example.com`;
  if (!out.write(`${email},Person ${i},Clinic ${i % 50},2026-11-${(i % 28) + 1}\n`)) await once(out, 'drain');
}
out.end();
await once(out, 'finish');
const size = statSync(file).size;

const s3 = new S3Client({ ...aws, endpoint: config.S3_ENDPOINT, forcePathStyle: true });
const { pool, end } = createDb({ DATABASE_URL: url, DATABASE_READ_URL: url, DB_POOL_MAX: 2, DB_READ_POOL_MAX: 1 });
const bench = async () => (await pool.query(`SELECT id FROM users WHERE email = 'bench@open.gov.sg'`)).rows[0];
const { id: owner } = (await bench()) ?? (await pool.query(`INSERT INTO users (email) VALUES ('bench@open.gov.sg') RETURNING id`)).rows[0];

const ids = [];
for (let n = 0; n < concurrency; n++) {
  const [{ id: campaign }] = (await pool.query(`INSERT INTO campaigns (owner_user_id, name) VALUES ($1, 'bench') RETURNING id`, [owner])).rows;
  const key = `campaigns/${campaign}/${randomUUID()}.csv`;
  await s3.send(new PutObjectCommand({ Bucket: 'uploads', Key: key, Body: createReadStream(file), ContentLength: size }));
  const [{ id }] = (await pool.query(`INSERT INTO imports (campaign_id, s3_key, filename) VALUES ($1, $2, 'bench.csv') RETURNING id`, [campaign, key])).rows;
  ids.push(Number(id));
}

// The import runs in a fresh process, so its peak RSS isn't the file writing and upload above.
const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
  env: { ...process.env, BENCH_IDS: ids.join(','), DATABASE_URL: url },
  stdio: ['ignore', 'pipe', 'inherit'],
  encoding: 'utf8',
});
const run = JSON.parse(child.stdout);
const result = (await pool.query(`SELECT id, status, error, row_count, invalid_count, duplicate_count FROM imports WHERE id = ANY($1)`, [ids])).rows;
console.log(JSON.stringify({ rows, concurrency, fileMB: +(size / 1048576).toFixed(1), ...run, result }));
await end();
