import { expect, test } from '@playwright/test';
import { signIn } from './signin.js';

// S-036, S-138 on the local stack (FE-138; SA-67 §3, §6, M14, M15, M16): the browser PUTs a file straight to the
// attachments bucket (SeaweedFS) with a presigned URL that signs its length and Content-Type; the fake scanner and
// worker-jobs take it to ready; an image is served from FILES_PUBLIC_ORIGIN, an attachment through /a/<id>.
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52];
const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

test('uploads: signed type and length are enforced by S3; scans take images and attachments to ready or infected', async ({ page }) => {
  await signIn(page);
  const result = await page.evaluate(
    async ({ png, eicar }) => {
      const api = (method: string, path: string, body?: unknown) =>
        fetch(path, { method, headers: { 'content-type': 'application/json', 'x-postwoman-csrf': '1' }, body: body === undefined ? undefined : JSON.stringify(body) });
      const { id } = await (await api('POST', '/api/campaigns', { name: 'Files e2e', kind: 'standard' })).json();
      const presign = async (kind: string, filename: string, bytes: BlobPart, contentType: string) => {
        const blob = new Blob([bytes]);
        const up = await (await api('POST', `/api/campaigns/${id}/files`, { kind, filename, size: blob.size, contentType })).json();
        return { up, blob };
      };
      const put = (up: { url: string; headers: Record<string, string> }, body: Blob, headers = up.headers) => fetch(up.url, { method: 'PUT', headers, body }).then((r) => r.status);
      const waitFor = async (fileId: string) => {
        for (let i = 0; i < 60; i++) {
          const f = await (await api('GET', `/api/files/${fileId}`)).json();
          if (f.status !== 'pending') return f.status as string;
          await new Promise((r) => setTimeout(r, 500));
        }
        return 'pending';
      };

      const image = await presign('image', 'crest.png', new Uint8Array(png), 'image/png');
      const imagePut = await put(image.up, image.blob);
      const imageStatus = await waitFor(image.up.fileId);
      const served = await fetch(image.up.publicUrl);

      const att = await presign('attachment', 'Form 1.pdf', '%PDF-1.7\n%test\n', 'application/pdf');
      const attPut = await put(att.up, att.blob);
      const attStatus = await waitFor(att.up.fileId);

      const virus = await presign('attachment', 'notes.txt', eicar, 'text/plain');
      await put(virus.up, virus.blob);
      const virusStatus = await waitFor(virus.up.fileId);

      return {
        campaignId: id as number, imagePut, imageStatus, served: [served.status, served.headers.get('content-type')],
        attPut, attStatus, attUrl: att.up.publicUrl as string, virusStatus, virusUrl: virus.up.publicUrl as string,
      };
    },
    { png: PNG, eicar: EICAR },
  );
  const { attUrl, virusUrl, ...rest } = result;
  // M14, outside the page (an S3 error has no CORS headers, so a page fetch can't read it): another Content-Type or
  // another length than signed is refused; the signed ones are accepted, so the check can't pass by refusing all.
  const presign = await page.request.post(`/api/campaigns/${result.campaignId}/files`, {
    headers: { 'x-postwoman-csrf': '1' },
    data: { kind: 'image', filename: 'crest.png', size: PNG.length, contentType: 'image/png' },
  });
  const { url } = (await presign.json()) as { url: string };
  const put = (contentType: string, body: number[]) => page.request.put(url, { headers: { 'content-type': contentType }, data: Buffer.from(body) }).then((r) => r.status());
  expect([await put('text/html', PNG), await put('image/png', [...PNG, 0]), await put('image/png', PNG)]).toEqual([403, 403, 200]);
  // /a/<id> is on APP_ORIGIN, another origin than the page here: a no-store 302 to SeaweedFS, which serves an
  // octet-stream attachment; an infected one's link is gone for good.
  expect((await page.request.get(virusUrl, { maxRedirects: 0 })).status()).toBe(410);
  // Never before clean, through the app gate (locally the bucket is readable without auth, so a direct S3 GET proves
  // nothing; the tag gate is a staging check): an attachment not yet uploaded or scanned is 404 at /a/.
  const unscanned = await page.request.post(`/api/campaigns/${result.campaignId}/files`, {
    headers: { 'x-postwoman-csrf': '1' },
    data: { kind: 'attachment', filename: 'later.pdf', size: 5, contentType: 'application/pdf' },
  });
  expect((await page.request.get(((await unscanned.json()) as { publicUrl: string }).publicUrl, { maxRedirects: 0 })).status()).toBe(404);
  const redirect = await page.request.get(attUrl, { maxRedirects: 0 });
  expect([redirect.status(), redirect.headers()['cache-control']]).toEqual([302, 'no-store']);
  const download = await page.request.get(attUrl);
  expect([download.status(), download.headers()['content-type'], download.headers()['content-disposition'], await download.text()]).toEqual([
    200, 'application/octet-stream', `attachment; filename="Form 1.pdf"; filename*=UTF-8''Form%201.pdf`, '%PDF-1.7\n%test\n',
  ]);
  expect(rest).toEqual({
    campaignId: expect.any(Number),
    imagePut: 200,
    imageStatus: 'ready',
    served: [200, 'image/png'],
    attPut: 200,
    attStatus: 'ready',
    virusStatus: 'infected',
  });
});
