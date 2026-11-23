import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import { CSP } from '../../api/src/protected-page.js';
import { seal } from '@postwoman/crypto-protected';

// The citizen unlock page (FE-132, UX-71 unlock.html, SA-66 §6.3): the separate build at /unlock.html (the api serves it
// at /p), with the api's CSP, real v2 crypto at a low iteration count, and the two api calls mocked. The routes and
// limits themselves: apps/api/src/protected.int.test.ts, packages/core/src/protected/unlock.int.test.ts.

// The sandboxed frame takes no script, so axe can't go in; its content is the officer's message, not the page.
const axe = async (page: Page) =>
  expect((await new AxeBuilder({ page }).exclude('#frame').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
const ITER = 1000;
const json = (r: Route, status: number, body: unknown) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

/** The page with the api's CSP; `unlock` answers POST /api/protected/unlock. Returns the bodies the page sent and every script it loaded. */
async function serve(page: Page, sealed: Awaited<ReturnType<typeof seal>>, unlock: (r: Route) => Promise<void>, kdfStatus = 200) {
  const sent: unknown[] = [];
  const scripts: string[] = [];
  page.on('request', (r) => ['script', 'worker'].includes(r.resourceType()) && scripts.push(new URL(r.url()).pathname));
  await page.route('**/unlock.html*', async (r) => {
    const res = await r.fetch();
    await r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } });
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
  return { sent, scripts };
}
const password = (page: Page) => page.getByLabel('Password', { exact: true });
const openButton = (page: Page) => page.getByRole('button', { name: 'Open message' });

test('the right password opens the message in a sandboxed frame; a planted script never runs (M12); no officer chunk loads (M13)', async ({ page }) => {
  const evil = '<p>Your payslip</p><img src="x" onerror="parent.__pwned=1"><script>parent.__pwned=1</script><a href="https://www.gov.sg">gov.sg</a>';
  const sealed = await seal('S1234567D', evil, { iterations: ITER });
  const { sent, scripts } = await serve(page, sealed, (r) => json(r, 200, { payload: sealed.payload }));
  await password(page).fill(' S1234567D ');
  await page.getByRole('button', { name: 'Show' }).click();
  await expect(password(page)).toHaveAttribute('type', 'text');
  await openButton(page).click();
  const frame = page.frameLocator('#frame');
  await expect(frame.getByText('Your payslip')).toBeVisible();
  await expect(page.getByText('Only trust links that end in .gov.sg.')).toBeVisible();
  await expect(page.locator('#frame')).toHaveAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox');
  expect(await frame.locator('script, [onerror]').count()).toBe(0);
  expect(await page.evaluate(() => (window as { __pwned?: number }).__pwned)).toBeUndefined();
  // A link in the message opens in a new tab (allow-popups, <base target="_blank">), under the page's CSP.
  await page.context().route('https://www.gov.sg/**', (r) => r.fulfill({ body: 'gov.sg' }));
  const [tab] = await Promise.all([page.context().waitForEvent('page'), frame.getByRole('link', { name: 'gov.sg' }).click()]);
  expect(tab.url()).toBe('https://www.gov.sg/');
  await tab.close();
  await expect(frame.getByText('Your payslip')).toBeVisible();
  // M2 at the page: the password is never sent; only the id and K_auth.
  expect(sent).toEqual([{ id: sealed.id }, { id: sealed.id, key: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/) }]);
  expect(JSON.stringify(sent)).not.toContain('S1234567D');
  // M13: one small script and its Worker, nothing of the officer app.
  expect(scripts.filter((s) => !/\/assets\/(unlock|derive\.worker)-[\w-]+\.js$/.test(s))).toEqual([]);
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
