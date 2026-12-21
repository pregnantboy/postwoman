import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// S-163 demo screens (UX-75 docs/rewrite/ux/demo-screens.md) on the built app, api mocked: the banner on every page and
// no gov.sg masthead, the login page's code, the shared inbox and one message; axe clean at 1280 and 320.

// The email's own document is sandboxed with no scripts, so axe can't enter it (as campaign-actions.spec.ts).
const axe = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).exclude('iframe').analyze()).violations).toEqual([]);
const BANNER = 'This is not the real Postman. No email is sent, and all data is wiped every night at 3:00 am SGT.';
const EMAIL = 'tan.mei@example.gov.sg';
const now = new Date().toISOString();
const MAIL = [
  { id: '11111111-1111-4111-8111-111111111111', sentAt: now, to: EMAIL, subject: 'Your flu jab is due', source: { campaign: 'Flu jab', test: true }, status: 'delivered' },
  { id: '22222222-2222-4222-8222-222222222222', sentAt: now, to: 'bounce@simulator.amazonses.com', subject: 'Your flu jab is due', source: { campaign: 'Flu jab', test: false }, status: 'bounced' },
  { id: '33333333-3333-4333-8333-333333333333', sentAt: now, to: 'complaint@simulator.amazonses.com', subject: 'Your flu jab is due', source: { campaign: 'Flu jab', test: false }, status: 'complained' },
  { id: '44444444-4444-4444-8444-444444444444', sentAt: '2026-12-19T08:12:00Z', to: 'lim.wei@example.gov.sg', subject: 'Appointment reminder', source: { other: 'transactional' }, status: 'sent' },
];

async function demo(page: Page, { signedIn = false, demo: on = true } = {}) {
  await page.route('/api/**', (r) => r.fulfill({ status: 404, json: { code: 'not_found', message: 'Not found' } }));
  await page.route('/api/auth/config', (r) =>
    r.fulfill({ json: { contactUrl: '', termsUrl: '', privacyUrl: '', feedbackUrl: '', guideUrl: '', recipientAllowlist: true, singpassVerifiedEmail: false, demo: on } }),
  );
  await page.route('/api/auth/session', (r) =>
    signedIn
      ? r.fulfill({ json: { user: { id: 1, email: EMAIL } }, headers: { 'x-session-idle-expires-at': String(Date.now() + 3_600_000), 'x-session-absolute-expires-at': String(Date.now() + 43_200_000) } })
      : r.fulfill({ status: 401, json: { code: 'unauthenticated', message: 'Sign in' } }),
  );
  await page.route('/api/campaigns?*', (r) => r.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20 } }));
}
const banner = (page: Page) => page.getByRole('region', { name: 'Demo notice' });

for (const width of [1280, 320]) {
  test.describe(`at ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test('login: banner first after the skip link, no masthead, the demo hint, then the code in the status line', async ({ page }) => {
      await demo(page);
      await page.route('/api/auth/otp', (r) => r.fulfill({ json: { email: EMAIL, expiresAt: Date.now() + 600_000, resendAfterSeconds: 30 } }));
      await page.route('/api/demo/otp?*', (r) => r.fulfill({ json: { code: 'K7QX2MPA' } }));
      await page.goto('/login');
      await expect(banner(page)).toHaveText(`Demo ${BANNER}`);
      await expect(page).toHaveTitle('Demo · Sign in · Postman');
      await expect(page.getByText('A Singapore Government Agency Website')).toHaveCount(0);
      await page.keyboard.press('Tab');
      await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
      const email = page.getByRole('textbox', { name: 'Email address' });
      await expect(email).toHaveAccessibleDescription('Use any name at example.gov.sg, for example tan.mei@example.gov.sg. Mail to it lands in the demo inbox.');
      await axe(page);
      // Nothing scrolls sideways (1.4.10).
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

      await email.fill(EMAIL);
      await page.getByRole('button', { name: 'Get code' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Enter your code' })).toBeVisible();
      await expect(page).toHaveTitle('Demo · Enter your code · Postman');
      await expect(page.getByRole('status').filter({ hasText: 'demo code' })).toHaveText('Your demo code is K7QX2MPA.');
      const code = page.getByRole('textbox', { name: 'Code' });
      await expect(code).toBeFocused();
      await expect(code).toHaveAccessibleDescription(/^No email is sent in the demo\. Your code is above\. It works until .+ SGT\. Your demo code is K7QX2MPA\.$/);
      await axe(page);
    });

    test('inbox: shared line, filter, problem rows, simulator hint; banner link hidden on the inbox', async ({ page }) => {
      await demo(page, { signedIn: true });
      await page.route('/api/demo/mail', (r) => r.fulfill({ json: { items: MAIL, more: true } }));
      await page.goto('/campaigns');
      await expect(banner(page).getByRole('link', { name: 'Open the demo inbox' })).toBeVisible();
      await banner(page).getByRole('link', { name: 'Open the demo inbox' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Demo inbox' })).toBeVisible();
      await expect(page).toHaveTitle('Demo · Demo inbox · Postman');
      await expect(banner(page).getByRole('link')).toHaveCount(0);
      await expect(page.getByText('Everyone testing the demo shares this inbox. It is wiped every night at 3:00 am SGT.')).toBeVisible();
      await expect(page.getByRole('row')).toHaveCount(width > 640 ? 5 : 4); // the head row is hidden when rows stack
      await expect(page.getByRole('row', { name: /bounce@simulator/ })).toContainText('Bounced');
      await expect(page.getByRole('row', { name: /complaint@simulator/ })).toContainText('Reported as spam');
      await expect(page.getByRole('row', { name: /lim\.wei/ })).toContainText('Transactional API');
      await expect(page.getByRole('row', { name: /tan\.mei/ })).toContainText('Flu jab (test)');
      await expect(page.getByText('Showing the newest 200.')).toBeVisible();
      await page.getByText('Try a bounce or a spam complaint').click();
      await expect(page.getByText('bounce@simulator.amazonses.com: shows as Bounced.')).toBeVisible();
      await axe(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

      await page.getByRole('searchbox', { name: 'Filter by recipient' }).fill('lim');
      await expect(page.getByRole('link', { name: 'Appointment reminder' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Your flu jab is due' })).toHaveCount(0);
      await page.getByRole('searchbox', { name: 'Filter by recipient' }).fill('nobody');
      await expect(page.getByText('No emails to an address with “nobody”.')).toBeVisible();
      await page.getByRole('button', { name: 'Clear filter' }).click();
      await expect(page.getByRole('searchbox', { name: 'Filter by recipient' })).toBeFocused();
    });

    test('one message: facts, the unsubscribe link beside the sandboxed frame, focus on the h1', async ({ page }) => {
      await demo(page, { signedIn: true });
      const m = MAIL[0]!;
      await page.route('/api/demo/mail', (r) => r.fulfill({ json: { items: MAIL, more: false } }));
      await page.route(`/api/demo/mail/${m.id}`, (r) =>
        r.fulfill({ json: { ...m, from: '"Health Promotion Board via Postman" <donotreply@postwoman-demo.invalid>', unsubscribeUrl: 'https://postwoman-demo.up.railway.app/unsubscribe?t=abc', hasHtml: true } }),
      );
      await page.route(`/api/demo/mail/${m.id}/html`, (r) => r.fulfill({ contentType: 'text/html', body: '<p>Dear Tan</p>' }));
      await page.goto('/demo/inbox');
      await page.getByRole('link', { name: 'Your flu jab is due' }).first().click();
      const h1 = page.getByRole('heading', { level: 1, name: 'Your flu jab is due' });
      await expect(h1).toBeFocused();
      await expect(page.locator('iframe[title="Email: Your flu jab is due"]')).toHaveAttribute('sandbox', '');
      await expect(page.getByRole('link', { name: 'Open the unsubscribe page (opens in a new tab)' })).toHaveAttribute('target', '_blank');
      await expect(page.locator('dl')).toContainText('Flu jab (test)');
      await axe(page);
      await page.getByRole('link', { name: 'Back to demo inbox' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Demo inbox' })).toBeVisible();
    });
  });
}

test('inbox states: empty, load failed (focused), a wiped message', async ({ page }) => {
  await demo(page, { signedIn: true });
  let fail = true;
  await page.route('/api/demo/mail', (r) => (fail ? r.fulfill({ status: 503, json: {} }) : r.fulfill({ json: { items: [], more: false } })));
  await page.goto('/demo/inbox');
  const error = page.getByRole('alert');
  await expect(error).toHaveText(/We couldn't load the demo inbox\./);
  await expect(page.locator('[data-slot="alert"]').filter({ hasText: "couldn't load" })).toBeFocused();
  fail = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('No emails yet. Send a test from a campaign, and it lands here.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to campaigns' })).toBeVisible();
  await page.goto('/demo/inbox/55555555-5555-4555-8555-555555555555');
  await expect(page.getByRole('heading', { level: 1, name: 'Email not found' })).toBeVisible();
  await expect(page.getByText('It may have been wiped. The demo is wiped every night at 3:00 am SGT.')).toBeVisible();
});

test('the reset sign-out note, and nothing demo with demo off', async ({ page }) => {
  await demo(page);
  await page.goto('/login?reason=other');
  await expect(page.getByRole('region', { name: 'Signed out' })).toHaveText('You were signed out. The demo wipes all data and sign-ins every night at 3:00 am SGT.');

  const off = await page.context().newPage();
  await demo(off, { signedIn: true, demo: false });
  await off.goto('/campaigns');
  await expect(off.getByRole('heading', { level: 1, name: 'Campaigns' })).toBeVisible();
  await expect(banner(off)).toHaveCount(0);
  await expect(off).toHaveTitle('Campaigns · Postman');
  await off.goto('/demo/inbox');
  await expect(off.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
});
