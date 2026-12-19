import { expect, test } from '@playwright/test';
import { signIn } from './signin.js';
import { ports } from '../ports.js';

// S-040 part 1 (FE-28): the browser PUTs a CSV straight to the uploads bucket (local SeaweedFS)
// with the api's presigned URL, cross-origin with CORS, then starts the import. The Recipients step
// UI comes with FE-30; this drives the same calls from the page.
test('a browser uploads a CSV with a presigned PUT and starts the import', async ({ page }) => {
  await signIn(page);
  const result = await page.evaluate(async () => {
    const api = (path: string, body: unknown) =>
      fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-postwoman-csrf': '1' }, body: JSON.stringify(body) });
    const { id } = await (await api('/api/campaigns', { name: 'Upload e2e', kind: 'standard' })).json();
    const file = new File(['recipient,name\nann@example.com,Ann\n'], 'Flu list.csv', { type: 'application/vnd.ms-excel' });
    const presign = await api(`/api/campaigns/${id}/upload`, { filename: file.name, size: file.size });
    const { url, key } = await presign.json();
    // text/csv, not file.type: Windows with Excel reports .csv as application/vnd.ms-excel (infra.md §1.1).
    const put = await fetch(url, { method: 'PUT', headers: { 'content-type': 'text/csv' }, body: file });
    const started = await api(`/api/campaigns/${id}/imports`, { key, filename: file.name });
    return { presign: presign.status, origin: new URL(url).origin, put: put.status, started: started.status, body: await started.json() };
  });
  expect(result).toEqual({
    presign: 200,
    origin: `http://localhost:${ports.s3}`,
    put: 200,
    started: 201,
    body: { id: expect.any(Number), filename: 'Flu list.csv', status: 'processing' },
  });
});
