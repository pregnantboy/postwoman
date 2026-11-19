import { mkdirSync, writeFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Screenshots of the S-132 surfaces for the visual review (UX-54), api mocked. Run on purpose only:
// SCREENSHOTS=1 pnpm --filter @postwoman/web exec playwright test e2e/s132-shots.spec.ts
// Each state at 1280×720 and 320 px wide (full page), plus its axe result. Into ux-review/ (gitignored).
test.skip(!process.env.SCREENSHOTS, 'screenshots only on request');
const dir = 'ux-review';
const EMAIL = 'tan_ah_kow@moh.gov.sg';
const sent = { email: EMAIL, expiresAt: Date.now() + 600_000, resendAfterSeconds: 30 };

/**
 * Fonts in, and any transition or entrance motion settled (not the busy spinner, which never ends), so no shot
 * catches a colour mid-change: buttons fade their colours, also when forced colours switch on.
 */
const settle = (page: Page) =>
  page.evaluate(() => Promise.all([document.fonts.ready, ...document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))]));

async function shoot(page: Page, name: string) {
  mkdirSync(dir, { recursive: true });
  await settle(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: `${dir}/s132-${name}-1280.png` });
  await page.emulateMedia({ forcedColors: 'active' });
  await settle(page);
  await page.screenshot({ path: `${dir}/s132-${name}-1280-forced-colors.png` });
  await page.emulateMedia({ forcedColors: 'none' });
  await page.setViewportSize({ width: 320, height: 720 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${name} reflows at 320 px` }).toBe(320);
  await page.screenshot({ path: `${dir}/s132-${name}-320.png`, fullPage: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  writeFileSync(`${dir}/s132-${name}-axe.json`, JSON.stringify(violations, null, 2));
  expect(violations.map((v) => v.id), name).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.route('/api/**', (r) => r.fulfill({ status: 404, json: {} }));
  await page.route('/api/auth/config', (r) => r.fulfill({ json: { contactUrl: 'https://go.gov.sg/postman-contact-us', termsUrl: 'https://go.gov.sg/postman-legal-tnc', privacyUrl: 'https://go.gov.sg/postman-privacy', feedbackUrl: '', recipientAllowlist: false } }));
});

const getCode = async (page: Page, email = EMAIL) => {
  await page.getByRole('textbox', { name: 'Email address' }).fill(email);
  await page.getByRole('button', { name: 'Get code' }).click();
};

test('sign-in: email step states', async ({ page }) => {
  await page.goto('/login');
  await shoot(page, 'signin-email');
  await page.getByRole('button', { name: 'Get code' }).click();
  await shoot(page, 'signin-email-empty');
  await getCode(page, 'tan_ah_kow@moh');
  await shoot(page, 'signin-email-format');
  await getCode(page, 'tan.ah.kow@gmail.com');
  await shoot(page, 'signin-email-not-gov');
  await page.route('/api/auth/otp', (r) => r.fulfill({ status: 503, json: {} }));
  await getCode(page);
  await expect(page.getByRole('alert')).toContainText("We couldn't send the code."); // the state's own answer, not the busy one
  await shoot(page, 'signin-send-failed');
  await page.unroute('/api/auth/otp');
  await page.route('/api/auth/otp', () => undefined); // never answers: the busy state
  await getCode(page);
  await shoot(page, 'signin-sending');
  for (const reason of ['idle', 'absolute', 'other', 'signed_out']) {
    await page.goto(`/login?reason=${reason}`);
    await shoot(page, `signin-notice-${reason}`);
  }
});

test('sign-in: code step states', async ({ page }) => {
  await page.clock.install();
  await page.route('/api/auth/otp', (r) => r.fulfill({ json: sent }));
  await page.goto('/login');
  await getCode(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
  await shoot(page, 'signin-code');
  const code = page.getByRole('textbox', { name: 'Code' });
  const signIn = page.getByRole('button', { name: 'Sign in' });
  await signIn.click();
  await shoot(page, 'signin-code-empty');
  await code.fill('K7Q4M2');
  await signIn.click();
  await shoot(page, 'signin-code-format');
  const answers: [string, number, object, string][] = [
    ['code-wrong', 400, { code: 'otp_wrong', triesLeft: 4 }, "That code didn't work."],
    ['code-expired', 400, { code: 'otp_expired' }, 'This code has expired'],
    ['rate-limited', 429, { code: 'rate_limited', retryAfterSeconds: 600 }, 'Too many tries.'],
    ['signin-failed', 500, {}, "We couldn't sign you in."],
  ];
  for (const [name, status, json, shown] of answers) {
    await page.unroute('/api/auth/login');
    await page.route('/api/auth/login', (r) => r.fulfill({ status, json }));
    await code.fill('k7q4m2px');
    await signIn.click();
    await expect(page.getByRole('alert')).toContainText(shown); // shot once this state's answer is drawn (UX-54)
    await shoot(page, `signin-${name}`);
  }
  await page.clock.fastForward(31_000);
  await code.fill('');
  await page.getByRole('button', { name: 'Use a different email' }).click();
  await getCode(page);
  await expect(page.getByText(/You can ask for a new code in/)).toBeVisible();
  await page.clock.fastForward(31_000);
  await expect(page.getByRole('button', { name: 'Resend code' })).not.toHaveAttribute('aria-disabled');
  await shoot(page, 'signin-code-ready');
  await page.getByRole('button', { name: 'Resend code' }).click();
  await expect(page.getByText(/We sent a new code/)).toBeVisible();
  await shoot(page, 'signin-resent');
  await page.unroute('/api/auth/login');
  await page.route('/api/auth/login', () => undefined);
  await code.fill('K7Q4M2PX');
  await signIn.click();
  await shoot(page, 'signin-signing-in');
});

test('sign-in: code already sent', async ({ page }) => {
  await page.route('/api/auth/otp', (r) => r.fulfill({ status: 429, json: { code: 'otp_resend_wait', retryAfterSeconds: 23, expiresAt: Date.now() + 500_000 } }));
  await page.goto('/login');
  await getCode(page);
  await expect(page.getByText('We already sent you a code. Use that one.')).toBeVisible();
  await shoot(page, 'signin-already-sent');
});

test('error pages', async ({ page }) => {
  const officer = { user: { id: 1, email: 'officer@example.gov.sg' } };
  await page.route('/api/auth/session', (r) => r.fulfill({ status: 401, json: {} }));
  await page.goto('/nope');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await shoot(page, 'errors-notfound-out');
  await page.unroute('/api/auth/session');
  await page.route('/api/auth/session', (r) => r.fulfill({ status: 503, json: {} }));
  await page.goto('/campaigns');
  await expect(page.getByRole('alert')).toBeVisible();
  await shoot(page, 'errors-session-error');
  await page.unroute('/api/auth/session');
  await page.route('/api/auth/session', (r) => r.fulfill({ json: officer }));
  await page.goto('/nope');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await shoot(page, 'errors-notfound-in');
  await page.route('/api/campaigns/7', (r) => r.fulfill({ status: 404, json: {} }));
  await page.goto('/campaigns/7');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await shoot(page, 'errors-campaign-missing');
  await page.route('/api/campaigns/8', (r) => r.fulfill({ status: 503, json: {} }));
  await page.goto('/campaigns/8');
  await expect(page.getByRole('alert')).toBeVisible();
  await shoot(page, 'errors-load-error');
  await page.route('/api/campaigns?*', (r) => r.fulfill({ json: { items: null } }));
  await page.goto('/campaigns');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await shoot(page, 'errors-error');
});

// The editor's own states on the /editor harness (test build only). The sheet (idle toolbar, Loading editor…,
// the flag above the body) is shot on the campaign page in e2e-stack/screenshots.spec.ts.
test('editor: toolbar, menus and dialogs', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const text = page.getByRole('textbox', { name: 'Message' });
  const dialog = page.getByRole('dialog');
  const open = async (name: string) => {
    await page.keyboard.press('Escape');
    await text.click();
    await page.getByRole('button', { name, exact: true }).click();
    await expect(dialog).toBeVisible();
  };
  await page.goto('/editor');
  // The harness's saved-HTML readout is one long line; wrapped so the page reflows at 320 like the app.
  await page.addStyleTag({ content: 'pre { white-space: pre-wrap; word-break: break-all; }' });
  await text.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+b');
  await page.getByRole('button', { name: 'Bold' }).focus();
  await shoot(page, 'editor-toolbar');
  await page.getByRole('button', { name: 'Increase indent' }).focus();
  await shoot(page, 'editor-unavailable-tip');
  await page.getByRole('button', { name: /^Text style/ }).click();
  await shoot(page, 'editor-menu-style');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Text colour/ }).click();
  await shoot(page, 'editor-menu-colour');
  await page.keyboard.press('Escape');

  await text.click();
  await page.keyboard.press('End');
  await open('Link');
  await shoot(page, 'editor-link-add');
  await dialog.getByRole('button', { name: 'Insert link' }).click();
  await shoot(page, 'editor-link-error');
  await dialog.getByRole('textbox', { name: 'Web address' }).fill('https://www.healthhub.sg');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ControlOrMeta+k');
  await expect(dialog).toBeVisible();
  await shoot(page, 'editor-link-edit');

  await open('Image');
  await shoot(page, 'editor-image-add');
  const src = dialog.getByRole('textbox', { name: 'Image address' });
  await src.fill('https://evil.example/poster.png');
  await dialog.getByRole('textbox', { name: 'Alt text' }).fill('Flu jab poster');
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await shoot(page, 'editor-image-host');
  await src.fill('flu-poster.png');
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await shoot(page, 'editor-image-format');
  await src.fill('https://file.go.gov.sg/flu-poster-2026.png');
  await dialog.getByRole('textbox', { name: 'Alt text' }).fill('');
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await shoot(page, 'editor-image-alt');
  await dialog.getByRole('checkbox', { name: /decorative/ }).check();
  await expect(dialog.getByRole('textbox', { name: 'Alt text' })).toHaveAttribute('aria-disabled', 'true');
  await shoot(page, 'editor-image-decorative');

  await page.keyboard.press('Escape');
  await text.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.type('Clinic hours');
  await page.getByRole('button', { name: 'Table', exact: true }).click();
  await expect(dialog).toBeVisible();
  await shoot(page, 'editor-table-add');
  await dialog.getByRole('spinbutton', { name: 'Rows' }).fill('30');
  await dialog.getByRole('button', { name: 'Insert table' }).click();
  await shoot(page, 'editor-table-error');
  await dialog.getByRole('spinbutton', { name: 'Rows' }).fill('3');
  await dialog.getByRole('button', { name: 'Insert table' }).click();
  await expect(page.getByRole('group', { name: 'Table' })).toBeVisible();
  await shoot(page, 'editor-toolbar-table');

  await text.evaluate((el) => {
    const data = new DataTransfer();
    data.setData('text/html', '<p><img src="https://evil.example/poster.png" alt="Poster"></p>');
    data.setData('text/plain', '');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await shoot(page, 'editor-image-flagged-box');
});
