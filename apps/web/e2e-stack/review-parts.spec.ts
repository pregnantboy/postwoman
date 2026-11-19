import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { signIn } from './signin.js';
import { csv, upload } from './campaign.js';

// FE-91: the review parts in Envelope (s132-audit.md §3, D-133 (4); recipients.html #review-invalid,
// #review-missing, #review-find). Under 40rem the rows tables stack, each value with its column name, so
// nothing scrolls sideways (.wide-table, .pfx). Shots go to ux-review/fe91-<part>-{1280,320}.png.
const axe = async (page: Page) =>
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).exclude('iframe[title="Email preview"]').analyze()).violations).toEqual([]);
mkdirSync('ux-review', { recursive: true });
const shot = (part: Locator, name: string) => part.screenshot({ path: `ux-review/fe91-${name}.png` });
/** Nothing in the part is wider than the part itself. */
const fits = (part: Locator) => part.evaluate((el) => [...el.querySelectorAll('*')].every((c) => c.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1));

test('review parts: invalid rows, fields and find, as a table at 1280 and stacked at 320', async ({ page }) => {
  await signIn(page);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  const create = page.getByRole('dialog', { name: 'Create a campaign' });
  await create.getByRole('textbox', { name: 'Campaign name' }).fill('Review parts e2e');
  await create.getByRole('button', { name: 'Create campaign' }).click();
  await expect(page.locator('#sec-to')).toContainText('Nobody yet.');
  const campaignId = Number(/campaigns\/(\d+)/.exec(page.url())![1]);
  await page.evaluate(async (id) => {
    const { version } = await (await fetch(`/api/campaigns/${id}`)).json();
    await fetch(`/api/campaigns/${id}/message`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', 'x-postwoman-csrf': '1' },
      body: JSON.stringify({ version, bodyHtml: '<p>Hi {{name}}, see you at {{clinic}} on {{appointment_date_and_time}}</p>' }),
    });
  }, campaignId);
  await page.reload();
  const file = [
    'recipient,name,appointment_date_and_time',
    'tan.ah.kow.with.a.long.address@bukitbatok-polyclinic.example.com,Tan Ah Kow,24 Oct 2026 10:00 am',
    'lim.mei@example.com,,24 Oct 2026 10:30 am',
    'not-an-email,Bad,25 Oct 2026 9:00 am',
  ].join('\n');
  await upload(page, csv('flu-oct.csv', file));
  await page.locator('#sec-to').getByRole('link', { name: 'Review' }).click();
  const p = page.getByRole('dialog', { name: 'Recipients' });
  await p.getByRole('button', { name: 'View the invalid addresses' }).click();

  const invalid = p.getByRole('region', { name: '1 invalid address' });
  const fields = p.getByRole('region', { name: 'Fields in your message' });
  const find = p.getByRole('region', { name: 'Check a few recipients' });
  const keepBox = p.getByRole('checkbox', { name: 'Keep repeated addresses' });
  const keep = keepBox.locator('xpath=..');
  await p.getByRole('searchbox', { name: 'Find a recipient' }).fill('tan.ah.kow.with.a.long.address@bukitbatok-polyclinic.example.com');
  await p.getByRole('button', { name: 'Find', exact: true }).click();
  await expect(find.getByRole('status')).toContainText('1 row matches');

  // 1280: a table with its header row; the "Row" prefixes are hidden.
  await expect(invalid.getByRole('columnheader')).toHaveText(['Row', 'recipient', "Why we can't send"]);
  await expect(find.getByRole('columnheader')).toHaveText(['Row', 'recipient', 'Status', 'name', 'appointment_date_and_time']);
  await expect(find.getByRole('row').nth(1)).toHaveAccessibleName(/^2 tan\.ah\.kow/);
  // The missing field has its danger mark and the panel's own "edit the message" (no dead ../message link, D-133 (6)).
  await expect(fields).toContainText('clinic not in your file. Add the column and upload again, or edit the message.');
  await expect(fields.getByRole('link', { name: 'edit the message' })).toHaveCount(0);
  await expect(fields.getByRole('button', { name: 'edit the message' })).toBeVisible();
  // The D-008 choice (recipients.html .keep): a 20px box in a row at least 44px high, the label clickable.
  const [box, label] = await Promise.all([keepBox.boundingBox(), keep.locator('label').boundingBox()]);
  expect([box!.width, box!.height]).toEqual([20, 20]);
  expect(label!.height).toBeGreaterThanOrEqual(44);
  await axe(page);
  for (const [part, name] of [[invalid, 'invalid'], [fields, 'fields'], [find, 'find'], [keep, 'keep']] as const) await shot(part, `${name}-1280`);

  // 320: the rows stack with "Row", "Status" and column names before each value, and nothing overflows.
  await page.setViewportSize({ width: 320, height: 900 });
  await expect(find.getByRole('columnheader').first()).toBeHidden();
  // The header row is hidden, so each row says what its values are.
  const tan = find.getByRole('row', { name: /tan\.ah\.kow/ });
  await expect(tan).toContainText('Row 2');
  await expect(tan).toContainText('Status Will receive');
  await expect(tan).toContainText('appointment_date_and_time 24 Oct 2026 10:00 am');
  await expect(invalid.getByRole('row', { name: /not-an-email/ })).toContainText('Row 4');
  for (const part of [invalid, fields, find]) expect(await fits(part)).toBe(true);
  // "Row 2" sits beside the address, not over it.
  const [rowNo, address] = await Promise.all([tan.getByRole('cell').nth(0).boundingBox(), tan.getByRole('cell').nth(1).boundingBox()]);
  expect(rowNo!.x + rowNo!.width).toBeLessThanOrEqual(address!.x);
  // The stacked rows keep their table roles for screen readers (D-117 (2)).
  await expect(find.getByRole('table')).toBeVisible();
  await expect(find.getByRole('cell', { name: /Will receive/ })).toBeVisible();
  await axe(page);
  for (const [part, name] of [[invalid, 'invalid'], [fields, 'fields'], [find, 'find'], [keep, 'keep']] as const) await shot(part, `${name}-320`);
  // Forced colours: the table card, the marks and the checkbox keep their edges (UX-54).
  await page.emulateMedia({ forcedColors: 'active' });
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const [part, name] of [[invalid, 'invalid'], [fields, 'fields'], [find, 'find'], [keep, 'keep']] as const) await shot(part, `${name}-1280-forced-colors`);
});
