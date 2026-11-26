import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// S-100 (UX-69 round 5 A, D-195 to D-200): the landing page at `/` for anyone signed out. The arrival plays once, and
// under reduced motion the still twin shows instead (FE-142). Sign-in hands the address to /login, which sends the code.

const art = (page: Page) => page.locator('.lp__arrive img');
const shown = (page: Page) => art(page).evaluate((img: HTMLImageElement) => img.currentSrc.split('/').pop()!);
const signedOut = (page: Page) => page.route('/api/auth/session', (r) => r.fulfill({ status: 401, json: { code: 'unauthenticated', message: '' } }));
const settle = (page: Page) => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));

test('signed out: the landing page, the moving arrival, guide and contact links', async ({ page }) => {
  await signedOut(page);
  await page.route('/api/auth/config', (r) => r.fulfill({ json: { contactUrl: 'https://go.gov.sg/postman-contact-us', guideUrl: 'https://postman-v1.guides.gov.sg' } }));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Email citizens, safely and at scale.' })).toBeVisible();
  await expect(page).toHaveTitle('Postman · Email citizens, safely and at scale');
  await expect.poll(() => shown(page)).toMatch(/^arrive-[\w-]+\.svg$/);
  await expect(page.locator('.lp__r')).toHaveAttribute('aria-hidden', 'true');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link', { name: 'Guide' })).toHaveAttribute('href', 'https://postman-v1.guides.gov.sg');
  await expect(nav.getByRole('link', { name: 'Contact us' })).toHaveAttribute('href', 'https://go.gov.sg/postman-contact-us');
});

test('reduced motion: the still arrival, and nothing folds up', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signedOut(page);
  await page.goto('/');
  await expect.poll(() => shown(page)).toMatch(/^arrive-still-[\w-]+\.svg$/);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('Get code hands the address to the sign-in page, which sends the code once', async ({ page }) => {
  await signedOut(page);
  let otp = 0;
  await page.route('/api/auth/otp', (r) => (otp++, r.fulfill({ json: { email: 'tan_ah_kow@agency.gov.sg', expiresAt: Date.now() + 600_000, resendAfterSeconds: 30 } })));
  await page.goto('/');
  await page.getByRole('button', { name: 'Get code' }).click();
  await expect(page.getByRole('alert')).toHaveText('Enter your email address.');
  await expect(page.getByLabel('Sign in with your .gov.sg email')).toBeFocused();
  await page.getByLabel('Sign in with your .gov.sg email').fill('tan_ah_kow@agency.gov.sg');
  await page.getByRole('button', { name: 'Get code' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  expect(otp).toBe(1);
});

test('a rejected address on the landing page shows the sign-in page\'s error there', async ({ page }) => {
  await signedOut(page);
  await page.goto('/');
  await page.getByLabel('Sign in with your .gov.sg email').fill('tan@gmail.com');
  await page.getByRole('button', { name: 'Get code' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('alert')).toHaveText('Use your .gov.sg work email. Postman is only for public officers.');
});

test('signed in: `/` goes to the campaign list', async ({ page }) => {
  await page.route('/api/**', (r) => r.fulfill({ json: [] }));
  await page.route('/api/auth/session', (r) => r.fulfill({ json: { user: { id: 1, email: 'tan_ah_kow@agency.gov.sg' } } }));
  await page.goto('/');
  await expect(page).toHaveURL(/\/campaigns$/);
});

for (const width of [1280, 320]) {
  test(`no axe violations at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await signedOut(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await settle(page);
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
