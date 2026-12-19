import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';
import { csv, upload } from './campaign.js';
import { ports } from '../ports.js';

// The remaining mockup states of Preview and test (preview-test.html) and recipients (recipients.html,
// campaign-v4.html to-error-*), each set up on the stack, its words checked, and shot at 1280×720 and 320
// for UX-49 (ux-review/fe78-*, fe80-*). err-size (a file over 200 MB) isn't shot: the check is file.size
// before any read (upload.test.ts covers it).
const axe = async (page: Page) =>
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).exclude('iframe[title="Email preview"]').analyze()).violations).toEqual([]);
mkdirSync('ux-review', { recursive: true });
async function shot(page: Page, name: string) {
  // A dialog's first frame is at opacity 0 (sheet-in): wait until every open one has drawn.
  await page.waitForFunction(() => [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].every((e) => getComputedStyle(e).opacity === '1'));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: `ux-review/${name}-1280x720.png` });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.screenshot({ path: `ux-review/${name}-320.png` });
  await page.setViewportSize({ width: 1280, height: 720 });
}
async function draft(page: Page, name: string, { subject = '', body }: { subject?: string; body: string }) {
  await page.goto('/campaigns');
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('button', { name: 'Add sender' }).click();
  await page.getByRole('textbox', { name: 'Sender name' }).fill('Ministry of Health');
  await page.getByRole('button', { name: 'Save' }).click();
  if (subject) await page.getByRole('textbox', { name: 'Subject' }).fill(subject);
  await page.getByRole('textbox', { name: 'Message' }).click();
  await page.keyboard.type(body);
  await expect(page.getByText(/^Saved$/)).toBeVisible();
}
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Preview and test' });
const open = (page: Page) => page.getByRole('button', { name: 'Preview and test' }).click();
/** A request held until `release()`, so its in-between state stays on screen. */
async function hold(page: Page, url: string, method?: string) {
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route(url, async (r) => (method && r.request().method() !== method ? r.continue() : (await held, r.continue().catch(() => undefined))));
  return async () => {
    release();
    await page.unroute(url);
  };
}

test('Preview and test: loading, saving, multi, sending, partial, rate-none', async ({ page }) => {
  test.setTimeout(120_000);
  const me = await signIn(page);
  await draft(page, `States ${Date.now()}`, { subject: 'Flu jab for {{name}}', body: 'Dear {{name}}, your jab is ready.' });
  await upload(page, csv('flu.csv', 'recipient,name\ntan.ah.kow@example.com,Tan Ah Kow\nlim.mei@example.com,Lim Mei\n'));
  // The campaign page ready to test and send, in UX-68's words (FE-123, campaign-v4.html `ready`).
  await expect(page.getByText(/^Saved$/)).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0)); // focus is on the To row after the upload
  await shot(page, 'fe80-ready');

  // loading: the first row and its letter are on their way.
  let release = await hold(page, '**/api/campaigns/*/preview');
  await open(page);
  await expect(dialog(page).locator('#row-now')).toHaveText('Loading the first recipient…');
  await expect(dialog(page).getByRole('button', { name: /^Send test/ })).toHaveAccessibleDescription('Loading the first recipient.');
  await shot(page, 'fe78-loading');
  await release();
  await page.keyboard.press('Escape');

  // saving: opening saves the edit first (D-123 R5). The hold goes on before the edit, so whichever PUT goes out,
  // the autosave 1 s after typing or the dialog's, is held (SA-64: a loaded run's autosave finished first).
  release = await hold(page, '**/api/campaigns/*/message', 'PUT');
  await page.getByRole('textbox', { name: 'Subject' }).fill('Flu jab for {{name}}, Oct');
  await open(page);
  await expect(dialog(page).locator('#row-now')).toHaveText('Saving your changes…');
  await shot(page, 'fe78-saving');
  await release();
  await expect(dialog(page).locator('#row-now')).toHaveText('Row 2, tan.ah.kow@example.com');

  // multi: three addresses.
  for (const [i, a] of [[2, 'ops@moh.gov.sg'], [3, 'lim.mei@moh.gov.sg']] as const) {
    await dialog(page).getByRole('button', { name: 'Add another address' }).click();
    await dialog(page).getByRole('textbox', { name: `Address ${i}` }).fill(a);
  }
  const submit = dialog(page).getByRole('button', { name: 'Send test of row 2 to 3 addresses' });
  await expect(submit).toBeVisible();
  await axe(page);
  await shot(page, 'fe78-multi');

  // sending, then partial: the request held in flight, then answered with one address refused by the
  // email service; the primary stays (D-122 (5)). Never reaches the server.
  const route = '**/api/campaigns/*/test-send';
  let answer!: () => void;
  const answered = new Promise<void>((r) => (answer = r));
  const partial = { sent: [me, 'ops@moh.gov.sg'], failed: [{ to: 'lim.mei@moh.gov.sg', code: 'ses_rejected' }], row: { rowNo: 2, recipient: 'tan.ah.kow@example.com' }, sentAt: new Date().toISOString() };
  await page.route(route, async (r) => (await answered, r.fulfill({ json: partial })));
  await submit.click();
  await expect(dialog(page).getByRole('button', { name: 'Sending test…' })).toHaveAttribute('aria-disabled', 'true');
  await shot(page, 'fe78-sending');
  answer();
  await expect(dialog(page).getByText('Not sent to lim.mei@moh.gov.sg. Check the address and try again.')).toBeVisible();
  // One amber warning, announced as a status, not red inside a green success note (UX-65, b4f8841).
  await expect(dialog(page).getByRole('status').filter({ hasText: 'Not sent to lim.mei@moh.gov.sg' })).toHaveClass(/border-warning-border/);
  await expect(dialog(page).getByRole('button', { name: 'Send test of row 2 to 3 addresses' })).toBeVisible();
  await axe(page);
  await shot(page, 'fe78-partial');
  await page.unroute(route);

  // rate-none: none of the hour's 20 left.
  await page.route(route, (r) => r.fulfill({ status: 429, json: { code: 'rate_limited', message: '', used: 20, limit: 20, retryAt: Date.now() + 1_800_000 } }));
  await dialog(page).getByRole('button', { name: 'Send test of row 2 to 3 addresses' }).click();
  await expect(dialog(page).getByRole('alert')).toContainText(/Nothing was sent\. Try again at \d{1,2}:\d{2} [ap]m SGT\./);
  await shot(page, 'fe78-rate-none');
  await page.unroute(route);
});

test('Preview and test: nobody can receive it, and a blocker (no subject)', async ({ page }) => {
  await signIn(page);
  await draft(page, `Nobody ${Date.now()}`, { subject: 'Hello {{name}}', body: 'Dear {{name}}' });
  await upload(page, csv('flu-oct.csv', 'recipient,name\nnot-an-email,Bad\n'));
  await open(page);
  await expect(dialog(page).getByRole('alert')).toContainText('Upload a different file: no one in flu-oct.csv can receive this email');
  await expect(dialog(page).locator('#row-now')).toHaveCount(0);
  await axe(page);
  await shot(page, 'fe78-nobody');
  await page.keyboard.press('Escape');

  await draft(page, `Blocked ${Date.now()}`, { body: 'Dear resident' });
  await open(page);
  await expect(dialog(page).getByText('Add a subject', { exact: true })).toBeVisible();
  await expect(dialog(page).getByText('You can send a test once this is done.')).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'Send test', exact: true })).toHaveAccessibleDescription('Add a subject.');
  await axe(page);
  await shot(page, 'fe78-blocked');
});

test('recipients: err-type, review-zero, review-missing, review-keep-error', async ({ page }) => {
  await signIn(page);
  await draft(page, `Review states ${Date.now()}`, { subject: 'Hello {{name}}', body: 'At {{clinic}}' });
  const toRow = page.locator('#sec-to');
  await toRow.getByRole('link', { name: 'Choose recipients' }).click();
  const up = page.getByRole('dialog', { name: 'Choose recipients' });
  await up.locator('input[type=file]').setInputFiles(csv('report.pdf', '%PDF'));
  await expect(up.locator('[data-slot=alert]').first()).toContainText("report.pdf isn't a CSV file");
  await shot(page, 'fe80-err-type');
  await page.keyboard.press('Escape');

  // Every row can receive it, and clinic is missing (review-zero and review-missing on one file).
  await upload(page, csv('flu-oct.csv', 'recipient,name\nann@example.com,Ann\nbob@example.com,Bob\n'));
  await toRow.getByRole('link', { name: 'Review' }).click();
  const panel = page.getByRole('dialog', { name: 'Recipients' });
  await expect(panel.getByRole('region', { name: 'Left out (0)' }).getByRole('link')).toHaveCount(0); // zero rows: numbers only (UX-68 review-zero)
  await shot(page, 'fe80-review-zero');
  const fields = panel.getByRole('region', { name: 'Fields in your message' });
  await expect(fields).toContainText('clinic not in your file.');
  await fields.scrollIntoViewIfNeeded();
  await shot(page, 'fe80-review-missing');

  await page.route('**/api/campaigns/*/recipients/settings', (r) => r.fulfill({ status: 500, json: { code: 'internal', message: '' } }));
  await panel.getByRole('checkbox', { name: 'Keep repeated addresses' }).check();
  await expect(panel.getByRole('alert')).toHaveText('Not saved. Check your connection and try again.');
  await expect(panel.getByRole('checkbox', { name: 'Keep repeated addresses' })).not.toBeChecked(); // back to the server's value
  await axe(page);
  await shot(page, 'fe80-review-keep-error');
});

test('the To row: malformed, not UTF-8, no rows, and a stopped upload (campaign-v4.html to-error-*)', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  await draft(page, `To errors ${Date.now()}`, { subject: 'Hello', body: 'Dear resident' });
  const alert = page.locator('#sec-to').getByRole('alert');
  const cases: [string, ReturnType<typeof csv>, string][] = [
    ['malformed', csv('flu-oct.csv', 'recipient,name\na@b.sg,"unclosed\n'), "We couldn't read flu-oct.csv. In Excel, choose File > Save As > CSV UTF-8, then upload it again."],
    ['utf8', { name: 'flu-oct.csv', mimeType: 'text/csv', buffer: Buffer.from([...Buffer.from('recipient,name\na@b.sg,Caf'), 0xe9, 0x0a]) }, 'Save flu-oct.csv as CSV UTF-8 (in Excel: File > Save As), then upload it again.'],
    ['empty', csv('flu-oct.csv', 'recipient,name\n'), 'flu-oct.csv has column names but no rows.'],
  ];
  for (const [state, file, words] of cases) {
    await upload(page, file);
    await expect(alert).toContainText(words, { timeout: 20_000 });
    await shot(page, `fe80-to-error-${state}`);
  }
  // network: the PUT to S3 fails after the file was chosen.
  await page.route(`http://localhost:${ports.s3}/**`, (r) => r.abort());
  await page.locator('#sec-to').getByRole('link', { name: /^Upload (recipients|a different file)$/ }).click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(csv('flu-oct.csv', 'recipient\na@b.sg\n'));
  await expect(alert).toHaveText('The upload stopped. Check your connection and upload it again.');
  await axe(page);
  await shot(page, 'fe80-to-error-network');
});
