import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// J13 / D-034 session warnings in a real browser (RequireSession.tsx), api mocked and the page's clock
// controlled, so any restyle of these dialogs keeps their copy, focus and outcomes. Unit tests in
// src/auth/RequireSession.test.tsx cover the timing rules in jsdom.

const T0 = new Date('2026-11-02T09:00:00+08:00').getTime();
const MIN = 60_000;
const axe = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
const warning = (page: Page) => page.getByRole('alertdialog');

/**
 * A signed-in officer whose session ends at `idle` / `absolute` (page-clock ms). "Stay signed in" (POST)
 * extends idle by 30 minutes unless `refuse` is set. Returns the calls made.
 */
async function session(page: Page, times: { idle: number; absolute: number }, opts: { refuse?: boolean } = {}) {
  const calls: string[] = [];
  const state = { ...times, refuse: !!opts.refuse };
  await page.clock.install({ time: T0 });
  // Every other api call answered here too: the preview server's own 502 carries a real Date header,
  // which the app reads as server time (api.ts skew) and which would move every expiry by hours.
  await page.route('/api/**', (r) => r.fulfill({ status: 404, json: {} }));
  await page.route('/api/auth/session', (r) => {
    const method = r.request().method();
    calls.push(`${method} session`);
    if (method === 'POST' && state.refuse) return r.fulfill({ status: 503, json: {} });
    if (method === 'POST') state.idle = Math.min(state.absolute, T0 + 60 * MIN);
    return r.fulfill({
      json: { user: { id: 1, email: 'tan_ah_kow@agency.gov.sg' } },
      headers: { 'x-session-idle-expires-at': String(state.idle), 'x-session-absolute-expires-at': String(state.absolute) },
    });
  });
  await page.route('/api/auth/logout', (r) => (calls.push('POST logout'), r.fulfill({ status: 204 })));
  await page.route('/api/campaigns?*', (r) => r.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20 } }));
  await page.goto('/campaigns');
  // Attached, not visible by role: an open warning hides the page from the accessibility tree.
  await expect(page.locator('h1', { hasText: 'Campaigns' })).toBeAttached();
  return { calls, state };
}

test('idle warning: J13 copy, focus on "Stay signed in", Escape stays, focus goes back', async ({ page }) => {
  const { calls } = await session(page, { idle: T0 + 5 * MIN, absolute: T0 + 12 * 60 * MIN });
  await expect(warning(page)).toHaveCount(0);
  const create = page.getByRole('button', { name: 'Create campaign' });
  await create.focus();
  await page.clock.runFor(3.5 * MIN); // 1.5 min left
  const dialog = warning(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: "You'll be signed out soon" })).toBeVisible();
  await expect(dialog).toContainText("For your security, you'll be signed out at 9:05 am SGT because you haven't used Postman for a while. Your drafts are saved.");
  await expect(dialog.getByRole('button')).toHaveText(['Stay signed in', 'Sign out']);
  await expect(dialog.getByRole('button', { name: 'Stay signed in' })).toBeFocused();
  await axe(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(calls).toContain('POST session');
  await expect(create).toBeFocused(); // closing returns focus where it was (J13)
});

test('"Stay signed in" that fails keeps the dialog open with an alert; it closes once the server extends', async ({ page }) => {
  const { calls, state } = await session(page, { idle: T0 + 90_000, absolute: T0 + 12 * 60 * MIN }, { refuse: true });
  const dialog = warning(page);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Stay signed in' }).click();
  await expect(dialog.getByRole('alert')).toHaveText("We couldn't keep you signed in. Try again.");
  await expect(dialog).toBeVisible(); // never closed on a failure, so the officer isn't told wrongly
  await axe(page);
  state.refuse = false;
  await dialog.getByRole('button', { name: 'Stay signed in' }).click();
  await expect(dialog).toHaveCount(0);
  expect(calls.filter((c) => c === 'POST session')).toHaveLength(2);
  // Extended: no warning comes back on the next ticks.
  await page.clock.runFor(MIN);
  await expect(dialog).toHaveCount(0);
});

test('"Sign out" in the idle warning signs out and says so', async ({ page }) => {
  const { calls } = await session(page, { idle: T0 + 90_000, absolute: T0 + 12 * 60 * MIN });
  await warning(page).getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login\?reason=signed_out$/);
  expect(calls).toContain('POST logout');
  await expect(page.locator('[data-slot="alert"]')).toHaveText("You've signed out.");
  await expect(page.locator('[data-slot="alert"]')).toBeFocused();
});

test('12-hour warning: only OK, no extend; once closed it stays closed', async ({ page }) => {
  const { calls } = await session(page, { idle: T0 + 30 * MIN, absolute: T0 + 90_000 });
  const dialog = warning(page);
  await expect(dialog.getByRole('heading', { name: "You'll need to sign in again soon" })).toBeVisible();
  await expect(dialog).toContainText('For your security, sessions last 12 hours. You\'ll be signed out at 9:01 am SGT. Your drafts are saved.');
  await expect(dialog.getByRole('button')).toHaveText(['OK']);
  await expect(dialog.getByRole('button', { name: 'OK' })).toBeFocused();
  await axe(page);
  await page.keyboard.press('Escape'); // Escape is OK here: there is nothing to extend
  await expect(dialog).toHaveCount(0);
  expect(calls).not.toContain('POST session');
  await page.clock.runFor(30_000);
  await expect(dialog).toHaveCount(0);
});

test('at the idle limit the page goes to sign-in with the reason, keeping the page asked for', async ({ page }) => {
  await session(page, { idle: T0 + 3 * MIN, absolute: T0 + 12 * 60 * MIN });
  await page.unroute('/api/auth/session'); // the sign-in page needs no session
  await page.clock.runFor(3.5 * MIN);
  await expect(page).toHaveURL(/\/login\?next=%2Fcampaigns&reason=idle$/);
  await expect(page.locator('[data-slot="alert"]')).toHaveText(
    "You were signed out because you hadn't used Postman for 30 minutes. Your drafts are saved. Sign in to carry on.",
  );
});

test('a failed session check: the alert, "Try again" focused, the footer, and a retry that loads the page', async ({ page }) => {
  await page.route('/api/auth/session', (r) => r.fulfill({ status: 503, json: {} }));
  await page.route('/api/campaigns?*', (r) => r.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20 } }));
  await page.goto('/campaigns');
  await expect(page.getByRole('alert')).toHaveText("We couldn't load Postman. Check your connection and try again.");
  await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused();
  await expect(page.getByRole('contentinfo')).toBeVisible();
  await axe(page);
  await page.unroute('/api/auth/session');
  await page.route('/api/auth/session', (r) => r.fulfill({ json: { user: { id: 1, email: 'tan_ah_kow@agency.gov.sg' } } }));
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Campaigns' })).toBeVisible();
});
