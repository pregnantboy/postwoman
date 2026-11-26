import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// FE-140: BCC me on the From row (S-035; editor.html .bcc, D-164 Q-A1 (B)), api mocked; axe, and shot at 1280 and 320
// (SCREENSHOTS=1).

const T0 = Date.parse('2026-10-30T10:56:00+08:00');
const iso = (ms: number) => new Date(ms).toISOString();
async function axe(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).exclude('iframe').analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target.join(' ')).join(', ')}`)).toEqual([]);
}
async function shot(page: Page, name: string) {
  await axe(page);
  await page.setViewportSize({ width: 320, height: 900 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${name} reflows at 320 px` }).toBe(320);
  if (process.env.SCREENSHOTS) {
    mkdirSync('ux-review', { recursive: true });
    await page.screenshot({ path: `ux-review/fe140-${name}-320.png` });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.screenshot({ path: `ux-review/fe140-${name}-1280.png` });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
}

test('BCC me: the From row checkbox saves at once and says so when it can’t (S-035)', async ({ page }) => {
  const puts: unknown[] = [];
  let fail = false;
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.clock.install({ time: T0 });
  await page.route('/api/**', (r) => r.fulfill({ status: 404, json: { code: 'not_found', message: 'Not found' } }));
  await page.route('/api/auth/session', (r) => r.fulfill({ json: { user: { id: 1, email: 'officer@example.gov.sg' } } }));
  await page.route('/api/campaigns/7', (r) =>
    r.fulfill({
      json: {
        id: 7, name: 'Flu jab reminder, Oct 2026', kind: 'standard', status: 'draft', version: 2, updatedAt: iso(T0), scheduledAt: null, bccMe: false, filesOrigin: 'http://files.test',
        message: { fromName: 'Ministry of Health', subject: 'Your free flu jab is ready', previewText: null, bodyHtml: '<p>Dear Tan Ah Kow,</p>', replyTo: null },
        sender: { address: 'info@mail.postman.gov.sg', via: 'via Postman' }, officerEmail: 'officer@example.gov.sg',
        lastTest: { status: 'none', sentAt: null, to: [], rowNo: null },
      },
    }),
  );
  await page.route('/api/campaigns/7/recipients', (r) => r.fulfill({ json: { target: { type: 'import' }, ready: null, pending: null, fields: [] } }));
  await page.route('/api/campaigns/7/bcc', (r) => {
    puts.push(r.request().postDataJSON());
    return fail ? r.abort('connectionreset') : r.fulfill({ json: r.request().postDataJSON() });
  });
  await page.goto('/campaigns/7');
  const box = page.getByRole('checkbox', { name: 'Email me a copy when sending starts' });
  await expect(box).not.toBeChecked();
  await box.check();
  await expect(box).toBeChecked();
  expect(puts).toEqual([{ bccMe: true }]);
  await shot(page, 'bcc');
  // Editing the sender hides the row; it comes back as saved.
  await page.getByRole('button', { name: 'Edit sender' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(box).toBeChecked();
  fail = true;
  await box.uncheck();
  await expect(page.getByRole('alert').filter({ hasText: 'Not saved. Check your connection and try again.' })).toBeVisible();
  await expect(box).toBeChecked(); // put back: it wasn't saved
});
