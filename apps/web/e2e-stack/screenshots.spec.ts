import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { codeFor } from './signin.js';

// Screenshots of every restyled page for the visual review (UX-22). Run on purpose only:
// SCREENSHOTS=1 pnpm --filter @postwoman/web e2e:stack e2e-stack/screenshots.spec.ts
// Each state: 1280 px, 320 px, 1280 px in forced colours, and its axe result (JSON). Plus one
// viewport shot per kind of focused control.
test.skip(!process.env.SCREENSHOTS, 'screenshots only on request');
// Outside Playwright's outputDir, which every run empties; gitignored.
const dir = 'ux-review';
const axeSummary: Record<string, string[]> = {};

const capture = async (page: Page, name: string) => {
  await page.screenshot({ path: `${dir}/${name}-1280.png`, fullPage: true });
  await page.emulateMedia({ forcedColors: 'active' });
  await page.screenshot({ path: `${dir}/${name}-1280-forced-colors.png`, fullPage: true });
  await page.emulateMedia({ forcedColors: 'none' });
  await page.setViewportSize({ width: 320, height: 900 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name} reflows at 320 px`).toBe(320);
  await page.screenshot({ path: `${dir}/${name}-320.png`, fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  writeFileSync(`${dir}/${name}-axe.json`, JSON.stringify(violations, null, 2));
  axeSummary[name] = violations.map((v) => v.id);
};

// The footer alone, 1280 and 320 px: plain, forced colours, and forced colours on a dark theme (D-077 review).
const footerShots = async (page: Page, name: string) => {
  const footer = page.getByRole('contentinfo');
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); // no leftover focus ring
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await footer.screenshot({ path: `${dir}/footer-${name}-${width}.png` });
    await page.emulateMedia({ forcedColors: 'active' });
    await footer.screenshot({ path: `${dir}/footer-${name}-${width}-forced-colors.png` });
    // A dark contrast theme: the logo must repaint as link text, not stay indigo (D-077 review).
    await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
    await footer.screenshot({ path: `${dir}/footer-${name}-${width}-forced-colors-dark.png` });
    await page.emulateMedia({ forcedColors: 'none', colorScheme: 'light' });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
};

// A keypress after focusing gives keyboard modality, so the control shows its :focus-visible ring.
const focusShot = async (page: Page, control: Locator, name: string) => {
  await control.focus();
  await page.keyboard.press('Shift');
  expect(await control.evaluate((el) => el.matches(':focus-visible')), name).toBe(true);
  // The ring is navy at full strength, not mid-transition (UX-22: primary buttons showed none).
  expect(await control.evaluate((el) => getComputedStyle(el).outlineColor), name).toBe('rgb(31, 47, 92)');
  expect(await control.evaluate((el) => getComputedStyle(el).opacity), `${name} ring not faded`).toBe('1');
  await page.screenshot({ path: `${dir}/focus-${name}.png` });
};

test('sign-in, list, create, message, review, conflict, timeout', async ({ page, context }) => {
  test.setTimeout(240_000);
  mkdirSync(dir, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/login?reason=idle');
  await expect(page.locator('[data-slot="alert"]')).toBeFocused();
  await page.screenshot({ path: `${dir}/focus-notice.png` });
  await capture(page, '01-sign-in-after-idle');
  await page.goto('/login');
  await focusShot(page, page.getByRole('textbox', { name: 'Email address' }), 'input');
  await focusShot(page, page.getByRole('button', { name: 'Get code' }), 'button');
  await focusShot(page, page.getByRole('button', { name: 'How to identify' }), 'masthead-toggle');
  await focusShot(page, page.getByRole('link', { name: 'Contact us' }), 'link');
  await focusShot(page, page.getByRole('link', { name: 'Built by Open Government Products' }), 'footer-logo-link');
  await footerShots(page, 'signed-out');
  await page.getByRole('button', { name: 'How to identify' }).click();
  await capture(page, '00-masthead-open');
  await page.getByRole('button', { name: 'How to identify' }).click();
  const email = `shots-${Date.now()}@open.gov.sg`;
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email address' }).fill('someone@evilgov.sg');
  await page.getByRole('button', { name: 'Get code' }).click();
  await capture(page, '02-sign-in-error');
  await page.getByRole('textbox', { name: 'Email address' }).fill(email);
  await page.getByRole('button', { name: 'Get code' }).click();
  await page.getByRole('heading', { name: 'Check your email' }).waitFor();
  await capture(page, '03-code-step');
  await focusShot(page, page.getByRole('button', { name: 'Use a different email' }), 'link-button');
  await page.getByRole('textbox', { name: 'Code' }).fill(await codeFor(email));
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { level: 2, name: 'Your campaigns will appear here' }).waitFor();
  await capture(page, '04-campaigns-first-use');
  await footerShots(page, 'signed-in');
  await focusShot(page, page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Campaigns' }), 'top-nav-link');
  await focusShot(page, page.getByRole('button', { name: 'Sign out', exact: true }), 'ghost-button');

  await focusShot(page, page.getByRole('button', { name: 'Create campaign' }), 'primary-button-create');
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await capture(page, '05-create-dialog-error');
  await focusShot(page, page.getByRole('radio', { name: 'Password-protected email' }), 'radio-card');
  await focusShot(page, page.getByRole('dialog').getByRole('button', { name: 'Cancel' }), 'dialog-outline-button');
  await page.getByRole('textbox', { name: 'Campaign name' }).fill('Flu jab reminder, Oct 2026');
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('heading', { level: 1, name: 'Message' }).waitFor();
  await page.getByRole('textbox', { name: 'Sender name' }).fill('Ministry of Health');
  await page.getByRole('textbox', { name: 'Subject' }).fill('Your free flu jab is ready');
  await page.getByRole('textbox', { name: 'Message' }).click();
  await page.keyboard.type('Dear residents, your flu vaccination is ready.');
  await expect(page.getByText(/^Saved at /)).toBeVisible();
  await capture(page, '06-message-step');
  await focusShot(page, page.getByRole('navigation', { name: 'Campaign steps' }).getByRole('link', { name: /Recipients/ }), 'stepper-link');
  await focusShot(page, page.getByRole('link', { name: /^Next/ }), 'link-as-button');

  await page.getByRole('navigation', { name: 'Campaign steps' }).getByRole('link', { name: 'Review and send' }).click();
  await page.getByRole('heading', { level: 2, name: /things? to fix/ }).waitFor();
  await capture(page, '07-review-blockers');
  await focusShot(page, page.getByRole('button', { name: 'Send now' }), 'unavailable-button');
  await focusShot(page, page.getByRole('button', { name: 'Schedule' }), 'unavailable-outline-button');

  for (let i = 2; i <= 12; i++) {
    await page.goto('/campaigns');
    await page.getByRole('button', { name: 'Create campaign' }).click();
    await page.getByRole('textbox', { name: 'Campaign name' }).fill(`Campaign ${i}`);
    if (i % 3 === 0) await page.getByRole('radio', { name: 'Password-protected email' }).check();
    await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
    await page.getByRole('heading', { level: 1, name: 'Message' }).waitFor();
  }
  await page.goto('/campaigns');
  await page.getByText(/^Showing 1 to 10 of/).waitFor();
  await capture(page, '08-campaigns-list');
  await focusShot(page, page.locator('#campaign-search'), 'search-input');
  await focusShot(page, page.locator('#campaign-status'), 'select');
  await focusShot(page, page.getByRole('link', { name: 'Campaign 12' }), 'table-link');
  await focusShot(page, page.getByRole('button', { name: 'Next page' }), 'pager-button');

  await page.goto('/campaigns?q=Flu');
  await page.getByRole('link', { name: 'Flu jab reminder, Oct 2026' }).click();
  await page.getByRole('heading', { level: 1, name: 'Message' }).waitFor();
  const other = await context.newPage();
  await other.goto(page.url());
  await other.getByRole('textbox', { name: 'Subject' }).fill('From the other tab');
  await expect(other.getByText(/^Saved at /)).toBeVisible();
  await page.getByRole('textbox', { name: 'Subject' }).fill('From this tab');
  await page.getByRole('heading', { level: 2, name: 'This draft was changed somewhere else' }).waitFor();
  await expect(page.locator('.notice')).toBeFocused();
  await page.screenshot({ path: `${dir}/focus-conflict-banner.png` });
  await capture(page, '09-conflict');
  await focusShot(page, page.getByRole('button', { name: 'Load the latest version' }), 'banner-button');

  // Age the session in Redis to 28.5 minutes idle; the page warns on its next check.
  const id = (await context.cookies()).find((c) => c.name === '__Host-pw_sess')!.value;
  const key = `sess:${createHash('sha256').update(id).digest('hex')}`;
  execSync(`docker compose exec -T redis redis-cli HSET ${key} s ${Date.now() - 28.5 * 60_000}`, { cwd: '../..' });
  // A draft page: none of its loads count as activity (D-059), so the aged session stays aged.
  const draftUrl = page.url();
  await page.close();
  await other.goto(draftUrl);
  await other.getByRole('alertdialog').waitFor({ timeout: 15_000 });
  await capture(other, '10-idle-warning');
  await focusShot(other, other.getByRole('button', { name: 'Sign out' }), 'alert-dialog-outline-button');
  writeFileSync(`${dir}/axe-summary.json`, JSON.stringify(axeSummary, null, 2));
});
