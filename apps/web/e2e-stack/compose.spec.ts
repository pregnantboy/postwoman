import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';

// The message on the compose sheet (D-121, D-127): what the officer types while the editor loads is
// kept, and images from the allowed hosts show under the app's real CSP.

async function draftWith(page: Page, bodyHtml: string) {
  const call = (method: 'POST' | 'PUT', path: string, data: unknown) => page.request.fetch(path, { method, data, headers: { 'x-postwoman-csrf': '1' } });
  const { id } = (await (await call('POST', '/api/campaigns', { name: `Compose ${Date.now()}`, kind: 'standard' })).json()) as { id: number };
  await call('PUT', `/api/campaigns/${id}/message`, { version: 1, subject: 'Hello', bodyHtml });
  return id;
}

test('fast typing while the editor loads loses nothing (D-121, IE-36)', async ({ page }) => {
  // No idle preload, and a slow editor chunk, so the keys arrive while it loads (a low-powered laptop).
  await page.addInitScript(() => (window.requestIdleCallback = () => 0));
  await page.route(/\/RichTextEditor[-.][^/]*$/, async (r) => (await new Promise((done) => setTimeout(done, 600)), r.continue()));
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
  await expect(page.getByText(/^Saved$/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Message' })).toHaveText('Start and keep typing fast through the handoff');
});

/** The editor chunk held until `release()`, and no idle preload, so everything happens while it loads. */
async function heldEditor(page: Page) {
  let release!: () => void;
  const held = new Promise<void>((done) => (release = done));
  await page.addInitScript(() => (window.requestIdleCallback = () => 0));
  await page.route(/\/RichTextEditor[-.][^/]*$/, async (r) => (await held, r.continue()));
  return release;
}
const toolbarReady = (page: Page) =>
  expect(page.getByRole('toolbar', { name: 'Message formatting' }).getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', /true|false/);

test('Enter, Backspace and a paste before the editor loads apply in order (D-128 (1))', async ({ page }) => {
  const release = await heldEditor(page);
  await signIn(page);
  await page.goto(`/campaigns/${await draftWith(page, '<p>Start</p>')}`);
  const body = page.getByRole('textbox', { name: 'Message' });
  await body.focus();
  await page.keyboard.type(' one');
  await page.keyboard.press('Enter');
  await page.keyboard.type('twoo');
  await page.keyboard.press('Backspace');
  await body.evaluate((el) => {
    const data = new DataTransfer();
    data.setData('text/plain', ' pasted');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(page.getByText('Loading editor…')).toBeVisible();
  release();
  await toolbarReady(page);
  await expect(body.locator('p')).toHaveText(['Start one', 'two pasted']);
  await expect(body).toBeFocused();
});

test('text composed with an IME while the editor loads is kept (D-129)', async ({ page }) => {
  const release = await heldEditor(page);
  await signIn(page);
  await page.goto(`/campaigns/${await draftWith(page, '<p>Start</p>')}`);
  const body = page.getByRole('textbox', { name: 'Message' });
  await body.focus();
  // A real composition through Chromium's input pipeline: compositionstart/update, then the committed text.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.imeSetComposition', { text: 'ni', selectionStart: 2, selectionEnd: 2 });
  await cdp.send('Input.imeSetComposition', { text: 'nihao', selectionStart: 5, selectionEnd: 5 });
  await cdp.send('Input.insertText', { text: '你好' });
  await expect(body).toHaveText('Start'); // nothing half-applied while it loads
  await expect(page.getByText('Loading editor…')).toBeVisible();
  release();
  await toolbarReady(page);
  await expect(body).toHaveText('Start你好');
  await expect(body).toBeFocused();
});

test('Delete, cut and undo before the editor loads change nothing, so nothing reverts (D-128 (1), SA-43)', async ({ page }) => {
  const release = await heldEditor(page);
  await signIn(page);
  await page.goto(`/campaigns/${await draftWith(page, '<p>Start here</p>')}`);
  const body = page.getByRole('textbox', { name: 'Message' });
  await body.focus();
  const selectWord = () =>
    body.evaluate((el) => {
      const text = el.querySelector('p')!.firstChild!;
      getSelection()!.setBaseAndExtent(text, 0, text, 5);
    });
  await selectWord();
  await page.keyboard.press('Delete');
  await selectWord();
  await page.keyboard.press('ControlOrMeta+x');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(body).toHaveText('Start here'); // refused while it loads, never shown as gone
  release();
  await toolbarReady(page);
  await expect(body).toHaveText('Start here');
});

test('a toolbar button pressed before the editor loads runs once it does (D-128 (1))', async ({ page }) => {
  const release = await heldEditor(page);
  await signIn(page);
  await page.goto(`/campaigns/${await draftWith(page, '<p>Start</p>')}`);
  await page.getByRole('toolbar', { name: 'Message formatting' }).getByRole('button', { name: 'Bold' }).click();
  release();
  await toolbarReady(page);
  await expect(page.getByRole('toolbar', { name: 'Message formatting' }).getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.type(' bold');
  await expect(page.getByRole('textbox', { name: 'Message' }).locator('strong')).toHaveText(' bold');
});

test('letters typed on the idle toolbar land in the text; Backspace there deletes nothing', async ({ page }) => {
  const release = await heldEditor(page);
  await signIn(page);
  await page.goto(`/campaigns/${await draftWith(page, '<p>Start</p>')}`);
  await page.getByRole('toolbar', { name: 'Message formatting' }).getByRole('button', { name: /^Text style/ }).focus();
  await page.keyboard.type('abc');
  await page.keyboard.press('Backspace');
  release();
  await toolbarReady(page);
  await expect(page.getByRole('textbox', { name: 'Message' })).toHaveText('Startabc');
});

test('the editor becoming ready never takes focus from where the officer moved on (D-128 (2))', async ({ page }) => {
  const release = await heldEditor(page);
  await signIn(page);
  await page.goto(`/campaigns/${await draftWith(page, '<p>Start</p>')}`);
  await page.getByRole('textbox', { name: 'Message' }).focus(); // wakes it
  const preview = page.getByRole('textbox', { name: /^Preview text/ });
  await preview.focus();
  release();
  await toolbarReady(page);
  await expect(preview).toBeFocused();
  await page.keyboard.type('Still here');
  await expect(preview).toHaveValue('Still here');
});

test("an image from an allowed host shows on the sheet under the app's CSP (D-127)", async ({ page }) => {
  // vite's dev server sends no CSP. The page gets the api's own img-src, the directive under test (the
  // rest would block vite's inline dev scripts; the built app gets all of it from the api in AWS, S-014).
  // Any api answer carries its CSP (helmet, apps/api/src/app.ts); through the web's /api proxy, as the other specs call it.
  const csp = (await (await page.request.get('/api/auth/session')).headersArray())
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
