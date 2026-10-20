import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';

// S-020 list and S-021 create through the real stack (J1, J8, wireframe 04).
const axe = async (page: Page) =>
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);

test('first use, create a campaign, find it in the list', async ({ page }) => {
  await signIn(page);
  await expect(page).toHaveTitle('Campaigns · Postman');
  await expect(page.getByRole('heading', { level: 2, name: 'Your campaigns will appear here' })).toBeVisible();
  await axe(page);

  const open = page.getByRole('button', { name: 'Create campaign' });
  await open.click();
  const dialog = page.getByRole('dialog', { name: 'Create a campaign' });
  await expect(dialog).toBeVisible();
  await axe(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();

  await open.click();
  await dialog.getByRole('button', { name: 'Create campaign' }).click();
  const name = dialog.getByRole('textbox', { name: 'Campaign name' });
  await expect(dialog.getByRole('alert')).toHaveText('Enter a campaign name.');
  await expect(name).toBeFocused();
  await name.fill('Flu jab reminder, Oct 2026');
  await dialog.getByRole('radio', { name: 'Password-protected email' }).check();
  await dialog.getByRole('button', { name: 'Create campaign' }).click();

  // A new draft opens on its campaign page, its name focused (D-090).
  await expect(page).toHaveURL(/\/campaigns\/\d+$/);
  await expect(page).toHaveTitle('Flu jab reminder, Oct 2026 · Postman');
  await expect(page.getByRole('heading', { level: 1, name: 'Flu jab reminder, Oct 2026' })).toBeFocused();

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Campaigns' }).click();
  const row = page.getByRole('row', { name: /Flu jab reminder, Oct 2026/ });
  await expect(row).toContainText('Password-protected email');
  await expect(row).toContainText('Draft');
  await expect(row).toContainText('Not sent');
  await expect(page.getByRole('status').filter({ hasText: 'Showing' })).toHaveText('Showing 1 to 1 of 1 campaign');
  await axe(page);

  await page.getByRole('searchbox', { name: 'Search by campaign name' }).fill('dengue');
  await expect(page.getByText('No campaigns match "dengue".')).toBeVisible();
  await expect(page).toHaveURL(/q=dengue/);
  // A slow reload must not flash the first-use screen and drop focus (it did under load).
  await page.route('**/api/campaigns?*', async (r) => {
    await new Promise((done) => setTimeout(done, 1500));
    await r.continue();
  });
  await page.getByRole('button', { name: 'Clear search and filters' }).click();
  await expect(page.getByRole('searchbox', { name: 'Search by campaign name' })).toBeFocused();
  await expect(row).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Search by campaign name' })).toBeFocused();
  await page.unroute('**/api/campaigns?*');

  await page.getByRole('combobox', { name: 'Status' }).selectOption({ label: 'Needs attention' });
  await expect(page.getByText('No campaigns match with status Needs attention.')).toBeVisible();
});
