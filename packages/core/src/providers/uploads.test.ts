import { afterEach, describe, expect, it, vi } from 'vitest';
import { createUploads } from './index.js';

const base = { region: 'ap-southeast-1', credentials: { accessKeyId: 'local', secretAccessKey: 'localsecret' } };

describe('createUploads presignPut (S-040, infra.md §1)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('signs the content length, no checksum, for the host the browser reaches', async () => {
    vi.stubEnv('AWS_ENDPOINT_URL_S3', 'http://s3:8333'); // compose's server-side endpoint must not leak into URLs
    const uploads = createUploads({ S3_BUCKET_UPLOADS: 'uploads', S3_BROWSER_ENDPOINT: 'http://localhost:8333', S3_FORCE_PATH_STYLE: true }, base);
    const { url, expiresAt } = await uploads.presignPut('campaigns/1/a.csv', 1234);
    const u = new URL(url);
    expect(u.origin + u.pathname).toBe('http://localhost:8333/uploads/campaigns/1/a.csv');
    expect(u.searchParams.get('X-Amz-SignedHeaders')?.split(';')).toEqual(['content-length', 'host']);
    expect(u.searchParams.get('X-Amz-Expires')).toBe('300');
    expect([...u.searchParams.keys()].some((k) => k.toLowerCase().includes('checksum'))).toBe(false);
    expect(expiresAt.getTime() - Date.now()).toBeGreaterThan(290_000);
    expect(await uploads.browserOrigin()).toBe('http://localhost:8333');
  });

  it('uses the regional virtual-hosted endpoint when no presign endpoint is set (AWS)', async () => {
    vi.stubEnv('AWS_ENDPOINT_URL_S3', undefined);
    const uploads = createUploads({ S3_BUCKET_UPLOADS: 'pw-uploads', S3_BROWSER_ENDPOINT: undefined, S3_FORCE_PATH_STYLE: false }, base);
    const u = new URL((await uploads.presignPut('campaigns/1/a.csv', 1)).url);
    expect(u.host).toBe('pw-uploads.s3.ap-southeast-1.amazonaws.com');
    expect(await uploads.browserOrigin()).toBe('https://pw-uploads.s3.ap-southeast-1.amazonaws.com');
  });
});
