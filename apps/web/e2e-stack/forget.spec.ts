import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';

// D-122 (9), D-125: remembered test addresses never outlive the officer's session on this browser,
// even when it ends without Sign out.
const remembered = (page: Page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('pw:test-to:')));
const remember = (page: Page, id: number) => page.evaluate((id) => localStorage.setItem(`pw:test-to:${id}`, '["ops@moh.gov.sg"]'), id);
const me = async (page: Page) => ((await (await page.request.get('/api/auth/session')).json()) as { user: { id: number } }).user.id;

test("officer A's session ends without Sign out; officer B signs in and A's addresses are gone", async ({ page, context }) => {
  await signIn(page);
  await remember(page, await me(page));
  expect(await remembered(page)).toHaveLength(1);
  await context.clearCookies(); // A's session ends: closed, expired or revoked, never signed out
  await signIn(page);
  expect(await remembered(page)).toEqual([]);

  // And B's own Sign out forgets B's.
  await remember(page, await me(page));
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL(/\/login/);
  expect(await remembered(page)).toEqual([]);
});
