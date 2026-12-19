// Proves the local S3 stand-in (SeaweedFS, D-041) does what the app needs from S3 (infra.md §1):
// presigned PUT, presigned GET with a content-disposition override, multipart upload, and a CORS
// preflight from the web origin. Path-style is a local-only setting.
// Usage: docker compose up -d && pnpm smoke:s3
import {
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListBucketsCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const s3 = new S3Client({
  region: 'ap-southeast-1',
  endpoint: process.env.S3_ENDPOINT ?? `http://localhost:${process.env.S3_HOST_PORT ?? '47107'}`,
  forcePathStyle: true,
  // The SDK otherwise signs a CRC32 of the *empty* body into presigned PUT URLs, so the browser's
  // upload fails with BadDigest (real S3 too). The app's S3 client needs the same setting.
  requestChecksumCalculation: 'WHEN_REQUIRED',
  credentials: { accessKeyId: 'local', secretAccessKey: 'localsecret' },
});
const check = (ok, what) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`OK: ${what}`);
};

const { Buckets = [] } = await s3.send(new ListBucketsCommand({}));
const names = Buckets.map((b) => b.Name);
check(['uploads', 'attachments', 'exports', 'audit'].every((b) => names.includes(b)), `buckets ${names.join(', ')}`);

const Key = `smoke/${Date.now()}.csv`;
const putUrl = await getSignedUrl(s3, new PutObjectCommand({ Bucket: 'uploads', Key, ContentType: 'text/csv' }), { expiresIn: 300 });
const put = await fetch(putUrl, { method: 'PUT', headers: { 'content-type': 'text/csv' }, body: 'email\na@b.sg\n' });
check(put.ok, `presigned PUT (${put.status})`);

// The CSV size cap (infra.md §1.1): a signed Content-Length makes S3 refuse any other body length.
const capKey = `smoke/${Date.now()}-cap.csv`;
const capUrl = await getSignedUrl(s3, new PutObjectCommand({ Bucket: 'uploads', Key: capKey, ContentLength: 10 }), { expiresIn: 300 });
const sizes = [];
for (const n of [10, 11, 9]) sizes.push((await fetch(capUrl, { method: 'PUT', body: 'x'.repeat(n) })).status);
check(sizes[0] === 200 && sizes[1] === 403 && sizes[2] === 403, `signed Content-Length: 10 bytes ${sizes[0]}, 11 bytes ${sizes[1]}, 9 bytes ${sizes[2]}`);

const getUrl = await getSignedUrl(
  s3,
  new GetObjectCommand({
    Bucket: 'uploads',
    Key,
    ResponseContentDisposition: 'attachment; filename="recipients.csv"',
    ResponseContentType: 'application/octet-stream',
  }),
  { expiresIn: 300 },
);
const get = await fetch(getUrl);
check(
  get.ok && get.headers.get('content-disposition') === 'attachment; filename="recipients.csv"' && (await get.text()) === 'email\na@b.sg\n',
  `presigned GET with content-disposition (${get.headers.get('content-disposition')})`,
);

const big = Buffer.alloc(5 * 1024 * 1024, 'a'); // parts other than the last must be >= 5 MiB
const mpKey = `smoke/${Date.now()}-multipart.bin`;
const { UploadId } = await s3.send(new CreateMultipartUploadCommand({ Bucket: 'exports', Key: mpKey }));
const parts = [];
for (const [i, Body] of [big, Buffer.from('tail')].entries()) {
  const { ETag } = await s3.send(new UploadPartCommand({ Bucket: 'exports', Key: mpKey, UploadId, PartNumber: i + 1, Body }));
  parts.push({ ETag, PartNumber: i + 1 });
}
await s3.send(new CompleteMultipartUploadCommand({ Bucket: 'exports', Key: mpKey, UploadId, MultipartUpload: { Parts: parts } }));
const head = await s3.send(new HeadObjectCommand({ Bucket: 'exports', Key: mpKey }));
check(head.ContentLength === big.length + 4, `multipart upload (${head.ContentLength} bytes)`);

const webOrigin = `http://localhost:${process.env.WEB_HOST_PORT ?? '47100'}`;
const preflight = await fetch(putUrl, {
  method: 'OPTIONS',
  headers: { origin: webOrigin, 'access-control-request-method': 'PUT', 'access-control-request-headers': 'content-type' },
});
check(
  preflight.headers.get('access-control-allow-origin') === webOrigin,
  `CORS preflight from ${webOrigin} (${preflight.status}, allow-origin ${preflight.headers.get('access-control-allow-origin')})`,
);
