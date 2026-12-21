// S-159 (design D-0): checks that an S3-compatible store (Tigris for the demo) does what the app's own storage
// code needs, through that code (packages/core/src/providers/uploads.ts), not a copy of it. The owner runs it against the
// demo buckets; it never touches AWS. Pass/fail lines; exit 1 on the first failure.
//
// Usage: pnpm build && node --env-file=demo-storage.env scripts/demo-check-storage.mjs
// The env file (not committed) holds the demo's own values: AWS_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY (the app's
// own names for the Tigris key, as on Vercel, S-166), S3_ENDPOINT, S3_BUCKET_UPLOADS, S3_BUCKET_ATTACHMENTS, FILES_PUBLIC_ORIGIN and APP_ORIGIN (for the CORS preflight).
import { randomUUID } from 'node:crypto';
// eslint-disable-next-line no-restricted-imports -- the root has no workspace links; this runs the built core
import { createFileStore, createFileUploads, createUploads } from '../packages/core/dist/index.js';

const env = process.env;
for (const k of ['AWS_REGION', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'S3_ENDPOINT', 'S3_BUCKET_UPLOADS', 'S3_BUCKET_ATTACHMENTS', 'FILES_PUBLIC_ORIGIN', 'APP_ORIGIN']) {
  if (!env[k]) throw new Error(`set ${k}`);
}
const cfg = { S3_ENDPOINT: env.S3_ENDPOINT, S3_PRESIGN_ENDPOINT: env.S3_PRESIGN_ENDPOINT, S3_BUCKET_UPLOADS: env.S3_BUCKET_UPLOADS, S3_BUCKET_ATTACHMENTS: env.S3_BUCKET_ATTACHMENTS, S3_ACCESS_KEY_ID: env.S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY: env.S3_SECRET_ACCESS_KEY };
const check = (ok, what) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${what}`);
  if (!ok) process.exit(1);
};

// 1. CSV upload: a presigned PUT with a signed Content-Length takes exactly that many bytes (the size cap, infra.md §1.1).
const uploads = createUploads(cfg);
const csv = 'email\na@example.gov.sg\n';
const ok = await uploads.presignPut(`check/${randomUUID()}.csv`, Buffer.byteLength(csv));
check((await fetch(ok.url, { method: 'PUT', headers: { 'content-type': 'text/csv' }, body: csv })).ok, 'presigned CSV PUT of the signed length');
const cap = await uploads.presignPut(`check/${randomUUID()}.csv`, 10);
const statuses = [];
for (const n of [11, 9]) statuses.push((await fetch(cap.url, { method: 'PUT', headers: { 'content-type': 'text/csv' }, body: 'x'.repeat(n) })).status);
check(statuses.every((s) => s >= 400 && s < 500), `a PUT one byte longer or shorter than signed is refused (${statuses.join(', ')})`);

// 2. The browser's preflight from the demo origin, for both buckets the browser PUTs to.
const preflights = [
  ['uploads', ok.url],
  ['attachments', (await createFileUploads(cfg).presignPut(`images/${randomUUID()}.png`, 8, 'image/png')).url],
];
for (const [bucket, url] of preflights) {
  const pre = await fetch(url, { method: 'OPTIONS', headers: { Origin: env.APP_ORIGIN, 'Access-Control-Request-Method': 'PUT', 'Access-Control-Request-Headers': 'content-type' } });
  check(pre.ok && pre.headers.get('access-control-allow-origin') === env.APP_ORIGIN, `CORS preflight from ${env.APP_ORIGIN} to the ${bucket} bucket (${pre.status})`);
}

// 3. An image: presigned PUT with its signed type, the scan tag written and read (the fake scanner, the backstop),
// exists() for an untagged object, a public anonymous GET at FILES_PUBLIC_ORIGIN, then every version deleted.
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const key = `images/${randomUUID()}.png`;
const put = await createFileUploads(cfg).presignPut(key, png.length, 'image/png');
check((await fetch(put.url, { method: 'PUT', headers: put.headers, body: png })).ok, 'presigned image PUT with its signed Content-Type');
const store = createFileStore(cfg);
check((await store.exists(key)) === true, 'exists() finds an untagged object (GetObjectTagging)');
check((await store.exists(`images/${randomUUID()}.png`)) === false, 'exists() is false for a missing object (NoSuchKey)');
check((await store.scanTag(key)) === null, 'a new object has no scan tag');
await store.setScanTag(key, 'NO_THREATS_FOUND');
check((await store.scanTag(key)) === 'NO_THREATS_FOUND', 'PutObjectTagging then GetObjectTagging round-trip');
check((await store.head(key, 4))?.equals(png.subarray(0, 4)) === true, 'ranged GET of the first bytes');
const pub = await fetch(`${env.FILES_PUBLIC_ORIGIN}/${key}`);
check(pub.ok, `anonymous GET at FILES_PUBLIC_ORIGIN/${key} (${pub.status})`);
await store.deleteAll(key);
check((await store.exists(key)) === false, 'deleteAll removes the object (ListObjectVersions, DeleteObject)');
console.log('All storage checks passed.');
