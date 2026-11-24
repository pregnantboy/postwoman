import { existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Request } from '@playwright/test';
import { frameCsp, letter, sanitiseUnlocked } from '@postwoman/templating/unlock';
import { unlockCsp } from '../../api/src/protected-page.js';

// The citizen message page (FE-132, UX-71, SA-66 §6.3, D-165; ADR 0006 §6): the separate build at /unlock.html, served
// with its CSP and with the message put in the frame's srcdoc the way `unlock` will (S-146): sanitised, then letter().
// The password form and its api calls are gone (S-149); Singpass login and the routes come with S-146.

// Legacy mode: axe's default finishRun opens a page of its own, which this context refuses; legacy runs in each frame,
// the message frame included (allow-same-origin, D-165).
const axe = async (page: Page) =>
  expect((await new AxeBuilder({ page }).setLegacyMode(true).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
const FILES = 'https://files.example.gov.sg';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/** The page as `unlock` will serve it: its CSP, and `message` sanitised into the frame. Returns its scripts and every request. */
async function serve(page: Page, message: string) {
  const scripts: string[] = [];
  const requests: Request[] = [];
  page.on('request', (r) => {
    requests.push(r);
    if (['script', 'worker'].includes(r.resourceType())) scripts.push(new URL(r.url()).pathname);
  });
  await page.route('**/unlock.html*', async (r) => {
    const res = await r.fetch();
    const origin = new URL(r.request().url()).origin;
    const srcdoc = letter(sanitiseUnlocked(message, FILES), origin, frameCsp(origin, FILES));
    const body = (await res.text()).replace('<iframe id="frame"', `<iframe id="frame" srcdoc="${attr(srcdoc)}"`);
    await r.fulfill({ response: res, body, headers: { ...res.headers(), 'content-security-policy': unlockCsp(FILES) } });
  });
  await page.goto('/unlock.html');
  return { scripts, requests };
}

test('M12 (D-165): the message shows in its frame; nothing planted runs or loads, links open new tabs, the frame fits; no officer chunk (M13)', async ({ page }) => {
  const uploaded = `${FILES}/images/3f2504e0-4f89-41d3-9a0c-0305e82c3301.png`;
  const evil =
    '<p>Your payslip</p><table><tr><th>Net pay</th><td>$3,360.00</td></tr></table><script>parent.__pwned=1</script>' +
    '<img src="x" onerror="parent.__pwned=1"><a href="javascript:parent.__pwned=1">j</a><form action="/api/campaigns" method="post"><button>Go</button></form>' +
    `<img src="/api/campaigns" alt="a"><img src="https://evil.example/p.png" alt="e"><img src="https://file.go.gov.sg/ok.png" alt="Allowed"><img src="${uploaded}" alt="Uploaded">` +
    '<p><a href="https://www.gov.sg" target="_self">gov.sg</a></p>';
  for (const host of ['https://file.go.gov.sg/**', `${FILES}/**`, 'https://evil.example/**']) await page.context().route(host, (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  const { scripts, requests } = await serve(page, evil);
  const frame = page.frameLocator('#frame');
  await expect(frame.getByText('Your payslip')).toBeVisible();
  await expect(frame.getByRole('img', { name: 'Uploaded' })).toBeVisible();
  await expect(page.getByText('Only trust links that end in .gov.sg.')).toBeVisible();
  expect(await frame.locator('script, [onerror], form, img[src^="/"], img[src*="evil"]').count()).toBe(0);
  expect(await page.evaluate(() => (window as { __pwned?: number }).__pwned)).toBeUndefined();
  // The frame asks nothing of this origin but the crest under /email/, and nothing of a foreign host.
  const fromFrame = requests.filter((r) => r.frame() !== page.mainFrame()).map((r) => new URL(r.url()));
  const origin = new URL(page.url()).origin;
  expect(fromFrame.filter((u) => u.origin === origin && !u.pathname.startsWith('/email/'))).toEqual([]);
  expect(fromFrame.filter((u) => u.host === 'evil.example')).toEqual([]);
  // As tall as its content: no scrollbar of its own.
  const [height, content] = await page.locator('#frame').evaluate((f: HTMLIFrameElement) => [f.getBoundingClientRect().height, f.contentDocument!.documentElement.scrollHeight]);
  expect(content).toBeGreaterThan(200);
  expect(Math.abs(height - content)).toBeLessThanOrEqual(1);
  // Every link opens a new tab with no opener.
  await expect(frame.getByRole('link', { name: 'gov.sg' })).toHaveAttribute('rel', 'noopener noreferrer');
  await page.context().route('https://www.gov.sg/**', (r) => r.fulfill({ body: 'gov.sg' }));
  const [tab] = await Promise.all([page.context().waitForEvent('page'), frame.getByRole('link', { name: 'gov.sg' }).click()]);
  expect(tab.url()).toBe('https://www.gov.sg/');
  expect(await tab.evaluate(() => window.opener)).toBeNull();
  await tab.close();
  // M13 and the budget (IE-60): one small script, nothing of the officer app; under 80 kB gzip; and with the .br and .gz
  // siblings the server sends (a config split can't drop them unseen).
  const own = scripts.filter((s) => /\/assets\/unlock-[\w-]+\.js$/.test(s));
  expect(scripts.filter((s) => !own.includes(s))).toEqual([]);
  const dist = (p: string) => new URL(`../dist${p}`, import.meta.url);
  expect(own).toHaveLength(1);
  const gz = own.reduce((n, s) => n + gzipSync(readFileSync(dist(s))).length, 0);
  console.log(`Unlock page JS: ${(gz / 1024).toFixed(1)} kB gzip`);
  expect(gz, 'unlock entry JS, gzip').toBeLessThan(80 * 1024);
  for (const s of own) for (const ext of ['.br', '.gz']) expect(existsSync(dist(s + ext)), s + ext).toBe(true);
  await axe(page);
  for (const w of [1280, 320]) {
    await page.setViewportSize({ width: w, height: 720 });
    await page.screenshot({ path: `ux-review/unlock-message-${w}.png`, fullPage: true });
  }
});
