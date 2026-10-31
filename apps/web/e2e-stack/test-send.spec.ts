import { execSync } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';

// S-050 on the campaign page (FE-44; J4, D-083..D-086; mockups/campaign-page.html #test): the test
// dialog, its row picker on the rows API, and a send that reaches only the test addresses (UX-27).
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
const csv = (name: string, text: string) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
const SINK = process.env.MAIL_SINK_URL ?? 'http://127.0.0.1:8005';
const sql = (text: string) =>
  execSync('docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -qtA -U postgres -d postwoman', { cwd: '../..', input: text }).toString().trim();
const section = (page: Page, name: string) => page.getByRole('heading', { level: 2, name: new RegExp(`^${name} `) });

test('send a test from the campaign page: addresses, the row, the result, only the test addresses get it', async ({ page }) => {
  const me = await signIn(page);
  const name = `Test send ${Date.now()}`;
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  // Header and the whole checklist fit a 1280×720 window (D-095).
  const list = await page.getByRole('list', { name: 'Campaign checklist' }).boundingBox();
  expect(list!.y + list!.height).toBeLessThanOrEqual(720);

  await page.getByRole('button', { name: 'Add sender' }).click();
  await page.getByRole('textbox', { name: 'Sender name' }).fill('Ministry of Health');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('link', { name: 'Write message' }).click();
  await page.getByRole('textbox', { name: 'Subject' }).fill(`Flu jab for {{name}} ${name}`);
  await page.getByRole('textbox', { name: 'Message' }).click();
  await page.keyboard.type('Dear {{name}}, your jab is ready.');
  await expect(page.getByText(/^Saved at /)).toBeVisible();
  await page.getByRole('link', { name: 'Done' }).click();
  await page.getByRole('link', { name: 'Add recipients' }).click();
  await page.locator('input[type=file]').setInputFiles(
    csv('flu.csv', 'recipient,name\ntan.ah.kow@example.com,Tan Ah Kow\nlim.mei@example.com,Lim Mei\nnot-an-email,Bad\nlim.mei@example.com,Again\n'),
  );
  await expect(page.getByText(/will receive/i).first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('link', { name: 'Done' }).first().click();
  await expect(section(page, 'To')).toBeFocused();
  await expect(section(page, 'Test')).toHaveText('Test Recommended');
  // The preview is the real email for the first recipient, in its sandboxed frame (S4).
  await expect(page.frameLocator('iframe[title="Email preview"]').locator('td.pw-body')).toHaveText('Dear Tan Ah Kow, your jab is ready.');
  await expect(page.locator('iframe[title="Email preview"]')).toHaveAttribute('sandbox', '');

  // The one above the preview; the Test section's own button becomes "Send another" after a test.
  const opener = page.getByRole('region', { name: 'Preview' }).getByRole('button', { name: 'Send a test' });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Send a test email' });
  const first = dialog.getByRole('textbox', { name: 'Address 1' });
  await expect(first).toBeFocused();
  await expect(first).toHaveValue(me);
  await expect(dialog.getByText('Row 2 · tan.ah.kow@example.com')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Previous recipient' })).toHaveAttribute('aria-disabled', 'true');
  await axe(page);

  // A bad address stops the send and takes focus (UX-26).
  await dialog.getByRole('button', { name: 'Add another address' }).click();
  await expect(dialog.getByRole('textbox', { name: 'Address 2' })).toBeFocused();
  await page.keyboard.type('ops@moh');
  await dialog.getByRole('button', { name: 'Send test to 2 addresses' }).click();
  await expect(dialog.getByRole('textbox', { name: 'Address 2' })).toBeFocused();
  await expect(dialog.getByText('Enter an email address in the format name@example.com.')).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Address 2' }).fill('ops@moh.gov.sg');

  // Find offers only rows that get the email (D-088): the repeated row 5 isn't one.
  await dialog.getByRole('searchbox', { name: 'Use a different recipient' }).fill('Lim.Mei@example.com');
  await dialog.getByRole('button', { name: 'Find' }).click();
  await expect(dialog.getByRole('button', { name: /^Use row/ })).toHaveText(['Use row 3 · lim.mei@example.com']);
  await dialog.getByRole('button', { name: 'Use row 3 · lim.mei@example.com' }).click();
  await expect(dialog.getByText('Row 3 · lim.mei@example.com')).toBeFocused();
  await expect(dialog.getByRole('status')).toHaveText('Using row 3, lim.mei@example.com.');

  await dialog.getByRole('button', { name: 'Send test to 2 addresses' }).click();
  // Announced through the dialog's own status region (the page's is aria-hidden while it's open), and shown.
  const sentence = new RegExp(`^Test sent to ${me.replace(/[.]/g, '\\.')} and ops@moh\\.gov\\.sg at .+, using row 3 \\(lim\\.mei@example\\.com\\)\\.$`);
  await expect(dialog.getByRole('status')).toHaveText(sentence);
  await expect(dialog.locator('[data-slot="alert"]').getByText(sentence)).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(opener).toBeFocused();
  await expect(section(page, 'Test')).toHaveText('Test Done');
  await expect(page.getByText(/^Last test .* using row 3$/)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Send to \d+ recipients?$/ })).toBeVisible(); // ready: Send is live (D-098)

  // The sink: one message per test address, never to the row's own address (UX-27).
  const sent = ((await (await fetch(`${SINK}/messages`)).json()) as { to: string[]; cc: string[]; bcc: string[]; subject: string }[]).filter((m) =>
    m.subject.endsWith(name),
  );
  expect(sent.map((m) => m.to[0]).sort()).toEqual([me, 'ops@moh.gov.sg'].sort());
  expect(sent.every((m) => m.to.length === 1 && !m.cc.length && !m.bcc.length)).toBe(true);
  expect(sent.map((m) => m.subject)).toEqual([`Flu jab for Lim Mei ${name}`, `Flu jab for Lim Mei ${name}`]);
  expect(JSON.stringify(sent.map((m) => [m.to, m.cc, m.bcc]))).not.toContain('lim.mei@example.com');

  // A change to the message makes the test out of date: Recommended again, never blocking (D-106).
  await page.getByRole('link', { name: 'Edit message' }).click();
  await page.getByRole('textbox', { name: 'Subject' }).fill('Changed');
  await expect(page.getByText(/^Saved at /)).toBeVisible();
  await page.getByRole('link', { name: 'Done' }).click();
  await expect(section(page, 'Message')).toBeFocused();
  // As soon as the edit saves (the save says so), and still after a reload.
  await expect(section(page, 'Test')).toHaveText('Test Recommended');
  await page.reload();
  await expect(section(page, 'Test')).toHaveText('Test Recommended');
  await expect(page.getByText(/^Changed since your last test \(\d{1,2}:\d{2} [ap]m\)$/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send another test' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Send to \d+ recipients?$/ })).toBeVisible(); // Send stays live
});

test('the test dialog: 5 addresses at most, the rate limit, refused addresses, other failures, and a conflict shows the banner (SA-37 D1, D5-D8)', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill(`Test failures ${Date.now()}`);
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('button', { name: 'Add sender' }).click();
  await page.getByRole('textbox', { name: 'Sender name' }).fill('Ministry of Health');
  await page.getByRole('button', { name: 'Save' }).click();
  const id = Number(new URL(page.url()).pathname.split('/')[2]);
  await page.getByRole('link', { name: 'Write message' }).click();
  await page.getByRole('textbox', { name: 'Subject' }).fill('Flu jab for {{name}}');
  await page.getByRole('textbox', { name: 'Message' }).click();
  await page.keyboard.type('Dear {{name}}');
  await expect(page.getByText(/^Saved at /)).toBeVisible();
  await page.getByRole('link', { name: 'Done' }).click();
  await page.getByRole('link', { name: 'Add recipients' }).click();
  await page.locator('input[type=file]').setInputFiles(csv('flu.csv', 'recipient,name\ntan.ah.kow@example.com,Tan Ah Kow\n'));
  await expect(page.getByText(/will receive/i).first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('link', { name: 'Done' }).first().click();

  await page.getByRole('region', { name: 'Preview' }).getByRole('button', { name: 'Send a test' }).click();
  const dialog = page.getByRole('dialog', { name: 'Send a test email' });
  const submit = dialog.getByRole('button', { name: /^Send test to/ });
  // D1: five addresses, then no sixth field.
  for (let i = 2; i <= 5; i++) {
    await dialog.getByRole('button', { name: 'Add another address' }).click();
    await dialog.getByRole('textbox', { name: `Address ${i}` }).fill(`t${i}@moh.gov.sg`);
  }
  await expect(dialog.getByRole('button', { name: 'Add another address' })).toHaveCount(0);
  await expect(dialog.getByText("You've added 5 addresses, the most for one test.")).toBeVisible();

  const route = '**/api/campaigns/*/test-send';
  const json = (status: number, body: unknown) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
  // D5 (D-084): all or nothing, with the retry time.
  await page.route(route, (r) => r.fulfill(json(429, { code: 'rate_limited', message: '', used: 18, limit: 20, retryAt: Date.now() + 3_600_000 })));
  await submit.click();
  await expect(dialog.getByRole('alert')).toContainText("You've reached the limit of 20 test emails an hour");
  await expect(dialog.getByRole('alert')).toContainText(/Nothing was sent this time\. Remove 3 addresses, or send this test at \d{1,2}:\d{2} [ap]m\./);
  await axe(page);
  await page.unroute(route);

  // D6 (D-101 (6), D-102 (10)): the server's words under the field holding the refused address, which takes focus.
  const refused = "This test environment can't send to this address. Use an address on its allowlist.";
  await page.route(route, (r) => r.fulfill(json(400, { code: 'validation', message: '', fields: [{ path: 'body.to.2', message: refused }] })));
  await submit.click();
  await expect(dialog.getByRole('textbox', { name: 'Address 3' })).toBeFocused();
  await expect(dialog.getByRole('textbox', { name: 'Address 3' })).toHaveAccessibleDescription(new RegExp(`^${refused.replace(/[.]/g, '\\.')}`));
  await expect(dialog.getByText(refused)).toHaveCount(1);
  await axe(page);
  await page.unroute(route);

  // D7: any other failure says nothing was sent.
  await page.route(route, (r) => r.fulfill(json(500, { code: 'internal', message: '' })));
  await submit.click();
  await expect(dialog.getByRole('alert')).toContainText("We couldn't send the test");
  await expect(dialog.getByRole('alert')).toContainText('Nothing was sent. Try again in a few minutes.');
  await page.unroute(route);

  // D8 (arch §5.1): another tab saved first. The dialog closes and the page's conflict banner shows, never a silent close.
  sql(`UPDATE campaigns SET version = version + 1, updated_at = now() WHERE id = ${id}`);
  await submit.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'This draft was changed somewhere else' })).toBeVisible();
});

test('removing a field the file lacks clears the To flag and allows a test, without a reload (3c31a6d)', async ({ page }) => {
  await signIn(page);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill('Field check');
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('button', { name: 'Add sender' }).click();
  await page.getByRole('textbox', { name: 'Sender name' }).fill('Ministry of Health');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('link', { name: 'Write message' }).click();
  await page.getByRole('textbox', { name: 'Subject' }).fill('Hello {{name}}');
  await page.getByRole('textbox', { name: /^Preview text/ }).fill('At {{clinic}}');
  await page.getByRole('textbox', { name: 'Message' }).click();
  await page.keyboard.type('Dear {{name}}');
  await expect(page.getByText(/^Saved at /)).toBeVisible();
  await page.getByRole('link', { name: 'Done' }).click();
  await page.getByRole('link', { name: 'Add recipients' }).click();
  await page.locator('input[type=file]').setInputFiles(csv('nameonly.csv', 'recipient,name\ntan.ah.kow@example.com,Tan Ah Kow\n'));
  await expect(page.getByText(/will receive/i).first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('link', { name: 'Done' }).first().click();
  await expect(section(page, 'To')).toHaveText('To Fix this');
  await expect(page.getByRole('link', { name: "Message uses {{clinic}}, which isn't in your recipients" })).toBeVisible();
  const sendTest = page.getByRole('region', { name: 'Preview' }).getByRole('button', { name: 'Send a test' });
  await expect(sendTest).toHaveAttribute('aria-disabled', 'true');

  await page.getByRole('link', { name: 'Edit message' }).click();
  await page.getByRole('textbox', { name: /^Preview text/ }).fill('');
  await expect(page.getByText(/^Saved at /)).toBeVisible();
  await page.getByRole('link', { name: 'Done' }).click();
  await expect(section(page, 'To')).toHaveText('To Done');
  await expect(sendTest).not.toHaveAttribute('aria-disabled');
});

test('the row picker fits long column names without overlap, in the order the message uses them', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill(`Long names ${Date.now()}`);
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('button', { name: 'Add sender' }).click();
  await page.getByRole('textbox', { name: 'Sender name' }).fill('Ministry of Health');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('link', { name: 'Write message' }).click();
  await page.getByRole('textbox', { name: 'Subject' }).fill('Your appointment, {{name}}');
  await page.getByRole('textbox', { name: 'Message' }).click();
  await page.keyboard.type('At {{clinic}}, {{clinic_address}} on {{appointment_date}} at {{appointment_time}}. Ref {{a_very_long_reference_number_column}}.');
  await expect(page.getByText(/^Saved at /)).toBeVisible();
  await page.getByRole('link', { name: 'Done' }).click();
  await page.getByRole('link', { name: 'Add recipients' }).click();
  await page.locator('input[type=file]').setInputFiles(
    csv(
      'long.csv',
      'recipient,reference_no,a_very_long_reference_number_column,appointment_time,appointment_date,clinic_address,clinic,name\n' +
        'tan@example.com,R1,FLU26-000001-XYZ,8:30 am,Fri 20 Nov 2026,"21 Ang Mo Kio Central 2, #01-01, Singapore 569666",Ang Mo Kio Polyclinic,Tan Ah Kow\n',
    ),
  );
  await expect(page.getByText(/will receive/i).first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('link', { name: 'Done' }).first().click();
  await page.getByRole('region', { name: 'Preview' }).getByRole('button', { name: 'Send a test' }).click();
  const dialog = page.getByRole('dialog', { name: 'Send a test email' });
  const list = dialog.locator('dl[aria-labelledby="row-now"]');
  // The message's order (subject, then body), not the file's.
  await expect(list.locator('dt')).toHaveText(['name', 'clinic', 'clinic_address', 'appointment_date', 'appointment_time', 'a_very_long_reference_number_column']);

  for (const [width, height] of [[1280, 720], [1231, 751], [320, 900]] as const) {
    await page.setViewportSize({ width, height });
    const dts = await list.locator('dt').all();
    const dds = await list.locator('dd').all();
    for (const [i, dt] of dts.entries()) {
      const a = (await dt.boundingBox())!;
      const b = (await dds[i]!.boundingBox())!;
      // Side by side from 640 px; stacked (name over value) below.
      if (width >= 640) expect(a.x + a.width, `${await dt.textContent()} at ${width}px`).toBeLessThanOrEqual(b.x);
      else expect(a.y + a.height, `${await dt.textContent()} at ${width}px`).toBeLessThanOrEqual(b.y);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `no sideways scroll at ${width}px`).toBe(width);
  }
  // The long name breaks after an underscore, not mid-word (UX-39 L1).
  await expect(list.locator('dt').last().locator('wbr')).toHaveCount(5);
  await page.setViewportSize({ width: 1280, height: 720 });
  await list.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'ux-review/fix-rowpicker-1280x720.png' });
  await page.setViewportSize({ width: 320, height: 900 });
  await list.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'ux-review/fix-rowpicker-320.png' });

  // Opened at 320: the body starts at the top, so the hint and label show above the focused field (UX-39 L2a),
  // and the footer stacks full width with the primary on top (L2b).
  await page.keyboard.press('Escape');
  await page.getByRole('region', { name: 'Preview' }).getByRole('button', { name: 'Send a test' }).click();
  await expect(dialog.getByRole('textbox', { name: 'Address 1' })).toBeFocused();
  await expect(dialog.getByText('Up to 5 email addresses.')).toBeInViewport();
  expect(await dialog.locator('form > div.overflow-y-auto').evaluate((el) => el.scrollTop)).toBe(0);
  const send = (await dialog.getByRole('button', { name: /^Send test to/ }).boundingBox())!;
  const cancel = (await dialog.getByRole('button', { name: 'Cancel' }).boundingBox())!;
  expect(send.y + send.height).toBeLessThanOrEqual(cancel.y);
  expect(Math.round(send.width)).toBe(Math.round(cancel.width));
  await page.screenshot({ path: 'ux-review/fix-testdialog-open-320.png' });
  await page.keyboard.press('Escape');
  // The Message section's field tokens and "uses N fields" break at underscores too.
  expect(await page.getByText(/uses 6 fields/).locator('wbr').count()).toBeGreaterThanOrEqual(5); // at least the long name's
  // Send and Schedule stack full width under 640 px, Send on top (UX-39).
  const sendB = (await page.getByRole('button', { name: 'Send to 1 recipient' }).boundingBox())!;
  const schedB = (await page.getByRole('button', { name: 'Schedule' }).boundingBox())!;
  expect(sendB.y + sendB.height).toBeLessThanOrEqual(schedB.y);
  expect(Math.round(sendB.width)).toBe(Math.round(schedB.width));
  // A comma after a field token never starts a line (it shares the token's box).
  await expect(page.locator('span.inline-flex.items-baseline', { hasText: '{{clinic}},' })).toHaveCount(1);
  await page.screenshot({ path: 'ux-review/fix-longnames-page-320.png', fullPage: true });
  await page.locator('#sec-message').locator('xpath=..').screenshot({ path: 'ux-review/fix-message-summary-320.png' });
});
