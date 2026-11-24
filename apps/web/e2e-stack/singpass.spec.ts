import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { csv } from './campaign.js';
import { signIn } from './signin.js';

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
