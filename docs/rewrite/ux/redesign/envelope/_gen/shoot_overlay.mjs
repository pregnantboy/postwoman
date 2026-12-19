import { createRequire } from 'node:module';
const require = createRequire('/Users/ian/Documents/postwoman/node_modules/.pnpm/playwright@1.64.1/node_modules/playwright/');
const { chromium } = require('playwright');
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const p = await b.newPage({ viewport: { width: 320, height: 640 } });
const dir = process.argv[2]; // usage: node _gen/shoot_overlay.mjs <abs path to docs/>: the dialog and drawer states at 320 as one 320x640 screen (shoot2 full-page leaves them tall and blank)
for (const [f, s] of [['article','menu'],['search','open'],['search','results'],['search','none']]) {
  await p.goto('about:blank'); await p.goto(`file://${dir}/${f}.html#${s}`, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready); await p.evaluate(() => window.scrollTo(0, 0));
  await p.screenshot({ path: `${dir}/shots/${f}-${s}-320.jpg`, type: 'jpeg', quality: 78 });
}
await b.close();
