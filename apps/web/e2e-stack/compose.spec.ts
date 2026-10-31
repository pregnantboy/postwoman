import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';

// The message on the compose sheet (D-121, D-127): what the officer types while the editor loads is
// kept, and images from the allowed hosts show under the app's real CSP.
const API = process.env.API_URL ?? 'http://localhost:3002';

async function draftWith(page: Page, bodyHtml: string) {
  const call = (method: 'POST' | 'PUT', path: string, data: unknown) => page.request.fetch(path, { method, data, headers: { 'x-postwoman-csrf': '1' } });
  const { id } = (await (await call('POST', '/api/campaigns', { name: `Compose ${Date.now()}`, kind: 'standard' })).json()) as { id: number };
  await call('PUT', `/api/campaigns/${id}/message`, { version: 1, subject: 'Hello', bodyHtml });
  return id;
}

test('fast typing while the editor loads loses nothing (D-121, IE-36)', async ({ page }) => {
  // No idle preload, and a slow editor chunk, so the keys arrive while it loads (a low-powered laptop).
  await page.addInitScript(() => (window.requestIdleCallback = () => 0));
  await page.route('**/editor/RichTextEditor*', async (r) => (await new Promise((done) => setTimeout(done, 600)), r.continue()));
  await signIn(page);
  const id = await draftWith(page, '<p>Start</p>');
  await page.goto(`/campaigns/${id}`);
  const body = page.getByRole('textbox', { name: 'Message' });
  await body.waitFor();
  // A slow CPU widens the handoff, as on the low-powered laptops D-121 is for. The old handoff (an effect
  // after paint) failed this on a production build (vite preview) 4 runs in 4; vite dev hides the gap.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await body.focus();
  // ~1.2 s of typing across the 0.6 s load, so keys land before, during and after the handoff.
  await page.keyboard.type(' and keep typing fast through the handoff', { delay: 10 });
  await expect(page.getByRole('toolbar', { name: 'Message formatting' }).getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'false'); // the editor's own
  await expect(body).toHaveText('Start and keep typing fast through the handoff');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await expect(page.getByText(/^Saved at /)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Message' })).toHaveText('Start and keep typing fast through the handoff');
});

test("an image from an allowed host shows on the sheet under the app's CSP (D-127)", async ({ page }) => {
  // vite's dev server sends no CSP. The page gets the api's own img-src, the directive under test (the
  // rest would block vite's inline dev scripts; the built app gets all of it from the api in AWS, S-014).
  const csp = (await (await page.request.get(`${API}/health`)).headersArray())
    .find((h) => h.name.toLowerCase() === 'content-security-policy')!
    .value.split(';')
    .find((d) => d.trim().startsWith('img-src'))!;
  await page.route(/\/campaigns\/\d+$/, async (r) => {
    if (r.request().resourceType() !== 'document') return r.continue();
    const res = await r.fetch();
    await r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': csp } });
  });
  // The image itself, so the test needs no internet; the browser only asks for it if the CSP allows it.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  let asked = 0;
  await page.route('https://file.go.gov.sg/**', (r) => (asked++, r.fulfill({ body: png, contentType: 'image/png' })));
  const blocked: string[] = [];
  page.on('console', (m) => /Content Security Policy/.test(m.text()) && blocked.push(m.text()));
  await signIn(page);
  const id = await draftWith(page, '<p>Our crest:</p><p><img src="https://file.go.gov.sg/crest.png" alt="Crest"></p>');
  await page.goto(`/campaigns/${id}`);
  const img = page.getByRole('img', { name: 'Crest' });
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1);
  expect(asked).toBeGreaterThan(0);
  expect(blocked.filter((t) => t.includes('file.go.gov.sg'))).toEqual([]);
});
