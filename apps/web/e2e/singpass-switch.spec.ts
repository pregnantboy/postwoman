import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// S-158 (D-211): with Singpass-verified email off, the create dialog has no type choice and sends a standard campaign;
// on, the choice is as today. The switch reaches the web app through /api/auth/config.

async function campaigns(page: Page, singpassVerifiedEmail: boolean) {
  const posts: unknown[] = [];
  await page.route('/api/**', (r) => r.fulfill({ status: 404, json: {} }));
  await page.route('/api/auth/session', (r) =>
    r.fulfill({
      json: { user: { id: 1, email: 'tan_ah_kow@agency.gov.sg' } },
      headers: { 'x-session-idle-expires-at': String(Date.now() + 3_600_000), 'x-session-absolute-expires-at': String(Date.now() + 43_200_000) },
    }),
  );
  await page.route('/api/auth/config', (r) =>
    r.fulfill({ json: { contactUrl: '', termsUrl: '', privacyUrl: '', feedbackUrl: '', guideUrl: '', recipientAllowlist: false, singpassVerifiedEmail } }),
  );
  await page.route('/api/campaigns?*', (r) => r.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20 } }));
  await page.route('/api/campaigns', (r) => (posts.push(r.request().postDataJSON()), r.fulfill({ status: 503, json: {} })));
  await page.goto('/campaigns');
  await page.getByRole('button', { name: 'Create campaign' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Create a campaign' });
  await expect(dialog).toBeVisible();
  return { dialog, posts };
}

test('off: no type choice, nothing about Singpass, and the campaign is standard', async ({ page }) => {
  const { dialog, posts } = await campaigns(page, false);
  await expect(dialog.getByRole('group', { name: 'Type' })).toHaveCount(0);
  await expect(dialog).not.toContainText('Singpass');
  await dialog.getByLabel('Campaign name').fill('Payslips');
  await dialog.getByRole('button', { name: 'Create campaign' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  expect(posts).toEqual([{ name: 'Payslips', kind: 'standard' }]);
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
});

test('on: the type choice and its expiry are there, as before', async ({ page }) => {
  const { dialog, posts } = await campaigns(page, true);
  const type = dialog.getByRole('group', { name: 'Type' });
  await expect(type.getByRole('radio')).toHaveCount(2);
  await type.getByRole('radio', { name: /Singpass-verified email/ }).check();
  await expect(dialog.getByRole('group', { name: 'People can open it for' })).toBeVisible();
  await dialog.getByLabel('Campaign name').fill('Payslips');
  await dialog.getByRole('button', { name: 'Create campaign' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  expect(posts).toEqual([{ name: 'Payslips', kind: 'singpass', singpassRetentionDays: 365 }]);
});
