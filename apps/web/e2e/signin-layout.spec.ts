import { expect, test, type Page } from '@playwright/test';

// D-080 on the built app, so CI runs it (no api: the sign-in page renders without one).

/** No vertical scroll at any of D-080's four sizes; leaves the window at 1280×720. */
const fits = async (page: Page) => {
  for (const [width, height] of <[number, number][]>[[1920, 1080], [1440, 900], [1366, 768], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    if (!(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight))) return false;
  }
  return true;
};

test('sign-in has no vertical scroll at D-080’s four sizes, masthead closed: email and code steps, with an error', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/login');
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  expect(await fits(page)).toBe(true);
  await page.getByRole('button', { name: 'Get code' }).click();
  await expect(page.getByRole('alert')).toHaveText('Enter your email address.');
  expect(await fits(page)).toBe(true);

  // The code hint takes two lines; addresses over about 26 characters take three and still scroll (FE-40 report).
  const email = 'tan_ah_kow@agency.gov.sg';
  await page.route('/api/auth/otp', (route) => route.fulfill({ json: { email, expiresAt: Date.now() + 600_000, resendAfterSeconds: 30 } }));
  await page.route('/api/auth/login', (route) => route.fulfill({ status: 400, json: { code: 'otp_wrong', triesLeft: 3 } }));
  await page.getByRole('textbox', { name: 'Email address' }).fill(email);
  await page.getByRole('button', { name: 'Get code' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
  expect(await fits(page)).toBe(true);
  await page.getByRole('textbox', { name: 'Code' }).fill('AAAAAAAA');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText("That code didn't work. You have 3 more tries.");
  expect(await fits(page)).toBe(true);
});

test('sign-in has no vertical scroll at D-080’s four sizes with a sign-out notice', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const reason of ['idle', 'absolute', 'other', 'signed_out']) {
    await page.goto(`/login?reason=${reason}`);
    await expect(page.locator('[data-slot="alert"]')).toBeFocused();
    expect(await fits(page), reason).toBe(true);
  }
});

// D-081: the column sits midway between the masthead and the window's foot; a short window scrolls, nothing is cut off.
// Page not found is not centred: its words sit at the top of the scene (D-230 (4)).
test('the sign-in form is centred vertically', async ({ page }) => {
  const gaps = () =>
    page.evaluate(() => {
      const column = document.querySelector('.signin__form')!;
      const first = column.firstElementChild!.getBoundingClientRect();
      const last = column.lastElementChild!.getBoundingClientRect();
      return <[number, number]>[first.top - document.querySelector('header')!.getBoundingClientRect().bottom, document.querySelector('main')!.getBoundingClientRect().bottom - last.bottom];
    });
  for (const [width, height] of <[number, number][]>[[1440, 900], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/login');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const [above, below] = await gaps();
    expect(above, `${width}×${height}`).toBeGreaterThan(40);
    expect(Math.abs(above - below), `${width}×${height}`).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1280, height: 400 });
  await page.goto('/login');
  const [above] = await gaps();
  expect(above).toBeGreaterThanOrEqual(16); // the column's own padding, not pushed above the masthead
});

// S-168: the stamps are beside the form, or a short band above it under 60rem; the sheet never makes the page scroll sideways.
test('the stamp panel is right of the form at 1280 and above it at 768 and 320', async ({ page }) => {
  await page.goto('/login');
  const art = page.locator('.signin__art');
  await expect(art).toHaveAttribute('aria-hidden', 'true');
  for (const [width, height] of <[number, number][]>[[1280, 800], [768, 1024], [320, 640]]) {
    await page.setViewportSize({ width, height });
    const [a, f] = [(await art.boundingBox())!, (await page.locator('.signin__form').boundingBox())!];
    if (width === 1280) expect(a.x).toBeGreaterThanOrEqual(f.x + f.width);
    else {
      expect(a.y + a.height, `${width}`).toBeLessThanOrEqual(f.y);
      expect(a.height, `${width}`).toBeLessThan(240);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}`).toBe(true);
  }
});

// The masthead's content starts where the page's column does: the landing page's header and footer, the one signed-out page with both.
test('masthead content lines up with the page column at 1440 px, open or closed', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route('/api/auth/session', (r) => r.fulfill({ status: 401, json: { code: 'unauthenticated', message: '' } }));
  await page.goto('/');
  const left = (selector: string) => page.locator(selector).evaluate((el) => el.getBoundingClientRect().left);
  const column = await left('footer > div > :first-child'); // "Postman", inside the column's padding
  expect(column).toBeGreaterThan(24); // centred, not at the window edge
  expect(await left('header:has(#masthead-panel) > div > :first-child')).toBe(column);
  await page.getByRole('button', { name: 'How to identify' }).click();
  expect(await left('#masthead-panel')).toBe(column);
});
