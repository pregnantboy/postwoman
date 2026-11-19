import { expect, type Page } from '@playwright/test';

// Steps on the campaign page (the v4 compose window) that most stack specs share, so a change to how
// the page does them is made once (FE-75).

export const csv = (name: string, text: string) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });

/**
 * Uploads a file through the To row's Choose recipients dialog (#upload) and waits for checking to end: the To
 * row then shows the count (with Review), or a file error.
 */
export async function upload(page: Page, file: ReturnType<typeof csv>) {
  await page.locator('#sec-to').getByRole('link', { name: /^(Choose recipients|Change recipients|Upload a different file)$/ }).click();
  // A CSV for this campaign, whether or not the officer has mailing lists (S-043).
  await page.getByRole('dialog').getByRole('radio', { name: 'A CSV file, for this campaign only' }).check();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(file);
  // Wait for the outcome, not just the end of "Uploading…": between the import starting and the next
  // recipients load the row briefly reads "Nobody yet." again.
  const row = page.locator('#sec-to');
  await expect(row.getByRole('link', { name: 'Review' }).or(row.getByRole('alert'))).toBeVisible({ timeout: 30_000 });
  await expect(row).not.toContainText(/Uploading…|Checking/);
}

/** Opens "Preview and test", sends the test of the previewed row to the officer, and closes the dialog. */
export async function sendTest(page: Page) {
  await page.getByRole('button', { name: 'Preview and test' }).click();
  const dialog = page.getByRole('dialog', { name: 'Preview and test' });
  const send = dialog.getByRole('button', { name: /^Send test( of row|$)/ });
  await expect(send).not.toHaveAttribute('aria-disabled', 'true'); // live once the draft is saved and the row loaded
  await send.click();
  await expect(dialog.getByRole('status').filter({ hasText: /^Test sent/ }).first()).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
}

/** A ready campaign: sender, message, a checked file of `rows` and (unless `test` is false) a current test. Ends on the campaign page. */
export async function readyCampaign(page: Page, name: string, rows: string[], { test: withTest = true } = {}) {
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('button', { name: 'Add sender' }).click();
  await page.getByRole('textbox', { name: 'Sender name' }).fill('Ministry of Health');
  await page.getByRole('button', { name: 'Save' }).click();
  // From has closed (saved) before moving on, or Send stays held by "Save or cancel your changes to From first".
  await expect(page.getByRole('textbox', { name: 'Sender name' })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Subject' }).fill(`Flu jab for {{name}}, ${name}`);
  await page.getByRole('textbox', { name: 'Message' }).click();
  await page.keyboard.type('Dear {{name}}, your jab is ready.');
  await expect(page.getByText(/^Saved$/)).toBeVisible();
  await upload(page, csv('flu-oct.csv', `recipient,name\n${rows.map((r, i) => `${r},Person ${i + 1}`).join('\n')}\n`));
  if (!withTest) return;
  await sendTest(page);
}
