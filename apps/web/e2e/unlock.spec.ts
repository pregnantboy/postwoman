import { existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Request, type Route } from '@playwright/test';
import { seal } from '@postwoman/crypto-protected';
import { unlockCsp, withFilesOrigin } from '../../api/src/protected-page.js';

// The citizen unlock page (FE-132, UX-71 unlock.html, SA-66 §6.3, D-165): the separate build at /unlock.html (the api serves
// it at /p), with the api's CSP and files-origin meta, real v2 crypto at a low iteration count, and the two api calls
// mocked. The routes and limits themselves: apps/api/src/protected.int.test.ts, packages/core/src/protected/unlock.int.test.ts.

// Legacy mode: axe's default finishRun opens a page of its own, which this context refuses; legacy runs in each frame,
// the message frame included (allow-same-origin, D-165).
const axe = async (page: Page) =>
  expect((await new AxeBuilder({ page }).setLegacyMode(true).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
const ITER = 1000;
const FILES = 'https://files.example.gov.sg';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const json = (r: Route, status: number, body: unknown) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

/** The page as the api serves it; `unlock` answers POST /api/protected/unlock. Returns what the page sent, its scripts and every request. */
async function serve(page: Page, sealed: Awaited<ReturnType<typeof seal>>, unlock: (r: Route) => Promise<void>, kdfStatus = 200) {
  const sent: unknown[] = [];
  const scripts: string[] = [];
  const requests: Request[] = [];
  page.on('request', (r) => {
    requests.push(r);
    if (['script', 'worker'].includes(r.resourceType())) scripts.push(new URL(r.url()).pathname);
  });
  await page.route('**/unlock.html*', async (r) => {
    const res = await r.fetch();
    await r.fulfill({ response: res, body: withFilesOrigin(await res.text(), FILES), headers: { ...res.headers(), 'content-security-policy': unlockCsp(FILES) } });
  });
  await page.route('**/api/protected/kdf', (r) => {
    sent.push(r.request().postDataJSON());
    return kdfStatus === 200 ? json(r, 200, { kdf: { alg: 'PBKDF2-SHA256', iterations: ITER, salt: sealed.salt } }) : json(r, kdfStatus, { code: 'not_found', message: 'x' });
  });
  await page.route('**/api/protected/unlock', (r) => {
    sent.push(r.request().postDataJSON());
    return unlock(r);
  });
  await page.goto(`/unlock.html?id=${sealed.id}`);
  return { sent, scripts, requests };
}
const password = (page: Page) => page.getByLabel('Password', { exact: true });
const openButton = (page: Page) => page.getByRole('button', { name: 'Open message' });

test('M12 (D-165): the message opens in its frame; nothing planted runs or loads, links open new tabs, the frame fits; no officer chunk (M13)', async ({ page }) => {
  const uploaded = `${FILES}/images/3f2504e0-4f89-41d3-9a0c-0305e82c3301.png`;
  const evil =
    '<p>Your payslip</p><table><tr><th>Net pay</th><td>$3,360.00</td></tr></table><script>parent.__pwned=1</script>' +
    '<img src="x" onerror="parent.__pwned=1"><a href="javascript:parent.__pwned=1">j</a><form action="/api/campaigns" method="post"><button>Go</button></form>' +
    `<img src="/api/campaigns" alt="a"><img src="https://evil.example/p.png" alt="e"><img src="https://file.go.gov.sg/ok.png" alt="Allowed"><img src="${uploaded}" alt="Uploaded">` +
    '<p><a href="https://www.gov.sg" target="_self">gov.sg</a></p>';
  const sealed = await seal('S1234567D', evil, { iterations: ITER });
  for (const host of ['https://file.go.gov.sg/**', `${FILES}/**`, 'https://evil.example/**']) await page.context().route(host, (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  const { sent, scripts, requests } = await serve(page, sealed, (r) => json(r, 200, { payload: sealed.payload }));
  await password(page).fill(' S1234567D ');
  await page.getByRole('button', { name: 'Show' }).click();
  await expect(password(page)).toHaveAttribute('type', 'text');
  await openButton(page).click();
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
  // M2 at the page: the password is never sent; only the id and K_auth.
  expect(sent).toEqual([{ id: sealed.id }, { id: sealed.id, key: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/) }]);
  expect(JSON.stringify(sent)).not.toContain('S1234567D');
  // M13 and the budget (IE-60): one small script and its Worker, nothing of the officer app; under 80 kB gzip; and
  // each with the .br and .gz siblings the api serves (a config split can't drop them unseen).
  const own = scripts.filter((s) => /\/assets\/(unlock|derive\.worker)-[\w-]+\.js$/.test(s));
  expect(scripts.filter((s) => !own.includes(s))).toEqual([]);
  const dist = (p: string) => new URL(`../dist${p}`, import.meta.url);
  const gz = own.filter((s) => s.includes('/unlock-')).reduce((n, s) => n + gzipSync(readFileSync(dist(s))).length, 0);
  console.log(`Unlock page JS: ${(gz / 1024).toFixed(1)} kB gzip`);
  expect(gz, 'unlock entry JS, gzip').toBeLessThan(80 * 1024);
  for (const s of own) for (const ext of ['.br', '.gz']) expect(existsSync(dist(s + ext)), s + ext).toBe(true);
  await axe(page);
  for (const w of [1280, 320]) {
    await page.setViewportSize({ width: w, height: 720 });
    await page.screenshot({ path: `ux-review/unlock-message-${w}.png`, fullPage: true });
  }
});

test('a wrong password says how many tries are left; Open message stays usable', async ({ page }) => {
  const sealed = await seal('S1234567D', '<p>x</p>', { iterations: ITER });
  await serve(page, sealed, (r) => json(r, 403, { code: 'wrong_password', message: 'x', triesLeft: 3 }));
  await password(page).fill('wrong');
  await openButton(page).click();
  await expect(page.getByRole('alert')).toHaveText('That password didn’t work. You have 3 more tries.');
  await expect(password(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(password(page)).toHaveAccessibleDescription('The email you got says what it is. That password didn’t work. You have 3 more tries.');
  await expect(openButton(page)).toHaveAttribute('aria-disabled', 'false');
  await expect(password(page)).toBeFocused();
  await axe(page);
  for (const w of [1280, 320]) {
    await page.setViewportSize({ width: w, height: 720 });
    await page.screenshot({ path: `ux-review/unlock-wrong-${w}.png`, fullPage: true });
  }
});

test('locked: the time in SGT, Open message unavailable and described by the error', async ({ page }) => {
  const sealed = await seal('S1234567D', '<p>x</p>', { iterations: ITER });
  const retryAt = Date.UTC(2026, 10, 23, 8, 27); // 4:27 pm SGT
  await serve(page, sealed, (r) => json(r, 429, { code: 'locked', message: 'x', retryAt }));
  await password(page).fill('wrong');
  await openButton(page).click();
  await expect(page.getByRole('alert')).toHaveText('Too many wrong tries. Try again after 4:27 pm SGT.');
  await expect(openButton(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(openButton(page)).toHaveAccessibleDescription('Too many wrong tries. Try again after 4:27 pm SGT.');
  await axe(page);
  await page.screenshot({ path: 'ux-review/unlock-locked-1280.png', fullPage: true });
});

test('rate limited from the network', async ({ page }) => {
  const sealed = await seal('S1234567D', '<p>x</p>', { iterations: ITER });
  await serve(page, sealed, (r) => json(r, 429, { code: 'rate_limited', message: 'x' }));
  await password(page).fill('pw');
  await openButton(page).click();
  await expect(page.getByRole('alert')).toHaveText('Too many tries from your network. Wait a few minutes, then try again.');
});

test("an unknown id shows that the link doesn't work, with no form", async ({ page }) => {
  const sealed = await seal('S1234567D', '<p>x</p>', { iterations: ITER });
  await serve(page, sealed, (r) => json(r, 500, {}), 404);
  await expect(page.getByRole('heading', { name: 'This link doesn’t work' })).toBeVisible();
  await expect(password(page)).toBeHidden();
  await axe(page);
  for (const w of [1280, 320]) {
    await page.setViewportSize({ width: w, height: 720 });
    await page.screenshot({ path: `ux-review/unlock-notfound-${w}.png`, fullPage: true });
  }
});
