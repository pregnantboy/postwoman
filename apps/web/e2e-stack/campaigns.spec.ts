import { execSync } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';

// S-020 list and S-021 create through the real stack (J1, J8, wireframe 04).
const axe = async (page: Page) =>
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
const sql = (text: string) =>
  execSync('docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -qtA -U postgres -d postwoman', { cwd: '../..', input: text }).toString().trim();
const dir = 'ux-review';
/** 1280×720 and 320 shots of the list (FE-74); nothing scrolls sideways at 320. */
async function shots(page: Page, name: string) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: `${dir}/fe74-${name}-1280x720.png` });
  await page.setViewportSize({ width: 320, height: 900 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${name} at 320` }).toBe(320); // settles a frame after the resize
  await page.screenshot({ path: `${dir}/fe74-${name}-320.png`, fullPage: true });
  await page.setViewportSize({ width: 1280, height: 720 });
}

test('first use, create a campaign, find it in the list', async ({ page }) => {
  await signIn(page);
  await expect(page).toHaveTitle('Campaigns · Postman');
  await expect(page.getByRole('heading', { level: 2, name: 'No campaigns yet' })).toBeVisible(); // D-156
  await axe(page);
  await shots(page, 'empty');

  const open = page.getByRole('button', { name: 'Create campaign' });
  await open.click();
  const dialog = page.getByRole('dialog', { name: 'Create a campaign' });
  await expect(dialog).toBeVisible();
  // The type, fixed at create (S-144, UX-73 `create`): standard by default, or Singpass-verified; no password type (D-177).
  await expect(dialog.getByRole('radio', { name: /Standard email/ })).toBeChecked();
  await expect(dialog.getByRole('radio', { name: /Singpass-verified email/ })).not.toBeChecked();
  await expect(dialog.getByText('Password-protected email')).toHaveCount(0);
  await axe(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();

  await open.click();
  await dialog.getByRole('button', { name: 'Create campaign' }).click();
  const name = dialog.getByRole('textbox', { name: 'Campaign name' });
  await expect(dialog.getByRole('alert')).toHaveText('Enter a campaign name.');
  await expect(name).toBeFocused();
  await shots(page, 'create-error');
  await name.fill('Flu jab reminder, Oct 2026');
  await dialog.getByRole('button', { name: 'Create campaign' }).click();

  // A new draft opens on its campaign page, its name focused (D-090).
  await expect(page).toHaveURL(/\/campaigns\/\d+$/);
  await expect(page).toHaveTitle('Flu jab reminder, Oct 2026 · Postman');
  await expect(page.getByRole('heading', { level: 1, name: 'Flu jab reminder, Oct 2026' })).toBeFocused();
  // A Singpass-verified campaign is labelled in the list (F2); made with SQL until S-144.
  sql(`UPDATE campaigns SET kind = 'singpass', singpass_retention_days = 365 WHERE id = ${new URL(page.url()).pathname.split('/')[2]}`);

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Campaigns' }).click();
  const row = page.getByRole('row', { name: /Flu jab reminder, Oct 2026/ });
  await expect(row).toContainText('Singpass-verified email');
  await expect(row).toContainText('Draft');
  await expect(row).toContainText('Not sent');
  await expect(row.getByRole('cell').nth(1)).toHaveText(/^\w{3} \d{1,2} \w{3} \d{4}, \d{1,2}:\d{2} [ap]m SGT$/, { useInnerText: true }); // every time says SGT
  await expect(page.getByRole('status').filter({ hasText: 'Showing' })).toHaveText('Showing 1 to 1 of 1 campaign');
  // The table is labelled by that line, and keeps its rows and cells when it stacks at 320 (D-117 (2)).
  await expect(page.getByRole('table', { name: 'Showing 1 to 1 of 1 campaign' })).toBeVisible();
  await axe(page);
  await shots(page, 'list');
  await page.setViewportSize({ width: 320, height: 900 });
  await expect(row.getByRole('cell').nth(1)).toHaveText(/^Created /, { useInnerText: true });
  await expect(row.getByRole('rowheader')).toHaveText(/^Flu jab reminder, Oct 2026/);
  await axe(page);
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.getByRole('searchbox', { name: 'Search by campaign name' }).fill('dengue');
  await expect(page.getByText('No campaigns match "dengue".')).toBeVisible();
  await expect(page).toHaveURL(/q=dengue/);
  await axe(page);
  await shots(page, 'nomatch');
  // A slow reload must not flash the first-use screen and drop focus (it did under load).
  await page.route('**/api/campaigns?*', async (r) => {
    await new Promise((done) => setTimeout(done, 1500));
    await r.continue();
  });
  await page.getByRole('button', { name: 'Clear search and filter' }).click();
  await expect(page.getByRole('searchbox', { name: 'Search by campaign name' })).toBeFocused();
  await expect(row).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Search by campaign name' })).toBeFocused();
  await page.unroute('**/api/campaigns?*');

  // D-117 (2): All, Needs attention, Draft, Sending, Sent.
  await expect(page.getByRole('combobox', { name: 'Status' }).getByRole('option')).toHaveText(['All statuses', 'Needs attention', 'Draft', 'Scheduled', 'Sending', 'Sent']);
  await page.getByRole('combobox', { name: 'Status' }).selectOption({ label: 'Needs attention' });
  await expect(page.getByText('No campaigns match with status Needs attention.')).toBeVisible();
});

test('the list says when it can\'t load, and Try again recovers', async ({ page }) => {
  await signIn(page);
  await page.route('**/api/campaigns?*', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"code":"unavailable","message":""}' }));
  await page.reload();
  await expect(page.getByRole('alert')).toContainText("We couldn't load your campaigns. Check your connection and try again.");
  await axe(page);
  await shots(page, 'error');
  await page.unroute('**/api/campaigns?*');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'No campaigns yet' })).toBeVisible();
});
