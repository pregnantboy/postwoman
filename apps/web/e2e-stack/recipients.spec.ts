import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';

// FE-30/31/43: the To view and the To section on the campaign page, on the real stack (J3, D-090,
// D-093; mockups/campaign-page.html #to-*, recipients-step.html; accessibility.md "Upload, checking
// and test send"). Screenshots go to ux-review/fe-43-*.png (gitignored), full page and 1280×720.
// The email preview is an iframe with an empty sandbox (no scripts), which axe can't run inside: it waits
// until the test times out. The page around it is checked; the email itself has its own client checklist.
const axe = async (page: Page) =>
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).exclude('iframe[title="Email preview"]').analyze()).violations).toEqual([]);
const shot = async (page: Page, name: string) => {
  mkdirSync('ux-review', { recursive: true });
  await page.screenshot({ path: `ux-review/fe-43-${name}.png`, fullPage: true });
  const size = page.viewportSize();
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: `ux-review/fe-43-${name}-1280x720.png` });
  if (size) await page.setViewportSize(size);
};
/** The To row on the campaign page, also its focus landing (DESIGN.md Compose window). */
const toSection = (page: Page) => page.locator('#sec-to');
const csv = (name: string, text: string) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });

async function recipientsStep(page: Page) {
  await signIn(page);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create a campaign' });
  await dialog.getByRole('textbox', { name: 'Campaign name' }).fill('Recipients e2e');
  await dialog.getByRole('button', { name: 'Create campaign' }).click();
  await expect(toSection(page)).toContainText('Nobody yet.');
  // ponytail: the To view stays the review surface until ReviewPanel (FE-80) lands.
  await page.goto(`${page.url()}/to`);
  await expect(page.getByRole('heading', { level: 1, name: 'To' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Upload a file' })).toBeVisible();
}
/** Done in the To view returns to the campaign page, focus on the To section (campaign-page.html notes). */
async function done(page: Page) {
  await page.getByRole('link', { name: 'Done' }).first().click();
  await expect(toSection(page)).toBeFocused();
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
  await expect(page.getByRole('status').filter({ hasText: 'Recipients checked. 2 will receive this email.' })).toBeAttached();
  await axe(page);
  await shot(page, 'ready');

  // The state is the server's: back on the page, To is done with the summary; coming back shows the file.
  await done(page);
  await expect(toSection(page)).toContainText('2 recipients from flu-oct.csv');
  await expect(toSection(page)).toContainText('1 row left out');
  await axe(page);
  await toSection(page).getByRole('link', { name: 'Review' }).click();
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
  // Kept on the server (D-087): the error doesn't come back after a reload.
  await page.reload();
  await expect(page.getByRole('heading', { level: 2, name: 'flu-oct.csv' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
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
  expect(file.suggestedFilename()).toBe('postman_sample.csv');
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
  const checking = { id: 1, filename: 'flu-oct.csv', status: 'processing', rowCount: 7100, error: null, columns: [], emptyCounts: {}, createdAt: new Date().toISOString() };
  await page.route('**/api/campaigns/*/recipients', (route) => route.fulfill({ json: { ready: null, pending: checking, fields: ['name'] } }));
  await page.reload();
  await expect(page.getByRole('heading', { level: 2, name: 'Checking your file' })).toBeVisible();
  await expect(page.getByText('Checking rows… 7,100 checked so far')).toBeVisible();
  await axe(page);
  await shot(page, 'checking');
});

test('review: tiles, invalid rows, keep repeated addresses, field check, find', async ({ page }) => {
  await recipientsStep(page);
  // The message uses {{name}} and {{clinic}}; the file has name but no clinic (D-083 (1)).
  const campaignId = Number(/campaigns\/(\d+)/.exec(page.url())![1]);
  await page.evaluate(async (id) => {
    const { version } = await (await fetch(`/api/campaigns/${id}`)).json();
    await fetch(`/api/campaigns/${id}/message`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', 'x-postwoman-csrf': '1' },
      body: JSON.stringify({ version, bodyHtml: '<p>Hi {{name}}, see you at {{clinic}}</p>' }),
    });
  }, campaignId);
  await page.reload();
  await expect(page.getByText('a column for each field in your message: name, clinic.')).toBeVisible();

  const file = ['recipient,name,phone', 'ann@example.com,Ann,1', 'bob@example.com,,2', 'ann@example.com,Ann again,3', 'not-an-email,=SUM(1),4', ',Nobody,5'].join('\n');
  await fileInput(page).setInputFiles(csv('flu-oct.csv', file));
  const who = page.getByRole('region', { name: 'Who will get this email' });
  await expect(who).toBeVisible({ timeout: 20_000 });
  const tile = (title: string | RegExp) => who.locator('div', { has: page.getByText(title, { exact: true }) }).last();
  await expect(tile('Will receive this email')).toContainText('2');
  await expect(tile('Invalid addresses')).toContainText('2');
  await expect(tile('Repeated addresses removed')).toContainText('1');
  await expect(tile('Unsubscribed')).toContainText('None in your file.');
  await expect(page.getByRole('status').filter({ hasText: 'Recipients checked. 2 will receive this email.' })).toBeAttached();
  await axe(page);
  await shot(page, 'review');

  await page.getByRole('button', { name: 'View 2 invalid addresses' }).click();
  await expect(page.getByRole('button', { name: 'Hide invalid addresses' })).toHaveAttribute('aria-expanded', 'true');
  const invalid = page.locator('#invalid-rows');
  await expect(invalid.getByRole('row')).toHaveText([/Row\s*recipient\s*Why we can't send/, /5\s*not-an-email\s*Not a valid email address/, /6\s*empty\s*No email address/]);
  const download = page.waitForEvent('download');
  await invalid.getByRole('link', { name: 'Download 2 invalid rows (CSV)' }).click();
  const csvText = Buffer.concat(await (await (await download).createReadStream()).toArray()).toString();
  expect(csvText).toBe("row,recipient,name,phone,reason\r\n5,not-an-email,'=SUM(1),4,Not a valid email address\r\n6,,Nobody,5,No email address\r\n");
  await axe(page);
  await shot(page, 'review-invalid');

  await page.getByRole('checkbox', { name: 'Keep repeated addresses' }).check();
  await expect(page.getByRole('status').filter({ hasText: /^3 will receive this email\.$/ })).toBeAttached();
  await expect(tile('Repeated addresses kept')).toContainText('1');
  await shot(page, 'review-dupes');
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Keep repeated addresses' })).toBeChecked();

  const fields = page.getByRole('region', { name: 'Fields in your message' });
  await expect(fields).toContainText('name found, but 1 row is empty.');
  await expect(fields).toContainText("clinic missing. Your message uses {{clinic}}, but your file has no clinic column.");
  await expect(fields).toContainText('Other columns in your file, not used in the message: phone.');

  const find = page.getByRole('searchbox', { name: 'Find a recipient' });
  await find.fill('BOB@example.com');
  await page.getByRole('button', { name: 'Find' }).click();
  await expect(page.getByRole('status').filter({ hasText: '1 row matches "BOB@example.com".' })).toBeVisible();
  await axe(page);
  await shot(page, 'review-find');
  // Every row is found, with its status (D-088).
  await find.fill('5');
  await page.getByRole('button', { name: 'Find' }).click();
  await expect(page.getByRole('row', { name: /not-an-email/ })).toContainText('Invalid: not a valid email address');
  await find.fill('9');
  await page.getByRole('button', { name: 'Find' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'flu-oct.csv has no row 9.' })).toBeVisible();
  await shot(page, 'review-nomatch');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(find).toBeFocused();
  await shot(page, 'review');
  // On the page, the missing field flags To and names it in the Send reason (D-093 (5), SA-29 S1).
  await done(page);
  await expect(toSection(page).getByText("Message uses {{clinic}}, which isn't in your recipients.")).toBeVisible();
  await expect(page.getByText(/^Fix the flagged section first: To\./)).toBeVisible();
  await axe(page);
  await shot(page, 'page-to-flagged');
});

test('the To section: no one can receive it; checking and failed files block sending', async ({ page }) => {
  await recipientsStep(page);
  await fileInput(page).setInputFiles(csv('bad.csv', 'recipient\nnot-an-email\n'));
  await expect(page.getByRole('heading', { level: 2, name: 'bad.csv' })).toBeVisible({ timeout: 20_000 });
  await done(page);
  await expect(toSection(page).getByText('Upload a different file: no one in bad.csv can receive this email.')).toBeVisible();

  const pending = (status: string) => ({
    id: 99, filename: 'v2.csv', status, rowCount: 7100, error: status === 'failed' ? 'no_rows' : null, columns: [], emptyCounts: {}, createdAt: new Date().toISOString(),
  });
  await page.route('**/api/campaigns/*/recipients', (route) => route.fulfill({ json: { ready: null, pending: pending('processing'), fields: [] } }));
  await page.reload();
  const row = toSection(page);
  await expect(row).toContainText('Checking rows… 7,100 checked so far. You can keep working.');
  await expect(page.getByText(/^Wait for your recipients to be checked/)).toBeVisible();
  await expect(row.getByRole('link', { name: 'Upload a different file' })).toBeVisible();
  await axe(page);
  await shot(page, 'page-to-checking');
  await page.unroute('**/api/campaigns/*/recipients');
  await page.route('**/api/campaigns/*/recipients', (route) => route.fulfill({ json: { ready: null, pending: pending('failed'), fields: [] } }));
  await page.reload();
  await expect(toSection(page).getByRole('alert')).toBeVisible(); // the failed file's own words (RecipientsLine)
  await expect(page.getByText(/^Fix the flagged section first: To\./)).toBeVisible();
  await axe(page);
});

test('leaving the campaign page mid-upload asks, and leaving cancels the upload (FE-43, campaign-v4.html #upload-leave)', async ({ page }) => {
  await signIn(page);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill('Leave mid-upload');
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('heading', { level: 1, name: 'Leave mid-upload' }).waitFor();
  const url = page.url();
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route('http://localhost:8333/**', async (route) => (await held, route.continue().catch(() => undefined)));
  await toSection(page).getByRole('link', { name: 'Upload recipients' }).click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(csv('flu-oct.csv', 'recipient\na@b.sg\n'));
  await expect(toSection(page)).toContainText('Uploading…');
  await page.getByRole('link', { name: 'Back to campaigns' }).click();
  const ask = page.getByRole('alertdialog', { name: 'Leave and cancel the upload?' });
  await expect(ask).toBeVisible();
  await axe(page);
  await shot(page, 'leave-upload');
  await ask.getByRole('button', { name: 'Stay on this page' }).click();
  await expect(toSection(page)).toContainText('Uploading…');
  await page.getByRole('link', { name: 'Back to campaigns' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Leave and cancel the upload' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Campaigns' })).toBeVisible();
  release();
  await page.unroute('http://localhost:8333/**');
  // Nothing was imported: the upload stopped before the import was started.
  await page.goto(url);
  await expect(toSection(page)).toContainText('Nobody yet.');
});
