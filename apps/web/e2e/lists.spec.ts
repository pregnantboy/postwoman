import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import type { ListDetail, ListDiff, ListImport, ListSummary, RecipientsReview, RecipientsState } from '@postwoman/contracts';

// FE-116 (S-042, S-043): the lists pages and the recipients step's list choice, api mocked (lists.html,
// recipients.html, campaign-v4.html #list-ready; UX-68 copy; SA-65 sentences word for word). axe on each
// state; with SCREENSHOTS=1 each state at 1280×720 (and forced colours) and 320 wide into ux-review/ (gitignored).

const T = '2026-10-30T01:40:00.000Z';
const LISTS: ListSummary[] = [
  { id: 1, name: 'Flu jab reminders', memberCount: 4812, unsubscribedCount: 27, updatedAt: T, columns: ['recipient', 'name', 'clinic', 'date'], usedBy: [{ id: 21, name: 'Flu jab reminder, Nov 2026', status: 'scheduled', scheduledAt: '2026-11-20T01:00:00.000Z' }, { id: 22, name: 'Flu jab reminder, Dec 2026', status: 'draft', scheduledAt: null }] },
  { id: 2, name: 'Polyclinic patients, Jurong', memberCount: 12406, unsubscribedCount: 103, updatedAt: T, columns: ['recipient', 'name', 'clinic', 'date', 'ward'], usedBy: [{ id: 23, name: 'Ward letters', status: 'draft', scheduledAt: null }] },
  { id: 3, name: 'Primary 1 parents, 2027', memberCount: 2150, unsubscribedCount: 4, updatedAt: T, columns: ['recipient', 'parent_name', 'school'], usedBy: [] },
  { id: 4, name: 'Library members, east', memberCount: 38900, unsubscribedCount: 412, updatedAt: T, columns: ['recipient'], usedBy: [{ id: 24, name: 'Library card renewal', status: 'sending', scheduledAt: null }] },
];
const DETAIL: ListDetail = {
  ...LISTS[0]!,
  usedBy: [{ id: 22, name: 'Flu jab reminder, Dec 2026', status: 'draft', scheduledAt: null }],
  createdAt: '2026-10-12T02:00:00.000Z',
  recentCampaigns: [{ id: 20, name: 'Flu jab reminder, Oct 2026', sentAt: T, recipientCount: 4785 }],
  applying: null,
};
const member = (i: number) => ({ recipient: `m${String(i).padStart(4, '0')}@example.com`, params: { recipient: `m${i}@example.com`, name: `Person ${i}`, clinic: 'Bukit Batok Polyclinic', date: '24 Oct 2026' }, addedAt: T, unsubscribed: false, blacklisted: false });
const DIFF: ListDiff = { inFile: 128, invalid: 3, duplicate: 1, new: 120, changed: 4, unchanged: 0, notInFile: 4688, blacklisted: 0, unsubscribed: 2, resultAdd: 4932, resultReplace: 128, resultRemove: 4808, newColumns: [], droppedColumns: [] };

const settle = (page: Page) =>
  page.evaluate(() => Promise.all([document.fonts.ready, ...document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))]));

/** axe, and on request the shots (as s132-shots.spec.ts). */
async function check(page: Page, name: string) {
  await settle(page);
  if (process.env.SCREENSHOTS) {
    const dir = 'ux-review';
    mkdirSync(dir, { recursive: true });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.screenshot({ path: `${dir}/fe116-${name}-1280.png` });
    await page.emulateMedia({ forcedColors: 'active' });
    await settle(page);
    await page.screenshot({ path: `${dir}/fe116-${name}-1280-forced-colors.png` });
    await page.emulateMedia({ forcedColors: 'none' });
    await page.setViewportSize({ width: 320, height: 720 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${name} reflows at 320 px` }).toBe(320);
    await page.screenshot({ path: `${dir}/fe116-${name}-320.png`, fullPage: true });
    await page.setViewportSize({ width: 1280, height: 720 });
  }
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target).join(' | ')}`), name).toEqual([]);
}

async function signedIn(page: Page) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.route('/api/**', (r) => r.fulfill({ status: 404, json: { code: 'not_found', message: 'Not found' } }));
  await page.route('/api/auth/session', (r) => r.fulfill({ json: { user: { id: 1, email: 'tan_ah_kow@agency.gov.sg' } } }));
  await page.route('/api/auth/config', (r) => r.fulfill({ json: { contactUrl: '', termsUrl: '', privacyUrl: '', feedbackUrl: '', recipientAllowlist: false } }));
}

/** The list page's routes; returns what was posted, and lets the test set the import's answers. */
async function listPage(page: Page, detail: ListDetail = DETAIL) {
  const state = { detail, imports: [] as ListImport[], applied: [] as unknown[], deleteAnswer: 204 as number, deleteBody: {} as object };
  await signedIn(page);
  await page.route('/api/lists/1', async (r: Route) => {
    if (r.request().method() === 'DELETE') return r.fulfill(state.deleteAnswer === 204 ? { status: 204 } : { status: state.deleteAnswer, json: state.deleteBody });
    return r.fulfill({ json: state.detail });
  });
  await page.route('/api/lists/1/members**', (r) => {
    const url = new URL(r.request().url());
    if (url.searchParams.get('q')) return r.fulfill({ json: { members: url.searchParams.get('q') === 'm0007@example.com' ? [member(7)] : [], next: null, prev: null } });
    const second = url.searchParams.has('after');
    return r.fulfill({ json: { members: Array.from({ length: 50 }, (_, i) => member(second ? 50 + i : i)), next: second ? 'c2' : 'c1', prev: second ? 'c0' : null } });
  });
  await page.route('/api/lists/1/unsubscribed**', (r) =>
    r.fulfill({
      json: {
        items: [
          { id: 9, recipient: 'ong.bk@example.com', at: T, campaign: { id: 20, name: 'Flu jab reminder, Oct 2026' }, reason: 'none', reasonDetail: null },
          { id: 8, recipient: 'h.ismail@example.com', at: T, campaign: null, reason: null, reasonDetail: null },
        ],
        next: null,
      },
    }),
  );
  await page.route('/api/lists/1/upload', (r) => r.fulfill({ json: { url: '/s3-upload/lists/1/x.csv', key: 'lists/1/0b5c3b0e-3a5e-4b8e-9b0e-0b5c3b0e3a5e.csv', expiresAt: T } }));
  await page.route('/s3-upload/**', (r) => r.fulfill({ status: 200, body: '' }));
  await page.route('/api/lists/1/imports', (r) => r.fulfill({ status: 201, json: { id: 50, filename: JSON.parse(r.request().postData()!).filename, status: 'processing' } }));
  await page.route('/api/lists/1/imports/50', (r) => r.fulfill({ json: state.imports.length > 1 ? state.imports.shift() : state.imports[0] }));
  await page.route('/api/lists/1/imports/50/apply', (r) => {
    state.applied.push(JSON.parse(r.request().postData()!));
    return r.fulfill({ status: 202, json: { status: 'applying' } });
  });
  return state;
}

const ready = (over: Partial<ListImport> = {}): ListImport => ({ id: 50, filename: 'pasted-addresses.csv', status: 'ready', rowCount: 128, error: null, columns: ['recipient'], version: 2, diff: DIFF, mode: null, ...over });

test.describe('lists index (lists.html)', () => {
  test('the table, search and no match, and first use', async ({ page }) => {
    await signedIn(page);
    await page.route('/api/lists', (r) => r.fulfill({ json: LISTS }));
    await page.goto('/lists');
    await expect(page.getByRole('link', { name: 'Mailing lists' })).toHaveAttribute('aria-current', 'page');
    const table = page.getByRole('table', { name: '4 lists' });
    await expect(table.getByRole('row', { name: /Flu jab reminders/ })).toContainText('Scheduled: Flu jab reminder, Nov 2026');
    await expect(table.getByRole('row', { name: /Library members/ })).toContainText('Sending: Library card renewal');
    await expect(table.getByRole('row', { name: /Polyclinic/ })).toContainText('1 draft');
    await expect(table.getByRole('row', { name: /Primary 1/ })).toContainText('Not in use');
    await check(page, 'index');
    // Under 64rem the rows stack (S-170): no column heads, nothing off the side.
    await page.setViewportSize({ width: 768, height: 900 });
    await expect(table.getByRole('row')).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(768);
    await check(page, 'index-768');
    await page.setViewportSize({ width: 1280, height: 720 });

    await page.getByRole('searchbox', { name: 'Search by list name' }).fill('school');
    await expect(page.getByText('No lists match “school”.')).toBeVisible();
    await check(page, 'index-nomatch');
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(page.getByRole('searchbox', { name: 'Search by list name' })).toBeFocused();

    await page.unroute('/api/lists');
    await page.route('/api/lists', (r) => r.fulfill({ json: [] }));
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Save people you email often as a list' })).toBeVisible();
    await check(page, 'index-empty');
  });

  test('a failed load says so and tries again', async ({ page }) => {
    await signedIn(page);
    let fail = true;
    await page.route('/api/lists', (r) => (fail ? r.fulfill({ status: 500, json: {} }) : r.fulfill({ json: LISTS })));
    await page.goto('/lists');
    await expect(page.getByRole('alert')).toContainText("We couldn't load your lists.");
    await check(page, 'index-error');
    fail = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('table', { name: '4 lists' })).toBeVisible();
  });

  test('create: a name is needed, then the new list with its heading focused', async ({ page }) => {
    await signedIn(page);
    await page.route('/api/lists', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 201, json: { id: 1 } }) : r.fulfill({ json: LISTS })));
    await page.route('/api/lists/1', (r) => r.fulfill({ json: { ...DETAIL, memberCount: 0, unsubscribedCount: 0, columns: [], usedBy: [], recentCampaigns: [] } }));
    await page.goto('/lists');
    await page.getByRole('button', { name: 'Create a list' }).click();
    const dialog = page.getByRole('dialog', { name: 'Create a list' });
    await expect(dialog.getByRole('textbox', { name: 'List name' })).toBeFocused();
    await expect(dialog).toContainText('Only you see this.');
    await check(page, 'create');
    await dialog.getByRole('button', { name: 'Create list' }).click();
    await expect(dialog.getByRole('alert')).toHaveText('Enter a list name.');
    await check(page, 'create-error');
    await dialog.getByRole('textbox', { name: 'List name' }).fill('Flu jab reminders');
    await dialog.getByRole('button', { name: 'Create list' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Flu jab reminders' })).toBeFocused();
    await expect(page.getByText('Nobody yet')).toBeVisible();
    await check(page, 'detail-empty');
  });
});

test.describe('a list (lists.html #detail)', () => {
  test('recipients with pages and Find, the unsubscribed tab, and the side', async ({ page }) => {
    await listPage(page);
    await page.goto('/lists/1');
    await expect(page.getByRole('heading', { level: 1, name: 'Flu jab reminders' })).toBeVisible();
    await expect(page.getByText('27 unsubscribed')).toBeVisible();
    const people = page.getByRole('tabpanel', { name: 'Recipients (4,812)' });
    await expect(people.getByRole('table', { name: 'Recipients, newest first' }).getByRole('row')).toHaveCount(51);
    await expect(page.getByRole('navigation', { name: 'Pages of recipients' })).toContainText('1 to 50 of 4,812');
    const aside = page.getByRole('complementary', { name: 'About this list' });
    await expect(aside).toContainText('Flu jab reminder, Dec 2026');
    await expect(aside).toContainText('Sent Fri 30 Oct 2026 to 4,785');
    await check(page, 'detail');

    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.getByRole('navigation', { name: 'Pages of recipients' })).toContainText('51 to 100 of 4,812');
    await page.getByRole('button', { name: 'Previous page' }).click();
    await expect(page.getByRole('navigation', { name: 'Pages of recipients' })).toContainText('1 to 50 of 4,812');

    await page.getByRole('searchbox', { name: 'Find a recipient' }).fill('m0007@example.com');
    await page.getByRole('button', { name: 'Find', exact: true }).click();
    await expect(page.getByText('m0007@example.com is on this list.')).toBeVisible();

    await page.getByRole('tab', { name: 'Recipients (4,812)' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Unsubscribed (27)' })).toBeFocused();
    const unsub = page.getByRole('tabpanel', { name: 'Unsubscribed (27)' });
    await expect(unsub).toContainText('Campaigns to this list skip them, even if a later upload includes them.');
    await expect(unsub.getByRole('row', { name: /ong\.bk/ })).toContainText('I don’t want these emails any more');
    await expect(unsub.getByRole('row', { name: /h\.ismail/ })).toContainText('No reason given');
    await check(page, 'detail-unsub');
  });

  test('in the table ordinary words stay whole, and a long unbroken address still fits', async ({ page }) => {
    await listPage(page);
    const address = 'clinic.appointments.support.team.for.jurong.east@agency.example.gov.sg';
    await page.route('/api/lists/1/members**', (r) => r.fulfill({ json: { members: [{ recipient: address, params: { name: 'Tan Ah Kow', clinic: 'Bedok Polyclinic', date: address }, addedAt: T }], next: null, prev: null } }));
    for (const width of [1280, 1024, 768, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/lists/1');
      const cell = page.getByRole('cell', { name: 'Bedok Polyclinic' });
      await expect(cell).toBeVisible();
      const lines = await cell.evaluate((td) => {
        const text = [...td.childNodes].findLast((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.includes('Polyclinic'))!;
        const range = document.createRange();
        const from = text.textContent!.indexOf('Polyclinic');
        range.setStart(text, from);
        range.setEnd(text, from + 'Polyclinic'.length);
        return range.getClientRects().length;
      });
      expect(lines, `Polyclinic on one line at ${width}`).toBe(1);
      expect(await page.locator('.list-table').evaluate((t) => t.scrollWidth - t.clientWidth), `the table fits at ${width}`).toBe(0);
    }
  });

  test('a failed load says so, with the way back', async ({ page }) => {
    await listPage(page);
    await page.route('/api/lists/1', (r) => r.fulfill({ status: 500, json: {} }));
    await page.goto('/lists/1');
    await expect(page.getByRole('alert')).toContainText("We couldn't load this list.");
    await expect(page.getByRole('link', { name: 'Back to mailing lists' })).toHaveAttribute('href', '/lists');
    await check(page, 'detail-error');
  });

  test('add by paste: checked, counted, saved, then the saved line (SA-65)', async ({ page }) => {
    const state = await listPage(page);
    state.imports = [{ ...ready(), status: 'processing', rowCount: 100, diff: null, version: null }, ready()];
    await page.goto('/lists/1');
    await page.getByRole('button', { name: 'Add recipients' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Add recipients' });
    await check(page, 'add');
    await dialog.getByText('Paste email addresses').click();
    await expect(dialog).toContainText('One per line. Pasted recipients have no fields.');
    await dialog.getByRole('textbox', { name: 'Email addresses' }).fill('tan.ah.kow@example.com\nlim.mei@example.com\n\nsiti.n@example.com\n');
    await check(page, 'add-paste');
    await dialog.getByRole('button', { name: 'Check 3 addresses' }).click();
    await expect(dialog).toContainText('From 3 pasted addresses');
    const counts = dialog.getByRole('table', { name: 'What your 3 pasted addresses do' });
    await expect(counts.getByRole('row', { name: /New recipients/ })).toContainText('120');
    await expect(counts.getByRole('row', { name: /Unsubscribed from this list/ })).toContainText("Stay unsubscribed. An upload can't subscribe someone again.");
    await expect(counts.getByRole('row', { name: /Invalid addresses/ }).getByRole('link', { name: 'Download 3 invalid rows (CSV)' })).toHaveAttribute('href', '/api/lists/1/imports/50/invalid');
    await expect(dialog).toContainText('Nothing changes until you save.');
    await expect(dialog).toContainText('After this, the list has 4,932 recipients. Columns stay the same:');
    await check(page, 'diff-add');

    state.detail = { ...DETAIL, applying: { importId: 50, mode: 'add' } };
    await dialog.getByRole('button', { name: 'Add 120 recipients' }).click();
    expect(state.applied).toEqual([{ mode: 'add', version: 2 }]);
    await expect(page.getByRole('status').filter({ hasText: 'Saving your changes to this list…' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Replace all recipients' })).toHaveCount(0);
    await check(page, 'applying');
    state.imports = [ready({ status: 'applied', mode: 'add' })];
    state.detail = { ...DETAIL, memberCount: 4932, applying: null };
    await expect(page.getByText('Added 120 recipients. The list now has 4,932.')).toBeVisible({ timeout: 10_000 });
    await check(page, 'saved');
  });

  test('the demo adds sample recipients through the same check; elsewhere the choice is not there', async ({ page }) => {
    const state = await listPage(page);
    await page.goto('/lists/1');
    await page.getByRole('button', { name: 'Add recipients' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Add recipients' });
    await expect(dialog.getByRole('radio', { name: 'Paste email addresses' })).toBeVisible();
    await expect(dialog.getByRole('radio', { name: 'Use sample recipients' })).toHaveCount(0);

    await page.route('/api/auth/config', (r) => r.fulfill({ json: { contactUrl: '', termsUrl: '', privacyUrl: '', feedbackUrl: '', recipientAllowlist: true, demo: true } }));
    let uploaded = '';
    await page.route('/s3-upload/**', (r) => ((uploaded = r.request().postData() ?? ''), r.fulfill({ status: 200, body: '' })));
    await page.reload();
    await page.getByRole('button', { name: 'Replace all recipients' }).click();
    await expect(page.getByRole('radio', { name: 'Paste email addresses' })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Use sample recipients' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Cancel' }).click();

    await page.getByRole('button', { name: 'Add recipients' }).first().click();
    await dialog.getByRole('radio', { name: 'Use sample recipients' }).check();
    await expect(dialog).toContainText('1 will bounce. 1 will report spam.');
    await expect(dialog.getByRole('table', { name: 'The first 3 sample recipients' })).toContainText('@simulator.amazonses.com');
    await check(page, 'add-sample');
    await dialog.getByRole('radio', { name: '100', exact: true }).check();
    await expect(dialog).toContainText('2 will bounce. 1 will report spam.');
    await dialog.getByRole('checkbox', { name: 'Include some bounces and spam complaints' }).uncheck();
    await expect(dialog).toContainText('Every email will be delivered.');

    state.imports = [ready({ filename: 'sample-recipients.csv', rowCount: 100, diff: { ...DIFF, new: 100, changed: 0, invalid: 0, duplicate: 0, unsubscribed: 0 } })];
    await dialog.getByRole('button', { name: 'Check 100 recipients' }).click();
    await expect(dialog).toContainText('From sample-recipients.csv, 100 rows');
    await expect(dialog.getByRole('button', { name: 'Add 100 recipients' })).toBeVisible();
    const rows = uploaded.trimEnd().split('\r\n');
    expect(rows).toHaveLength(101);
    expect(rows[0]).toBe('recipient,name');
    expect(rows.slice(1).every((l) => /@example\.gov\.sg,\w+ \w+$/.test(l))).toBe(true);
  });

  test('replace with a file: the removal is named before saving; a list that changed asks to check again', async ({ page }) => {
    const state = await listPage(page);
    state.imports = [ready({ filename: 'flu-nov.csv', rowCount: 5000, diff: { ...DIFF, new: 350, changed: 4600, notInFile: 192, newColumns: ['ward'], droppedColumns: ['date'], resultReplace: 4950 } })];
    await page.goto('/lists/1');
    await page.getByRole('button', { name: 'Replace all recipients' }).click();
    const dialog = page.getByRole('dialog', { name: 'Replace all recipients' });
    await dialog.locator('input[type=file]').setInputFiles({ name: 'flu-nov.csv', mimeType: 'text/csv', buffer: Buffer.from('recipient,name,clinic,ward\na@example.com,A,X,1\n') });
    await expect(dialog).toContainText('Your file replaces everyone on the list. Nothing changes until you save.');
    await expect(dialog).toContainText('192 people will be removed from the list.');
    // The file's rows add up on their own; the removed are a group of their own (UX-66).
    await expect(dialog.getByRole('table', { name: "What your file's 5,000 rows do" }).getByRole('row', { name: /Removed/ })).toHaveCount(0);
    await expect(dialog.getByRole('table', { name: "People on the list now who aren't in your file" })).toContainText('192');
    await expect(dialog).toContainText('Campaigns to this list that use {{date}} will be flagged.');
    await check(page, 'diff-replace');
    await page.unroute('/api/lists/1/imports/50/apply');
    await page.route('/api/lists/1/imports/50/apply', (r) => r.fulfill({ status: 409, json: { code: 'list_changed', message: '' } }));
    await dialog.getByRole('button', { name: 'Remove 192 and add 350' }).click();
    await expect(dialog.getByRole('alert')).toContainText('This list changed after your file was checked. Nothing was saved.');
    await expect(dialog.getByRole('button', { name: 'Check the file again' })).toBeVisible();
    await check(page, 'list-changed');
  });

  test('a file without a recipient column is caught before uploading', async ({ page }) => {
    await listPage(page);
    await page.goto('/lists/1');
    await page.getByRole('button', { name: 'Add recipients' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Add recipients' });
    await dialog.locator('input[type=file]').setInputFiles({ name: 'flu.csv', mimeType: 'text/csv', buffer: Buffer.from('Email,Name\na@example.com,A\n') });
    await expect(dialog.getByRole('alert')).toContainText("We couldn't find a recipient column");
    await check(page, 'add-error');
  });

  test('remove by paste', async ({ page }) => {
    const state = await listPage(page);
    state.imports = [ready({ diff: { ...DIFF, new: 2, changed: 3, unchanged: 0, unsubscribed: 1, resultRemove: 4809 } })];
    await page.goto('/lists/1');
    await page.getByRole('button', { name: 'Remove recipients' }).click();
    const dialog = page.getByRole('dialog', { name: 'Remove recipients' });
    await expect(dialog.getByRole('textbox', { name: 'Email addresses to remove' })).toBeFocused();
    await dialog.getByRole('textbox', { name: 'Email addresses to remove' }).fill('a@example.com\nb@example.com\nc@example.com\nd@example.com\ne@example.com');
    await check(page, 'remove');
    await dialog.getByRole('button', { name: 'Check 5 addresses' }).click();
    await expect(dialog).toContainText('After this, the list has 4,809 recipients.');
    await expect(dialog.getByRole('row', { name: /On the list/ })).toContainText('Removed. 1 of them had unsubscribed and stays unsubscribed.');
    await expect(dialog.getByRole('row', { name: /Unsubscribed/ })).toHaveCount(0);
    await check(page, 'diff-remove');
    await dialog.getByRole('button', { name: 'Remove 3 recipients' }).click();
    expect(state.applied).toEqual([{ mode: 'remove', version: 2 }]);
  });

  test('delete: the draft is named; blocked by a scheduled campaign; busy behind an apply; done', async ({ page }) => {
    const state = await listPage(page);
    await page.route('/api/lists', (r) => r.fulfill({ json: LISTS.slice(1) }));
    await page.goto('/lists/1');
    await page.getByRole('button', { name: 'Delete list' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Delete Flu jab reminders?' });
    await expect(dialog).toContainText("This deletes the list and its 4,812 recipients. You can't undo this.");
    await expect(dialog).toContainText('1 draft uses this list: Flu jab reminder, Dec 2026. It will have no recipients until you choose some.');
    await check(page, 'delete');

    state.deleteAnswer = 409;
    state.deleteBody = { code: 'list_busy', message: '' };
    await dialog.getByRole('button', { name: 'Delete list' }).click();
    await expect(dialog.getByRole('alert')).toContainText("This list is being updated, so it wasn't deleted.");
    await check(page, 'delete-list-busy');

    state.deleteBody = { code: 'list_in_use', message: '', campaigns: [{ id: 21, name: 'Flu jab reminder, Nov 2026', status: 'scheduled', scheduledAt: '2026-11-20T01:00:00.000Z' }] };
    await dialog.getByRole('button', { name: 'Try again' }).click();
    const blocked = page.getByRole('alertdialog', { name: "You can't delete this list yet" });
    await expect(blocked).toContainText('Flu jab reminder, Nov 2026 is scheduled to send to this list on Fri 20 Nov 2026, 9:00 am SGT.');
    await expect(blocked.getByRole('link', { name: 'Go to Flu jab reminder, Nov 2026' })).toHaveAttribute('href', '/campaigns/21');
    await check(page, 'delete-blocked');
    await blocked.getByRole('button', { name: 'Close' }).click();

    state.deleteAnswer = 204;
    await page.getByRole('button', { name: 'Delete list' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete list' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Deleted Flu jab reminders.' })).toBeVisible();
    await expect(page).toHaveURL(/\/lists$/);
  });
});

test.describe('the recipients step (recipients.html, campaign-v4.html #list-ready)', () => {
  async function draft(page: Page, recipients: () => RecipientsState, review: () => RecipientsReview | null) {
    await signedIn(page);
    const puts: unknown[] = [];
    await page.route('/api/campaigns/7', (r) =>
      r.fulfill({
        json: {
          id: 7, name: 'Flu jab reminder, Dec 2026', kind: 'standard', status: 'draft', version: 2, updatedAt: T, scheduledAt: null,
          message: { fromName: 'Ministry of Health', subject: 'Your flu jab, {{name}}', previewText: null, bodyHtml: '<p>Dear {{name}}, see you at {{clinic}} on {{date}}.</p>', replyTo: null },
          sender: { address: 'info@mail.postman.gov.sg', via: 'via Postman' }, officerEmail: 'tan_ah_kow@agency.gov.sg',
          lastTest: { status: 'none', sentAt: null, to: [], rowNo: null },
        },
      }),
    );
    await page.route('/api/campaigns/7/recipients', (r) => r.fulfill({ json: recipients() }));
    await page.route('/api/campaigns/7/recipients/review', (r) => (review() ? r.fulfill({ json: review() }) : r.fulfill({ status: 404, json: { code: 'no_recipients', message: '' } })));
    await page.route('/api/campaigns/7/recipients/target', (r) => {
      puts.push(JSON.parse(r.request().postData()!));
      return r.fulfill({ json: JSON.parse(r.request().postData()!) });
    });
    await page.route('/api/lists', (r) => r.fulfill({ json: LISTS }));
    return puts;
  }
  const none: RecipientsState = { target: { type: 'import' }, ready: null, pending: null, fields: ['name', 'clinic', 'date'] };
  const onList: RecipientsState = { ...none, target: { type: 'list', listId: 1, name: 'Flu jab reminders', memberCount: 4812, deleted: false, columns: LISTS[0]!.columns } };
  const listReview: RecipientsReview = {
    importId: 0, listId: 1, filename: 'Flu jab reminders', rowCount: 4812, keepDuplicates: false,
    counts: { willReceive: 4782, invalid: 0, duplicate: 0, unsubscribed: 27, blacklisted: 3 },
    fields: [{ field: 'name', found: true, empty: 0 }, { field: 'clinic', found: true, empty: 0 }, { field: 'date', found: true, empty: 41 }],
    otherColumns: [], invalidRows: [], firstRows: [],
  };

  test('choose a list: lists missing a field are flagged; the To row and the review then name the list (SA-65)', async ({ page }) => {
    let state = none;
    const puts = await draft(page, () => state, () => (state === onList ? listReview : null));
    await page.goto('/campaigns/7');
    await page.getByRole('link', { name: 'Choose recipients' }).click();
    const dialog = page.getByRole('dialog', { name: 'Choose recipients' });
    await expect(dialog.getByRole('radio', { name: 'A mailing list' })).toBeChecked();
    await expect(dialog.getByRole('row', { name: /Primary 1 parents/ })).toContainText('No name, clinic or date column');
    await expect(dialog.getByRole('row', { name: /Polyclinic patients/ })).not.toContainText('column');
    await check(page, 'choose-list');
    // At 320 the sheet stays within the window: its title and first option can be reached; its body scrolls (UX-65 P1).
    await page.setViewportSize({ width: 320, height: 640 });
    await expect(dialog.getByRole('heading', { name: 'Choose recipients' })).toBeInViewport();
    await expect(dialog.getByRole('radio', { name: 'A mailing list' })).toBeInViewport();
    await expect(dialog.getByRole('button', { name: 'Use Flu jab reminders' })).toBeInViewport();
    await page.setViewportSize({ width: 1280, height: 720 });
    expect((await dialog.boundingBox())!.width).toBeGreaterThan(780); // the standard 50rem sheet (UX-65 P2)
    state = onList;
    await dialog.getByRole('button', { name: 'Use Flu jab reminders' }).click();
    expect(puts).toEqual([{ type: 'list', listId: 1 }]);
    await expect(page.locator('#sec-to')).toContainText('4,782 recipients from the list Flu jab reminders');
    await check(page, 'list-ready');

    await page.locator('#sec-to').getByRole('link', { name: 'Review' }).click();
    const panel = page.getByRole('dialog', { name: 'Recipients' });
    await expect(panel).toContainText('from the mailing list Flu jab reminders');
    await expect(panel).toContainText('Sends to whoever is on the list when sending starts.');
    await expect(panel.getByRole('row', { name: /Unsubscribed from this list/ })).toContainText('27');
    await expect(panel.getByText('Invalid addresses')).toHaveCount(0);
    await expect(panel.getByText('Keep repeated addresses')).toHaveCount(0);
    await check(page, 'review-list');
  });

  test('no lists yet: the CSV is chosen, with a link to create a list', async ({ page }) => {
    await draft(page, () => none, () => null);
    await page.unroute('/api/lists');
    await page.route('/api/lists', (r) => r.fulfill({ json: [] }));
    await page.goto('/campaigns/7');
    await page.getByRole('link', { name: 'Choose recipients' }).click();
    const dialog = page.getByRole('dialog', { name: 'Choose recipients' });
    await expect(dialog.getByRole('radio', { name: 'A CSV file, for this campaign only' })).toBeChecked();
    await expect(dialog.getByRole('link', { name: 'Create a list' })).toHaveAttribute('href', '/lists');
    await expect(dialog).toContainText('Columns needed: recipient name clinic date');
    await expect(dialog).toContainText('CSV, up to 1,000,000 rows and 200 MB');
    await check(page, 'choose-nolists');
  });
});
