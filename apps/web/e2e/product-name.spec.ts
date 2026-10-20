import { expect, test, type Page } from '@playwright/test';

// D-092 (SA-29 S6): officers and citizens see "Postman"; "Postwoman" is only the codename in code
// (packages, the CSRF header, storage keys), so this reads what the page shows, not bundle bytes.

/** Everything a person can read or hear on the page: text, the tab title, and labels in attributes. */
const shown = (page: Page) =>
  page.evaluate(() => {
    const attrs = [...document.querySelectorAll('*')].flatMap((el) =>
      ['aria-label', 'alt', 'title', 'placeholder', 'aria-description'].map((a) => el.getAttribute(a) ?? ''),
    );
    return [document.title, document.body.innerText, ...attrs].join('\n');
  });

const noCodename = async (page: Page, where: string) => {
  const text = await shown(page);
  expect(text, where).not.toMatch(/postwoman/i);
  expect(text, where).toContain('Postman');
};

test('signed-out pages say Postman, never Postwoman', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  await noCodename(page, 'sign in');
  await page.getByRole('button', { name: 'Get code' }).click();
  await page.getByRole('textbox', { name: 'Email address' }).fill('someone@evilgov.sg');
  await page.getByRole('button', { name: 'Get code' }).click();
  await expect(page.getByRole('alert')).toContainText('Postman is only for public officers.');
  await noCodename(page, 'sign in, error');

  const email = 'tan_ah_kow@agency.gov.sg';
  await page.route('/api/auth/otp', (route) => route.fulfill({ json: { email, expiresAt: Date.now() + 600_000, resendAfterSeconds: 30 } }));
  await page.getByRole('textbox', { name: 'Email address' }).fill(email);
  await page.getByRole('button', { name: 'Get code' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
  await noCodename(page, 'code step');

  await page.goto('/nope');
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  await noCodename(page, 'not found');
});

test('signed-in pages and the session error say Postman', async ({ page }) => {
  await page.route('/api/auth/session', (route) => route.fulfill({ status: 500, json: { code: 'internal_server', message: 'x' } }));
  await page.goto('/campaigns');
  await expect(page.getByRole('alert')).toContainText("We couldn't load Postman.");
  await noCodename(page, 'session error');

  await page.unroute('/api/auth/session');
  await page.route('/api/auth/session', (route) => route.fulfill({ json: { user: { id: 1, email: 'ian@open.gov.sg' } } }));
  await page.route('/api/campaigns?*', (route) => route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20 } }));
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Campaigns' })).toBeVisible();
  await noCodename(page, 'campaigns');
});
