import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import type { FileState } from '@postwoman/contracts';
import { expect, test, type Locator, type Page } from '@playwright/test';

// FE-140: upload an image or attach a file in the editor (S-138, S-036; UX-72 editor.html image-chosen, image-big,
// image-type, image-limit, drop, uploading, checking, infected, attach-checking, attach-ready, attach-unsupported,
// attach-type; SA-67 §3-§7), api and bucket mocked. Checks words, focus, axe, that an uploaded image is never fetched
// before it's ready (SA-67 §6), and shoots at 1280 and 320 (SCREENSHOTS=1). The real PUT, scan and /a/ download are in
// the stack spec (files.spec.ts, FE-138).

const T0 = Date.parse('2026-10-30T10:56:00+08:00');
const iso = (ms: number) => new Date(ms).toISOString();
const FILES = 'http://files.test/attachments';
const IMG = '0f8fad5b-d9cb-469f-a165-70867728950e';
const ATT = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
// A 1×1 PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

async function axe(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).exclude('iframe').analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target.join(' ')).join(', ')}`)).toEqual([]);
}
/** `at`: scrolled into view at 320, so the phone shot shows it. */
async function shot(page: Page, name: string, at?: Locator) {
  await axe(page);
  await page.setViewportSize({ width: 320, height: 900 });
  await at?.scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${name} reflows at 320 px` }).toBe(320);
  if (process.env.SCREENSHOTS) {
    mkdirSync('ux-review', { recursive: true });
    await page.screenshot({ path: `ux-review/fe140-${name}-320.png` });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.screenshot({ path: `ux-review/fe140-${name}-1280.png` });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
}

/** Campaign 7, a draft with recipients and `body`; files answer from `state.files`, presigns from `state.presign`. */
async function campaign(page: Page, body = '<p>Dear Tan Ah Kow,</p>') {
  const state = {
    files: {} as Record<string, Partial<FileState>>,
    presign: 201 as number | 'rate_limited',
    put: 200 as number | 'abort',
    puts: [] as { type: string | undefined }[],
    filesFetched: [] as string[],
    saved: body,
  };
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.clock.install({ time: T0 });
  page.on('request', (r) => r.url().startsWith(FILES) && state.filesFetched.push(r.url()));
  await page.route('/api/**', (r) => r.fulfill({ status: 404, json: { code: 'not_found', message: 'Not found' } }));
  await page.route('/api/auth/session', (r) => r.fulfill({ json: { user: { id: 1, email: 'officer@example.gov.sg' } } }));
  await page.route('/api/campaigns/7', (r) =>
    r.fulfill({
      json: {
        id: 7, name: 'Flu jab reminder, Oct 2026', kind: 'standard', status: 'draft', version: 2, updatedAt: iso(T0), scheduledAt: null, bccMe: false, filesOrigin: FILES,
        message: { fromName: 'Ministry of Health', subject: 'Your free flu jab is ready', previewText: null, bodyHtml: state.saved, replyTo: null },
        sender: { address: 'info@mail.postman.gov.sg', via: 'via Postman' }, officerEmail: 'officer@example.gov.sg',
        lastTest: { status: 'current', sentAt: iso(T0 - 600_000), to: ['officer@example.gov.sg'], rowNo: 2 },
      },
    }),
  );
  await page.route('/api/campaigns/7/message', (r) => {
    state.saved = (r.request().postDataJSON() as { bodyHtml?: string }).bodyHtml ?? state.saved;
    return r.fulfill({ json: { version: 3, updatedAt: iso(T0), testStatus: 'current', message: r.request().postDataJSON() } });
  });
  await page.route('/api/campaigns/7/recipients', (r) =>
    r.fulfill({ json: { target: { type: 'import' }, ready: { id: 1, filename: 'flu-oct.csv', status: 'ready', rowCount: 3, error: null, columns: ['recipient'], emptyCounts: {}, createdAt: iso(T0) }, pending: null, fields: [] } }),
  );
  await page.route('/api/campaigns/7/recipients/review', (r) =>
    r.fulfill({ json: { importId: 1, listId: null, filename: 'flu-oct.csv', rowCount: 3, keepDuplicates: false, counts: { willReceive: 3, invalid: 0, duplicate: 0, unsubscribed: 0, blacklisted: 0 }, fields: [], otherColumns: [], invalidRows: [], firstRows: [] } }),
  );
  await page.route('/api/campaigns/7/files', (r) => {
    const req = r.request().postDataJSON() as { kind: 'image' | 'attachment'; filename: string; size: number; contentType: string };
    if (state.presign === 'rate_limited') return r.fulfill({ status: 429, json: { code: 'rate_limited', message: '', retryAt: T0 + 3_600_000 } });
    const id = req.kind === 'image' ? IMG : ATT;
    const publicUrl = req.kind === 'image' ? `${FILES}/images/${IMG}.png` : `${new URL(r.request().url()).origin}/a/${ATT}`;
    state.files[id] ??= { id, kind: req.kind, name: req.filename, size: req.size, status: 'pending', publicUrl };
    return r.fulfill({ status: 201, json: { fileId: id, url: `${new URL(r.request().url()).origin}/put/${id}`, headers: { 'content-type': req.contentType }, expiresAt: iso(T0 + 300_000), publicUrl } });
  });
  await page.route('/put/**', (r) => {
    state.puts.push({ type: r.request().headers()['content-type'] });
    return state.put === 'abort' ? r.abort('connectionreset') : r.fulfill({ status: state.put, body: '' });
  });
  await page.route('/api/files/*', (r) => {
    const f = state.files[r.request().url().split('/').pop()!];
    return f ? r.fulfill({ json: f }) : r.fulfill({ status: 404, json: { code: 'not_found', message: '' } });
  });
  await page.route(`${FILES}/**`, (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  await page.goto('/campaigns/7');
  return state;
}
const toolbar = (page: Page) => page.getByRole('toolbar', { name: 'Message formatting' });
/** Wakes the editor through the idle toolbar's button, as an officer would. */
async function tool(page: Page, name: string) {
  await page.getByRole('button', { name, exact: true }).first().click();
  await expect(toolbar(page).getByRole('button', { name, exact: true })).toBeVisible();
}
const sendWhy = (page: Page) => page.getByText(/^(Wait for the virus check|Fix the flagged section)/);

test('upload an image: chosen, uploading, checking, then the picture; never fetched before it is clean (image-chosen, checking)', async ({ page }) => {
  const state = await campaign(page);
  await tool(page, 'Image');
  const dialog = page.getByRole('dialog', { name: 'Add image' });
  await expect(dialog.getByRole('button', { name: 'Choose image' })).toBeVisible();
  await expect(dialog.getByText('PNG, JPEG or GIF, up to 5 MB')).toBeVisible();
  await shot(page, 'image-add');
  await dialog.locator('input[type=file]').setInputFiles({ name: 'flu-poster.png', mimeType: 'image/png', buffer: PNG });
  await expect(dialog).toContainText('flu-poster.png, 1 KB');
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await expect(dialog.getByText('Describe the image, or tick "The image is decorative".')).toBeVisible();
  await dialog.getByLabel('Alt text', { exact: true }).fill('Flu jab poster');
  await expect(dialog.getByText('Describe the image, or tick "The image is decorative".')).toBeHidden(); // typing is the fix
  await shot(page, 'image-chosen');
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await expect(dialog).toBeHidden();

  const box = page.getByRole('img', { name: 'flu-poster.png, checking for viruses' });
  await expect(box).toHaveText('Checking flu-poster.png for viruses…');
  await expect(sendWhy(page)).toHaveText('Wait for the virus check on flu-poster.png.');
  expect(state.puts).toEqual([{ type: 'image/png' }]); // exactly the signed type (SA-67 §3)
  await shot(page, 'checking');
  expect(state.filesFetched).toEqual([]);

  state.files[IMG]!.status = 'ready';
  await page.clock.runFor(2_100);
  await expect(page.locator(`img[src="${FILES}/images/${IMG}.png"]`)).toBeVisible();
  await expect(box).toBeHidden();
  await expect(sendWhy(page)).toBeHidden();
  // The stored body holds only the plain image: the boxes were the view's.
  await expect.poll(() => state.saved).toContain(`<img src="${FILES}/images/${IMG}.png" alt="Flu jab poster"`);
  expect(state.saved).not.toContain('Checking');
});

test('an image that fails its check is the flagged box, and Message is flagged (infected)', async ({ page }) => {
  const state = await campaign(page);
  await tool(page, 'Image');
  const dialog = page.getByRole('dialog', { name: 'Add image' });
  await dialog.locator('input[type=file]').setInputFiles({ name: 'flu-poster.png', mimeType: 'image/png', buffer: PNG });
  await dialog.getByLabel('Alt text', { exact: true }).fill('Flu jab poster');
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await expect(page.getByRole('img', { name: 'flu-poster.png, checking for viruses' })).toBeVisible();
  state.files[IMG]!.status = 'infected';
  await page.clock.runFor(2_100);
  await expect(page.getByRole('img', { name: 'flu-poster.png, has a virus' })).toBeVisible();
  await page.mouse.click(5, 400); // out of the body: its flag waits until then (D-124 (4))
  await expect(page.getByText('flu-poster.png has a virus. It was deleted. Remove it from the message.').first()).toBeVisible();
  await expect(sendWhy(page)).toHaveText('Fix the flagged section first: Message.');
  await shot(page, 'infected', page.getByRole('img', { name: 'flu-poster.png, has a virus' }));
  expect(state.filesFetched).toEqual([]);
});

test('images refused before upload: too big, not PNG/JPEG/GIF, and the daily limit (image-big, image-type, image-limit)', async ({ page }) => {
  const state = await campaign(page);
  await tool(page, 'Image');
  const dialog = page.getByRole('dialog', { name: 'Add image' });
  const input = dialog.locator('input[type=file]');
  await input.setInputFiles({ name: 'flu-poster.png', mimeType: 'image/png', buffer: Buffer.alloc(Math.round(7.2 * 1024 * 1024)) });
  await expect(dialog.getByRole('alert')).toHaveText('flu-poster.png is 7.2 MB. Images can be up to 5 MB.');
  await shot(page, 'image-big');
  await input.setInputFiles({ name: 'flu-poster.webp', mimeType: 'image/webp', buffer: PNG });
  await expect(dialog.getByRole('alert')).toHaveText('flu-poster.webp isn’t a PNG, JPEG or GIF.');
  await shot(page, 'image-type');
  state.presign = 'rate_limited';
  await input.setInputFiles({ name: 'flu-poster.png', mimeType: 'image/png', buffer: PNG });
  await dialog.getByLabel('Alt text', { exact: true }).fill('Flu jab poster');
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('You’ve uploaded 100 images today, the most for one day. Try again tomorrow, or use an image address.');
  await expect(dialog.getByRole('button', { name: 'Choose image' })).toBeFocused();
  await shot(page, 'image-limit');
  // The address path still works (S-033).
  await dialog.getByText('Use an image address instead').click();
  await dialog.getByLabel('Image address').fill('https://file.go.gov.sg/flu-poster-2026.png');
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await expect(dialog).toBeHidden();
  expect(state.puts).toEqual([]);
});

test('attach a file: the link at the cursor, checking, then ready; refused types; one that can’t be checked (attach-*)', async ({ page }) => {
  const state = await campaign(page);
  await tool(page, 'Bold'); // wakes the editor
  await page.getByRole('textbox', { name: 'Message' }).press('End');
  const choose = page.waitForEvent('filechooser');
  await toolbar(page).getByRole('button', { name: 'Attach file' }).click();
  await (await choose).setFiles({ name: 'clinic-map.zip', mimeType: 'application/zip', buffer: PNG });
  const refused = page.getByRole('alert').filter({ hasText: 'clinic-map.zip can’t be attached. Attach a PDF, Office, image, CSV or text file.' });
  await expect(refused).toBeVisible();
  await expect(refused.locator('svg')).toHaveCount(1); // the error icon, not colour alone
  await shot(page, 'attach-type');

  const again = page.waitForEvent('filechooser');
  await toolbar(page).getByRole('button', { name: 'Attach file' }).click();
  await (await again).setFiles({ name: 'clinic-map.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n') });
  const link = page.getByRole('textbox', { name: 'Message' }).getByRole('link', { name: 'clinic-map.pdf' });
  await expect(link).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Message' })).toContainText('clinic-map.pdf, checking for viruses… (1 KB)');
  expect(state.puts).toEqual([{ type: 'application/octet-stream' }]); // attachments always (IE-58)
  await expect(sendWhy(page)).toHaveText('Wait for the virus check on clinic-map.pdf.');
  await shot(page, 'attach-checking');

  state.files[ATT]!.status = 'ready';
  await page.clock.runFor(2_100);
  await expect(page.getByRole('textbox', { name: 'Message' })).toContainText('clinic-map.pdf (1 KB)');
  await expect(sendWhy(page)).toBeHidden();
  await shot(page, 'attach-ready');
  // Stored as legacy's plain link: no paperclip, no status words.
  await expect.poll(() => state.saved).toMatch(new RegExp(`<a href="[^"]+/a/${ATT}">clinic-map\\.pdf</a> \\(1 KB\\)`));

  state.files[ATT]!.status = 'unsupported';
  await page.reload();
  await expect(page.getByText('clinic-map.pdf couldn’t be checked for viruses, so it can’t be used. Password-protected files can’t be checked. Remove it from the message.').first()).toBeVisible();
  await shot(page, 'attach-unsupported');
});

test('a stopped upload takes the image out again and says so', async ({ page }) => {
  const state = await campaign(page);
  state.put = 'abort';
  await tool(page, 'Image');
  const dialog = page.getByRole('dialog', { name: 'Add image' });
  await dialog.locator('input[type=file]').setInputFiles({ name: 'flu-poster.png', mimeType: 'image/png', buffer: PNG });
  await dialog.getByLabel('Alt text', { exact: true }).fill('Flu jab poster');
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'The upload of flu-poster.png stopped. Check your connection, then upload it again.' })).toBeVisible();
  await expect(page.getByRole('img', { name: /flu-poster\.png/ })).toHaveCount(0);
  await expect.poll(() => state.saved).not.toContain(IMG);
});

test('drop an image on the message: Add image opens with it chosen (drop)', async ({ page }) => {
  await campaign(page);
  await tool(page, 'Bold');
  const body = page.getByRole('textbox', { name: 'Message' });
  const dt = await page.evaluateHandle((bytes) => {
    const d = new DataTransfer();
    d.items.add(new File([new Uint8Array(bytes)], 'flu-poster.png', { type: 'image/png' }));
    return d;
  }, [...PNG]);
  // A drag sends dragover again and again; the first can land while the editor is still settling.
  await expect(async () => {
    await body.dispatchEvent('dragover', { dataTransfer: dt });
    await expect(page.getByText('Drop to upload')).toBeVisible({ timeout: 500 });
  }).toPass();
  await shot(page, 'drop', page.getByText('Drop to upload'));
  await body.dispatchEvent('drop', { dataTransfer: dt });
  const dialog = page.getByRole('dialog', { name: 'Add image' });
  await expect(dialog).toContainText('flu-poster.png, 1 KB');
  await expect(page.getByText('Drop to upload')).toBeHidden();
});

test('a saved body with an image still being checked: the idle body shows the box and fetches nothing', async ({ page }) => {
  const state = await campaign(page, `<p>Dear Tan Ah Kow,</p><p><img src="${FILES}/images/${IMG}.png" alt="Flu jab poster"></p>`);
  state.files[IMG] = { id: IMG, kind: 'image', name: 'flu-poster.png', size: 820_000, status: 'pending', publicUrl: `${FILES}/images/${IMG}.png` };
  await page.reload();
  await expect(page.getByRole('img', { name: 'flu-poster.png, checking for viruses' })).toBeVisible();
  await expect(sendWhy(page)).toHaveText('Wait for the virus check on flu-poster.png.');
  await page.clock.runFor(4_100);
  expect(state.filesFetched).toEqual([]);
  state.files[IMG]!.status = 'ready';
  await page.clock.runFor(2_100);
  await expect(page.locator(`img[src="${FILES}/images/${IMG}.png"]`)).toBeVisible();
});

test('Attach file on the toolbar before the editor has loaded still opens the file chooser', async ({ page }) => {
  await campaign(page);
  const choose = page.waitForEvent('filechooser', { timeout: 10_000 });
  await page.getByRole('button', { name: 'Attach file' }).first().click();
  await (await choose).setFiles({ name: 'clinic-map.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n') });
  await expect(page.getByRole('textbox', { name: 'Message' }).getByRole('link', { name: 'clinic-map.pdf' })).toBeVisible();
});

test('an image Postman removed is flagged in D-205’s words', async ({ page }) => {
  const state = await campaign(page, `<p>Dear Tan Ah Kow,</p><p><img src="${FILES}/images/${IMG}.png" alt="Flu jab poster"></p>`);
  state.files[IMG] = { id: IMG, kind: 'image', name: 'flu-poster.png', size: 820_000, status: 'removed', publicUrl: `${FILES}/images/${IMG}.png` };
  await page.reload();
  await expect(page.getByRole('img', { name: 'flu-poster.png, removed by Postman' })).toBeVisible();
  await expect(page.getByText('flu-poster.png was removed by Postman and can’t be used. Remove it from the message.').first()).toBeVisible();
  await expect(sendWhy(page)).toHaveText('Fix the flagged section first: Message.');
  expect(state.filesFetched).toEqual([]);
});
