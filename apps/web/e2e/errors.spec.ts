import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// The error pages (errors.html, D-133 (2), D-135 (1), (3)) on the built app with the api mocked.

const axe = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
const OFFICER = { user: { id: 1, email: 'tan_ah_kow@agency.gov.sg' } };
const masthead = (page: Page) => page.getByRole('button', { name: 'How to identify' });
const signOut = (page: Page) => page.getByRole('button', { name: 'Sign out' });

test.beforeEach(async ({ page }) => {
  await page.route('/api/**', (r) => r.fulfill({ status: 404, json: {} }));
});

test('not found, signed out: the masthead shell, and the session check never redirects', async ({ page }) => {
  await page.route('/api/auth/session', (r) => r.fulfill({ status: 401, json: { code: 'unauthorized' } }));
  await page.goto('/nope');
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  await expect(page).toHaveURL(/\/nope$/);
  await expect(masthead(page)).toBeVisible();
  await expect(signOut(page)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'home page' })).toHaveAttribute('href', '/');
  await axe(page);
});

test('not found, signed in: the signed-in shell with the officer and Sign out (D-133 (2))', async ({ page }) => {
  await page.route('/api/auth/session', (r) => r.fulfill({ json: OFFICER }));
  await page.goto('/nope');
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  await expect(page.getByRole('banner').getByText(OFFICER.user.email)).toBeVisible();
  await expect(signOut(page)).toBeVisible();
  await expect(masthead(page)).toHaveCount(0);
  await expect(page).toHaveTitle('Page not found · Postman');
  await axe(page);
});

test('the session check failing shows neither the top bar nor the masthead', async ({ page }) => {
  await page.route('/api/auth/session', (r) => r.fulfill({ status: 503, json: {} }));
  await page.goto('/campaigns');
  await expect(page.getByRole('alert')).toHaveText("We couldn't load Postman. Check your connection and try again.");
  await expect(masthead(page)).toHaveCount(0);
  await expect(signOut(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Postman' })).toBeAttached();
});

test('campaign not found: Back to campaigns, the sentence, and Go to campaigns', async ({ page }) => {
  await page.route('/api/auth/session', (r) => r.fulfill({ json: OFFICER }));
  await page.route('/api/campaigns/7', (r) => r.fulfill({ status: 404, json: { code: 'not_found' } }));
  await page.goto('/campaigns/7');
  await expect(page.getByRole('heading', { level: 1, name: 'Campaign not found' })).toBeVisible();
  await expect(page.getByText("We can't find this campaign. Check the link, or go to your campaigns.")).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to campaigns' })).toHaveAttribute('href', '/campaigns');
  await expect(page.getByRole('link', { name: 'Go to campaigns' })).toHaveAttribute('href', '/campaigns');
  await axe(page);
});

test("a campaign that won't load: the note and Try again, which asks again", async ({ page }) => {
  await page.route('/api/auth/session', (r) => r.fulfill({ json: OFFICER }));
  let asked = 0;
  await page.route('/api/campaigns/7', (r) => (asked++, r.fulfill({ status: 503, json: {} })));
  await page.goto('/campaigns/7');
  await expect(page.getByRole('alert')).toContainText("We couldn't load this campaign. Check your connection and try again.");
  await expect(page.getByRole('heading', { level: 1, name: 'Campaign' })).toBeAttached();
  await axe(page);
  await page.getByRole('alert').getByRole('button', { name: 'Try again' }).click();
  await expect.poll(() => asked).toBe(2);
});

test('not found and something went wrong at 320: axe clean, no sideways scroll (S-168)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route('/api/auth/session', (r) => r.fulfill({ json: OFFICER }));
  await page.route('/api/campaigns?*', (r) => r.fulfill({ json: { items: null } }));
  for (const [path, name] of <[string, string][]>[['/nope', 'Page not found'], ['/campaigns', 'Something went wrong']]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true);
    await axe(page);
  }
});

test('something went wrong: the signed-out shell with the note and Try again, which reloads', async ({ page }) => {
  await page.route('/api/auth/session', (r) => r.fulfill({ json: OFFICER }));
  // A list answer the page can't read makes it throw, so the route's error page shows.
  await page.route('/api/campaigns?*', (r) => r.fulfill({ json: { items: null } }));
  await page.goto('/campaigns');
  await expect(page.getByRole('heading', { level: 1, name: 'Something went wrong' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText('Sorry, this page could not be shown. Try again, or go to the home page.');
  await axe(page);
  const reload = page.waitForEvent('framenavigated');
  await page.getByRole('button', { name: 'Try again' }).click();
  await reload;
});
