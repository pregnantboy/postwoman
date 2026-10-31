import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';
import { upload } from './campaign.js';

// FE-55 (S-051; J5, D-009, D-098, D-100..D-102; mockups/campaign-page.html 8a-8i): Send goes live, the
// confirm dialog, every recipient in the sink once, then the status page as SES events come back.
const dir = 'ux-review';
mkdirSync(dir, { recursive: true });
const SINK = process.env.MAIL_SINK_URL ?? 'http://127.0.0.1:8005';
const csv = (name: string, text: string) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
const sql = (text: string) =>
  execSync('docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -qtA -U postgres -d postwoman', { cwd: '../..', input: text }).toString().trim();
const axe = async (page: Page) =>
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).exclude('iframe[title="Email preview"]').analyze()).violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
    ),
  ).toEqual([]);

/** A ready campaign: sender, message, a checked file of `rows` and (unless `test` is false) a current test. Ends on the campaign page. */
async function readyCampaign(page: Page, name: string, rows: string[], { test: withTest = true } = {}) {
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('button', { name: 'Add sender' }).click();
  await page.getByRole('textbox', { name: 'Sender name' }).fill('Ministry of Health');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('link', { name: 'Write message' }).click();
  await page.getByRole('textbox', { name: 'Subject' }).fill(`Flu jab for {{name}}, ${name}`);
  await page.getByRole('textbox', { name: 'Message' }).click();
  await page.keyboard.type('Dear {{name}}, your jab is ready.');
  await expect(page.getByText(/^Saved at /)).toBeVisible();
  await page.getByRole('link', { name: 'Done' }).click();
  await upload(page, csv('flu-oct.csv', `recipient,name\n${rows.map((r, i) => `${r},Person ${i + 1}`).join('\n')}\n`));
  if (!withTest) return;
  await page.getByRole('button', { name: 'Preview and test' }).click();
  const test = page.getByRole('dialog', { name: 'Send a test email' });
  await test.getByRole('button', { name: /^Send test to/ }).click();
  await expect(test.getByRole('paragraph').filter({ hasText: /^Test sent/ })).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press('Escape');
}

test('send a ready campaign: confirm, Starting, every recipient once in the sink, then Sent with a bounce and a complaint', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  const name = `Send ${Date.now()}`;
  const tag = Date.now().toString(36);
  const rows = [`ok+${tag}@example.com`, `bounce+${tag}@simulator.amazonses.com`, `complaint+${tag}@simulator.amazonses.com`];
  await readyCampaign(page, name, rows);

  // Ready (D-098): Send is live, labelled "Send" with no count (D-120 (2)), and says a summary comes first
  // (D-123). Schedule is hidden until S-054 (D-110 (3b), F1).
  const send = page.getByRole('button', { name: 'Send', exact: true });
  await expect(send).toHaveAccessibleDescription("You'll see a summary before anything is sent.");
  await expect(page.getByRole('button', { name: 'Schedule' })).toHaveCount(0);
  await expect(page.getByText('Sending arrives in a later release.')).toHaveCount(0);
  // D-100 (4): the feedback link only after a confirmed send, never on the draft (SA-37 E8).
  await expect(page.getByRole('link', { name: 'Tell us how this went' })).toHaveCount(0);
  await axe(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: `${dir}/fe55-ready-1280x720.png` });

  // The confirm dialog (8a): Go back first and focused; the summary; Escape goes back to Send.
  await send.click();
  const dialog = page.getByRole('alertdialog', { name: 'Send this campaign now?' });
  await expect(dialog.getByRole('button', { name: 'Go back' })).toBeFocused();
  // The envelope (From, Replies go to, To), then Campaign, Subject, Last test and Starts (confirm.html, FE-69).
  await expect(dialog.getByRole('definition')).toHaveText(['Ministry of Health via Postman', /@/, '3 recipients from flu-oct.csv', name, `Flu jab for {{name}}, ${name}`, /^\d{1,2}:\d{2} [ap]m SGT to .+, using row 2$/, 'Now']);
  await expect(dialog.getByText("Once sending starts, you can't stop it or take emails back.")).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Tell us how this went' })).toHaveCount(0); // SA-37 E8
  await axe(page);
  await page.screenshot({ path: `${dir}/fe55-confirm-1280x720.png` });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(send).toBeFocused();

  // Send: the dialog closes, the page becomes Starting/Sending with focus on its heading.
  await send.click();
  await dialog.getByRole('button', { name: 'Send to 3 recipients' }).click();
  await expect(dialog).toHaveCount(0, { timeout: 15_000 });
  const heading = page.locator('#run-h');
  await expect(heading).toBeFocused({ timeout: 10_000 });
  await expect(heading).toHaveText(/^(Starting…|Sending: \d of 3 done|Sent to \d of 3)$/);

  // Every recipient gets it exactly once (the sink's duplicate check, FE-53).
  await expect
    .poll(async () => {
      const messages = (await (await fetch(`${SINK}/messages`)).json()) as { to: string[] }[];
      return rows.map((r) => messages.filter((m) => m.to.includes(r)).length);
    }, { timeout: 60_000 })
    .toEqual([1, 1, 1]);
  expect(((await (await fetch(`${SINK}/stats`)).json()) as { duplicateDeliveryIds: string[] }).duplicateDeliveryIds).toEqual([]);

  // Events come back through ElasticMQ and the ingest (FE-54): Sent, one bounce, one complaint, both blacklisted.
  await expect(heading).toHaveText('Sent to 2 of 3', { timeout: 60_000 });
  await expect(page.getByText('1 bounced and 1 was reported as spam. What each means is below.')).toBeVisible({ timeout: 70_000 }); // D-110 (3a): complaints named
  await expect(page.getByRole('row', { name: /^Reported as spam .* 1$/ })).toBeVisible({ timeout: 70_000 });
  expect(sql(`SELECT string_agg(reason, ',' ORDER BY reason) FROM email_blacklist WHERE recipient_normalised LIKE '%+${tag}@simulator.amazonses.com'`)).toBe('complaint,hard_bounce');
  await axe(page);
  await page.screenshot({ path: `${dir}/fe55-sent-1280x720.png` });
});

test('every refusal shows in the dialog: changed in another tab, blocked, already sending (8f, 8g, 8h)', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  const name = `Refusals ${Date.now()}`;
  await readyCampaign(page, name, [`r1+${Date.now()}@example.com`]);
  const id = Number(new URL(page.url()).pathname.split('/')[2]);
  const send = page.getByRole('button', { name: 'Send', exact: true });
  const dialog = page.getByRole('alertdialog', { name: 'Send this campaign now?' });
  const confirm = () => dialog.getByRole('button', { name: /^(Send to 1 recipient|Try again)$/ });

  // 8f: another tab saved meanwhile.
  await send.click();
  sql(`UPDATE campaigns SET version = version + 1, updated_at = now() WHERE id = ${id}`);
  await confirm().click();
  const changed = dialog.getByText('This campaign was changed in another tab or window. Nothing was sent.');
  await expect(changed).toBeVisible();
  await expect(dialog.locator('[tabindex="-1"]').first()).toBeFocused(); // the alert, so it's read
  await expect(dialog.getByRole('button', { name: 'Go back' })).toHaveCount(0);
  await axe(page);
  await page.screenshot({ path: `${dir}/fe55-changed-1280x720.png` });
  await dialog.getByRole('button', { name: 'Load the latest version' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeFocused();

  // 8m: the message changed under the dialog (D-106 backstop): the note and the box, not an error, nothing sent.
  await expect(send).toBeVisible();
  await send.click();
  sql(`UPDATE campaigns SET last_test_sent_hash = 'stale' WHERE id = ${id}`);
  await confirm().click();
  const note = dialog.getByText('Message changed since your last test. Nothing was sent.');
  await expect(note).toBeVisible();
  await expect(dialog.locator('[tabindex="-1"]').first()).toBeFocused(); // the note, so it's read
  const box = dialog.getByRole('checkbox', { name: 'Send without a test' });
  await expect(box).not.toBeChecked();
  await expect(confirm()).toHaveAttribute('aria-disabled', 'true');
  await axe(page);
  // The page behind (aria-hidden under the modal, so by id) has been reloaded: Test is no longer Done (UX-39 L1).
  await expect(page.locator('#test-line')).toHaveText(/^Changed since your last test /);
  await page.screenshot({ path: `${dir}/fe59-8m-1280x720.png` });
  await dialog.getByRole('button', { name: 'Go back' }).click();
  await expect(page.locator('#test-line')).toHaveText(/^Changed since your last test /);

  // 8g: a test code with another blocker lists only the other (a newer file still being checked).
  await page.reload();
  await send.click();
  sql(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES (${id}, 'campaigns/${id}/${Date.now()}.csv', 'new.csv', 'processing', '{recipient}')`);
  await dialog.getByRole('checkbox', { name: 'Send without a test' }).check();
  // The box is ticked, so the flag goes; the server still refuses for the file. Fake the mix the backstop would give.
  await page.route('**/api/campaigns/*/send', (r) =>
    r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ code: 'send_blocked', message: '', blockers: [{ code: 'test_changed' }, { code: 'recipients_checking' }] }) }),
  );
  await confirm().click();
  await expect(dialog.getByText('Something needs fixing before you can send. Nothing was sent.')).toBeVisible();
  await expect(dialog.getByRole('listitem')).toHaveText(['Recipients are still being checked: wait for checking to finish']);
  await page.screenshot({ path: `${dir}/fe55-blocked-1280x720.png` });
  await page.unroute('**/api/campaigns/*/send');
  await page.keyboard.press('Escape'); // same as its one button
  await expect(page.locator('#sec-to')).toBeFocused();
  sql(`DELETE FROM imports WHERE campaign_id = ${id} AND status = 'processing'`);
  await page.reload();

  // 8m, test_needed (SA-37 C7): the server has no test at all, though this tab thinks it's current.
  const freshTest = async () => {
    await page.getByRole('button', { name: 'Preview and test' }).click();
    const t = page.getByRole('dialog', { name: 'Send a test email' });
    await t.getByRole('button', { name: /^Send test to/ }).click();
    await expect(t.getByRole('paragraph').filter({ hasText: /^Test sent/ })).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press('Escape');
  };
  await freshTest();
  await send.click();
  sql(`UPDATE campaigns SET last_test_sent_hash = NULL WHERE id = ${id}`);
  await confirm().click();
  await expect(dialog.getByText('No test sent yet. Nothing was sent.')).toBeVisible();
  await expect(dialog.getByRole('checkbox', { name: 'Send without a test' })).not.toBeChecked();
  await expect(confirm()).toHaveAttribute('aria-disabled', 'true');
  await dialog.getByRole('button', { name: 'Go back' }).click();

  // 8h: sent from another tab after this one opened the summary. A fresh test first, so Send is live again.
  await freshTest();
  await send.click();
  sql(`UPDATE campaigns SET status = 'sending', sent_at = now() WHERE id = ${id};
       INSERT INTO campaign_runs (campaign_id, kind, status, import_id) SELECT ${id}, 'initial', 'materialising', id FROM imports WHERE campaign_id = ${id} AND status = 'ready';`);
  await confirm().click();
  await expect(dialog.getByText('This campaign has already started sending.')).toBeVisible();
  await page.screenshot({ path: `${dir}/fe55-already-1280x720.png` });
  await dialog.getByRole('button', { name: 'See sending status' }).click();
  await expect(page.locator('#run-h')).toBeFocused({ timeout: 10_000 });
  await expect(page.locator('#run-h')).toHaveText('Starting…');
});

test('busy, no reply and the allowlist refusal show in the dialog; Go back returns to Send (8d, 8e, 8i)', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  await readyCampaign(page, `Failures ${Date.now()}`, [`f1+${Date.now()}@example.com`]);
  const send = page.getByRole('button', { name: 'Send', exact: true });
  const dialog = page.getByRole('alertdialog', { name: 'Send this campaign now?' });
  const route = '**/api/campaigns/*/send';
  const json = (status: number, body: unknown) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

  // 8c: in flight. The answer is held back so the state can be seen: both buttons unavailable, the spinner.
  let release = () => {};
  await page.route(route, async (r) => {
    await new Promise<void>((done) => (release = done));
    await r.fulfill(json(503, { code: 'ses_busy', message: 'busy' }));
  });
  await send.click();
  await dialog.getByRole('button', { name: 'Send to 1 recipient' }).click();
  const starting = dialog.getByRole('button', { name: 'Starting…' });
  await expect(starting).toHaveAttribute('aria-disabled', 'true');
  await expect(dialog.getByRole('button', { name: 'Go back' })).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape'); // ignored while starting
  await expect(dialog).toBeVisible();
  await page.screenshot({ path: `${dir}/fe55-starting-1280x720.png` });
  release();
  await expect(dialog.getByText("We couldn't start sending. Nothing was sent.")).toBeVisible();
  await page.unroute(route);
  await dialog.getByRole('button', { name: 'Go back' }).click();

  // 8d: the service is busy.
  await page.route(route, (r) => r.fulfill(json(503, { code: 'ses_busy', message: 'busy' })));
  await send.click();
  await dialog.getByRole('button', { name: 'Send to 1 recipient' }).click();
  await expect(dialog.getByText("We couldn't start sending. Nothing was sent.")).toBeVisible();
  await expect(dialog.locator('[tabindex="-1"]').first()).toBeFocused();
  await expect(dialog.getByRole('button', { name: 'Try again' })).toBeVisible();
  await axe(page);
  await page.screenshot({ path: `${dir}/fe55-busy-1280x720.png` });
  await page.unroute(route);

  // 8e: no answer at all. Go back returns focus to Send (the campaign didn't start).
  await page.route(route, (r) => r.abort());
  await dialog.getByRole('button', { name: 'Try again' }).click();
  await expect(dialog.getByText("We didn't hear back, so we don't know if sending started.")).toBeVisible();
  await expect(dialog.getByText(/Nothing was sent/)).toHaveCount(0); // it may have started (D-100 (1), SA-37 C10)
  await page.screenshot({ path: `${dir}/fe55-noreply-1280x720.png` });
  await dialog.getByRole('button', { name: 'Go back' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(send).toBeFocused();
  await page.unroute(route);

  // 8i: outside the allowlist, shown alone even with another blocker (D-102 (3)); Go back only.
  await page.route(route, (r) =>
    r.fulfill(json(409, { code: 'send_blocked', message: '', blockers: [{ code: 'test_changed' }, { code: 'not_allowlisted', count: 1 }] })), // count ≤ the 1 recipient
  );
  await send.click();
  await dialog.getByRole('button', { name: 'Send to 1 recipient' }).click();
  await expect(dialog.getByText("1 recipient isn't on this test environment's allowlist. Nothing was sent.")).toBeVisible();
  await expect(dialog.getByRole('listitem')).toHaveCount(0);
  await expect(dialog.getByRole('button')).toHaveText(['Go back']);
  await axe(page);
  await page.screenshot({ path: `${dir}/fe55-allowlist-1280x720.png` });
  await page.keyboard.press('Escape');
  await expect(send).toBeFocused();
  await page.unroute(route);

  // 8e for real (SA-37 C10): the send reached the server and started, but the answer was lost. Try again
  // through the real route lands on 8h, never a second send.
  await page.route(route, async (r) => {
    await r.fetch();
    await r.abort();
  });
  await send.click();
  await dialog.getByRole('button', { name: 'Send to 1 recipient' }).click();
  await expect(dialog.getByText("We didn't hear back, so we don't know if sending started.")).toBeVisible();
  await expect(dialog.getByText(/Nothing was sent/)).toHaveCount(0);
  await page.unroute(route);
  await dialog.getByRole('button', { name: 'Try again' }).click();
  await expect(dialog.getByText('This campaign has already started sending.')).toBeVisible();
  await dialog.getByRole('button', { name: 'See sending status' }).click();
  await expect(page.locator('#run-h')).toBeFocused({ timeout: 10_000 });
});

test('outside production the dialog shows the Test environment notice (8b)', async ({ page }) => {
  test.setTimeout(120_000);
  // As staging answers: an allowlist is set (D-102 (4)).
  await page.route('**/api/auth/config', async (r) => {
    const res = await r.fetch();
    await r.fulfill({ response: res, json: { ...(await res.json()), recipientAllowlist: true } });
  });
  await signIn(page);
  await readyCampaign(page, `Staging ${Date.now()}`, [`s1+${Date.now()}@example.com`]);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Send this campaign now?' });
  await expect(dialog.getByText("Postman only sends to addresses on this environment's allowlist. If any recipient isn't on it, sending won't start.")).toBeVisible();
  await axe(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: `${dir}/fe55-staging-notice-1280x720.png` });
});

test('send without a test: Recommended, the note, the box gates Send, then every recipient gets it (D-106, 3b, 4, 8j-8l)', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  const name = `No test ${Date.now()}`;
  const tag = Date.now().toString(36);
  await readyCampaign(page, name, [`nt1+${tag}@example.com`, `nt2+${tag}@example.com`], { test: false });

  // 3b: ready without a test. The test is recommended, never red (D-106, D-123), and Send is live.
  await expect(page.locator('#test-line')).toHaveText('No test sent yet. Recommended.');
  const send = page.getByRole('button', { name: 'Send', exact: true });
  await expect(send).not.toHaveAttribute('aria-disabled');
  // D-108: Send is the one filled button even with no test; "Preview and test" never is (SA-37 A4).
  await expect(send).toHaveAttribute('data-variant', 'default');
  await expect(page.getByRole('button', { name: 'Preview and test' })).toHaveAttribute('data-variant', 'outline');
  // A5: while the recipients load, Send waits on a skeleton: never shown unavailable on a ready campaign.
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/api/campaigns/*/recipients', async (r) => (await held, r.continue()));
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(send).toHaveCount(0);
  await expect(page.getByText(/^To send:/)).toHaveCount(0);
  release();
  await expect(send).toBeVisible();
  await expect(send).not.toHaveAttribute('aria-disabled');
  await page.unroute('**/api/campaigns/*/recipients');
  await axe(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: `${dir}/fe59-3b-1280x720.png` });

  // 8j: the note and the unticked box; focus on Go back; Send gated and described.
  await send.click();
  const dialog = page.getByRole('alertdialog', { name: 'Send this campaign now?' });
  await expect(dialog.getByRole('button', { name: 'Go back' })).toBeFocused();
  await expect(dialog).toHaveAccessibleDescription(/No test sent yet\.$/);
  const box = dialog.getByRole('checkbox', { name: 'Send without a test' });
  await expect(box).not.toBeChecked();
  const confirm = dialog.getByRole('button', { name: 'Send to 2 recipients' });
  await expect(confirm).toHaveAttribute('aria-disabled', 'true');
  await expect(confirm).toHaveAccessibleDescription('Tick the box to continue.');
  await axe(page);
  await page.screenshot({ path: `${dir}/fe59-8j-1280x720.png` });

  // 8l: pressed unticked: no request, the reason above the box, focus to the box.
  let posted = 0;
  page.on('request', (r) => r.method() === 'POST' && r.url().endsWith('/send') && posted++);
  // Playwright won't click an aria-disabled button; a keyboard user can still press it.
  await confirm.focus();
  await page.keyboard.press('Enter');
  await expect(dialog.getByText('Tick the box to continue.', { exact: true }).first()).toBeVisible();
  await expect(box).toBeFocused();
  await expect(box).toHaveAttribute('aria-invalid', 'true');
  expect(posted).toBe(0);
  await axe(page);
  await page.screenshot({ path: `${dir}/fe59-8l-1280x720.png` });

  // 8k: ticked, Send is a normal button; unticked again on the next open.
  await box.check();
  await expect(dialog.getByText('Tick the box to continue.', { exact: true })).toHaveCount(1); // only the hidden description
  await expect(confirm).not.toHaveAttribute('aria-disabled');
  await page.screenshot({ path: `${dir}/fe59-8k-1280x720.png` });
  await page.keyboard.press('Escape');
  await send.click();
  await expect(box).not.toBeChecked();

  // Ticked and sent: the request says so, and every recipient gets it once.
  await box.check();
  const request = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/send'));
  await confirm.click();
  expect((await request).postDataJSON()).toMatchObject({ sendWithoutTest: true });
  await expect(page.locator('#run-h')).toBeFocused({ timeout: 15_000 });
  await expect
    .poll(async () => ((await (await fetch(`${SINK}/messages`)).json()) as { to: string[] }[]).filter((m) => m.to.some((t) => t.includes(`+${tag}@`))).length, { timeout: 60_000 })
    .toBe(2);
  await expect(page.getByText('None', { exact: true })).toBeVisible(); // "What you sent": Last test
});

test('a changed message after a test reads "Changed since your last test" and the dialog says so (4, 8k)', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  await readyCampaign(page, `Changed ${Date.now()}`, [`c1+${Date.now()}@example.com`]);
  await page.getByRole('link', { name: 'Edit message' }).click();
  await page.getByRole('textbox', { name: 'Subject' }).fill('A new subject');
  await expect(page.getByText(/^Saved at /)).toBeVisible();
  await page.getByRole('link', { name: 'Done' }).click();
  await expect(page.locator('#test-line')).toHaveText(/^Changed since your last test \(\d{1,2}:\d{2} [ap]m SGT\)$/);
  await axe(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: `${dir}/fe59-4-1280x720.png` });
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Send this campaign now?' });
  await expect(dialog.getByText('Message changed since your last test.', { exact: true })).toBeVisible();
  await dialog.getByRole('checkbox', { name: 'Send without a test' }).check();
  await page.screenshot({ path: `${dir}/fe59-8k-changed-1280x720.png` });
  // Under 640 px the buttons stack full width, Send on top (UX-39 L2b).
  await page.setViewportSize({ width: 320, height: 900 });
  const sendBox = (await dialog.getByRole('button', { name: 'Send to 1 recipient' }).boundingBox())!;
  const backBox = (await dialog.getByRole('button', { name: 'Go back' }).boundingBox())!;
  expect(sendBox.y + sendBox.height).toBeLessThanOrEqual(backBox.y);
  expect(Math.round(sendBox.width)).toBe(Math.round(backBox.width));
  await page.screenshot({ path: `${dir}/fix-senddialog-320.png` });
});

test('a save that fails just before Send keeps the dialog open, says nothing was sent, and makes no send request (D-102 (11), SA-37 C11)', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  await readyCampaign(page, `Unsaved ${Date.now()}`, [`u1+${Date.now()}@example.com`]);
  let posted = 0;
  page.on('request', (r) => r.method() === 'POST' && r.url().endsWith('/send') && posted++);
  await page.route('**/api/campaigns/*/message', (r) =>
    r.request().method() === 'PUT' ? r.fulfill({ status: 503, contentType: 'application/json', body: '{"code":"unavailable","message":""}' }) : r.continue(),
  );
  // An edit the server never gets, carried back to the campaign page.
  await page.getByRole('link', { name: 'Edit message' }).click();
  await page.getByRole('textbox', { name: 'Subject' }).fill('Not saved');
  await expect(page.getByText("We couldn't save your changes. Check your connection.")).toBeVisible();
  await page.getByRole('link', { name: 'Done' }).click();
  await page.getByRole('alertdialog', { name: 'Leave without saving?' }).getByRole('button', { name: 'Leave anyway' }).click();

  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Send this campaign now?' });
  await dialog.getByRole('button', { name: 'Send to 1 recipient' }).click();
  await expect(dialog.getByText("We couldn't save your latest changes, so nothing was sent.")).toBeVisible();
  await expect(dialog.getByText("We couldn't start sending. Nothing was sent.")).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Try again' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Try again' }).click();
  await expect(dialog.getByText("We couldn't save your latest changes, so nothing was sent.")).toBeVisible();
  expect(posted).toBe(0);
  await axe(page);
});

test('fonts stay in budget with the send dialog open, and the dialog fits with web fonts blocked (SA-37 H4, H11, H12)', async ({ page }) => {
  test.setTimeout(120_000);
  // Every font file the journey loads (sign-in, the campaign page, the dialog), and every origin it talks to.
  const fonts = new Map<string, number>();
  const origins = new Set<string>();
  page.on('request', (r) => {
    const url = new URL(r.url());
    origins.add(url.pathname.startsWith('/email/') ? `${url.origin}/email` : url.origin);
  });
  page.on('response', async (r) => {
    if (r.request().resourceType() === 'font' && r.status() === 200) fonts.set(r.url(), (await r.body()).length);
  });
  await signIn(page);
  await readyCampaign(page, `Fonts ${Date.now()}`, [`fo1+${Date.now()}@example.com`]);
  const send = page.getByRole('button', { name: 'Send', exact: true });
  const dialog = page.getByRole('alertdialog', { name: 'Send this campaign now?' });
  await send.click();
  await expect(dialog).toBeVisible();
  await page.waitForLoadState('networkidle');
  const total = [...fonts.values()].reduce((a, b) => a + b, 0);
  console.log(`Fonts, sign-in to send dialog: ${(total / 1024).toFixed(1)} kB in ${fonts.size} files`);
  expect(total, 'fonts with the send dialog open, Latin-only data (D-075, D-111 (2))').toBeLessThan(150 * 1024);
  // H4: our origin, plus the uploads bucket the CSV is PUT to (infra.md §1.2), plus the email's crest from the
  // api's APP_ORIGIN (/email/*, our origin in AWS; :3000 locally). No CDN, no analytics.
  expect([...origins].filter((o) => ![new URL(page.url()).origin, `${new URL(page.url()).origin}/email`, 'http://localhost:8333', 'http://localhost:3000/email'].includes(o))).toEqual([]);
  await page.keyboard.press('Escape');

  // H11: with every web font refused, the title, the summary and the buttons don't clip.
  await page.route('**/*.woff2', (r) => r.abort());
  await page.reload();
  for (const [width, height] of [[1280, 720], [320, 900]] as const) {
    await page.setViewportSize({ width, height });
    await send.click();
    await expect(dialog.getByRole('button', { name: 'Go back' })).toBeFocused();
    expect(await page.evaluate(() => [...document.fonts].some((f) => f.status === 'loaded')), 'no web font loaded').toBe(false);
    const parts = [dialog.getByRole('heading', { name: 'Send this campaign now?' }), ...(await dialog.getByRole('definition').all()), ...(await dialog.getByRole('button').all())];
    for (const part of parts) {
      const [clipped, right] = await part.evaluate((el) => [el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1, el.getBoundingClientRect().right]);
      expect(clipped, `${await part.textContent()} clips at ${width}px`).toBe(false);
      expect(right, `${await part.textContent()} stays on screen at ${width}px`).toBeLessThanOrEqual(width);
    }
    await page.screenshot({ path: `${dir}/fe72-fonts-blocked-${width === 320 ? '320' : '1280x720'}.png` });
    await page.keyboard.press('Escape');
  }
});
