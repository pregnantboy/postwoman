import { expect, test } from '@playwright/test';
import { ports } from '../ports.js';
import { signIn } from './signin.js';

// FE-140 on the local stack (S-138, S-036): the editor's own upload path, end to end. The browser PUTs with the signed
// headers to SeaweedFS, the fake scanner and worker-jobs take each file to ready or infected, the editor swaps the
// "Checking…" box for the picture, the attachment link downloads through /a/, and an EICAR file is flagged.
// Run with docker compose up and `pnpm --filter @postwoman/web e2e:stack editor-uploads`.
// Attachment links are `${APP_ORIGIN}/a/<id>`, and the editor only treats a link on its own origin as an attachment
// (file-status.ts). In AWS the page and APP_ORIGIN are one origin; locally that is the api serving the built app, so this
// spec runs there whatever WEB_URL is.
test.use({ baseURL: `http://localhost:${ports.api}` });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

test('the editor uploads an image and attaches files; the scan decides what they show', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill('Editor uploads e2e');
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('heading', { level: 1, name: 'Editor uploads e2e' }).waitFor();

  const toolbar = page.getByRole('toolbar', { name: 'Message formatting' });
  const body = page.getByRole('textbox', { name: 'Message' });
  await page.getByRole('button', { name: 'Image', exact: true }).first().click(); // the idle toolbar's: wakes the editor, then opens
  const dialog = page.getByRole('dialog', { name: 'Add image' });
  await dialog.locator('input[type=file]').setInputFiles({ name: 'crest.png', mimeType: 'image/png', buffer: PNG });
  await dialog.getByLabel('Alt text', { exact: true }).fill('Crest');
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await expect(dialog).toBeHidden();
  // Checking, then the picture itself, loaded from FILES_PUBLIC_ORIGIN.
  const img = body.locator('img[alt="Crest"]');
  await expect(img).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(1);

  const attach = async (name: string, buffer: Buffer) => {
    const chooser = page.waitForEvent('filechooser');
    await toolbar.getByRole('button', { name: 'Attach file' }).click();
    await (await chooser).setFiles({ name, mimeType: 'application/octet-stream', buffer });
  };
  await body.press('End');
  await attach('Form 1.pdf', Buffer.from('%PDF-1.7\n%test\n'));
  const link = body.getByRole('link', { name: 'Form 1.pdf' });
  await expect(link).toBeVisible();
  await expect(body).not.toContainText('checking for viruses', { timeout: 30_000 });
  const href = await link.getAttribute('href');
  const download = await page.request.get(href!);
  expect([download.status(), download.headers()['content-type'], await download.text()]).toEqual([200, 'application/octet-stream', '%PDF-1.7\n%test\n']);

  await body.press('End');
  await attach('notes.txt', Buffer.from(EICAR));
  await page.mouse.click(5, 400); // leave the body, so its flag shows (D-124 (4))
  await expect(page.getByText('notes.txt has a virus. It was deleted. Remove it from the message.').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Fix the flagged section first: Message.')).toBeVisible();
});
