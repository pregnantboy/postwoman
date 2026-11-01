import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';
import { csv, upload } from './campaign.js';

// Preview and test (FE-78, D-119, D-122, D-123; ux/redesign/envelope/preview-test.html): one dialog at
// #preview with the letter one row gets, the row picker on the rows API, and a test of that row that
// reaches only the test addresses (S-050, UX-27). Shots go to ux-review/fe78-<state>-{1280x720,320}.png.
const axe = async (page: Page) =>
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        // axe can't run inside the preview's script-less sandbox and would wait there until the test
        // times out; the email itself is checked by the theme tests (accessibility.md §3).
        .exclude('iframe[title="Email preview"]')
        .analyze()
    ).violations,
  ).toEqual([]);
const SINK = process.env.MAIL_SINK_URL ?? 'http://127.0.0.1:8005';
const sql = (text: string) =>
  execSync('docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -qtA -U postgres -d postwoman', { cwd: '../..', input: text }).toString().trim();
mkdirSync('ux-review', { recursive: true });
async function shot(page: Page, state: string) {
  // A dialog's first frame is at opacity 0 (sheet-in): wait until every open one has drawn.
  await page.waitForFunction(() => [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].every((e) => getComputedStyle(e).opacity === '1'));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: `ux-review/fe78-${state}-1280x720.png` });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.screenshot({ path: `ux-review/fe78-${state}-320.png` });
  await page.setViewportSize({ width: 1280, height: 720 });
}

/** A new campaign with a sender and a message, on the campaign page. */
async function draft(page: Page, name: string, subject: string, body: string) {
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('button', { name: 'Add sender' }).click();
  await page.getByRole('textbox', { name: 'Sender name' }).fill('Ministry of Health');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('textbox', { name: 'Subject' }).fill(subject);
  await page.getByRole('textbox', { name: 'Message' }).click();
  await page.keyboard.type(body);
  await expect(page.getByText(/^Saved at /)).toBeVisible();
}
const opener = (page: Page) => page.getByRole('button', { name: 'Preview and test' });
const theDialog = (page: Page) => page.getByRole('dialog', { name: 'Preview and test' });
const letter = (page: Page) => theDialog(page).frameLocator('iframe[title="Email preview"]').locator('td.pw-body');

test('preview each row, find one, and send its test only to the test addresses (F3, UX-27)', async ({ page }) => {
  test.setTimeout(90_000);
  const me = await signIn(page);
  const name = `Test send ${Date.now()}`;
  await draft(page, name, `Flu jab for {{name}} ${name}`, 'Dear {{name}}, your jab is ready.');
  // Row 4 is invalid and row 5 repeats row 3, so 2 get the email and the picker skips both (D-088).
  await upload(page, csv('flu.csv', 'recipient,name\ntan.ah.kow@example.com,Tan Ah Kow\nlim.mei@example.com,Lim Mei\nnot-an-email,Bad\nlim.mei@example.com,Again\n'));
  await expect(page.locator('#test-line')).toHaveText('No test sent yet. Recommended.');

  await opener(page).click();
  const dialog = theDialog(page);
  const rowNow = dialog.locator('#row-now');
  await expect(rowNow).toHaveText('Row 2, tan.ah.kow@example.com'); // no "of N" (D-122 (1))
  await expect(rowNow).toBeFocused(); // the row line, the live region for row changes (D-122 (6))
  await expect(dialog.getByText('2 recipients', { exact: true })).toBeVisible(); // the total, in the subtitle
  await expect(dialog.getByRole('button', { name: 'Previous recipient' })).toHaveAttribute('aria-disabled', 'true');
  // The real email for that row, in its sandboxed frame (S4).
  await expect(letter(page)).toHaveText('Dear Tan Ah Kow, your jab is ready.');
  await expect(dialog.locator('iframe[title="Email preview"]')).toHaveAttribute('sandbox', '');
  await expect(dialog.getByRole('textbox', { name: 'Address 1' })).toHaveValue(me);
  await expect(dialog.getByText('No test sent yet. Recommended.', { exact: true })).toBeVisible();
  await expect(dialog.getByText("It's sent only to the addresses below.", { exact: true })).toBeVisible();
  await axe(page);
  await shot(page, 'ready');

  // F3: Next moves the letter and the test to row 3; at the last row Next is unavailable.
  await dialog.getByRole('button', { name: 'Next recipient' }).click();
  await expect(rowNow).toHaveText('Row 3, lim.mei@example.com');
  await expect(letter(page)).toHaveText('Dear Lim Mei, your jab is ready.');
  await dialog.getByRole('button', { name: 'Next recipient' }).click();
  await expect(dialog.getByRole('button', { name: 'Next recipient' })).toHaveAttribute('aria-disabled', 'true');
  await expect(rowNow).toHaveText('Row 3, lim.mei@example.com');

  // A bad address stops the send and takes focus (UX-26).
  await dialog.getByRole('button', { name: 'Add another address' }).click();
  const second = dialog.getByRole('textbox', { name: 'Address 2' });
  await expect(second).toBeFocused();
  await page.keyboard.type('ops@moh');
  await dialog.getByRole('button', { name: 'Send test of row 3 to 2 addresses' }).click();
  await expect(second).toBeFocused();
  await expect(dialog.getByText('Enter an email address in the format name@example.com.')).toBeVisible();
  await axe(page);
  await shot(page, 'invalid');
  await second.fill('ops@moh.gov.sg');

  // Find by address or row number; only rows that get the email, and the first match is used at once.
  const find = dialog.getByRole('searchbox', { name: 'Find a recipient by email address or row number' });
  const findButton = dialog.getByRole('button', { name: 'Find', exact: true });
  await find.fill('nobody@example.com');
  await findButton.click();
  await expect(dialog.getByText('No recipient matches “nobody@example.com”. Check the spelling, or enter a row number.')).toBeVisible();
  await expect(rowNow).toHaveText('Row 3, lim.mei@example.com');
  await shot(page, 'nomatch');
  await find.fill('2');
  await findButton.click();
  await expect(rowNow).toHaveText('Row 2, tan.ah.kow@example.com');
  await find.fill('Lim.Mei@example.com');
  await findButton.click();
  await expect(dialog.getByText('1 recipient matches “Lim.Mei@example.com”. Using row 3.')).toBeVisible();
  await expect(rowNow).toHaveText('Row 3, lim.mei@example.com');
  await axe(page);
  await shot(page, 'find');

  await dialog.getByRole('button', { name: 'Send test of row 3 to 2 addresses' }).click();
  const sentence = new RegExp(`^Test sent to ${me.replace(/[.]/g, '\\.')} and ops@moh\\.gov\\.sg at \\d{1,2}:\\d{2} [ap]m SGT, using row 3 \\(lim\\.mei@example\\.com\\)\\.`);
  await expect(dialog.locator('[data-slot="alert"]').getByText(sentence)).toBeVisible({ timeout: 15_000 });
  // After a full success "Send another test" is secondary (D-122 (5)); the status line says Tested.
  await expect(dialog.getByRole('button', { name: 'Send another test' })).toBeVisible();
  await expect(dialog.getByText(/^Tested \d{1,2}:\d{2} [ap]m SGT, row 3$/)).toBeVisible();
  await axe(page);
  await shot(page, 'sent');
  // Editing an address brings back the primary.
  await second.fill('ops2@moh.gov.sg');
  await expect(dialog.getByRole('button', { name: 'Send test of row 3 to 2 addresses' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(opener(page)).toBeFocused();
  await expect(page.locator('#test-line')).toHaveText(/^Tested \d{1,2}:\d{2} [ap]m SGT, row 3$/);
  await expect(page.getByRole('button', { name: 'Send', exact: true })).not.toHaveAttribute('aria-disabled');

  // The sink: one message per test address, never to the row's own address (UX-27).
  const sent = ((await (await fetch(`${SINK}/messages`)).json()) as { to: string[]; cc: string[]; bcc: string[]; subject: string }[]).filter((m) =>
    m.subject.endsWith(name),
  );
  expect(sent.map((m) => m.to[0]).sort()).toEqual([me, 'ops@moh.gov.sg'].sort());
  expect(sent.every((m) => m.to.length === 1 && !m.cc.length && !m.bcc.length)).toBe(true);
  expect(sent.map((m) => m.subject)).toEqual([`Flu jab for Lim Mei ${name}`, `Flu jab for Lim Mei ${name}`]);
  expect(JSON.stringify(sent.map((m) => [m.to, m.cc, m.bcc]))).not.toContain('lim.mei@example.com');

  // The addresses that got the test are remembered on this browser (D-110 (3c)).
  await opener(page).click();
  await expect(dialog.getByRole('textbox', { name: 'Address 2' })).toHaveValue('ops@moh.gov.sg');
  await page.keyboard.press('Escape');

  // A change to the message makes the test out of date: Recommended again, never blocking (D-106).
  await page.getByRole('textbox', { name: 'Subject' }).fill('Changed');
  await expect(page.getByText(/^Saved at /)).toBeVisible();
  await expect(page.locator('#test-line')).toHaveText(/^Changed since your last test /);
  await page.reload();
  await expect(page.locator('#test-line')).toHaveText(/^Changed since your last test \(\d{1,2}:\d{2} [ap]m SGT\)$/);
  await expect(page.getByRole('button', { name: 'Send', exact: true })).not.toHaveAttribute('aria-disabled');
});

test('5 addresses at most, the rate limit, a refused address in two fields, other failures, and a conflict (SA-37 D1, D5-D8)', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);
  await draft(page, `Test failures ${Date.now()}`, 'Flu jab for {{name}}', 'Dear {{name}}');
  const id = Number(new URL(page.url()).pathname.split('/')[2]);
  await upload(page, csv('flu.csv', 'recipient,name\ntan.ah.kow@example.com,Tan Ah Kow\n'));

  const json = (status: number, body: unknown) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
  // D-128 (3): a preview that fails blocks the test, with its own note; Try again loads it and frees the test.
  const previewRoute = '**/api/campaigns/*/preview';
  await page.route(previewRoute, (r) => r.fulfill(json(503, { code: 'unavailable', message: '' })));
  await opener(page).click();
  const dialog = theDialog(page);
  const anySend = dialog.getByRole('button', { name: /^Send test/ });
  await expect(dialog.getByRole('alert')).toContainText("We couldn't load the preview.");
  await expect(anySend).toHaveAttribute('aria-disabled', 'true');
  await expect(anySend).toHaveAccessibleDescription("We couldn't load the preview.");
  // No row came, so the row line says nothing (no "Loading…" beside the error) and nothing pages or finds (UX-49).
  await expect(dialog.locator('#row-now')).toHaveText('');
  for (const name of ['Previous recipient', 'Next recipient']) await expect(dialog.getByRole('button', { name })).toHaveAttribute('aria-disabled', 'true');
  await expect(dialog.getByRole('button', { name: 'Find', exact: true })).toHaveAttribute('aria-disabled', 'true');
  await shot(page, 'preview-failed');
  await page.unroute(previewRoute);
  await dialog.getByRole('button', { name: 'Try again' }).click();
  await expect(dialog.locator('#row-now')).toHaveText('Row 2, tan.ah.kow@example.com');
  await expect(dialog.getByRole('button', { name: 'Find', exact: true })).not.toHaveAttribute('aria-disabled');
  const submit = dialog.getByRole('button', { name: /^Send test of row 2/ });
  await expect(submit).not.toHaveAttribute('aria-disabled', 'true');
  // D1: five addresses, then no sixth field.
  for (let i = 2; i <= 5; i++) {
    await dialog.getByRole('button', { name: 'Add another address' }).click();
    await dialog.getByRole('textbox', { name: `Address ${i}` }).fill(`t${i}@moh.gov.sg`);
  }
  await expect(dialog.getByRole('button', { name: 'Add another address' })).toHaveCount(0);
  await expect(dialog.getByText("You've added 5 addresses, the most for one test.")).toBeVisible();
  await expect(submit).toHaveAccessibleName('Send test of row 2 to 5 addresses');
  await shot(page, 'max');

  const route = '**/api/campaigns/*/test-send';
  // D5 (D-084): all or nothing, with the retry time in SGT.
  await page.route(route, (r) => r.fulfill(json(429, { code: 'rate_limited', message: '', used: 18, limit: 20, retryAt: Date.now() + 3_600_000 })));
  await submit.click();
  await expect(dialog.getByRole('alert')).toContainText("You've reached the limit of 20 test emails an hour");
  await expect(dialog.getByRole('alert')).toContainText(/Nothing was sent this time\. Remove 3 addresses, or send this test at \d{1,2}:\d{2} [ap]m SGT\./);
  await axe(page);
  await shot(page, 'rate');
  await page.unroute(route);

  // D6 (D-101 (6), D-102 (10)): the same refused address in two fields, typed differently. The server
  // indexes the de-duplicated list (me, t2, t3, t5), so body.to.2 is t3: its words go under both fields,
  // and the first takes focus.
  await dialog.getByRole('textbox', { name: 'Address 4' }).fill('T3@moh.gov.sg');
  const refused = "This test environment can't send to this address. Use an address on its allowlist.";
  await page.route(route, (r) => r.fulfill(json(400, { code: 'validation', message: '', fields: [{ path: 'body.to.2', message: refused }] })));
  await submit.click();
  await expect(dialog.getByRole('textbox', { name: 'Address 3' })).toBeFocused();
  for (const n of [3, 4]) await expect(dialog.getByRole('textbox', { name: `Address ${n}` })).toHaveAccessibleDescription(new RegExp(`^${refused.replace(/[.]/g, '\\.')}`));
  await expect(dialog.getByText(refused)).toHaveCount(2);
  await axe(page);
  await shot(page, 'refused');
  await page.unroute(route);

  // D7: any other failure says nothing was sent.
  await page.route(route, (r) => r.fulfill(json(500, { code: 'internal', message: '' })));
  await submit.click();
  await expect(dialog.getByRole('alert')).toContainText("We couldn't send the test");
  await expect(dialog.getByRole('alert')).toContainText('Nothing was sent. Try again in a few minutes.');
  await shot(page, 'failed');
  await page.unroute(route);

  // D-128 (4): a 409 test_blocked names the server's blocker at once, even when the reloads after it fail,
  // and keeps the test unavailable until the dialog is opened again.
  const fail = (r: import('@playwright/test').Route) => (r.request().method() === 'GET' ? r.fulfill(json(503, { code: 'unavailable', message: '' })) : r.continue());
  const reloads = [`**/api/campaigns/${id}`, '**/api/campaigns/*/recipients', '**/api/campaigns/*/recipients/review'];
  await page.route(route, (r) => r.fulfill(json(409, { code: 'test_blocked', message: '', blockers: [{ code: 'recipients_checking' }] })));
  for (const r of reloads) await page.route(r, fail);
  await submit.click();
  await expect(dialog.getByRole('alert')).toContainText('Recipients are still being checked: wait for checking to finish');
  await expect(submit).toHaveAttribute('aria-disabled', 'true');
  await axe(page);
  await shot(page, 'blocked-409');
  await page.unroute(route);
  for (const r of reloads) await page.unroute(r);
  await page.keyboard.press('Escape');
  await opener(page).click();
  await expect(submit).not.toHaveAttribute('aria-disabled', 'true');

  // D8 (arch §5.1): another tab saved first. The dialog closes and the page's conflict banner shows.
  sql(`UPDATE campaigns SET version = version + 1, updated_at = now() WHERE id = ${id}`);
  await submit.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'This draft was changed somewhere else' })).toBeVisible();
});

test('a field the file lacks blocks the test in the dialog, and removing it frees the test without a reload (D-083, D-124 (3))', async ({ page }) => {
  await signIn(page);
  await draft(page, 'Field check', 'Hello {{name}}', 'Dear {{name}}');
  await page.getByRole('textbox', { name: /^Preview text/ }).fill('At {{clinic}}');
  await expect(page.getByText(/^Saved at /)).toBeVisible();
  await upload(page, csv('nameonly.csv', 'recipient,name\ntan.ah.kow@example.com,Tan Ah Kow\n'));
  await expect(page.locator('#sec-to').getByText("Message uses {{clinic}}, which isn't in your recipients.")).toBeVisible();
  // "Preview and test" stays available; the dialog gates the test itself.
  await expect(opener(page)).not.toHaveAttribute('aria-disabled');
  await opener(page).click();
  const dialog = theDialog(page);
  await expect(dialog.getByRole('alert')).toContainText("Message uses {{clinic}}, which isn't in your recipients");
  const blocked = dialog.getByRole('button', { name: /^Send test/ });
  await expect(blocked).toHaveAttribute('aria-disabled', 'true');
  await expect(blocked).toHaveAccessibleDescription("Message uses {{clinic}}, which isn't in your recipients.");
  // Only in the preview, the missing column shows as {{clinic}}; the row fills the rest (D-122 (2)).
  await expect(dialog.getByText('At {{clinic}}', { exact: true })).toBeVisible(); // the preheader line
  await expect(letter(page)).toHaveText('Dear Tan Ah Kow');
  await axe(page);
  await shot(page, 'missing');
  await page.keyboard.press('Escape');

  await page.getByRole('textbox', { name: /^Preview text/ }).fill('');
  await expect(page.getByText(/^Saved at /)).toBeVisible();
  await expect(page.locator('#sec-to').getByText(/Message uses/)).toHaveCount(0);
  await opener(page).click();
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Send test of row 2' })).not.toHaveAttribute('aria-disabled', 'true');
});

test('no file: fields block the test, no fields allow it; a save that fails blocks it with Try again (D-084 (3), D-123 R5)', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);
  // nofile: the message has fields and there's no file, so there's no picker and no test.
  await draft(page, `No file ${Date.now()}`, 'Hello {{name}}', 'Dear {{name}}');
  await opener(page).click();
  const dialog = theDialog(page);
  await expect(dialog.getByRole('heading', { name: 'Preview and test' })).toBeFocused(); // no picker: the title (D-122 (6))
  await expect(dialog.locator('#row-now')).toHaveCount(0);
  await expect(dialog.getByText('Add recipients first. Your message uses fields, so the test fills them from a recipient.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Send test', exact: true })).toHaveAttribute('aria-disabled', 'true');
  await expect(letter(page)).toContainText('Dear {{name}}');
  await axe(page);
  await shot(page, 'nofile');
  await page.keyboard.press('Escape');

  // nofields: nothing to fill, so a test without a file is allowed and sends.
  await page.goto('/campaigns');
  await draft(page, `No fields ${Date.now()}`, 'Hello resident', 'Dear resident');
  await opener(page).click();
  await expect(dialog.getByText('Your message has no fields to fill, so you can send a test before adding recipients.')).toBeVisible();
  const send = dialog.getByRole('button', { name: 'Send test', exact: true });
  await expect(send).not.toHaveAttribute('aria-disabled', 'true');
  await axe(page);
  await shot(page, 'nofields');
  // D-128 (6): with storage refusing to save the addresses, a sent test still reads as sent.
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('quota', 'QuotaExceededError');
    };
  });
  await send.click();
  await expect(dialog.locator('[data-slot="alert"]').getByText(/^Test sent to .+ at \d{1,2}:\d{2} [ap]m SGT\.$/)).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press('Escape');

  // save-failed: an edit that can't be saved when the dialog opens blocks the test, with Try again.
  const save = '**/api/campaigns/*/message';
  await page.route(save, (r) => (r.request().method() === 'PUT' ? r.fulfill({ status: 503, contentType: 'application/json', body: '{"code":"unavailable","message":""}' }) : r.continue()));
  await page.getByRole('textbox', { name: 'Subject' }).fill('Hello again');
  await opener(page).click();
  const failed = dialog.getByRole('alert').filter({ hasText: "We couldn't save your latest changes, so nothing was sent." });
  await expect(failed).toBeVisible({ timeout: 15_000 });
  await expect(failed).toContainText('The preview shows your last saved version.');
  await expect(send).toHaveAttribute('aria-disabled', 'true');
  await axe(page);
  await shot(page, 'save-failed');
  await page.unroute(save);
  await failed.getByRole('button', { name: 'Try again' }).click();
  await expect(failed).toHaveCount(0);
  await expect(send).not.toHaveAttribute('aria-disabled', 'true');
});

test('at 320 the picker, then the test, then the letter; wide, the letter sits left of the test (D-123 R4)', async ({ page }) => {
  await signIn(page);
  await draft(page, `Layout ${Date.now()}`, 'Your appointment, {{name}}', 'At {{clinic}}.');
  await upload(page, csv('flu.csv', 'recipient,name,clinic\ntan@example.com,Tan Ah Kow,Ang Mo Kio Polyclinic\n'));
  await opener(page).click();
  const dialog = theDialog(page);
  await expect(letter(page)).toHaveText('At Ang Mo Kio Polyclinic.');
  const box = async () => {
    const picker = (await dialog.locator('#row-now').boundingBox())!;
    const test = (await dialog.getByRole('heading', { name: 'Send a test to me' }).boundingBox())!;
    const frame = (await dialog.locator('iframe[title="Email preview"]').boundingBox())!;
    return { picker, test, frame };
  };
  for (const [width, height] of [[1280, 720], [1231, 751], [320, 900]] as const) {
    await page.setViewportSize({ width, height });
    const { picker, test, frame } = await box();
    if (width >= 768) expect(frame.x + frame.width, `letter left of the test at ${width}px`).toBeLessThanOrEqual(test.x);
    else {
      expect(picker.y, 'picker first at 320').toBeLessThan(test.y);
      expect(test.y, 'then the test, then the letter').toBeLessThan(frame.y);
    }
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `no sideways scroll at ${width}px` }).toBe(width); // settles a frame after the resize
  }
  await page.screenshot({ path: 'ux-review/fe78-open-320.png' });
  await page.keyboard.press('Escape');
  // At 320, Send sits right of "Preview and test" or wraps under it, inside the sheet (D-120 (2), UX-49).
  const sendB = (await page.getByRole('button', { name: 'Send', exact: true }).boundingBox())!;
  const previewB = (await opener(page).boundingBox())!;
  expect(previewB.x + previewB.width <= sendB.x || previewB.y + previewB.height <= sendB.y).toBe(true);
  expect(sendB.x + sendB.width).toBeLessThanOrEqual(320 - 16);
  await page.screenshot({ path: 'ux-review/fix-longnames-page-320.png', fullPage: true });
});
