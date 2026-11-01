// usage: node shoot-email.mjs <email.html> ...; full-page shots at 600 (desktop reading pane) and 320 (phone), light
// and dark. "dark" is a SIMULATION of a client that force-inverts (Gmail iOS, Outlook.com): invert + hue-rotate,
// images inverted back. The email itself declares color-scheme light, so Apple Mail keeps the light version.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, basename, join, resolve } from 'node:path';
const require = createRequire('/Users/ian/Documents/postwoman/node_modules/.pnpm/playwright@1.64.1/node_modules/playwright/');
const { chromium } = require('playwright');
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
for (const f of process.argv.slice(2)) {
  const file = resolve(f);
  const out = join(dirname(file), 'shots'); mkdirSync(out, { recursive: true });
  for (const w of [600, 320]) {
    for (const mode of ['light', 'dark']) {
      const page = await browser.newPage({ viewport: { width: w, height: 800 } });
      await page.goto(`file://${file}`, { waitUntil: 'networkidle' });
      if (mode === 'dark') await page.addStyleTag({ content: 'html { filter: invert(1) hue-rotate(180deg); background: #fff; } img { filter: invert(1) hue-rotate(180deg); }' });
      await page.screenshot({ path: join(out, `${basename(file, '.html')}-${mode}-${w}.jpg`), fullPage: true, type: 'jpeg', quality: 82 });
      await page.close();
    }
  }
}
await browser.close();
