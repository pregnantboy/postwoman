import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';
import { csv, upload } from './campaign.js';
import { ports } from '../ports.js';

// Recipients on the v4 compose window (FE-80, D-118 (3); recipients.html, campaign-v4.html To row; DESIGN.md
// "Upload dialog", "Review panel"): the upload dialog at #upload picks the file, the To row shows the
// upload, the checking and any error found after the choice, and the review panel at #review holds the
// whole review (J3, D-008, D-083, D-087, D-088). Shots go to ux-review/fe80-<state>-{1280x720,320}.png.
// The email preview is an iframe with an empty sandbox, which axe can't run inside.
const axe = async (page: Page) =>
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).exclude('iframe[title="Email preview"]').analyze()).violations).toEqual([]);
mkdirSync('ux-review', { recursive: true });
async function shot(page: Page, state: string) {
  // A dialog's first frame is at opacity 0 (sheet-in): wait until every open one has drawn.
  await page.waitForFunction(() => [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].every((e) => getComputedStyle(e).opacity === '1'));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: `ux-review/fe80-${state}-1280x720.png` });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.screenshot({ path: `ux-review/fe80-${state}-320.png` });
  await page.setViewportSize({ width: 1280, height: 720 });
}
/** The To row on the campaign page, also its focus landing (DESIGN.md Compose window). */
const toRow = (page: Page) => page.locator('#sec-to');
const uploadDialog = (page: Page) => page.getByRole('dialog', { name: /^(Choose|Change) recipients$/ });
const panel = (page: Page) => page.getByRole('dialog', { name: 'Recipients' });

/** A new campaign, then its upload dialog open. */
async function uploadStep(page: Page) {
  await signIn(page);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  const create = page.getByRole('dialog', { name: 'Create a campaign' });
  await create.getByRole('textbox', { name: 'Campaign name' }).fill('Recipients e2e');
  await create.getByRole('button', { name: 'Create campaign' }).click();
  await expect(toRow(page)).toContainText('Nobody yet.');
  await toRow(page).getByRole('link', { name: 'Choose recipients' }).click();
  await expect(page.getByRole('dialog', { name: 'Choose recipients' })).toBeVisible();
}
const fileInput = (page: Page) => uploadDialog(page).locator('input[type=file]');

test('upload a CSV, see it checked in the To row, review it, replace it, keep the old file', async ({ page }) => {
  await uploadStep(page);
  await expect(uploadDialog(page).getByRole('radio', { name: 'A CSV file, for this campaign only' })).toBeFocused(); // opens on the chosen source (no lists yet: the CSV)
  await expect(uploadDialog(page).getByText('Columns needed: recipient')).toBeVisible();
  // "Choose file" is the only tab stop for picking a file; the input is out of the tab order (2.5.7).
  await expect(fileInput(page)).toHaveAttribute('tabindex', '-1');
  await axe(page);
  await shot(page, 'upload');

  // Choosing a file closes the dialog and hands focus to the To row, which shows the result. From the
  // choice on, the row never falls back to "Nobody yet." (SA-44): a watcher records every text it shows.
  await toRow(page).evaluate((row) => {
    const w = window as unknown as { sawNobody: boolean };
    w.sawNobody = false;
    new MutationObserver(() => (w.sawNobody ||= row.textContent?.includes('Nobody yet.') ?? false)).observe(row, { subtree: true, childList: true, characterData: true });
  });
  await fileInput(page).setInputFiles(csv('flu-oct.csv', 'Recipient,name\nann@example.com,Ann\nbob@example.com,Bob\nnot-an-email,Cat\n'));
  await expect(uploadDialog(page)).toHaveCount(0);
  await expect(toRow(page)).toBeFocused();
  await expect(toRow(page)).toContainText('2 recipients from flu-oct.csv', { timeout: 20_000 });
  expect(await page.evaluate(() => (window as unknown as { sawNobody: boolean }).sawNobody), 'the To row read "Nobody yet." after the choice').toBe(false);
  await expect(page.getByRole('status').filter({ hasText: 'Recipients checked. 2 will receive this email.' })).toBeAttached();
  await axe(page);

  // The review panel: opens on its heading; Close returns focus to Review.
  const review = toRow(page).getByRole('link', { name: 'Review' });
  await review.click();
  await expect(panel(page).getByRole('heading', { name: 'Recipients', exact: true })).toBeFocused();
  await expect(panel(page)).toContainText('from flu-oct.csv');
  await axe(page);
  await shot(page, 'review');
  await panel(page).getByRole('button', { name: 'Close' }).click();
  await expect(review).toBeFocused();

  // Upload a different file from the panel: the dialog says the file in use stays until the new one is checked.
  await review.click();
  await panel(page).getByRole('link', { name: 'Change recipients' }).click();
  await expect(page.getByRole('dialog', { name: 'Change recipients' })).toContainText('flu-oct.csv stays in use until the new file is checked.');
  await axe(page);
  await shot(page, 'replace');
  // A replacement with no rows fails on the server: the To row's alert, which takes focus (still in the row).
  await fileInput(page).setInputFiles(csv('empty-v2.csv', 'recipient,name\n\n'));
  const alert = toRow(page).getByRole('alert');
  await expect(alert).toContainText('empty-v2.csv has column names but no rows.', { timeout: 20_000 });
  await expect(alert).toContainText('This campaign still uses flu-oct.csv.');
  await expect(alert).toBeFocused();
  await axe(page);
  await shot(page, 'err-server-no-rows');
  await toRow(page).getByRole('button', { name: 'Keep flu-oct.csv' }).click();
  await expect(alert).toHaveCount(0);
  // Kept on the server (D-087): the error doesn't come back after a reload.
  await page.reload();
  await expect(toRow(page)).toContainText('2 recipients from flu-oct.csv');
  await expect(toRow(page).getByRole('alert')).toHaveCount(0);
});

test('errors the browser finds stay in the dialog, take focus and name the fix', async ({ page }) => {
  await uploadStep(page);
  await fileInput(page).setInputFiles({ name: 'flu-oct.xlsx', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('x') });
  const note = uploadDialog(page).locator('[data-slot=alert]').first();
  await expect(note).toContainText('flu-oct.xlsx is an Excel file');
  await expect(note).toBeFocused();
  await axe(page);
  await shot(page, 'err-excel');

  await fileInput(page).setInputFiles(csv('flu-oct.csv', 'Email,Name,Clinic\na@b.sg,A,Bedok\n'));
  await expect(note).toContainText('No recipient column');
  await expect(note).toContainText('Rename the email column (now “Email”) to recipient, then upload again.');
  await expect(note).toBeFocused();
  await shot(page, 'err-column');

  await fileInput(page).setInputFiles(csv('report.pdf', '%PDF'));
  await expect(note).toContainText("report.pdf isn't a CSV file");
  // Picking a good file after an error still works.
  await fileInput(page).setInputFiles(csv('ok.csv', 'recipient\na@b.sg\n'));
  await expect(uploadDialog(page)).toHaveCount(0);
  await expect(toRow(page)).toContainText('1 recipient from ok.csv', { timeout: 20_000 });
});

test('the sample file has recipient and the officer address', async ({ page }) => {
  await uploadStep(page);
  const download = page.waitForEvent('download');
  await uploadDialog(page).getByRole('link', { name: 'Download a sample file' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('postman_sample.csv');
  const text = await (await file.createReadStream()).toArray();
  expect(Buffer.concat(text).toString()).toMatch(/^recipient\r\ne2e-.+@open\.gov\.sg\r\n$/);
});

test('the To row shows the upload with Cancel, and checking survives a reload', async ({ page }) => {
  await uploadStep(page);
  // Hold the PUT to S3 so the uploading state stays on screen.
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  // The cancelled request is gone by the time it's released, so continuing it may throw.
  await page.route(`http://localhost:${ports.s3}/**`, async (route) => (await held, route.continue().catch(() => undefined)));
  await fileInput(page).setInputFiles(csv('flu-oct.csv', `recipient\n${'a@b.sg\n'.repeat(20_000)}`));
  await expect(toRow(page)).toContainText(/Uploading… flu-oct\.csv, \d+ KB\. \d+% uploaded\./);
  await expect(toRow(page).getByRole('progressbar', { name: 'Upload progress' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Uploading flu-oct.csv.' })).toBeAttached();
  await axe(page);
  await shot(page, 'uploading');
  await toRow(page).getByRole('button', { name: 'Cancel upload' }).click();
  await expect(toRow(page)).toContainText('Nobody yet.');
  release();
  await page.unroute(`http://localhost:${ports.s3}/**`);

  // D-128 (5): once the file is in S3 and being registered, cancelling is over: "Checking…", no Cancel,
  // and leaving doesn't offer to cancel the upload.
  let register!: () => void;
  const registered = new Promise<void>((r) => (register = r));
  await page.route('**/api/campaigns/*/imports', async (r) => (await registered, r.continue().catch(() => undefined)));
  await toRow(page).getByRole('link', { name: 'Choose recipients' }).click();
  await fileInput(page).setInputFiles(csv('quick.csv', 'recipient\na@b.sg\n'));
  await expect(toRow(page)).toContainText('Checking… quick.csv, uploaded.', { timeout: 20_000 });
  await expect(toRow(page).getByRole('button', { name: 'Cancel upload' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to campaigns' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Campaigns' })).toBeVisible(); // left with no "cancel the upload" prompt
  await expect(page.getByRole('alertdialog', { name: 'Leave and cancel the upload?' })).toHaveCount(0);
  register();
  await page.unroute('**/api/campaigns/*/imports');
  await page.goBack();

  // The server says a file is being checked: the To row shows the count, also after a reload.
  const checking = { id: 1, filename: 'flu-oct.csv', status: 'processing', rowCount: 7100, error: null, columns: [], emptyCounts: {}, createdAt: new Date().toISOString() };
  await page.route('**/api/campaigns/*/recipients', (route) => route.fulfill({ json: { target: { type: 'import' }, ready: null, pending: checking, fields: ['name'] } }));
  await page.reload();
  await expect(toRow(page)).toContainText('Checking… flu-oct.csv, uploaded.');
  await expect(toRow(page)).toContainText('Checking rows… 7,100 checked so far.');
  await expect(toRow(page).getByRole('link', { name: 'Upload a different file' })).toBeVisible();
  await axe(page);
  await shot(page, 'checking');
});

test('review panel: left out, invalid rows, keep repeated addresses, field check, find, edit the message', async ({ page }) => {
  await uploadStep(page);
  await page.keyboard.press('Escape');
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
  const file = ['recipient,name,phone', 'ann@example.com,Ann,1', 'bob@example.com,,2', 'ann@example.com,Ann again,3', 'not-an-email,=SUM(1),4', ',Nobody,5'].join('\n');
  await upload(page, csv('flu-oct.csv', file));
  await expect(toRow(page)).toContainText('2 recipients from flu-oct.csv');

  await toRow(page).getByRole('link', { name: 'Review' }).click();
  const p = panel(page);
  await expect(p).toContainText(/Will receive\s*2 recipients/);
  const leftOut = p.getByRole('region', { name: 'Left out (3)' });
  await expect(leftOut.getByRole('row', { name: /^Invalid addresses/ })).toContainText('2');
  await expect(leftOut.getByRole('row', { name: /^Repeated addresses removed/ })).toContainText('1');
  await expect(leftOut.getByRole('row', { name: /^Unsubscribed/ })).toHaveText(/^Unsubscribed\s*0$/); // a zero row: its number only (UX-68 review-zero)
  await axe(page);

  await p.getByRole('button', { name: 'View the invalid addresses' }).click();
  await expect(p.getByRole('button', { name: 'Hide the invalid addresses' })).toHaveAttribute('aria-expanded', 'true');
  const invalid = p.locator('#invalid-rows');
  await expect(invalid.getByRole('row')).toHaveText([/Row\s*recipient\s*Why we can't send/, /5\s*not-an-email\s*Not a valid email address/, /6\s*empty\s*No email address/]);
  const download = page.waitForEvent('download');
  await invalid.getByRole('link', { name: 'Download 2 invalid rows (CSV)' }).click();
  const csvText = Buffer.concat(await (await (await download).createReadStream()).toArray()).toString();
  expect(csvText).toBe("row,recipient,name,phone,reason\r\n5,not-an-email,'=SUM(1),4,Not a valid email address\r\n6,,Nobody,5,No email address\r\n");
  await axe(page);
  await shot(page, 'review-invalid');

  await p.getByRole('checkbox', { name: 'Keep repeated addresses' }).check();
  // Said in the panel's own status region: the page's is hidden while the panel is open.
  await expect(p.getByRole('status').filter({ hasText: /^3 will receive this email\.$/ })).toBeAttached();
  await expect(p.getByRole('region', { name: 'Left out (2)' }).getByRole('row', { name: /^Repeated addresses kept/ })).toContainText('1');
  await shot(page, 'review-kept');
  // B2: kept on the server, so still ticked after a reload; the panel's hash brings it back (D-118 (3)).
  await page.reload();
  await expect(p.getByRole('checkbox', { name: 'Keep repeated addresses' })).toBeChecked();

  const fields = p.getByRole('region', { name: 'Fields in your message' });
  await expect(fields).toContainText('{{name}} 1 row empty.');
  await expect(fields).toContainText('clinic not in your file. Add the column and upload again, or edit the message.');
  await expect(fields).not.toContainText('phone'); // other columns aren't listed (UX-68)

  const find = p.getByRole('searchbox', { name: 'Find a recipient' });
  await find.fill('BOB@example.com');
  await p.getByRole('button', { name: 'Find', exact: true }).click();
  await expect(p.getByRole('status').filter({ hasText: '1 row matches "BOB@example.com".' })).toBeVisible();
  await axe(page);
  await shot(page, 'review-find');
  // Every row is found, with its status (D-088).
  await find.fill('5');
  await p.getByRole('button', { name: 'Find', exact: true }).click();
  await expect(p.getByRole('region', { name: 'Check a few recipients' }).getByRole('row', { name: /not-an-email/ })).toContainText('Invalid: not a valid email address');
  await find.fill('9');
  await p.getByRole('button', { name: 'Find', exact: true }).click();
  await expect(p.getByRole('status').filter({ hasText: 'flu-oct.csv has no row 9.' })).toBeVisible();
  await p.getByRole('button', { name: 'Clear search' }).click();
  await expect(find).toBeFocused();

  // "edit the message" closes the panel and goes to the message on the sheet (D-118 (3)).
  await fields.getByRole('button', { name: 'edit the message' }).click();
  await expect(p).toHaveCount(0);
  await expect(page.locator('#sec-message')).toBeFocused();
  // On the page, the missing field flags To and names it in the Send reason (D-093 (5), SA-29 S1).
  await expect(toRow(page).getByText("Message uses {{clinic}}, which isn't in your recipients.")).toBeVisible();
  await expect(page.getByText(/^Fix the flagged section first: To\./)).toBeVisible();
  await axe(page);
});

test('the To row: no one can receive it; checking and failed files block sending', async ({ page }) => {
  await uploadStep(page);
  await fileInput(page).setInputFiles(csv('bad.csv', 'recipient\nnot-an-email\n'));
  await expect(toRow(page).getByText('Upload a different file: no one in bad.csv can receive this email.')).toBeVisible({ timeout: 20_000 });

  const pending = (status: string) => ({
    id: 99, filename: 'v2.csv', status, rowCount: 7100, error: status === 'failed' ? 'no_rows' : null, columns: [], emptyCounts: {}, createdAt: new Date().toISOString(),
  });
  await page.route('**/api/campaigns/*/recipients', (route) => route.fulfill({ json: { target: { type: 'import' }, ready: null, pending: pending('processing'), fields: [] } }));
  await page.reload();
  await expect(toRow(page)).toContainText('Checking rows… 7,100 checked so far.');
  await expect(page.getByText(/^Wait for your recipients to be checked/)).toBeVisible();
  await axe(page);
  await page.unroute('**/api/campaigns/*/recipients');
  await page.route('**/api/campaigns/*/recipients', (route) => route.fulfill({ json: { target: { type: 'import' }, ready: null, pending: pending('failed'), fields: [] } }));
  await page.reload();
  await expect(toRow(page).getByRole('alert')).toContainText('v2.csv has column names but no rows.'); // the failed file's own words
  await expect(page.getByText(/^Fix the flagged section first: To\./)).toBeVisible();
  await axe(page);
  await shot(page, 'to-error-rows');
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
  await page.route(`http://localhost:${ports.s3}/**`, async (route) => (await held, route.continue().catch(() => undefined)));
  await toRow(page).getByRole('link', { name: 'Choose recipients' }).click();
  await uploadDialog(page).locator('input[type=file]').setInputFiles(csv('flu-oct.csv', 'recipient\na@b.sg\n'));
  await expect(toRow(page)).toContainText('Uploading…');
  await page.getByRole('link', { name: 'Back to campaigns' }).click();
  const ask = page.getByRole('alertdialog', { name: 'Leave and cancel the upload?' });
  await expect(ask).toBeVisible();
  await axe(page);
  await shot(page, 'leave-upload');
  await ask.getByRole('button', { name: 'Stay on this page' }).click();
  await expect(toRow(page)).toContainText('Uploading…');
  await page.getByRole('link', { name: 'Back to campaigns' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Leave and cancel the upload' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Campaigns' })).toBeVisible();
  release();
  await page.unroute(`http://localhost:${ports.s3}/**`);
  // Nothing was imported: the upload stopped before the import was started.
  await page.goto(url);
  await expect(toRow(page)).toContainText('Nobody yet.');
});
