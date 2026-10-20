import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';

// FE-30: the Recipients step's upload states on the real stack (J3; mockups/recipients-step.html;
// accessibility.md "Upload, checking and test send"). Screenshots go to ux-review/fe-30-*.png (gitignored).
const axe = async (page: Page) =>
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
const shot = async (page: Page, name: string) => {
  mkdirSync('ux-review', { recursive: true });
  await page.screenshot({ path: `ux-review/fe-30-${name}.png`, fullPage: true });
};
const csv = (name: string, text: string) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });

async function recipientsStep(page: Page) {
  await signIn(page);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create a campaign' });
  await dialog.getByRole('textbox', { name: 'Campaign name' }).fill('Recipients e2e');
  await dialog.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('navigation', { name: 'Campaign steps' }).getByRole('link', { name: /Recipients/ }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Upload a file' })).toBeVisible();
}
const fileInput = (page: Page) => page.locator('input[type=file]');

test('upload a CSV, see it checked, leave and come back, replace it', async ({ page }) => {
  await recipientsStep(page);
  await expect(page.getByText('Your file needs a column named recipient with email addresses. Add more columns')).toBeVisible();
  // "Choose file" is the only tab stop for picking a file; the input is out of the tab order (2.5.7).
  await expect(fileInput(page)).toHaveAttribute('tabindex', '-1');
  await axe(page);
  await shot(page, 'idle');

  await fileInput(page).setInputFiles(csv('flu-oct.csv', 'Recipient,name\nann@example.com,Ann\nbob@example.com,Bob\nnot-an-email,Cat\n'));
  // Uploading and checking are quick on a 3-row file; the step ends on the checked file.
  await expect(page.getByRole('heading', { level: 2, name: 'flu-oct.csv' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('3 rows')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Recipients checked.' })).toBeAttached();
  await axe(page);
  await shot(page, 'ready');

  // The state is the server's: leaving and coming back shows the same file.
  await page.getByRole('navigation', { name: 'Campaign steps' }).getByRole('link', { name: /Message/ }).click();
  await page.getByRole('navigation', { name: 'Campaign steps' }).getByRole('link', { name: /Recipients/ }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'flu-oct.csv' })).toBeVisible();

  await page.getByRole('button', { name: 'Upload a different file' }).click();
  await expect(page.getByText('This campaign keeps using flu-oct.csv (3 recipients) until your new file is checked.')).toBeVisible();
  await axe(page);
  await shot(page, 'replace');
  // A replacement with no rows fails on the server; the old file stays.
  await fileInput(page).setInputFiles(csv('empty-v2.csv', 'recipient,name\n\n'));
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('empty-v2.csv has no recipients', { timeout: 20_000 });
  await expect(alert).toContainText('The campaign still uses flu-oct.csv.');
  await axe(page);
  await shot(page, 'err-server-no-rows');
  await page.getByRole('button', { name: 'Keep flu-oct.csv' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'flu-oct.csv' })).toBeFocused();
});

test('errors the browser finds take focus and name the fix', async ({ page }) => {
  await recipientsStep(page);
  await fileInput(page).setInputFiles({ name: 'flu-oct.xlsx', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('x') });
  const excel = page.locator('[data-slot=alert]');
  await expect(excel).toContainText('flu-oct.xlsx is an Excel file');
  await expect(excel).toBeFocused();
  await axe(page);
  await shot(page, 'err-excel');

  await fileInput(page).setInputFiles(csv('flu-oct.csv', 'Email,Name,Clinic\na@b.sg,A,Bedok\n'));
  await expect(excel).toContainText("We couldn't find a recipient column");
  await expect(excel).toContainText('Your columns are: Email, Name, Clinic.');
  await expect(excel).toBeFocused();
  await shot(page, 'err-column');

  await fileInput(page).setInputFiles(csv('report.pdf', '%PDF'));
  await expect(excel).toContainText("report.pdf isn't a CSV file");
  // Picking a good file after an error still works.
  await fileInput(page).setInputFiles(csv('ok.csv', 'recipient\na@b.sg\n'));
  await expect(page.getByRole('heading', { level: 2, name: 'ok.csv' })).toBeVisible({ timeout: 20_000 });
});

test('the sample file has recipient and the officer address', async ({ page }) => {
  await recipientsStep(page);
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download a sample file with your columns (CSV)' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('postwoman_sample.csv');
  const text = await (await file.createReadStream()).toArray();
  expect(Buffer.concat(text).toString()).toMatch(/^recipient\r\ne2e-.+@open\.gov\.sg\r\n$/);
});

test('uploading shows progress with Cancel; checking shows the count and survives a reload', async ({ page }) => {
  await recipientsStep(page);
  // Hold the PUT to S3 so the uploading state stays on screen.
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  // The cancelled request is gone by the time it's released, so continuing it may throw.
  await page.route('http://localhost:8333/**', async (route) => (await held, route.continue().catch(() => undefined)));
  await fileInput(page).setInputFiles(csv('flu-oct.csv', `recipient\n${'a@b.sg\n'.repeat(20_000)}`));
  await expect(page.getByRole('heading', { level: 2, name: 'Uploading your file' })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Uploading flu-oct.csv' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Uploading flu-oct.csv.' })).toBeAttached();
  await axe(page);
  await shot(page, 'uploading');
  await page.getByRole('button', { name: 'Cancel upload' }).click();
  // Cancel took away the focused button; focus goes to the new state's heading, not body.
  await expect(page.getByRole('heading', { level: 2, name: 'Upload a file' })).toBeFocused();
  release();
  await page.unroute('http://localhost:8333/**');

  // The server says a file is being checked: the step shows the count, also after a reload.
  const checking = { id: 1, filename: 'flu-oct.csv', status: 'processing', rowCount: 7100, error: null, columns: [], createdAt: new Date().toISOString() };
  await page.route('**/api/campaigns/*/recipients', (route) => route.fulfill({ json: { ready: null, pending: checking, fields: ['name'] } }));
  await page.reload();
  await expect(page.getByRole('heading', { level: 2, name: 'Checking your file' })).toBeVisible();
  await expect(page.getByText('Checking rows… 7,100 checked so far')).toBeVisible();
  await axe(page);
  await shot(page, 'checking');
});
