import type { ApiKey, CampaignListPage, ListSummary } from '@postwoman/contracts';
import { expect, test, type Page, type Route } from '@playwright/test';

// Moving between the bar's tabs (src/warm.ts), api mocked: no loading layout on the way, no old rows after a delete,
// and a campaign's sections show no ring when they hold focus.

const AT = '2026-11-01T00:00:00.000Z';
const LIST: ListSummary = { id: 1, name: 'Flu jab reminders', columns: [], memberCount: 10, unsubscribedCount: 0, updatedAt: AT, usedBy: [] } as unknown as ListSummary;
const NONE: CampaignListPage = { items: [], total: 0, page: 1, pageSize: 20 };

async function app(page: Page, { lists = [LIST], keys = [] as ApiKey[] } = {}) {
  const state = { lists, delay: 80, hang: false };
  const answer = async (r: Route, json: unknown) => {
    if (state.hang) return; // never answers
    await new Promise((done) => setTimeout(done, state.delay));
    await r.fulfill({ json });
  };
  await page.route('/api/**', (r) => r.fulfill({ status: 404, json: { code: 'not_found', message: '' } }));
  await page.route('/api/auth/session', (r) => r.fulfill({ json: { user: { id: 1, email: 'officer@example.gov.sg' } } }));
  await page.route('/api/campaigns?**', (r) => answer(r, NONE));
  await page.route('/api/api-keys', (r) => answer(r, keys));
  await page.route('/api/lists', (r) => answer(r, state.lists));
  return state;
}
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name });
/** Records whether a skeleton is ever drawn from now on. */
const watch = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { skeletons: number };
    w.skeletons = 0;
    new MutationObserver(() => {
      if (document.querySelector('[data-slot="skeleton"]')) w.skeletons++;
    }).observe(document.body, { childList: true, subtree: true });
  });
const skeletons = (page: Page) => page.evaluate(() => (window as unknown as { skeletons: number }).skeletons);

test('a first visit to each tab draws no loading layout, and its picture is ready', async ({ page }) => {
  await app(page);
  await page.goto('/campaigns');
  await expect(page.getByRole('heading', { name: 'No campaigns yet' })).toBeVisible();
  await watch(page);
  await tab(page, 'Mailing lists').click();
  await expect(page.getByRole('row', { name: /Flu jab reminders/ })).toBeVisible();
  expect(await page.locator('img.postie').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  await tab(page, 'API keys').click();
  await expect(page.getByRole('heading', { name: 'No API keys yet' })).toBeVisible();
  expect(await skeletons(page)).toBe(0);
});

test('going back to a tab shows its last rows at once, while the new ones load', async ({ page }) => {
  const state = await app(page);
  await page.goto('/lists');
  await expect(page.getByRole('row', { name: /Flu jab reminders/ })).toBeVisible();
  await tab(page, 'Campaigns').click();
  await expect(page.getByRole('heading', { name: 'No campaigns yet' })).toBeVisible();
  await watch(page);
  state.hang = true;
  await tab(page, 'Mailing lists').click();
  await expect(page.getByRole('row', { name: /Flu jab reminders/ })).toBeVisible();
  await tab(page, 'Campaigns').click();
  await expect(page.getByRole('heading', { name: 'No campaigns yet' })).toBeVisible();
  expect(await skeletons(page)).toBe(0);
});

test('the campaign rows do not fade while they refresh', async ({ page }) => {
  const state = await app(page);
  const item = { id: 7, name: 'Flu jab', kind: 'standard', status: 'draft', createdAt: AT, updatedAt: AT, scheduledAt: null, sentAt: null, finishedAt: null };
  await page.route('/api/campaigns?**', (r) => (state.hang ? undefined : r.fulfill({ json: { items: [item], total: 1, page: 1, pageSize: 20 } })));
  await page.goto('/campaigns');
  const card = page.locator('[data-slot="card"]').filter({ has: page.getByRole('row', { name: /Flu jab/ }) });
  await expect(card).toBeVisible();
  await tab(page, 'Mailing lists').click();
  await expect(page.getByRole('row', { name: /Flu jab reminders/ })).toBeVisible();
  state.hang = true;
  await tab(page, 'Campaigns').click();
  await expect(card).toHaveAttribute('aria-busy', 'true');
  await expect(card).toHaveCSS('opacity', '1');
  // Another sort: these rows are not its answer yet, so they do fade.
  await page.getByLabel('Sort by').selectOption({ index: 1 });
  await expect(card).toHaveCSS('opacity', '0.6');
});

test('a slow answer still gets the loading state, and new rows replace the old ones', async ({ page }) => {
  const state = await app(page);
  await page.goto('/campaigns');
  await expect(page.getByRole('heading', { name: 'No campaigns yet' })).toBeVisible();
  state.delay = 1500;
  await tab(page, 'Mailing lists').click();
  await expect(page.getByText('Loading your lists…')).toBeVisible();
  await expect(page.getByRole('row', { name: /Flu jab reminders/ })).toBeVisible();
  state.delay = 80;
  await tab(page, 'Campaigns').click();
  await expect(page.getByRole('heading', { name: 'No campaigns yet' })).toBeVisible();
  state.lists = [{ ...LIST, name: 'Renamed' }];
  await tab(page, 'Mailing lists').click();
  await expect(page.getByRole('row', { name: /Renamed/ })).toBeVisible();
});

test('after something is made, a tab does not show its old empty page', async ({ page }) => {
  const state = await app(page, { lists: [] });
  await page.route('/api/lists', (r) => (r.request().method() === 'POST' ? r.fulfill({ json: { id: 1 } }) : r.fallback()));
  await page.route('/api/lists/1', () => undefined); // never answers; a 404 would go back to the index
  await page.goto('/lists');
  await page.getByRole('button', { name: 'Create a list' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Flu jab reminders');
  await page.getByRole('dialog').getByRole('button', { name: 'Create list' }).click();
  await expect(page).toHaveURL(/\/lists\/1$/);
  state.lists = [LIST];
  state.hang = true;
  await tab(page, 'Mailing lists').click();
  await expect(page.getByText('Loading your lists…')).toBeVisible();
  await expect(page.getByText('Save people you email often as a list')).toHaveCount(0);
});

test('a campaign section takes focus without a ring, by click or by keyboard', async ({ page }) => {
  await app(page);
  await page.route('/api/campaigns/7', (r) =>
    r.fulfill({
      json: {
        id: 7, name: 'Flu jab', kind: 'standard', status: 'draft', version: 1, updatedAt: AT, scheduledAt: null,
        message: { fromName: null, subject: null, previewText: null, bodyHtml: null, replyTo: null },
        sender: { address: 'info@mail.postman.gov.sg', via: 'via Postman' }, officerEmail: 'officer@example.gov.sg', lastTest: { status: 'none', sentAt: null, to: [], rowNo: null },
      },
    }),
  );
  await page.route('/api/campaigns/7/recipients', (r) => r.fulfill({ json: { target: { type: 'import' }, ready: null, pending: null, fields: [] } }));
  await page.goto('/campaigns/7');
  const to = page.locator('#sec-to');
  const ring = () => to.evaluate((e) => getComputedStyle(e).outlineStyle);
  await to.getByText('Nobody yet.').click();
  await expect(to).toBeFocused();
  expect(await ring()).toBe('none');
  await page.getByRole('button', { name: 'Send', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#sec-from, #sec-to').and(page.locator(':focus'))).toHaveCount(1);
  expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).toBe('none');
  await page.locator('#sec-message').evaluate((e: HTMLElement) => e.focus());
  expect(await page.locator('#sec-message').evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('none');
});

// The postie changes pose between tabs (src/postie/move.ts).
const moving = (page: Page) => page.locator('[data-postie-move]');
/** Counts the overlays ever added, and what they were. */
const watchMoves = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { moves: string[] };
    w.moves = [];
    new MutationObserver((all) => {
      for (const m of all) for (const n of m.addedNodes) if (n instanceof Element && n.hasAttribute('data-postie-move')) w.moves.push(n.tagName.toLowerCase());
    }).observe(document.body, { childList: true });
  });
const moves = (page: Page) => page.evaluate(() => (window as unknown as { moves: string[] }).moves);
const still = async (page: Page) => {
  await expect(moving(page)).toHaveCount(0);
  await expect(page.locator('[data-pose]')).toBeVisible();
};

/** The picture's height on every frame of the next move: he must never be gone, or jump. */
const watchHim = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { him: { y: number; seen: boolean }[] };
    w.him = [];
    const look = () => {
      const moving_ = document.querySelector('[data-postie-move] > g');
      const m = moving_ && new DOMMatrix(getComputedStyle(moving_).transform);
      const still_ = document.querySelector<HTMLElement>('[data-pose]');
      const r = still_?.getBoundingClientRect();
      w.him.push({ y: m ? m.f : r!.bottom + scrollY, seen: !!m || (!!still_ && getComputedStyle(still_).visibility === 'visible') });
      requestAnimationFrame(look);
    };
    look();
  });
const him = (page: Page) => page.evaluate(() => (window as unknown as { him: { y: number; seen: boolean }[] }).him);

for (const [name, lists] of [['two full pages', []], ['a full page and rows', [LIST]]] as const) {
  test(`the postie goes from one place to the other in one move: ${name}`, async ({ page }) => {
    await app(page, { lists: [...lists] });
    await page.goto('/campaigns');
    await expect(page.getByRole('heading', { name: 'No campaigns yet' })).toBeVisible();
    await watchMoves(page);
    await watchHim(page);
    await tab(page, 'Mailing lists').click();
    await expect(page.locator('[data-pose="index"]')).toBeAttached();
    await still(page);
    expect(await moves(page)).toEqual(['svg']);
    await page.goBack();
    await expect(page.locator('[data-pose="parcel"]')).toBeAttached();
    await still(page);
    expect(await moves(page)).toEqual(['svg', 'svg']);
    const seen = await him(page);
    expect(seen.every((f) => f.seen)).toBe(true);
    // Down the page or up it, never past either place and back.
    const turns = seen.map((f, i) => (i ? Math.sign(Math.round(f.y - seen[i - 1]!.y)) : 0)).filter((d, i, all) => d && d !== all.slice(0, i).findLast(Boolean));
    expect(turns.length).toBeLessThanOrEqual(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('clicked back half way, he turns round where he is; quick clicks leave nothing behind', async ({ page }) => {
  await app(page);
  await page.goto('/campaigns');
  await expect(page.getByRole('heading', { name: 'No campaigns yet' })).toBeVisible();
  await tab(page, 'Mailing lists').click();
  await expect(page.locator('[data-pose="index"]')).toBeAttached();
  await still(page);
  await watchMoves(page);
  await tab(page, 'Campaigns').click();
  await expect(moving(page)).toHaveCount(1);
  await tab(page, 'Mailing lists').click();
  await expect(page.locator('[data-pose="index"]')).toBeAttached();
  await still(page);
  expect(await moves(page)).toEqual(['svg']); // the same move, the other way
  for (const name of ['API keys', 'Campaigns', 'Mailing lists', 'Campaigns', 'API keys']) await tab(page, name).click();
  await expect(page.getByRole('heading', { name: 'No API keys yet' })).toBeVisible();
  await still(page);
});

test('when a slow answer changes the layout, he goes on to his new place', async ({ page }) => {
  const state = await app(page, { lists: [] });
  await page.goto('/campaigns');
  await expect(page.getByRole('heading', { name: 'No campaigns yet' })).toBeVisible();
  state.delay = 900;
  await watchMoves(page);
  await tab(page, 'Mailing lists').click();
  await expect(page.getByText('Loading your lists…')).toBeVisible();
  await expect(page.getByText('Save people you email often as a list')).toBeVisible();
  await still(page);
  expect(await moves(page)).toEqual(['svg', 'svg']);
});

test('with reduced motion the postie does not move', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await app(page, { lists: [] });
  await page.goto('/campaigns');
  await expect(page.getByRole('heading', { name: 'No campaigns yet' })).toBeVisible();
  await watchMoves(page);
  await tab(page, 'Mailing lists').click();
  await expect(page.locator('[data-pose="index"]')).toBeVisible();
  expect(await moves(page)).toEqual([]);
});
