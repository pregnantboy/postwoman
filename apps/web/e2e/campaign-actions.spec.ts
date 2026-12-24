import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import type { CampaignListItem, CampaignRunStatus } from '@postwoman/contracts';
import { expect, test, type Locator, type Page } from '@playwright/test';

// FE-140: the campaign list's Actions menu, Duplicate and Delete (S-022; list.html menu, menu-locked, menu-stopping,
// dup, delete, delete-sent, delete-stopped, delete-failed, deleted),
// api mocked. Each state is checked for its words, focus and axe, and shot at 1280 and 320 (SCREENSHOTS=1).

const T0 = Date.parse('2026-10-30T10:56:00+08:00');
const iso = (ms: number) => new Date(ms).toISOString();
const row = (id: number, name: string, status: CampaignListItem['status'], over: Partial<CampaignListItem> = {}): CampaignListItem => ({
  id, name, kind: 'standard', status, createdAt: iso(T0 - id * 86_400_000), sentAt: status === 'draft' ? null : iso(T0), scheduledAt: null,
  finishedAt: status === 'sent' ? iso(T0 + 600_000) : null, problems: status === 'sent' ? false : null, stopping: false, ...over,
});
const ROWS = [
  row(1, 'Flu jab reminder, Oct 2026', 'draft'),
  row(2, 'Polling day notice', 'sending'),
  row(3, 'School term letter', 'sent'),
  row(4, 'Flu jab reminder, Nov 2026', 'scheduled', { sentAt: null, scheduledAt: iso(T0 + 86_400_000) }),
  row(5, 'Polling station change', 'stopped', { stopping: true }),
  row(6, 'Library card renewal', 'stopped'),
  row(7, 'Payslip, Nov 2026', 'draft', { kind: 'singpass' }),
];

async function axe(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).exclude('iframe').analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target.join(' ')).join(', ')}`)).toEqual([]);
}
/** `at`: scrolled into view at 320, for a menu low on the page. */
async function shot(page: Page, name: string, at?: Locator) {
  await axe(page);
  await page.setViewportSize({ width: 320, height: 900 });
  await at?.scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${name} reflows at 320 px` }).toBe(320);
  if (process.env.SCREENSHOTS) {
    mkdirSync('ux-review', { recursive: true });
    await page.screenshot({ path: `ux-review/fe140-${name}-320.png` });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.screenshot({ path: `ux-review/fe140-${name}-1280.png` });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
}

/** The list with ROWS; DELETE and duplicate answer from `state`. */
async function list(page: Page) {
  const state = { items: [...ROWS], del: 204 as number | string, dupBody: null as unknown, calls: [] as string[] };
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.clock.install({ time: T0 });
  await page.route('/api/**', (r) => r.fulfill({ status: 404, json: { code: 'not_found', message: 'Not found' } }));
  await page.route('/api/auth/session', (r) => r.fulfill({ json: { user: { id: 1, email: 'officer@example.gov.sg' } } }));
  await page.route('/api/campaigns?**', (r) => r.fulfill({ json: { items: state.items, total: state.items.length, page: 1, pageSize: 10 } }));
  await page.route(/\/api\/campaigns\/\d+$/, (r) => {
    const id = Number(r.request().url().split('/').pop());
    if (r.request().method() !== 'DELETE') return r.fulfill({ status: 404, json: { code: 'not_found', message: '' } });
    state.calls.push(`DELETE ${id}`);
    const a = state.del;
    if (a === 'abort') return r.abort('connectionreset');
    if (typeof a === 'string') return r.fulfill({ status: 409, json: { code: a, message: '' } });
    state.items = state.items.filter((c) => c.id !== id);
    return r.fulfill({ status: 204, body: '' });
  });
  await page.route('/api/campaigns/6/run', (r) =>
    r.fulfill({ json: { counts: { unsent: 3550 } } as unknown as CampaignRunStatus }),
  );
  await page.route(/\/api\/campaigns\/\d+\/duplicate$/, (r) => {
    state.dupBody = r.request().postDataJSON();
    return r.fulfill({ status: 201, json: { id: 42, name: (state.dupBody as { name: string }).name, kind: 'standard', version: 1 } });
  });
  await page.goto('/campaigns');
  await expect(page.getByRole('rowheader', { name: 'Flu jab reminder, Oct 2026' })).toBeVisible();
  return state;
}
const menuFor = (page: Page, name: string) => page.getByRole('button', { name: `Actions for ${name}` });

test('the Actions menu: Duplicate and Delete, keys, and Delete held for sending, scheduled and stopping (menu, menu-locked, menu-stopping)', async ({ page }) => {
  await list(page);
  const draft = menuFor(page, 'Flu jab reminder, Oct 2026');
  await draft.focus();
  await page.keyboard.press('ArrowDown');
  const menu = page.getByRole('menu', { name: 'Actions for Flu jab reminder, Oct 2026' });
  await expect(menu.getByRole('menuitem', { name: 'Duplicate' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: 'Delete' })).toBeFocused();
  await expect(menu.getByRole('menuitem', { name: 'Delete' })).not.toHaveAttribute('aria-disabled');
  await page.keyboard.press('Escape');
  await expect(draft).toBeFocused();
  // Opened by a click, the menu starts on Duplicate (list.html menu).
  await draft.click();
  await expect(menu.getByRole('menuitem', { name: 'Duplicate' })).toBeFocused();
  await shot(page, 'menu');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(draft).toBeFocused();

  for (const [name, why] of [
    ['Polling day notice', 'Stop sending first.'],
    ['Flu jab reminder, Nov 2026', 'Cancel the schedule first.'],
    ['Polling station change', 'Stopping. Try again in a moment.'],
  ] as const) {
    await menuFor(page, name).click();
    const del = page.getByRole('menu', { name: `Actions for ${name}` }).getByRole('menuitem', { name: 'Delete' });
    await expect(del).toHaveAttribute('aria-disabled', 'true');
    await expect(del).toHaveAccessibleDescription(why);
    await del.dispatchEvent('click'); // aria-disabled: Playwright won't click it, a person can
    await expect(page.getByRole('alertdialog')).toBeHidden();
    if (name === 'Polling day notice') await shot(page, 'menu-locked');
    if (name === 'Polling station change') {
      await expect(page.getByRole('row').filter({ hasText: 'Polling station change' }).getByText('Stopping', { exact: true })).toBeVisible(); // the chip agrees with the menu
      await shot(page, 'menu-stopping', del);
    }
    await page.keyboard.press('Escape');
  }
});

test('Duplicate: "Copy of …", what is and isn’t copied, then the copy opens (dup)', async ({ page }) => {
  const state = await list(page);
  await menuFor(page, 'School term letter').click();
  await page.getByRole('menuitem', { name: 'Duplicate' }).click();
  const dialog = page.getByRole('dialog', { name: 'Duplicate campaign' });
  await expect(dialog.getByLabel('Name of the copy')).toHaveValue('Copy of School term letter');
  await expect(dialog.getByLabel('Name of the copy')).toBeFocused();
  await expect(dialog).toContainText('CopiedSender, subject, preview text and message');
  await expect(dialog).toContainText('Not copiedRecipients, schedule and test');
  await shot(page, 'dup');
  await dialog.getByLabel('Name of the copy').fill('');
  await dialog.getByRole('button', { name: 'Duplicate' }).click();
  await expect(dialog.getByText('Enter a campaign name.')).toBeVisible();
  await dialog.getByLabel('Name of the copy').fill('Term letter, Jan');
  await page.route('/api/campaigns/42', (r) => r.fulfill({ status: 500, json: {} }));
  await dialog.getByRole('button', { name: 'Duplicate' }).click();
  await expect(page).toHaveURL(/\/campaigns\/42$/);
  expect(state.dupBody).toEqual({ name: 'Term letter, Jan' });
});

test('Duplicate a Singpass-verified campaign says the private message isn’t copied', async ({ page }) => {
  await list(page);
  await menuFor(page, 'Payslip, Nov 2026').click();
  await page.getByRole('menuitem', { name: 'Duplicate' }).click();
  const dialog = page.getByRole('dialog', { name: 'Duplicate campaign' });
  await expect(dialog).toContainText('and that it’s Singpass-verified');
  await expect(dialog).toContainText('Recipients and the private message. Write the private message again in the copy, and upload the file again.');
  await shot(page, 'dup-singpass');
  await page.keyboard.press('Escape');
  await expect(menuFor(page, 'Payslip, Nov 2026')).toBeFocused();
  // The last row's menu isn't cut off by the table's card.
  await menuFor(page, 'Payslip, Nov 2026').click();
  await page.getByRole('menuitem', { name: 'Delete' }).scrollIntoViewIfNeeded();
  const box = await page.getByRole('menuitem', { name: 'Delete' }).boundingBox();
  const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.textContent, { x: box!.x + 10, y: box!.y + box!.height / 2 });
  expect(hit).toBe('Delete');
});

test('Delete: each confirm says what goes; a failure keeps the dialog; then "Deleted …" (delete, delete-sent, delete-stopped, delete-failed, deleted)', async ({ page }) => {
  const state = await list(page);
  const open = async (name: string) => {
    await menuFor(page, name).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    return page.getByRole('alertdialog', { name: `Delete ${name}?` });
  };

  let dialog = await open('School term letter');
  await expect(dialog).toHaveAccessibleDescription(/Its status page and report go\. Links in emails already sent, including unsubscribe, keep working\./);
  await expect(dialog.getByRole('button', { name: 'Keep campaign' })).toBeFocused();
  await shot(page, 'delete-sent');
  await dialog.getByRole('button', { name: 'Keep campaign' }).click();
  await expect(menuFor(page, 'School term letter')).toBeFocused();

  dialog = await open('Library card renewal');
  await expect(dialog).toContainText('It was stopped with 3,550 recipients not sent to. Once deleted it can’t be resumed.');
  await shot(page, 'delete-stopped');
  await page.keyboard.press('Escape');

  dialog = await open('Flu jab reminder, Oct 2026');
  await expect(dialog).toContainText('It’s a draft. You can’t undo this.');
  await shot(page, 'delete');
  state.del = 'abort';
  await dialog.getByRole('button', { name: 'Delete campaign' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('We couldn’t delete it. Check your connection and try again.');
  await expect(dialog.getByRole('button', { name: 'Try again' })).toBeVisible();
  await shot(page, 'delete-failed');
  state.del = 204;
  await dialog.getByRole('button', { name: 'Try again' }).click();
  await expect(dialog).toBeHidden();
  const done = page.getByRole('status').filter({ hasText: 'Deleted Flu jab reminder, Oct 2026.' });
  await expect(done).toBeFocused();
  await expect(page.getByRole('rowheader', { name: 'Flu jab reminder, Oct 2026' })).toBeHidden();
  await shot(page, 'deleted');
  expect(state.calls).toEqual(['DELETE 1', 'DELETE 1']);
});

test('Delete refused because it started meanwhile says why', async ({ page }) => {
  const state = await list(page);
  state.del = 'still_stopping';
  await menuFor(page, 'Library card renewal').click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  const dialog = page.getByRole('alertdialog');
  await dialog.getByRole('button', { name: 'Delete campaign' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Stopping. Try again in a moment.');
});

test('Deleting the only row on a later page goes back a page', async ({ page }) => {
  const state = await list(page);
  await page.route('/api/campaigns?**', (r) => {
    const p = Number(new URL(r.request().url()).searchParams.get('page'));
    const items = p === 2 ? state.items.slice(10) : state.items.slice(0, 10);
    return r.fulfill({ json: { items, total: state.items.length, page: p, pageSize: 10 } });
  });
  state.items = [...ROWS, ...ROWS.slice(0, 3).map((c) => ({ ...c, id: c.id + 100, name: `${c.name} (2)` })), { ...ROWS[0]!, id: 200, name: 'Last one' }]; // 11 rows
  await page.goto('/campaigns?page=2');
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await menuFor(page, 'Last one').click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete campaign' }).click();
  await expect(page).not.toHaveURL(/page=2/);
  await expect(page.getByRole('status').filter({ hasText: 'Deleted Last one.' })).toBeFocused();
  await expect(page.getByRole('rowheader', { name: 'Flu jab reminder, Oct 2026', exact: true })).toBeVisible();
});

// ux/redesign/flourish/BUILD.md: C's fault at 768 (a clipped row menu, a sideways scroll), the stamps, the button's cut edge.
test('at 768 the last row’s menu fits, with no sideways scroll; only sent campaigns have a cancelled stamp', async ({ page }) => {
  await list(page);
  await page.setViewportSize({ width: 768, height: 1024 });
  await menuFor(page, 'Payslip, Nov 2026').click();
  const box = (await page.getByRole('menu').boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(768);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(768);
  await expect(page.locator('.stamp')).toHaveCount(ROWS.length);
  await expect(page.locator('.stamp[data-cancelled]')).toHaveCount(1);
  await axe(page);
});

test('the primary button rises off its cut edge on hover, sinks when pressed, and stays put on focus, reduced motion and forced colours', async ({ page }) => {
  await list(page);
  const create = page.getByRole('button', { name: 'Create campaign' });
  const look = () => create.evaluate((el) => [getComputedStyle(el).translate, getComputedStyle(el).boxShadow !== 'none'].join());
  const box = (await create.boundingBox())!;
  expect(await look()).toBe('none,false');
  // On the last row of pixels: the button rises, and the pointer is still on it.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 0.5);
  await expect.poll(look).toBe('0px -2px,true');
  expect(await create.evaluate((el) => el.matches(':hover'))).toBe(true);
  await page.mouse.down();
  await expect.poll(look).toBe('0px 1px,true');
  await page.mouse.move(0, 0);
  await page.mouse.up();
  await expect.poll(look).toBe('none,false');
  await page.getByRole('link', { name: 'API keys' }).focus();
  while (!(await create.evaluate((el) => el === document.activeElement))) await page.keyboard.press('Tab');
  await create.hover();
  expect(await look()).toBe('none,false');
  await create.evaluate((el) => el.blur());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(look).toBe('0px,true');
  await page.emulateMedia({ reducedMotion: 'no-preference', forcedColors: 'active' });
  await expect.poll(look).toBe('none,false');
});
