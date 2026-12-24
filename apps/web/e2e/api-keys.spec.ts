import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { ApiKey, CreatedApiKey } from '@postwoman/contracts';
import { expect, test, type Page, type Route } from '@playwright/test';

// FE-121: the API keys page (S-080; api-keys.html, UX-64 as trimmed in UX-68, D-157), api mocked. Each state is checked
// for its words, focus and axe, and shot at 1280×720 and 320. SA-65 sentences word for word.
const dir = 'ux-review';
mkdirSync(dir, { recursive: true });

const NOW = new Date('2026-11-19T10:00:00+08:00').getTime();
const iso = (s: string) => new Date(s).toISOString();
// Its last 5 differ from every listed key's, so the shots behind the dialog aren't confusing (UX-65).
const KEY = 'pw_3f9a1c07be52d4e8_8c1e5f0a7b3d29e6c4f18a0b7d6e3c925f4a1b8e0d7c6f3a29b5e4d1c8a7f0e7a41c';
const KEYS: ApiKey[] = [
  { id: 4, label: 'Clinic appointments system, production', lastFive: '3b6d2', createdAt: iso('2026-06-01T10:00:00+08:00'), validUntil: iso('2026-12-01T09:00:00+08:00'), lastUsedAt: iso('2026-11-19T09:58:00+08:00'), notificationContacts: ['it-ops@example.gov.sg', 'vendor-support@example.com'] },
  { id: 3, label: 'Clinic appointments system, staging', lastFive: '4e8a1', createdAt: iso('2026-10-14T10:00:00+08:00'), validUntil: iso('2027-04-14T10:00:00+08:00'), lastUsedAt: iso('2026-11-18T16:12:00+08:00'), notificationContacts: ['it-ops@example.gov.sg'] },
  { id: 2, label: 'Vaccination receipts', lastFive: 'c09d3', createdAt: iso('2026-11-02T10:00:00+08:00'), validUntil: iso('2027-05-02T10:00:00+08:00'), lastUsedAt: null, notificationContacts: ['officer@example.gov.sg'] },
  { id: 1, label: 'Old receipts integration', lastFive: '71fa0', createdAt: iso('2026-04-03T10:00:00+08:00'), validUntil: iso('2026-10-03T12:00:00+08:00'), lastUsedAt: iso('2026-10-02T23:58:00+08:00'), notificationContacts: ['officer@example.gov.sg'] },
];
const CREATED: CreatedApiKey = { id: 5, label: 'Clinic appointments system, production', lastFive: KEY.slice(-5), createdAt: iso('2026-11-19T10:00:00+08:00'), validUntil: iso('2027-05-19T10:00:00+08:00'), lastUsedAt: null, notificationContacts: ['it-ops@example.gov.sg', 'vendor-support@example.com'], key: KEY };

type Answer = number | 'hang' | 'abort';
/** /api-keys with `keys` listed; each route's answer can be changed through the returned state. */
async function keysPage(page: Page, keys: ApiKey[] = KEYS, { list = 200 as Answer } = {}) {
  const state = { list, create: 201 as Answer, edit: 200 as Answer, remove: 204 as Answer, bodies: [] as unknown[] };
  await page.clock.install({ time: NOW });
  await page.route('/api/**', (r) => r.fulfill({ status: 404, json: {} }));
  await page.route('/api/auth/session', (r) => r.fulfill({ json: { user: { id: 1, email: 'officer@example.gov.sg' } } }));
  const answer = async (r: Route, a: Answer, json: unknown) => {
    if (a === 'hang') return; // never answers: the busy state
    if (a === 'abort') return r.abort('connectionreset');
    return r.fulfill(a < 300 ? (a === 204 ? { status: 204 } : { status: a, json }) : { status: a, json: { code: 'internal_server', message: '' } });
  };
  await page.route('/api/api-keys', async (r) => {
    if (r.request().method() === 'GET') return answer(r, state.list, keys);
    state.bodies.push(r.request().postDataJSON());
    return answer(r, state.create, CREATED);
  });
  await page.route('/api/api-keys/*/contacts', async (r) => {
    state.bodies.push(r.request().postDataJSON());
    return answer(r, state.edit, { ...KEYS[0], notificationContacts: (r.request().postDataJSON() as { notificationContacts: string[] }).notificationContacts });
  });
  await page.route(/\/api\/api-keys\/\d+$/, (r) => answer(r, state.remove, null));
  await page.goto('/settings/api-keys');
  return state;
}

async function axe(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target.join(' ')).join(', ')}`)).toEqual([]);
}
async function shot(page: Page, name: string, { full = true } = {}) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: `${dir}/fe121-${name}-1280x720.png` });
  await page.setViewportSize({ width: 320, height: 900 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${name} reflows at 320 px` }).toBe(320);
  await page.screenshot({ path: `${dir}/fe121-${name}-320.png`, fullPage: full });
  await page.setViewportSize({ width: 1280, height: 720 });
}
const heading = (page: Page) => page.getByRole('heading', { level: 1, name: 'API keys' });

test('full: the list, its badges, Last used, the 30-day note, and the nav', async ({ page }) => {
  await keysPage(page);
  await expect(heading(page)).toBeVisible();
  await expect(page.getByRole('link', { name: 'API keys' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText("Keys let your agency's systems send email through Postman. Each works for 6 months.")).toBeVisible();
  await expect(page.locator('[data-slot=alert]')).toHaveText(
    '1 key expires in 12 days: Clinic appointments system, production. Create a new key, switch your system to it, then delete the old one.',
  );
  const rows = page.getByRole('table', { name: 'Your API keys' }).getByRole('row');
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(1)).toContainText('pw_…3b6d2');
  await expect(rows.nth(1)).toContainText('Expires in 12 days');
  await expect(rows.nth(1)).toContainText('2 minutes ago');
  await expect(rows.nth(2)).toContainText('Expires 14 Apr 2027');
  await expect(rows.nth(2)).toContainText('Yesterday, 4:12 pm SGT');
  await expect(rows.nth(3)).toContainText('Never');
  await expect(rows.nth(4)).toContainText('Expired 3 Oct 2026');
  await expect(page.getByRole('button', { name: 'Edit contacts for Vaccination receipts' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete Old receipts integration' })).toBeVisible();
  await axe(page);
  // The warning stops at least 16 px short of the postie, wherever they are side by side.
  for (const width of [1920, 1280, 1216, 1215, 960, 959, 840, 832, 831, 768, 640, 639, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const [a, p] = [(await page.locator('[data-slot=alert]').boundingBox())!, (await page.locator('.postie').boundingBox())!];
    expect(Math.max(p.x - a.x - a.width, p.y - a.y - a.height), `${width}`).toBeGreaterThanOrEqual(16);
  }
  await shot(page, 'full');
  await page.emulateMedia({ forcedColors: 'active' });
  await shot(page, 'full-forced');
  await page.emulateMedia({ forcedColors: 'none' });
});

test('loading, error with Try again, and empty', async ({ page }) => {
  const state = await keysPage(page, KEYS, { list: 'hang' });
  await expect(page.getByRole('status')).toHaveText('Loading your API keys…');
  await axe(page);
  await shot(page, 'loading');

  state.list = 500;
  await page.reload();
  await expect(page.getByRole('alert')).toContainText("We couldn't load your API keys. Check your connection and try again.");
  await axe(page);
  await shot(page, 'error');
  state.list = 200;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('table', { name: 'Your API keys' })).toBeVisible();

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await keysPage(page, []);
  await expect(page.getByRole('heading', { level: 2, name: 'No API keys yet' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create an API key' })).toHaveCount(1); // only the empty state's
  await axe(page);
  await shot(page, 'empty');
});

test('create: errors that say what to fix, busy, a failed save keeps the typing', async ({ page }) => {
  const state = await keysPage(page);
  await page.getByRole('button', { name: 'Create an API key' }).click();
  const sheet = page.getByRole('dialog', { name: 'Create an API key' });
  await expect(sheet.getByRole('textbox', { name: 'Label' })).toBeFocused();
  await axe(page);
  await shot(page, 'create', { full: false });

  // S-081: the contacts get the expiry reminders (envelope README, api-keys.html).
  await expect(sheet.getByRole('textbox', { name: 'Contacts' })).toHaveAccessibleDescription(/Postman reminds them before the key expires\./);
  await sheet.getByRole('textbox', { name: 'Contacts' }).fill('it-ops@example.gov.sg\nvendor-support@example');
  await sheet.getByRole('button', { name: 'Create key' }).click();
  await expect(sheet.getByText('Enter a label.')).toBeVisible();
  await expect(sheet.getByRole('textbox', { name: 'Label' })).toBeFocused();
  await sheet.getByRole('textbox', { name: 'Label' }).fill('Clinic appointments system, production');
  await sheet.getByRole('button', { name: 'Create key' }).click();
  await expect(sheet.getByText('Fix “vendor-support@example”: use the format name@example.com.')).toBeVisible();
  await expect(sheet.getByRole('textbox', { name: 'Contacts' })).toBeFocused();
  await axe(page);
  await shot(page, 'create-error', { full: false });

  await sheet.getByRole('textbox', { name: 'Contacts' }).fill('it-ops@example.gov.sg\nvendor-support@example.com');
  state.create = 'hang';
  await sheet.getByRole('button', { name: 'Create key' }).click();
  await expect(sheet.getByRole('button', { name: 'Creating…' })).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeVisible(); // nothing dismisses it while creating
  await shot(page, 'create-busy', { full: false });

  await page.unroute('/api/api-keys');
  await page.route('/api/api-keys', (r) => r.fulfill({ status: 500, json: { code: 'internal_server', message: '' } }));
  await page.reload();
  await page.getByRole('button', { name: 'Create an API key' }).click();
  await sheet.getByRole('textbox', { name: 'Label' }).fill('Payments');
  await sheet.getByRole('textbox', { name: 'Contacts' }).fill('it-ops@example.gov.sg');
  await sheet.getByRole('button', { name: 'Create key' }).click();
  await expect(sheet.getByRole('alert')).toHaveText("We couldn't create the key. Try again in a few minutes.");
  await expect(sheet.getByRole('textbox', { name: 'Label' })).toHaveValue('Payments');
});

test('the key shown once: copy, Done gated by the tick, Escape does nothing, the key gone after Done (L19)', async ({ page }) => {
  // A clipboard that records what it was given (headless Chromium's own can hang on read).
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t: string) => ((window as unknown as { copied: string }).copied = t, Promise.resolve()) } });
  });
  const state = await keysPage(page);
  await page.getByRole('button', { name: 'Create an API key' }).click();
  const form = page.getByRole('dialog', { name: 'Create an API key' });
  await form.getByRole('textbox', { name: 'Label' }).fill('Clinic appointments system, production');
  await form.getByRole('textbox', { name: 'Contacts' }).fill('IT-ops@example.gov.sg\nvendor-support@example.com');
  await form.getByRole('button', { name: 'Create key' }).click();
  expect(state.bodies[0]).toStrictEqual({ label: 'Clinic appointments system, production', notificationContacts: ['it-ops@example.gov.sg', 'vendor-support@example.com'] });

  const sheet = page.getByRole('alertdialog', { name: 'Copy your new API key' });
  await expect(sheet).toHaveAccessibleDescription("This is the only time you'll see this key. Store it now. Don't send it by email or chat.");
  await expect(sheet.getByText('Clinic appointments system, production. Works until 19 May 2027.')).toBeVisible();
  await expect(sheet.getByRole('textbox', { name: 'API key' })).toHaveValue(KEY);
  await expect(sheet.getByRole('button', { name: 'Copy key' })).toBeFocused();
  const done = sheet.getByRole('button', { name: 'Done' });
  await expect(done).toHaveAttribute('aria-disabled', 'true');
  await expect(done).toHaveAccessibleDescription('Tick the box to continue.');
  await axe(page);
  await shot(page, 'created', { full: false });

  await page.keyboard.press('Escape');
  await page.mouse.click(5, 5);
  await expect(sheet).toBeVisible();

  await sheet.getByRole('button', { name: 'Copy key' }).click();
  await expect(sheet.getByRole('button', { name: 'Copied' })).toBeVisible();
  await expect(sheet.getByRole('status')).toHaveText('Copied to your clipboard.');
  expect(await page.evaluate(() => (window as unknown as { copied: string }).copied)).toBe(KEY);
  await shot(page, 'created-copied', { full: false });

  await done.click({ force: true }); // aria-disabled, still pressable (Playwright waits for "enabled" otherwise)
  const box = sheet.getByRole('checkbox', { name: "I've saved this key somewhere safe" });
  await expect(sheet.getByText("Tick the box to show you've saved the key.")).toBeVisible();
  await expect(box).toBeFocused();
  await expect(box).toHaveAttribute('aria-invalid', 'true');
  await axe(page);
  await shot(page, 'created-unticked', { full: false });

  await box.check();
  await expect(done).not.toHaveAttribute('aria-disabled');
  await shot(page, 'created-ticked', { full: false });
  await done.click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Create an API key' })).toBeFocused();
  await expect(page.getByRole('table', { name: 'Your API keys' }).getByRole('row')).toHaveCount(6);
  expect(await page.content(), 'the whole key is nowhere on the page after Done').not.toContain(KEY.slice(20));
});

// The empty page's layout goes as the first key arrives (S-170): the dialog showing that key must stay.
test('the first key: shown once over the new list, then focus on the heading; deleting it brings the empty page back', async ({ page }) => {
  await keysPage(page, []);
  await page.getByRole('button', { name: 'Create an API key' }).click();
  const form = page.getByRole('dialog', { name: 'Create an API key' });
  await form.getByRole('textbox', { name: 'Label' }).fill('Clinic appointments system, production');
  await form.getByRole('textbox', { name: 'Contacts' }).fill('it-ops@example.gov.sg');
  await form.getByRole('button', { name: 'Create key' }).click();
  const sheet = page.getByRole('alertdialog', { name: 'Copy your new API key' });
  await expect(sheet.getByRole('textbox', { name: 'API key' })).toHaveValue(KEY);
  await expect(sheet.getByRole('button', { name: 'Copy key' })).toBeFocused();
  await sheet.getByRole('checkbox').check();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('table', { name: 'Your API keys' }).getByRole('row')).toHaveCount(2);
  await expect(heading(page)).toBeFocused();

  await page.getByRole('button', { name: /^Delete Clinic/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete key' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'No API keys yet' })).toBeVisible();
  await expect(heading(page)).toBeFocused();
});

test('long labels and contacts never scroll the page sideways; at 768 the rows stack', async ({ page }) => {
  await keysPage(page, [{ ...KEYS[0]!, label: 'Appointments '.repeat(5).trim(), notificationContacts: ['clinic.appointments.support.team@agency.example.gov.sg'] }, ...KEYS.slice(1)]);
  await expect(page.getByRole('table', { name: 'Your API keys' }).getByRole('row')).toHaveCount(5);
  for (const width of [1280, 1024, 768]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}`).toBe(width);
    const card = page.locator('[data-slot=card]');
    expect(await card.evaluate((c) => c.scrollWidth - c.clientWidth), `the table fits its card at ${width}`).toBe(0);
  }
  await expect(page.getByRole('table', { name: 'Your API keys' }).getByRole('row')).toHaveCount(4); // no column heads
  await expect(page.getByRole('button', { name: 'Delete Old receipts integration' })).toBeInViewport();
  await axe(page);
});

test('copy failed: the key is selected and the page says how to copy it', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) } });
  });
  await keysPage(page);
  await page.getByRole('button', { name: 'Create an API key' }).click();
  const form = page.getByRole('dialog', { name: 'Create an API key' });
  await form.getByRole('textbox', { name: 'Label' }).fill('Clinic appointments system, production');
  await form.getByRole('textbox', { name: 'Contacts' }).fill('it-ops@example.gov.sg');
  await form.getByRole('button', { name: 'Create key' }).click();
  const sheet = page.getByRole('alertdialog', { name: 'Copy your new API key' });
  await sheet.getByRole('button', { name: 'Copy key' }).click();
  await expect(sheet.getByRole('status')).toHaveText("Couldn't copy. The key is selected: press Ctrl+C (⌘C on a Mac).");
  const box = sheet.getByRole('textbox', { name: 'API key' });
  await expect(box).toBeFocused();
  expect(await box.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(KEY);
  await axe(page);
  await shot(page, 'copy-failed', { full: false });
});

test('edit contacts: one key, errors, saved', async ({ page }) => {
  const state = await keysPage(page);
  const edit = page.getByRole('button', { name: 'Edit contacts for Clinic appointments system, production' });
  await edit.click();
  const sheet = page.getByRole('dialog', { name: 'Edit contacts' });
  await expect(sheet).toHaveAccessibleDescription('Clinic appointments system, production');
  await expect(sheet.getByRole('textbox', { name: 'Contacts' })).toHaveValue('it-ops@example.gov.sg\nvendor-support@example.com');
  await axe(page);
  await shot(page, 'edit', { full: false });
  await sheet.getByRole('textbox', { name: 'Contacts' }).fill(Array.from({ length: 11 }, (_, i) => `c${i}@example.com`).join('\n'));
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(sheet.getByText('Enter up to 10 email addresses.')).toBeVisible();
  await axe(page);
  await shot(page, 'edit-error', { full: false });
  await sheet.getByRole('textbox', { name: 'Contacts' }).fill('new@example.com');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(sheet).toHaveCount(0);
  expect(state.bodies.at(-1)).toStrictEqual({ notificationContacts: ['new@example.com'] });
  await expect(page.getByRole('table', { name: 'Your API keys' }).getByRole('row').nth(1)).toContainText('new@example.com');
  await expect(edit).toBeFocused();
});

test('delete: SA-65 sentence, Keep the key first, busy, deleted; a failure says so', async ({ page }) => {
  const state = await keysPage(page);
  await page.getByRole('button', { name: 'Delete Clinic appointments system, production' }).click();
  const sheet = page.getByRole('alertdialog', { name: 'Delete “Clinic appointments system, production”?' });
  await expect(sheet).toHaveAccessibleDescription(
    "It was last used 2 minutes ago. A system using this key stops being able to send email as soon as you delete it. You can't undo this.",
  );
  await expect(sheet.getByRole('button', { name: 'Keep the key' })).toBeFocused();
  await axe(page);
  await shot(page, 'delete', { full: false });

  state.remove = 'hang';
  await sheet.getByRole('button', { name: 'Delete key' }).click();
  await expect(sheet.getByRole('button', { name: 'Deleting…' })).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeVisible();
  await shot(page, 'delete-busy', { full: false });

  await page.unroute(/\/api\/api-keys\/\d+$/);
  await page.route(/\/api\/api-keys\/\d+$/, (r) => r.fulfill({ status: 500, json: { code: 'internal_server', message: '' } }));
  await page.reload();
  await page.getByRole('button', { name: 'Delete Vaccination receipts' }).click();
  const never = page.getByRole('alertdialog', { name: 'Delete “Vaccination receipts”?' });
  await expect(never).toContainText('It has never been used.');
  await never.getByRole('button', { name: 'Delete key' }).click();
  await expect(never.getByRole('alert')).toHaveText("We couldn't delete the key. Try again in a few minutes.");

  await page.unroute(/\/api\/api-keys\/\d+$/);
  await page.route(/\/api\/api-keys\/\d+$/, (r) => r.fulfill({ status: 204 }));
  await never.getByRole('button', { name: 'Delete key' }).click();
  await expect(never).toHaveCount(0);
  await expect(page.getByRole('table', { name: 'Your API keys' }).getByRole('row')).toHaveCount(4);
  await expect(heading(page)).toBeFocused(); // the row and its button are gone
});

// IE-55, D-153 (5): the page is its own chunk; `/` never preloads it.
test('the API keys page is a lazy chunk that index.html does not preload', async () => {
  const html = readFileSync(resolve(import.meta.dirname, '../dist/index.html'), 'utf8');
  expect(html).not.toContain('ApiKeysPage');
});
