import { expect, type Page } from '@playwright/test';

// Steps on the campaign page (the v4 compose window) that most stack specs share, so a change to how
// the page does them is made once (FE-75).

export const csv = (name: string, text: string) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });

/**
 * Uploads a file through the To row's upload dialog (#upload) and waits for checking to end: the To
 * row then shows the count (with Review), or a file error.
 */
export async function upload(page: Page, file: ReturnType<typeof csv>) {
  await page.locator('#sec-to').getByRole('link', { name: /^Upload (recipients|a different file)$/ }).click();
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
