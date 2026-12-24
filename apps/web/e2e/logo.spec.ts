import { expect, test, type Page } from '@playwright/test';

// The logo is a picture file: its link is named "Postman", it shares the phone bar's first row with Sign out, and a dark
// forced-colours page (Windows high contrast) gets the white file.

const LINKS = { contactUrl: 'https://go.gov.sg/postman-contact-us', guideUrl: 'https://postman-v1.guides.gov.sg' };
const logo = (page: Page) => page.getByRole('link', { name: 'Postman', exact: true });
const file = (page: Page) => logo(page).getByRole('img').evaluate((i: HTMLImageElement) => (i.naturalWidth ? i.currentSrc.split('/').pop()! : ''));
const signIn = async (page: Page) => {
  await page.route('/api/**', (r) => r.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20 } }));
  await page.route('/api/auth/config', (r) => r.fulfill({ json: LINKS }));
  await page.route('/api/auth/session', (r) => r.fulfill({ json: { user: { id: 1, email: 'tan_ah_kow@agency.gov.sg' } } }));
};
const middle = async (l: ReturnType<Page['locator']>) => {
  const b = (await l.boundingBox())!;
  return b.y + b.height / 2;
};

test('top bar: 28 px high, and on one row with Guide and Sign out at 1024, 768 and 320', async ({ page }) => {
  await signIn(page);
  await page.goto('/campaigns');
  await expect(logo(page)).toHaveAttribute('href', '/campaigns');
  await expect.poll(() => file(page)).toMatch(/^logo-(?!white)/);
  expect((await logo(page).boundingBox())!.height).toBe(28);
  for (const width of [1024, 768, 320]) {
    await page.setViewportSize({ width, height: 640 });
    const out = await middle(page.getByRole('button', { name: 'Sign out' }));
    expect(Math.abs((await middle(logo(page))) - out), `${width}`).toBeLessThan(4);
    expect(Math.abs((await middle(page.getByRole('banner').getByRole('link', { name: 'Guide' }))) - out), `${width}`).toBeLessThan(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}`).toBeLessThanOrEqual(width);
  }
});

test('landing bar at 320: the logo and the links share a row', async ({ page }) => {
  await signIn(page);
  await page.route('/api/auth/session', (r) => r.fulfill({ status: 401, json: { code: 'unauthenticated', message: '' } }));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  const contact = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Contact us' });
  await expect(contact).toBeVisible();
  expect(Math.abs((await middle(logo(page))) - (await middle(contact)))).toBeLessThan(4);
});

test('forced colours: white on dark, ink on light; the link keeps its focus ring', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
  await page.goto('/login');
  await expect.poll(() => file(page)).toMatch(/^logo-white-/);
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'light' });
  await expect.poll(() => file(page)).toMatch(/^logo-(?!white)/);
  await page.emulateMedia({ forcedColors: 'none' });
  while (!(await logo(page).evaluate((a) => a === document.activeElement))) await page.keyboard.press('Tab');
  expect(await logo(page).evaluate((a) => getComputedStyle(a).outline)).toContain('solid 2px');
});

test('sign in, not found and the error pages: the landing size, at least 24 px above what follows', async ({ page }) => {
  await signIn(page);
  for (const [path, session] of <[string, number][]>[['/login', 401], ['/nope', 401], ['/campaigns', 503], ['/campaigns', 200]]) {
    await page.route('/api/auth/session', (r) => r.fulfill({ status: session, json: session === 200 ? { user: { id: 1, email: 'tan_ah_kow@agency.gov.sg' } } : {} }));
    await page.route('/api/campaigns?*', (r) => r.fulfill({ json: { items: null } })); // the page can't read it, so the error page shows
    await page.goto(path);
    for (const [width, height] of <[number, number][]>[[1280, 36], [768, 36], [375, 28], [320, 24]]) {
      await page.setViewportSize({ width, height: 800 });
      const box = (await logo(page).boundingBox())!;
      expect(box.height, `${path} ${session} ${width}`).toBe(height);
      const next = await logo(page).evaluate((a) => {
        let el = a.nextElementSibling!;
        while (getComputedStyle(el).position === 'absolute') el = el.nextElementSibling!; // the hidden h1
        return (el.querySelector('h1') ?? el).getBoundingClientRect().top;
      });
      expect(next - box.y - box.height, `${path} ${session} ${width}`).toBeGreaterThanOrEqual(24);
    }
  }
});
