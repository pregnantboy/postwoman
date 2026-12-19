import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { csv } from './campaign.js';
import { signIn } from './signin.js';
import { ports } from '../ports.js';

// Singpass-verified email, officer side (S-144, UX-73 singpass.html; ADR 0006 §1, §2, §7) against the local stack with the
// fake KMS: create with the expiry, the draft's rows, the private message sheet (write, check, preview, prepare, upload),
// the To row while the server checks and encrypts, and the review with its one not-sent download. NRIC-shaped values
// here are shapes only (D-192). Shots: ux-review/s144-<state>-{1280,320}.png.
const axe = async (page: Page) =>
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).exclude('iframe').analyze()).violations).toEqual([]);
mkdirSync('ux-review', { recursive: true });
async function shot(page: Page, state: string) {
  await page.waitForFunction(() => [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].every((e) => getComputedStyle(e).opacity === '1'));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: `ux-review/s144-${state}-1280.png` });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.screenshot({ path: `ux-review/s144-${state}-320.png` });
  await page.setViewportSize({ width: 1280, height: 900 });
}
const toRow = (page: Page) => page.locator('#sec-to');
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Private message and recipients' });

test('create a Singpass-verified campaign, write the private message, upload it, and review what will be sent', async ({ page }) => {
  await signIn(page);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  const create = page.getByRole('dialog', { name: 'Create a campaign' });
  await create.getByRole('textbox', { name: 'Campaign name' }).fill('Payslip, Nov 2026');
  await create.getByRole('radio', { name: /Singpass-verified email/ }).check();
  await expect(create.getByRole('radio', { name: '1 year' })).toBeChecked();
  await create.getByRole('radio', { name: '90 days' }).check();
  await axe(page);
  await shot(page, 'create-singpass');
  await create.getByRole('button', { name: 'Create campaign' }).click();

  // The draft: the tag, To says what to do, and the expiry row with Change.
  await expect(page.getByText('Singpass-verified', { exact: true })).toBeVisible();
  await expect(toRow(page)).toContainText('Nobody yet. Write the private message, then upload recipients with their NRIC or FIN.');
  const expiry = page.locator('#sec-expiry');
  await expect(expiry).toContainText('90 days after sending starts.');
  await expiry.getByRole('button', { name: 'Change' }).click();
  const change = page.getByRole('dialog', { name: 'People can open it for' });
  await change.getByRole('radio', { name: '1 year' }).check();
  await change.getByRole('button', { name: 'Save' }).click();
  await expect(expiry).toContainText('1 year after sending starts.');
  await expect(page.getByText('Fields: {{recipient}} and {{protectedlink}} only.')).toBeVisible();
  await axe(page);
  await shot(page, 'draft');

  // The private message sheet: nothing is saved until upload.
  await toRow(page).getByRole('link', { name: 'Write private message' }).click();
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page).getByText('Nothing here is saved until you upload.')).toBeVisible();
  await expect(sheet(page).getByText('Choose a recipients file first.')).toHaveCount(0); // the message comes first
  await expect(sheet(page).getByText('Write the private message first.')).toBeVisible();
  const editor = sheet(page).locator('[contenteditable=true]');
  await editor.click();
  await page.keyboard.type('Dear {{name}}, your net pay is {{net_pay}}.');
  await expect(sheet(page).getByText('Choose a recipients file first.')).toBeVisible();

  // A file with problems: named by row, email and reason, never the NRIC or FIN.
  const input = sheet(page).locator('input[type=file]');
  await input.setInputFiles(csv('staff-payslips.csv', 'recipient,nric,name,net_pay\nann@example.com,S0000000A,Ann,"$3,360"\nbob@example.com,A123,Bob,$2000\n'));
  await expect(sheet(page)).toContainText('Row 3 bob@example.com: the NRIC or FIN isn’t in the right format. Check it for a typo.');
  await expect(sheet(page)).not.toContainText('A123');
  await shot(page, 'b-errors');

  // The fixed file: ready, a shared inbox noted, and the row preview.
  await sheet(page).getByRole('button', { name: 'Choose a different file' }).click();
  await input.setInputFiles(
    csv('staff-payslips.csv', 'recipient,nric,name,net_pay\nann@example.com,S0000000A,Ann,"$3,360"\nhome@example.com,T0000001B,Bob,$2000\nhome@example.com,G0000002C,Cat,$2100\nann@example.com,s 0000000 a,Ann,"$3,360"\n'),
  );
  await expect(sheet(page)).toContainText('staff-payslips.csv: 4 recipients, each with an NRIC or FIN in the right format');
  await expect(sheet(page)).toContainText('1 email address is on more than one row with a different NRIC or FIN');
  await axe(page);
  await shot(page, 'b-ready');
  await sheet(page).getByRole('button', { name: 'Preview row 2' }).click();
  await expect(sheet(page).getByRole('heading', { name: 'Shown only to the person in row 2, after they log in with Singpass' })).toBeVisible();
  await expect(sheet(page).frameLocator('iframe').getByText('Dear Ann, your net pay is $3,360.')).toBeVisible();
  await shot(page, 'b-preview');
  await sheet(page).getByRole('button', { name: 'Next row' }).click();
  await expect(sheet(page).frameLocator('iframe').getByText('Dear Bob, your net pay is $2000.')).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Done' }).click();

  // Leaving asks first, and Stay keeps everything.
  await sheet(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(sheet(page).getByRole('heading', { name: 'Leave and lose the private message?' })).toBeVisible();
  await shot(page, 'b-leave');
  await sheet(page).getByRole('button', { name: 'Stay' }).click();

  // Upload: prepared here, then uploaded; the To row shows the server checking and encrypting, then the count.
  await sheet(page).getByRole('button', { name: 'Upload 4 messages' }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(toRow(page)).toContainText('3 recipients from staff-payslips.csv', { timeout: 30_000 });
  await expect(toRow(page)).toContainText('Stored encrypted. Each person can open only their own message');
  await expect(toRow(page).getByRole('link', { name: 'Upload again' })).toBeVisible();
  await axe(page);
  await shot(page, 'done');

  // The review: no link anywhere, and the one not-sent download is row, email and reason only.
  await toRow(page).getByRole('link', { name: 'Review' }).click();
  const review = page.getByRole('dialog', { name: 'Recipients' });
  await expect(review).toBeVisible();
  await expect(review).not.toContainText('protectedlink');
  await expect(review).not.toContainText('/p?id=');
  const link = review.getByRole('link', { name: 'Download the 1 row (CSV)' });
  await expect(review.getByText('Row number, email and reason only. No NRICs, FINs or messages.')).toBeVisible();
  await shot(page, 'review');
  const res = await page.request.get((await link.getAttribute('href'))!);
  expect(await res.text()).toBe('row,recipient,reason\r\n5,ann@example.com,Repeated (same email and NRIC or FIN)\r\n');
  await page.keyboard.press('Escape');

  // The test says where its link goes (ADR 0006 §8).
  await page.getByRole('button', { name: 'Preview and test' }).click();
  await expect(page.getByRole('dialog')).toContainText('/p/test, not a real message');
});

const sql = (text: string) =>
  execSync('docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -qtA -U postgres -d postwoman', { cwd: '../..', input: text }).toString().trim();

/** Signs in, creates, writes, uploads and sends a Singpass campaign to ann, bob and cat (+tag); ends on its status page. */
async function sentSingpass(page: Page) {
  await signIn(page);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  const create = page.getByRole('dialog', { name: 'Create a campaign' });
  const name = `Payslip ${Date.now()}`;
  await create.getByRole('textbox', { name: 'Campaign name' }).fill(name);
  await create.getByRole('radio', { name: /Singpass-verified email/ }).check();
  await create.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('button', { name: 'Add sender' }).click();
  await page.getByRole('textbox', { name: 'Sender name' }).fill('Ministry of Manpower');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('textbox', { name: 'Sender name' })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Subject' }).fill('Your payslip');
  await page.getByRole('textbox', { name: 'Message' }).click();
  await page.keyboard.type('Log in with Singpass to open it: {{protectedlink}}');
  await expect(page.getByText(/^Saved$/)).toBeVisible();

  await toRow(page).getByRole('link', { name: 'Write private message' }).click();
  await sheet(page).locator('[contenteditable=true]').click();
  await page.keyboard.type('Dear {{name}}, here is your payslip.');
  const tag = Date.now().toString(36);
  await sheet(page).locator('input[type=file]').setInputFiles(csv('pay.csv', `recipient,nric,name\nann+${tag}@example.com,S0000000A,Ann\nbob+${tag}@example.com,S0000001B,Bob\ncat+${tag}@example.com,S0000002C,Cat\n`));
  await sheet(page).getByRole('button', { name: 'Upload 3 messages' }).click();
  await expect(toRow(page)).toContainText('3 recipients from pay.csv', { timeout: 30_000 });

  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Send this campaign?' });
  await dialog.getByRole('checkbox').check().catch(() => undefined); // "send without a test" when asked (D-106)
  await dialog.getByRole('button', { name: 'Send to 3 recipients' }).click();
  await expect(page.locator('#run-h')).toHaveText('Sent to 3 of 3', { timeout: 60_000 });

  return { name, tag };
}

test('S-151: after sending, the status page counts who opened and lists them by email, never the NRIC or link', async ({ page }) => {
  test.setTimeout(120_000);
  const { name, tag } = await sentSingpass(page);
  const opened = page.getByRole('region', { name: 'Opened' });
  await expect(opened).toContainText('0 of 3 opened');
  await expect(opened).toContainText('Nobody has opened theirs yet.');
  // unlock records the first open (S-146); here the database stands in for it.
  sql(`UPDATE singpass_messages SET first_opened_at = '2026-11-25T00:14:00Z' WHERE row_no = 3 AND campaign_id = (SELECT id FROM campaigns WHERE name = '${name}')`);
  await page.reload();
  await expect(opened).toContainText('1 of 3 opened', { timeout: 15_000 });
  await expect(opened.getByRole('row', { name: new RegExp(`bob\\+${tag}@example.com Opened 25 Nov 2026, 8:14 am SGT`) })).toBeVisible();
  await opened.getByRole('button', { name: /^Not opened/ }).click();
  await expect(opened.getByRole('row')).toHaveCount(3); // header and the two not opened
  await expect(opened).toContainText('Emails are removed 30 days after sending');
  await expect(opened).not.toContainText(/S000000|\/p\?id=/);
  await axe(page);
  await shot(page, 'opened');
  const csvText = await (await page.request.get((await opened.getByRole('link', { name: 'Download this list (CSV)' }).getAttribute('href'))!)).text();
  expect(csvText).toBe(`email,opened,first_opened_sgt\r\nann+${tag}@example.com,no,\r\ncat+${tag}@example.com,no,\r\n`);
});

test('S-153: an uploaded image in the private message holds the upload while it is checked, and a refused one until removed', async ({ page }) => {
  const email = await signIn(page);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  const create = page.getByRole('dialog', { name: 'Create a campaign' });
  const name = `Hold ${Date.now()}`;
  await create.getByRole('textbox', { name: 'Campaign name' }).fill(name);
  await create.getByRole('radio', { name: /Singpass-verified email/ }).check();
  await create.getByRole('button', { name: 'Create campaign' }).click();
  await expect(toRow(page)).toContainText('Nobody yet.');
  // An image this officer uploaded to this campaign, still being scanned (the files row as the upload route leaves it).
  const id = crypto.randomUUID();
  sql(`INSERT INTO files (id, owner_user_id, original_name, content_type, size, status, s3_key, kind, campaign_id)
    SELECT '${id}', u.id, 'payslip-header.png', 'image/png', 10, 'pending', 'images/${id}.png', 'image', c.id FROM users u, campaigns c WHERE u.email = '${email}' AND c.name = '${name}'`);

  await toRow(page).getByRole('link', { name: 'Write private message' }).click();
  await sheet(page).locator('[contenteditable=true]').click();
  await page.keyboard.type('Dear {{name}}, here is your payslip.');
  // Pasted, as an uploaded image's address reaches a message today (the editor keeps it as written, S-033).
  await sheet(page).locator('[contenteditable=true]').evaluate((el, src) => {
    const data = new DataTransfer();
    data.setData('text/html', `<img src="${src}" alt="Payslip header">`);
    data.setData('text/plain', '');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, `http://localhost:${ports.s3}/attachments/images/${id}.png`);
  await sheet(page).locator('input[type=file]').setInputFiles(csv('pay.csv', 'recipient,nric,name\nann@example.com,S0000000A,Ann\n'));
  await expect(sheet(page)).toContainText('Checking payslip-header.png for viruses…');
  await expect(sheet(page).getByText('Wait for the virus check on payslip-header.png.')).toBeVisible();
  await expect(sheet(page).getByRole('button', { name: 'Upload 1 message' })).toHaveAttribute('aria-disabled', 'true');
  await shot(page, 'b-image-checking');

  sql(`UPDATE files SET status = 'infected' WHERE id = '${id}'`);
  await expect(sheet(page)).toContainText('payslip-header.png has a virus. It was deleted. Remove or replace it.', { timeout: 10_000 });
  await expect(sheet(page).getByText('Fix the private message first.')).toBeVisible();
  await shot(page, 'b-image-failed');

  // Removing the refused image releases the hold.
  await sheet(page).locator('[contenteditable=true]').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Dear {{name}}, here is your payslip.');
  await expect(sheet(page)).not.toContainText('has a virus');
  await expect(sheet(page).getByRole('button', { name: 'Upload 1 message' })).not.toHaveAttribute('aria-disabled', 'true', { timeout: 10_000 });
});

test('S-146: a citizen opens the link in their email by logging in with Singpass; anyone else is told it isn\'t theirs', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const { tag } = await sentSingpass(page);
  const messages = (await (await fetch(`${process.env.MAIL_SINK_URL ?? `http://127.0.0.1:${ports.ses}`}/messages`)).json()) as { to: string[]; html: string }[];
  const linkFor = (who: string) => /(https?:\/\/[^\s"<]+\/p\?id=[0-9a-f-]+)/.exec(messages.find((m) => m.to.includes(`${who}+${tag}@example.com`))!.html)![1]!.replace(/&amp;/g, '&');

  const citizen = await (await browser.newContext()).newPage();
  await citizen.goto(linkFor('bob'));
  await expect(citizen.getByRole('heading', { level: 1, name: 'Log in with Singpass to open your message' })).toBeVisible();
  await expect(citizen.getByText('No Singpass? Contact the agency that sent you the email.')).toBeVisible();
  await axe(citizen);
  await shot(citizen, 'open-login');
  await citizen.getByRole('button', { name: 'Log in with Singpass' }).click();
  // The fake Singpass's own form stands in for the Singpass app (S-142).
  await citizen.getByRole('textbox', { name: 'NRIC or FIN' }).fill('S0000001B');
  await citizen.getByRole('button', { name: 'Log in' }).click();
  await expect(citizen.getByText('You’re logged in. For the next 15 minutes')).toBeVisible();
  await expect(citizen.frameLocator('#frame').getByText('Dear Bob, here is your payslip.')).toBeVisible();
  await expect(citizen.getByText(/You can open this message until the end of \d{1,2} \w{3} \d{4}\./)).toBeVisible();
  await axe(citizen);
  await shot(citizen, 'open-message');

  // Still logged in: Cat's link isn't Bob's, and says so without naming anyone.
  await citizen.goto(linkFor('cat'));
  await expect(citizen.getByRole('heading', { level: 1, name: 'This message wasn’t sent to this Singpass account' })).toBeVisible();
  await expect(citizen.locator('body')).not.toContainText('cat+');
  await axe(citizen);
  await shot(citizen, 'open-notsent');
  await citizen.getByRole('button', { name: 'Log out' }).click();
  await expect(citizen.getByRole('heading', { level: 1, name: 'Log in with Singpass to open your message' })).toBeVisible();
});
