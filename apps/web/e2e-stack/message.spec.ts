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
  const email = await signIn(page);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill('Dengue alert');
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Dengue alert' })).toBeFocused();

  await page.getByRole('link', { name: 'Write message' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Message' })).toBeVisible();
  await expect(page.getByText(`replies to ${email}`, { exact: false })).toBeVisible();
  const subject = page.getByRole('textbox', { name: 'Subject' });
  await expect(subject).toBeFocused(); // empty subject first (campaign-page.html)
  await subject.fill('Dengue cluster near you');
  const preview = page.getByRole('textbox', { name: /^Preview text/ });
  await preview.fill('  Check your home\n for stagnant water  ');
  const body = page.getByRole('textbox', { name: 'Message' });
  await body.click();
  const bodySaved = page.waitForResponse(async (r) => r.request().method() === 'PUT' && (r.request().postData() ?? '').includes('stagnant water.'));
  await page.keyboard.type('Dear residents, please check for stagnant water.');
  expect((await bodySaved).status()).toBe(200); // 1 s after typing stops, no button
  await expect(page.getByText(/^Saved at \d{1,2}:\d{2} [ap]m$/)).toBeVisible();
  await axe(page);

  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Subject' })).toHaveValue('Dengue cluster near you');
  // Stored on one line, trimmed (P-16).
  await expect(page.getByRole('textbox', { name: /^Preview text/ })).toHaveValue('Check your home for stagnant water');
  await expect(page.getByRole('textbox', { name: 'Message' })).toContainText('Dear residents, please check for stagnant water.');

  await page.getByRole('link', { name: 'Done' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Message Done' })).toBeFocused();
  await expect(page.getByRole('list', { name: 'Campaign checklist' }).getByText('Dengue cluster near you')).toBeVisible();
  // The inbox line above the preview uses the preview text, not the body.
  await expect(page.getByRole('region', { name: 'Preview' }).getByText('Check your home for stagnant water')).toBeVisible();
  await axe(page);
});
