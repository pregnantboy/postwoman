import { policyBucket } from '@postwoman/testkit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { attachmentDisposition, createFileStore, createFileUploads, createUploads } from './index.js';

const base = { region: 'ap-southeast-1', credentials: { accessKeyId: 'local', secretAccessKey: 'localsecret' } };

describe('createUploads presignPut (S-040, infra.md §1)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('signs the content length, no checksum, for the host the browser reaches', async () => {
    const uploads = createUploads(
      { S3_BUCKET_UPLOADS: 'uploads', S3_ENDPOINT: 'http://s3:8333', S3_PRESIGN_ENDPOINT: 'http://localhost:8333' },
      base,
    );
    const { url, expiresAt } = await uploads.presignPut('campaigns/1/a.csv', 1234);
    const u = new URL(url);
    expect(u.origin + u.pathname).toBe('http://localhost:8333/uploads/campaigns/1/a.csv');
    expect(u.searchParams.get('X-Amz-SignedHeaders')?.split(';')).toEqual(['content-length', 'host']);
    expect(u.searchParams.get('X-Amz-Expires')).toBe('300');
    expect([...u.searchParams.keys()].some((k) => k.toLowerCase().includes('checksum'))).toBe(false);
    expect(expiresAt.getTime() - Date.now()).toBeGreaterThan(290_000);
  });

  it('uses the regional virtual-hosted endpoint when no presign endpoint is set (AWS)', async () => {
    vi.stubEnv('AWS_ENDPOINT_URL_S3', undefined); // the SDK would read it; config is the only source (D-082)
    const uploads = createUploads({ S3_BUCKET_UPLOADS: 'pw-uploads', S3_ENDPOINT: undefined, S3_PRESIGN_ENDPOINT: undefined }, base);
    const u = new URL((await uploads.presignPut('campaigns/1/a.csv', 1)).url);
    expect(u.host).toBe('pw-uploads.s3.ap-southeast-1.amazonaws.com');
  });
});

describe('createFileUploads (S-036, S-138; infra.md §1.5 items 2-3)', () => {
  const files = createFileUploads({ S3_BUCKET_ATTACHMENTS: 'attachments', S3_ENDPOINT: 'http://s3:8333', S3_PRESIGN_ENDPOINT: 'http://localhost:8333' }, base);

  it('signs the length and the Content-Type, which the browser must send as given', async () => {
    const { url, headers } = await files.presignPut('images/0b6f2a4e-8c1d-4f3a-9e2b-7d5c6a1b2c3d.png', 99, 'image/png');
    const u = new URL(url);
    expect(u.origin + u.pathname).toBe('http://localhost:8333/attachments/images/0b6f2a4e-8c1d-4f3a-9e2b-7d5c6a1b2c3d.png');
    expect(u.searchParams.get('X-Amz-SignedHeaders')?.split(';')).toEqual(['content-length', 'content-type', 'host']);
    expect(headers).toEqual({ 'content-type': 'image/png' });
  });

  it('downloads for 5 minutes as an octet-stream attachment under an encoded name', async () => {
    const u = new URL(await files.presignDownload('files/x', 'Tán "report"\\.pdf'));
    expect(u.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(u.searchParams.get('response-content-type')).toBe('application/octet-stream');
    expect(u.searchParams.get('response-content-disposition')).toBe(`attachment; filename="T_n _report__.pdf"; filename*=UTF-8''T%C3%A1n%20%22report%22%5C.pdf`);
    expect(attachmentDisposition("a'(b)*.pdf")).toBe(`attachment; filename="a'(b)*.pdf"; filename*=UTF-8''a%27%28b%29%2A.pdf`);
  });
});

describe('createFileStore exists (SA-73 P1-6, D-217 (5))', () => {
  it('asks GetObjectTagging, never HeadObject, so an unscanned object is found under the bucket policy', async () => {
    const bucket = policyBucket();
    const store = createFileStore({ S3_BUCKET_ATTACHMENTS: 'pw-attachments', S3_ENDPOINT: undefined, S3_PRESIGN_ENDPOINT: undefined }, { ...base, requestHandler: bucket.requestHandler });
    bucket.objects.set('files/unscanned', null);
    bucket.objects.set('files/clean', 'NO_THREATS_FOUND');
    bucket.denyTagging.add('files/refused');
    bucket.objects.set('files/refused', null);
    expect(await store.exists('files/unscanned')).toBe(true);
    expect(await store.exists('files/clean')).toBe(true);
    expect(await store.exists('files/missing')).toBe(false); // NoSuchKey
    await expect(store.exists('files/refused')).rejects.toMatchObject({ name: 'AccessDenied' }); // any other error throws
    expect(bucket.requests.every((r) => r.startsWith('GET ') && r.endsWith('?tagging'))).toBe(true);
  });
});
