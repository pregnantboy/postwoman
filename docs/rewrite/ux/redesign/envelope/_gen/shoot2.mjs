// usage: node shoot2.mjs <file.html> [state ...]; renders each state (default: all in <meta name=states>) at 1280x720 and 320 full page into shots/
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, basename, join } from 'node:path';
const require = createRequire('/Users/ian/Documents/postwoman/node_modules/.pnpm/playwright@1.64.1/node_modules/playwright/');
const { chromium } = require('playwright');
const [file, ...only] = process.argv.slice(2);
const states = only.length ? only : readFileSync(file, 'utf8').match(/<meta name="states" content="([^"]+)"/)[1].split(' ');
const out = join(dirname(file), 'shots'); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
// FULL=1 shoots 1280 as a full page too (the landing directions are judged whole).
for (const [w, h, full] of [[1280, 720, !!process.env.FULL], [320, 640, true]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  // FULL (landing) shots show the end of each page's one motion: the reduced-motion render is that end state.
  if (process.env.FULL) await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const s of states) {
    await page.goto('about:blank');
    await page.goto(`file://${file}#${s}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    // Shoot one-off entrance animations at their end state (the landing's postmark); spinners keep looping.
    if (!process.env.FULL) await page.evaluate(() => document.getAnimations().filter((a) => a.effect.getComputedTiming().iterations !== Infinity).forEach((a) => { try { a.finish(); } catch {} }));
    // finish() misses some delayed table-cell animations; on full-page landing shots let them run out too.
    await page.waitForTimeout(50);
    const p = join(out, `${basename(file, '.html')}-${s}-${w}.jpg`);
    // A dialog whose body scrolls (the test dialog) is shot as the phone sees it, scrolled to this state's own content.
    const scrolls = await page.evaluate(() => {
      const b = document.querySelector('.sheet--test .sheet__body, .pt__body') || [...document.querySelectorAll('.drawer__body')].find((e) => e.offsetParent);
      if (!b || b.scrollHeight <= b.clientHeight) return false;
      const st = document.body.dataset.state;
      const t = [...b.querySelectorAll('[data-show]')].filter((e) => !e.hidden && e.offsetParent && !e.dataset.show.split(' ').includes('review') && e.dataset.show.split(' ').includes(st)).sort((x, y) => x.dataset.show.split(' ').length - y.dataset.show.split(' ').length)[0];
      if (!t) return true;
      if (t) b.scrollTop += t.getBoundingClientRect().top - b.getBoundingClientRect().top - 24;
      return true;
    });
    if (full && !scrolls) await page.addStyleTag({ content: '.scrim { position: absolute !important; min-height: 100%; align-items: start !important; } .actions { position: static !important; }' });
    // FULL at 1280: grow the viewport to the page instead of fullPage, whose capture drops some table rows (landing B).
    if (process.env.FULL && w > 320) { await page.setViewportSize({ width: w, height: await page.evaluate(() => document.documentElement.scrollHeight) }); await page.waitForTimeout(300); }
    await page.screenshot({ path: p, fullPage: full && !scrolls && !(process.env.FULL && w > 320), type: 'jpeg', quality: 78 });
    if (process.env.FULL && w > 320) await page.setViewportSize({ width: w, height: h });
  }
  await page.close();
}
await browser.close();
console.log(states.length * 2, 'shots for', basename(file));
