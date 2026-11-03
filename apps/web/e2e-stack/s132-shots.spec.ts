import { mkdirSync, writeFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';

// The editor on the compose sheet for the visual review (UX-54): the states e2e/s132-shots.spec.ts can't reach
// on the harness. Run on purpose only: SCREENSHOTS=1 ... e2e-stack/s132-shots.spec.ts. Into ux-review/.
test.skip(!process.env.SCREENSHOTS, 'screenshots only on request');
const dir = 'ux-review';

async function shoot(page: Page, name: string) {
  mkdirSync(dir, { recursive: true });
  await page.locator('#sec-message').scrollIntoViewIfNeeded();
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: `${dir}/s132-${name}-1280.png` });
  await page.emulateMedia({ forcedColors: 'active' });
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
  await page.screenshot({ path: `${dir}/s132-${name}-1280-forced-colors.png` });
  await page.emulateMedia({ forcedColors: 'none' });
  await page.setViewportSize({ width: 320, height: 720 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${name} reflows at 320 px` }).toBe(320);
  await page.locator('#sec-message').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${dir}/s132-${name}-320.png` });
  await page.setViewportSize({ width: 1280, height: 720 });
  const { violations } = await new AxeBuilder({ page }).exclude('iframe').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  writeFileSync(`${dir}/s132-${name}-axe.json`, JSON.stringify(violations, null, 2));
  expect(violations.map((v) => v.id), name).toEqual([]);
}

async function draft(page: Page, bodyHtml: string) {
  const call = (method: 'POST' | 'PUT', path: string, data: unknown) => page.request.fetch(path, { method, data, headers: { 'x-postwoman-csrf': '1' } });
  const { id } = (await (await call('POST', '/api/campaigns', { name: 'Flu jab reminder, Oct 2026', kind: 'standard' })).json()) as { id: number };
  await call('PUT', `/api/campaigns/${id}/message`, { version: 1, subject: 'Your free flu jab is ready, {{name}}', bodyHtml });
  return id;
}

test('the editor on the sheet: idle, loading, awake, and an image from outside the allowed hosts', async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>((done) => (release = done));
  await page.addInitScript(() => (window.requestIdleCallback = () => 0));
  await page.route(/\/RichTextEditor[-.][^/]*$/, async (r) => (await held, r.continue()));
  await signIn(page);
  await page.mouse.move(0, 0);
  const body = '<p>Dear {{name}},</p><p>Your free flu jab is ready.</p><p><img src="https://evil.example/poster.png" alt="Poster"></p><p>Ministry of Health</p>';
  await page.goto(`/campaigns/${await draft(page, body)}`);
  const text = page.getByRole('textbox', { name: 'Message' });
  await text.waitFor();
  await shoot(page, 'sheet-image-flagged-idle');
  await text.focus();
  await expect(page.getByText('Loading editor…')).toBeVisible();
  await shoot(page, 'sheet-editor-loading');
  release();
  await expect(page.getByRole('toolbar', { name: 'Message formatting' }).getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'false');
  await shoot(page, 'sheet-image-flagged-awake');
});
