import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { sendTest } from './campaign.js';
import { signIn } from './signin.js';

// FE-116 (S-042, S-043) on the real stack: create a list, add people by paste (the worker checks the
// upload, the officer saves the counted change, jobs:list-apply applies it), then a campaign uses the
// list: the To row, the review's snapshot line (SA-65) and a test send filled from a member.

const axe = async (page: Page) =>
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).exclude('iframe[title="Email preview"]').analyze()).violations.map((v) => v.id),
  ).toEqual([]);

test('a list from paste to a campaign that uses it', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  const tag = Date.now().toString(36);
  const name = `Flu ${tag}`;

  await page.getByRole('link', { name: 'Mailing lists' }).click();
  await expect(page.getByRole('heading', { name: 'Save people you email often as a list' })).toBeVisible();
  await page.getByRole('button', { name: 'Create a list' }).click();
  await page.getByRole('textbox', { name: 'List name' }).fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Create list' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeFocused();

  await page.getByRole('button', { name: 'Add recipients' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add recipients' });
  await dialog.getByText('Paste email addresses').click();
  await dialog.getByRole('textbox', { name: 'Email addresses' }).fill(`a+${tag}@example.com\nB+${tag}@Example.com\nnot-an-address\n`);
  await dialog.getByRole('button', { name: 'Check 3 addresses' }).click();
  const counts = dialog.getByRole('table', { name: 'What your 3 pasted addresses do' });
  await expect(counts.getByRole('row', { name: /New recipients/ })).toContainText('2', { timeout: 30_000 });
  await expect(counts.getByRole('row', { name: /Invalid addresses/ })).toContainText('1');
  await axe(page);
  await dialog.getByRole('button', { name: 'Add 2 recipients' }).click();
  await expect(page.getByText('Added 2 recipients. The list now has 2.')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('tabpanel', { name: 'Recipients (2)' }).getByRole('rowheader')).toHaveText([`b+${tag}@example.com`, `a+${tag}@example.com`].sort().reverse(), { useInnerText: true });
  await axe(page);

  // A campaign takes the list.
  await page.getByRole('link', { name: 'Campaigns' }).click();
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill(`List send ${tag}`);
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('button', { name: 'Add sender' }).click();
  await page.getByRole('textbox', { name: 'Sender name' }).fill('Ministry of Health');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('textbox', { name: 'Sender name' })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Subject' }).fill('Your flu jab');
  await page.getByRole('textbox', { name: 'Message' }).click();
  await page.keyboard.type('Dear {{recipient}}, your jab is ready.');
  await page.locator('#sec-to').getByRole('link', { name: 'Choose recipients' }).click();
  const choose = page.getByRole('dialog', { name: 'Choose recipients' });
  await expect(choose.getByRole('radio', { name: 'A mailing list' })).toBeChecked();
  await choose.getByRole('button', { name: `Use ${name}` }).click();
  await expect(page.locator('#sec-to')).toContainText(`2 recipients from the list ${name}`);
  await page.locator('#sec-to').getByRole('link', { name: 'Review' }).click();
  await expect(page.getByRole('dialog', { name: 'Recipients' })).toContainText('Sends to whoever is on the list when sending starts.');
  await axe(page);
  await page.getByRole('dialog', { name: 'Recipients' }).getByRole('button', { name: 'Done' }).click();
  await sendTest(page);
});
