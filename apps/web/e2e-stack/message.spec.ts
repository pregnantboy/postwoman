import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { signIn } from './signin.js';

// S-030: write the message in a real draft; it saves by itself and comes back after a reload.
test('message fields save without a button and survive a reload', async ({ page }) => {
  const email = await signIn(page);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill('Dengue alert');
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Message' })).toBeFocused();
  await expect(page.getByText(`Leave blank to get replies at ${email}.`)).toBeVisible();
  await expect(page.getByText(/Emails are sent from donotreply@postwoman\.localhost\./)).toBeVisible();

  const sender = page.getByRole('textbox', { name: 'Sender name' });
  await sender.fill('Ministry of Health!');
  await sender.blur();
  await expect(page.getByText('Sender name can only use letters, numbers, spaces, dashes (-) and underscores (_).')).toBeVisible();
  await expect(sender).toHaveAttribute('aria-invalid', 'true');
  await sender.fill('Ministry of Health');
  await expect(page.getByText('Recipients see: Ministry of Health via Postman.')).toBeVisible();

  await page.getByRole('textbox', { name: 'Subject' }).fill('Dengue cluster near you');
  const body = page.getByRole('textbox', { name: 'Message' });
  await body.click();
  const bodySaved = page.waitForResponse(async (r) => r.request().method() === 'PUT' && (r.request().postData() ?? '').includes('stagnant water'));
  await page.keyboard.type('Dear residents, please check for stagnant water.');
  expect((await bodySaved).status()).toBe(200); // 1 s after typing stops, no button
  await expect(page.getByText(/^Saved at \d{1,2}:\d{2} [ap]m$/)).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);

  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Sender name' })).toHaveValue('Ministry of Health');
  await expect(page.getByRole('textbox', { name: 'Subject' })).toHaveValue('Dengue cluster near you');
  await expect(page.getByRole('textbox', { name: 'Message' })).toContainText('Dear residents, please check for stagnant water.');
});
