import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { unlockCsp } from '../../api/src/protected-page.js';
import { renderUnlockPage, type Assets, type UnlockState } from '../../api/src/unlock/pages.js';

// The citizen's Singpass pages (S-146, S-154; UX-73 singpass-open.html) as unlock renders them, with its stylesheet, the
// postie's pose files and its CSP, so layout, contrast, the reduced-motion still twin and no-script forms are checked in a
// browser. The routes themselves: apps/api/src/unlock.int.test.ts.
const STATES: UnlockState[] = ['login', 'test', 'notsent', 'delegated', 'expired', 'unfinished', 'down', 'rate', 'timeout', 'cantopen'];
const file = (path: string) => readFileSync(new URL(`../../api/public/${path}`, import.meta.url));
const assets: Assets = {
  css: '/p/assets/page.css',
  links: { contact: 'https://go.gov.sg/postman-contact-us', terms: 'https://go.gov.sg/postman-legal-tnc', privacy: 'https://go.gov.sg/postman-privacy' },
  postie: { wave: '/p/assets/postie-wave.svg', waveStill: '/p/assets/postie-wave-still.svg', puzzled: '/p/assets/postie-puzzled.svg', rest: '/p/assets/postie-rest.svg' },
};

async function serve(page: Page, state: UnlockState) {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.route('**/p/assets/page.css', (r) => r.fulfill({ contentType: 'text/css', body: file('unsubscribe/page.css') }));
  await page.route('**/p/assets/postie-*.svg', (r) => r.fulfill({ contentType: 'image/svg+xml', body: file(`unlock/${new URL(r.request().url()).pathname.split('/').at(-1)}`) }));
  await page.route('**/email/**', (r) => r.fulfill({ contentType: 'image/png', body: Buffer.alloc(0) }));
  // The page's paper textures, which the api serves for both page families (same origin in AWS).
  for (const svg of ['fibre', 'grain', 'logo', 'logo-white']) await page.route(`**/unsubscribe/${svg}.svg`, (r) => r.fulfill({ contentType: 'image/svg+xml', body: file(`unsubscribe/${svg}.svg`) }));
  await page.route('**/p?id=x', (r) =>
    r.fulfill({ contentType: 'text/html', headers: { 'Content-Security-Policy': unlockCsp('https://files.example.gov.sg', 'https://id.singpass.gov.sg') }, body: renderUnlockPage({ state, id: 'x' }, assets) }),
  );
  await page.goto('/p?id=x');
  return errors;
}

for (const state of STATES) {
  test(`${state}: 1280 and 320, axe clean, no CSP errors`, async ({ page }) => {
    const errors = await serve(page, state);
    await expect(page.locator('body')).toHaveAttribute('data-state', state);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect.poll(() => page.getByRole('img', { name: 'Postman' }).evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
    for (const w of [1280, 320]) {
      await page.setViewportSize({ width: w, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
      await page.screenshot({ path: `ux-review/s154-${state}-${w}.png`, fullPage: true });
    }
    expect(errors).toEqual([]);
  });
}

test('the postie: 120 px on a computer, 96 px on a phone; the still twin under reduced motion, the wave otherwise', async ({ browser }) => {
  for (const [motion, src] of [['no-preference', 'postie-wave.svg'], ['reduce', 'postie-wave-still.svg']] as const) {
    const page = await (await browser.newContext({ reducedMotion: motion })).newPage();
    await serve(page, 'login');
    const img = page.locator('.un__art img');
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.currentSrc)).toContain(src);
    await expect.poll(() => img.evaluate((i) => i.getBoundingClientRect().width)).toBe(120);
    await page.setViewportSize({ width: 320, height: 900 });
    await expect.poll(() => img.evaluate((i) => i.getBoundingClientRect().width)).toBe(96);
    await page.close();
  }
});
