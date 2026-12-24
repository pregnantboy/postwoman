import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// S-171 (D-235, ux/redesign/flourish/c/landing.html): the landing page at `/` for anyone signed out. The postie waves
// twice, and under reduced motion the still twin shows instead (FE-142). Sign-in hands the address to /login, which sends
// the code. The width tests also leave screenshots in ux-review/.

const shown = (page: Page) => page.locator('.lp__postie').evaluate((img: HTMLImageElement) => img.currentSrc.split('/').pop()!);
const signedOut = (page: Page) => page.route('/api/auth/session', (r) => r.fulfill({ status: 401, json: { code: 'unauthenticated', message: '' } }));
const LINKS = { contactUrl: 'https://go.gov.sg/postman-contact-us', guideUrl: 'https://postman-v1.guides.gov.sg', termsUrl: 'https://postman.gov.sg/t-and-c', privacyUrl: 'https://postman.gov.sg/privacy' };
const config = (page: Page, more = {}) => page.route('/api/auth/config', (r) => r.fulfill({ json: { ...LINKS, ...more } }));
const axe = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);

test('signed out: the landing page, the waving postie, guide and contact links', async ({ page }) => {
  await signedOut(page);
  await config(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Email citizens, safely and at scale.' })).toBeVisible();
  await expect(page).toHaveTitle('Postman · Email citizens, safely and at scale');
  await expect.poll(() => shown(page)).toMatch(/^hero-(?!still)[\w-]+\.svg$/);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    'Write once. Each person gets their own.',
    'Bad addresses are caught first.',
    'Send now, or pick a time.',
    'See which emails arrived.',
  ]);
  await expect(page.getByRole('main').getByRole('img')).toHaveCount(0); // the art is decoration
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link', { name: 'Guide' })).toHaveAttribute('href', 'https://postman-v1.guides.gov.sg');
  await expect(nav.getByRole('link', { name: 'Contact us' })).toHaveAttribute('href', 'https://go.gov.sg/postman-contact-us');
});

test('reduced motion: the still postie', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signedOut(page);
  await page.goto('/');
  await expect.poll(() => shown(page)).toMatch(/^hero-still-[\w-]+\.svg$/);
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

for (const demo of [false, true])
  for (const width of [1280, 768, 320])
    test(`${demo ? 'demo' : 'landing'} at ${width} px: axe, no sideways scroll, sign-in in view`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ reducedMotion: 'reduce' }); // the postie at rest, so the shots don't depend on timing
      await signedOut(page);
      await config(page, { demo });
      await page.goto('/');
      await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Contact us' })).toBeVisible(); // the config has loaded
      await expect(page.getByRole('region', { name: 'Demo notice' })).toHaveCount(demo ? 1 : 0);
      await expect(page.getByText('A Singapore Government Agency Website')).toHaveCount(demo ? 0 : 1); // D-220 (2)
      await expect(page.getByRole('button', { name: 'Get code' })).toBeInViewport({ ratio: 1 });
      const name = `ux-review/landing${demo ? '-demo' : ''}`;
      await page.screenshot({ path: `${name}-fold-${width}.png` });
      // The band art is lazy: load it all for the full-page shot.
      await page.evaluate(() => Promise.all([...document.images].map((i) => ((i.loading = 'eager'), i.decode()))));
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: `${name}-${width}.png`, fullPage: true });
      await axe(page);
      await page.getByRole('button', { name: 'Get code' }).click();
      await expect(page.getByRole('alert')).toBeVisible();
      await page.screenshot({ path: `${name}-error-${width}.png` });
      await axe(page);
    });
