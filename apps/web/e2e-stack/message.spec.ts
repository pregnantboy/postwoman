import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';

// S-030 / FE-45 in the Message view (D-095): subject, preview text and body save by themselves and
// come back after a reload; the sender shows as read-only context there.
const axe = async (page: Page) =>
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        // axe can't run inside the preview's script-less sandbox (see draft.spec.ts).
        .exclude('iframe[title="Email preview"]')
        .analyze()
    ).violations,
  ).toEqual([]);

test('message fields save without a button and survive a reload', async ({ page }) => {
  await signIn(page);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill('Dengue alert');
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Dengue alert' })).toBeFocused();

  // The message is written on the campaign page (D-120 (1)); From is in its row above.
  await expect(page.locator('#sec-from')).toContainText('Add the sender name citizens will see');
  const subject = page.getByRole('textbox', { name: 'Subject' });
  await subject.fill('Dengue cluster near you');
  const preview = page.getByRole('textbox', { name: /^Preview text/ });
  await preview.fill('  Check your home\n for stagnant water  ');
  const body = page.getByRole('textbox', { name: 'Message' });
  await body.click();
  const bodySaved = page.waitForResponse(async (r) => r.request().method() === 'PUT' && (r.request().postData() ?? '').includes('stagnant water.'));
  await page.keyboard.type('Dear residents, please check for stagnant water.');
  expect((await bodySaved).status()).toBe(200); // 1 s after typing stops, no button
  await expect(page.getByText(/^Saved at \d{1,2}:\d{2} [ap]m SGT$/)).toBeVisible();
  await axe(page);

  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Subject' })).toHaveValue('Dengue cluster near you');
  // Stored on one line, trimmed (P-16).
  await expect(page.getByRole('textbox', { name: /^Preview text/ })).toHaveValue('Check your home for stagnant water');
  await expect(page.getByRole('textbox', { name: 'Message' })).toContainText('Dear residents, please check for stagnant water.');

  // The inbox line above the letter in Preview and test uses the preview text, not the body.
  await page.getByRole('button', { name: 'Preview and test' }).click();
  await expect(page.getByRole('dialog', { name: 'Preview and test' }).getByText('Check your home for stagnant water', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await axe(page);
});
