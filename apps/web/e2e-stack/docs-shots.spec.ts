import { mkdirSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { ports } from '../ports.js';
import { csv, readyCampaign, upload } from './campaign.js';
import { codeFor } from './signin.js';

// The officer guide's screenshots (S-103, FE-143 "Screenshots"): one run redoes them all when the screens change.
//   DOCS_SHOTS=1 pnpm --filter @postwoman/web e2e:stack docs-shots --workers=1
// 1280 px, cropped to what the step talks about, written into the guide and committed. A fixed, plausible officer, so
// no throwaway e2e address reaches the guide. Run against the api's built app, like editor-uploads (APP_ORIGIN).
test.skip(!process.env.DOCS_SHOTS, 'guide screenshots only on request');
test.use({ baseURL: `http://localhost:${ports.api}`, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, contextOptions: { reducedMotion: 'reduce' } });

const OUT = new URL('../../docs/public/images/guide/', import.meta.url);
const OFFICER = 'tan_ah_kow@agency.gov.sg';
// Sign-in codes are rate-limited per address, so each run signs in as its own address and the shots show OFFICER.
const LOGIN = `docs-${Date.now().toString(36)}@agency.gov.sg`;
const SINK = process.env.MAIL_SINK_URL ?? `http://127.0.0.1:${ports.ses}`;

async function shot(page: Page, target: Locator | Locator[] | null, name: string, { keepFocus = false } = {}) {
  mkdirSync(OUT, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0); // no hover tooltips
  if (!keepFocus) await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.evaluate(([from, to]) => {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.nodeValue?.includes(from!)) n.nodeValue = n.nodeValue.replaceAll(from!, to!);
    for (const i of document.querySelectorAll('input')) if (i.value.includes(from!)) i.value = i.value.replaceAll(from!, to!);
  }, [LOGIN, OFFICER]);
  // JPEG: the paper texture makes 2x PNGs several MB each (infra.md §1.5 item 11 budget).
  const path = new URL(`${name}.jpg`, OUT).pathname;
  const opts = { path, type: 'jpeg' as const, quality: 82 };
  if (Array.isArray(target)) {
    // A crop around several parts, e.g. the message and the field menu that floats over it.
    const boxes = (await Promise.all(target.map((t) => t.boundingBox()))).filter((b) => b !== null);
    const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
    const pad = 24;
    const clip = { x: x - pad, y: y - pad, width: Math.max(...boxes.map((b) => b.x + b.width)) - x + 2 * pad, height: Math.max(...boxes.map((b) => b.y + b.height)) - y + 2 * pad };
    await page.screenshot({ ...opts, clip });
  } else await (target ? target.screenshot(opts) : page.screenshot(opts));
}

async function signInAs(page: Page) {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email address' }).fill(LOGIN);
  await page.getByRole('button', { name: 'Get code' }).click();
  await page.getByRole('heading', { level: 1, name: 'Check your email' }).waitFor();
  await shot(page, [page.getByRole('heading', { level: 1, name: 'Check your email' }), page.getByText('Use a different email')], 'sign-in-code');
  await page.getByRole('textbox', { name: 'Code' }).fill(await codeFor(LOGIN));
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { level: 1, name: 'Campaigns' }).waitFor();
}

test('guide screenshots', async ({ page }) => {
  test.setTimeout(6 * 60_000);
  const tag = Date.now().toString(36);
  await signInAs(page);

  // Create a campaign: the new page, nothing done yet.
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill('Flu jab reminder');
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('heading', { level: 1, name: 'Flu jab reminder' }).waitFor();
  await shot(page, [page.getByRole('link', { name: 'Back to campaigns' }), page.getByRole('textbox', { name: 'Message' })], 'campaign-checklist');

  // Recipients first: a small file with one invalid address, and the review.
  await upload(page, csv('flu-jab.csv', `recipient,name,clinic\ntan.ah.kow+${tag}@example.com,Tan Ah Kow,Bedok Polyclinic\nsiti.nur+${tag}@example.com,Siti Nur,Tampines Polyclinic\nnot-an-email,Cat,Bedok Polyclinic\n`));
  await page.locator('#sec-to').getByRole('link', { name: 'Review' }).click();
  await shot(page, page.getByRole('dialog').first(), 'recipients-review');
  await page.keyboard.press('Escape');

  // The message: a typed {{ opens the field menu with the file's columns; pick name, then type the rest.
  await page.getByRole('textbox', { name: 'Subject' }).fill('Your flu jab is ready');
  const body = page.getByRole('textbox', { name: 'Message' });
  const message = page.locator('#sec-message');
  await body.click();
  await page.keyboard.type('Dear ');
  await expect(page.getByRole('toolbar', { name: 'Message formatting' })).toBeVisible(); // the editor is awake
  await expect(body).toContainText('Dear');
  await page.keyboard.type('{{');
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await shot(page, [message, menu], 'field-menu', { keepFocus: true });
  // By keyboard, as the menu's hint says: the cursor stays after the field (a click puts it back at the start).
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: 'name', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(menu).toHaveCount(0);
  await expect(body).toContainText('{{name}}');
  await page.keyboard.type(', your flu jab is ready at {{clinic}}. Book a slot this week.');
  await expect(page.getByText(/^Saved$/)).toBeVisible();
  await shot(page, message, 'editor');

  // An image and an attachment, once checked.
  await body.press('End');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Image', exact: true }).first().click();
  const add = page.getByRole('dialog', { name: 'Add image' });
  // A plausible poster, drawn in a scratch tab: a 1 px test image would stretch across the message.
  const scratch = await page.context().newPage();
  await scratch.setViewportSize({ width: 640, height: 280 });
  await scratch.setContent('<body style="margin:0;display:grid;place-items:center;height:280px;background:#1f2f5c;color:#fffcf6;font:700 40px system-ui"><div style="text-align:center">Free flu jabs<div style="font:400 22px system-ui;margin-top:12px">Bedok and Tampines Polyclinics, Nov 2026</div></div></body>');
  const poster = await scratch.screenshot();
  await scratch.close();
  await add.locator('input[type=file]').setInputFiles({ name: 'clinic-poster.png', mimeType: 'image/png', buffer: poster });
  await add.getByLabel('Alt text', { exact: true }).fill('Flu jab clinic poster');
  await add.getByRole('button', { name: 'Insert image' }).click();
  await expect(body.locator('img[alt="Flu jab clinic poster"]')).toBeVisible({ timeout: 30_000 });
  await shot(page, message, 'image-upload');
  await body.press('End');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('toolbar', { name: 'Message formatting' }).getByRole('button', { name: 'Attach file' }).click();
  await (await chooser).setFiles({ name: 'clinic-map.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\n%guide\n') });
  await expect(body.getByRole('link', { name: 'clinic-map.pdf' })).toBeVisible();
  await expect(body).not.toContainText('checking for viruses', { timeout: 30_000 });
  await shot(page, message, 'attachment-link');

  // Preview and test, then the send summary (not sent).
  await page.getByRole('button', { name: 'Add sender' }).click();
  await page.getByRole('textbox', { name: 'Sender name' }).fill('Ministry of Health');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('textbox', { name: 'Sender name' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Preview and test' }).click();
  const test1 = page.getByRole('dialog', { name: 'Preview and test' });
  await expect(test1.getByRole('button', { name: /^Send test/ })).not.toHaveAttribute('aria-disabled', 'true');
  await shot(page, null, 'test-dialog');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const sheet = page.getByRole('alertdialog', { name: 'Send this campaign?' });
  await expect(sheet).toBeVisible();
  await shot(page, null, 'send-summary');

  // Schedule a send: tomorrow, 9:30 am SGT.
  const tomorrow = new Date(Date.now() + 8 * 3600_000 + 86_400_000).toISOString().slice(0, 10);
  await sheet.getByRole('radio', { name: 'At a time I choose' }).check();
  await sheet.getByLabel('Date').fill(tomorrow);
  await sheet.getByLabel('Time (SGT)').fill('09:30');
  if (!(await sheet.getByRole('checkbox', { name: 'Send without a test' }).isChecked().catch(() => true))) await sheet.getByRole('checkbox', { name: 'Send without a test' }).check();
  await sheet.getByRole('button', { name: /^Schedule for 2 recipients/ }).click();
  await expect(page.locator('#run-h')).toHaveText(/^Scheduled for /);
  await shot(page, null, 'scheduled');
  await page.getByRole('button', { name: 'Cancel schedule' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: /Cancel schedule/ }).click().catch(() => undefined);

  // A finished send with one bounce, and the citizen's unsubscribe page from its email.
  await page.goto('/campaigns');
  const ok = [`ann+${tag}@example.com`, `ben+${tag}@example.com`];
  await readyCampaign(page, 'Polyclinic opening hours', [...ok, `bounce+${tag}@simulator.amazonses.com`]);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByRole('alertdialog', { name: 'Send this campaign?' }).getByRole('button', { name: 'Send to 3 recipients' }).click();
  await expect(page.locator('#run-h')).toHaveText('Sent to 2 of 3', { timeout: 60_000 });
  await expect(page.getByRole('row', { name: 'Bounced 1' })).toBeVisible({ timeout: 30_000 });
  await shot(page, null, 'status-sent');
  const mails = (await (await fetch(`${SINK}/messages`)).json()) as { to: string[]; html: string }[];
  const link = /href="([^"]+\/unsubscribe\?t=[^"]+)"/.exec(mails.find((m) => m.to.includes(ok[0]!))?.html ?? '')?.[1];
  expect(link).toBeTruthy();
  await page.goto(link!.replaceAll('&amp;', '&'));
  await page.getByRole('heading', { level: 1 }).waitFor();
  await shot(page, null, 'unsubscribe-page');

  // A mailing list with members.
  await page.goto('/lists');
  await page.getByRole('button', { name: 'Create a list' }).click();
  await page.getByRole('textbox', { name: 'List name' }).fill('Flu jab reminders');
  await page.getByRole('dialog').getByRole('button', { name: 'Create list' }).click();
  await page.getByRole('button', { name: 'Add recipients' }).click();
  const addTo = page.getByRole('dialog', { name: 'Add recipients' });
  await addTo.getByText('Paste email addresses').click();
  await addTo.getByRole('textbox', { name: 'Email addresses' }).fill(`ann+${tag}@example.com\nben+${tag}@example.com\nsiti+${tag}@example.com\n`);
  await addTo.getByRole('button', { name: 'Check 3 addresses' }).click();
  await addTo.getByRole('button', { name: 'Add 3 recipients' }).click({ timeout: 30_000 });
  await expect(page.getByText(/The list now has 3/)).toBeVisible({ timeout: 30_000 });
  await shot(page, null, 'list-page');
});
