import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { renderPage, type PageState } from '../../api/src/unsubscribe-page.js';

// The citizen unsubscribe page (FE-104, UX-57, D-147 (1)): the api's HTML for every state, served here
// with the api's stylesheet, textures and page CSP, so layout, contrast and the no-JS forms are checked
// in a browser. The routes themselves are covered in apps/api/src/unsubscribe.int.test.ts.

const axe = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
const dir = 'ux-review';
const asset = (name: string) => readFileSync(new URL(`../../api/public/unsubscribe/${name}`, import.meta.url));
const CSP = "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";
const STATES: PageState[] = ['landing', 'already', 'unsubscribed', 'reason-none', 'reason-error', 'reason-thanks', 'reason-failed', 'subscribed', 'back-failed', 'error', 'load-failed', 'invalid', 'rate-limited', 'test'];
const links = { contact: 'https://go.gov.sg/postman-contact-us', terms: 'https://go.gov.sg/postman-legal-tnc', privacy: 'https://go.gov.sg/postman-privacy' };

/** Serves one state at /unsubscribe?t=…; a form POST answers `next` (the api's next state). */
async function serve(page: Page, state: PageState, extra: { sender?: string | null; reason?: string; other?: string; next?: PageState } = {}) {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.route('**/unsubscribe/page.css*', (r) => r.fulfill({ contentType: 'text/css', body: asset('page.css') }));
  for (const svg of ['fibre', 'grain', 'logo', 'logo-white']) await page.route(`**/unsubscribe/${svg}.svg`, (r) => r.fulfill({ contentType: 'image/svg+xml', body: asset(`${svg}.svg`) }));
  const html = (s: PageState) =>
    renderPage({ state: s, url: '/unsubscribe?t=tok', sender: 'sender' in extra ? extra.sender : 'Ministry of Health', reason: extra.reason, other: extra.other, links, css: '/unsubscribe/page.css?v=1' });
  await page.route('**/unsubscribe?t=tok', (r) =>
    r.fulfill({ contentType: 'text/html', headers: { 'Content-Security-Policy': CSP }, body: html(r.request().method() === 'POST' ? (extra.next ?? state) : state) }),
  );
  await page.goto('/unsubscribe?t=tok');
  return errors;
}

for (const state of STATES) {
  test(`${state}: 1280 and 320, axe clean, no CSP errors`, async ({ page }) => {
    const reason = state === 'reason-error' || state === 'reason-failed' ? 'other' : undefined;
    const errors = await serve(page, state, { reason, other: state === 'reason-failed' ? 'You email me twice a week.' : '' });
    await expect(page.locator('body')).toHaveAttribute('data-state', state);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect.poll(() => page.getByRole('img', { name: 'Postman' }).evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
    await axe(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.screenshot({ path: `${dir}/fe104-unsubscribe-${state}-1280.png`, fullPage: true });
    await page.setViewportSize({ width: 320, height: 720 });
    // Nothing wider than the phone (WCAG 1.4.10).
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.screenshot({ path: `${dir}/fe104-unsubscribe-${state}-320.png`, fullPage: true });
    expect(errors).toEqual([]);
  });
}

test('with JavaScript off the forms still work: Unsubscribe posts action=unsubscribe and shows the answer', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  let posted = '';
  page.on('request', (r) => r.method() === 'POST' && (posted = r.postData() ?? ''));
  await serve(page, 'landing', { next: 'unsubscribed' });
  await expect(page).toHaveTitle('Unsubscribe from these emails? - Postman');
  await page.getByRole('button', { name: 'Unsubscribe' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You’re unsubscribed');
  await expect(page).toHaveTitle('You’re unsubscribed - Postman');
  expect(posted).toBe('action=unsubscribe');
  await context.close();
});

test('"Tell us more" shows only once "Another reason" is chosen; the reason form posts the code and the text', async ({ page }) => {
  await serve(page, 'unsubscribed', { next: 'reason-thanks' });
  const more = page.getByLabel('Tell us more');
  await expect(more).toBeHidden();
  await page.getByLabel('Another reason').check();
  await expect(more).toBeVisible();
  await more.fill('Twice a week');
  const post = page.waitForRequest((r) => r.method() === 'POST');
  await page.getByRole('button', { name: 'Send reason' }).click();
  expect((await post).postData()).toBe('action=reason&reason=other&other=Twice+a+week');
  await expect(page.getByText('Thanks for telling us.')).toBeVisible();
});

test('the masthead opens without JS; a blank sender drops the name (D-148 (2))', async ({ page }) => {
  await serve(page, 'landing', { sender: null });
  await expect(page.getByText('You’ll stop getting emails from the team that sent you this one.')).toBeVisible();
  await page.getByText('How to identify').click();
  await expect(page.getByText('Official website links end with .gov.sg')).toBeVisible();
  await page.screenshot({ path: `${dir}/fe104-unsubscribe-identify-1280.png` });
  // The open panel is what could overflow a phone (UX-59).
  await page.setViewportSize({ width: 320, height: 720 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.screenshot({ path: `${dir}/fe104-unsubscribe-identify-320.png`, fullPage: true });
});
