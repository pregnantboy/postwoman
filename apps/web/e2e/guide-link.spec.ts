import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// FE-145 (S-101, UX-73 nav.html, D-207): the Guide link in the signed-in top bar, beside Sign out, and first in the
// footer. Both open the guide in a new tab and say so. Missing until the config answers with a URL.

const GUIDE = 'https://guide.example.gov.sg';

test.beforeEach(async ({ page }) => {
  await page.route('/api/**', (r) => r.fulfill({ status: 404, json: { code: 'not_found', message: 'Not found' } }));
  await page.route('/api/auth/session', (r) => r.fulfill({ json: { user: { id: 1, email: 'tan_ah_kow@agency.gov.sg' } } }));
  await page.route('/api/campaigns**', (r) => r.fulfill({ json: { campaigns: [], total: 0 } }));
});

test('Guide sits in the top bar and first in the footer, opening a new tab', async ({ page }) => {
  await page.route('/api/auth/config', (r) => r.fulfill({ json: { contactUrl: 'https://go.gov.sg/postman-contact-us', termsUrl: '', privacyUrl: '', feedbackUrl: '', guideUrl: GUIDE, recipientAllowlist: false } }));
  await page.goto('/campaigns');
  const bar = page.getByRole('banner').getByRole('link', { name: 'Guide (opens in a new tab)' });
  await expect(bar).toHaveAttribute('href', GUIDE);
  await expect(bar).toHaveAttribute('target', '_blank');
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /Guide/ })).toHaveCount(0);

  const footer = page.getByRole('navigation', { name: 'Footer' }).getByRole('link');
  await expect(footer.first()).toHaveAccessibleName('Guide (opens in a new tab)');
  await expect(footer.first()).toHaveAttribute('target', '_blank');
  await expect(footer.nth(1)).toHaveAccessibleName('Contact us');

  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);

  // 320: Guide shares the first row with Sign out; nothing scrolls sideways.
  await page.setViewportSize({ width: 320, height: 640 });
  const signOut = page.getByRole('button', { name: 'Sign out' });
  expect(Math.abs((await bar.boundingBox())!.y - (await signOut.boundingBox())!.y)).toBeLessThan(12);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('no guide URL, no Guide link', async ({ page }) => {
  await page.route('/api/auth/config', (r) => r.fulfill({ json: { contactUrl: '', termsUrl: '', privacyUrl: '', feedbackUrl: '', guideUrl: '', recipientAllowlist: false } }));
  await page.goto('/campaigns');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: /Guide/ })).toHaveCount(0);
});
