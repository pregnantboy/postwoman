import { expect, test, type Page } from '@playwright/test';

// D-080 on the built app, so CI runs it (no api: the sign-in page renders without one).

const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight <= innerHeight);

test('sign-in has no vertical scroll at 1280×720, email and code steps, masthead closed', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/login');
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  expect(await fits(page)).toBe(true);

  const email = 'tan_ah_kow@agency.gov.sg';
  await page.route('/api/auth/otp', (route) => route.fulfill({ json: { email, expiresAt: Date.now() + 600_000, resendAfterSeconds: 30 } }));
  await page.getByRole('textbox', { name: 'Email address' }).fill(email);
  await page.getByRole('button', { name: 'Get code' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
  expect(await fits(page)).toBe(true);
});

// The masthead's content starts where the page's 72 rem column does (the footer's, on signed-out pages).
test('masthead content lines up with the page column at 1440 px, open or closed', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login');
  const left = (selector: string) => page.locator(selector).evaluate((el) => el.getBoundingClientRect().left);
  const column = await left('footer > div > :first-child'); // "Postwoman", inside the column's padding
  expect(column).toBeGreaterThan(24); // centred, not at the window edge
  expect(await left('header > div > :first-child')).toBe(column);
  await page.getByRole('button', { name: 'How to identify' }).click();
  expect(await left('#masthead-panel')).toBe(column);
});
