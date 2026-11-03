import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';

// J13 sign-in states on the built app with the api mocked (FE-83): every copy line, focus rule and busy
// state the restyle (FE-84) must keep. The real-stack happy path, wrong code and "already sent" are in
// e2e-stack/login.spec.ts; layout in signin-layout.spec.ts.

const CONTACT = 'https://go.gov.sg/postman-contact-us';
const EMAIL = 'tan_ah_kow@agency.gov.sg';
const axe = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
const emailField = (page: Page) => page.getByRole('textbox', { name: 'Email address' });
const codeField = (page: Page) => page.getByRole('textbox', { name: 'Code' });
const alert = (page: Page) => page.getByRole('alert');
const sent = { email: EMAIL, expiresAt: Date.now() + 600_000, resendAfterSeconds: 30 };

test.beforeEach(async ({ page }) => {
  await page.route('/api/auth/config', (r) => r.fulfill({ json: { contactUrl: CONTACT, termsUrl: '', privacyUrl: '', feedbackUrl: '', recipientAllowlist: false } }));
});

/** A route answered only when `release()` is called, so the busy state can be looked at. */
function held(answer: (r: Route) => Promise<void>) {
  let release!: () => void;
  const gate = new Promise<void>((done) => (release = done));
  let calls = 0;
  const handler = async (r: Route) => (calls++, await gate, answer(r));
  return { handler, release: () => release(), calls: () => calls };
}

async function toCodeStep(page: Page, body = sent) {
  await page.route('/api/auth/otp', (r) => r.fulfill({ json: body }));
  await page.goto('/login');
  await emailField(page).fill(body.email);
  await page.getByRole('button', { name: 'Get code' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
}

/** The error is in the field's description, the field is marked invalid and keeps focus. */
async function fieldError(page: Page, field: Locator, text: string | RegExp) {
  await expect(alert(page)).toHaveText(text);
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  // Described by its hint and the error.
  const inner = text instanceof RegExp ? text.source.replace(/^\^|\$$/g, '') : text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await expect(field).toHaveAccessibleDescription(new RegExp(`\\S ${inner}`));
}

test('no autofocus on first load; titles follow the step', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  await expect(page).toHaveTitle(/^Sign in/);
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  await expect(emailField(page)).toHaveAccessibleDescription('Your .gov.sg email, for example name@agency.gov.sg');
  await expect(emailField(page)).toHaveAttribute('autocomplete', 'email');
  await toCodeStep(page);
  await expect(page).toHaveTitle(/^Check your email/);
});

test('email step: empty, not an email, not .gov.sg; each focused, invalid and described; a repeat is announced again', async ({ page }) => {
  let otp = 0;
  await page.route('/api/auth/otp', (r) => (otp++, r.fulfill({ json: sent })));
  await page.goto('/login');
  const getCode = page.getByRole('button', { name: 'Get code' });
  await getCode.click();
  await fieldError(page, emailField(page), 'Enter your email address.');
  const first = await alert(page).elementHandle();
  await getCode.click();
  // The same error again is a new alert element, so screen readers say it again.
  expect(await first!.evaluate((el) => el.isConnected)).toBe(false);
  await fieldError(page, emailField(page), 'Enter your email address.');
  await emailField(page).fill('tan ah kow@agency');
  await getCode.click();
  await fieldError(page, emailField(page), 'Enter an email address in the format name@agency.gov.sg.');
  await axe(page);
  await emailField(page).fill('someone@gov.sg.evil.com');
  await getCode.click();
  await fieldError(page, emailField(page), 'Use your .gov.sg work email. Postman is only for public officers.');
  expect(otp, 'nothing sent for an address the page can reject').toBe(0);
  // gov.sg itself, any subdomain, any case (D-052).
  await emailField(page).fill('  Someone@MOH.GOV.SG ');
  await getCode.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
  expect(otp).toBe(1);
});

test("the server's answers on the email step use J13's copy, in the same place", async ({ page }) => {
  await page.goto('/login');
  const cases: [number, object, string | RegExp][] = [
    [400, { code: 'invalid_email' }, 'Enter an email address in the format name@agency.gov.sg.'],
    [400, { code: 'not_gov_sg' }, 'Use your .gov.sg work email. Postman is only for public officers.'],
    [429, { code: 'rate_limited', retryAfterSeconds: 600 }, /^Too many tries\. Try again after \d{1,2}:\d{2} [ap]m SGT\.$/],
    [500, { code: 'internal' }, "We couldn't send the code. Try again in a few minutes. If it keeps happening, contact us."],
    [400, { code: 'something_new' }, "We couldn't send the code. Try again in a few minutes. If it keeps happening, contact us."],
  ];
  for (const [status, json, text] of cases) {
    await page.unroute('/api/auth/otp');
    await page.route('/api/auth/otp', (r) => r.fulfill({ status, json }));
    await emailField(page).fill(EMAIL);
    await page.getByRole('button', { name: 'Get code' }).click();
    await fieldError(page, emailField(page), text);
  }
  // "contact us" is the configured contact URL (D-058, WCAG 3.2.6).
  await expect(alert(page).getByRole('link', { name: 'contact us' })).toHaveAttribute('href', CONTACT);
  await axe(page);
  // No answer at all (offline, dropped): the same failure copy, never a stuck button.
  await page.unroute('/api/auth/otp');
  await page.route('/api/auth/otp', (r) => r.abort());
  await emailField(page).fill(EMAIL);
  await page.getByRole('button', { name: 'Get code' }).click();
  await fieldError(page, emailField(page), /^We couldn't send the code\./);
  await expect(page.getByRole('button', { name: 'Get code' })).not.toHaveAttribute('aria-disabled');
});

test('busy buttons stay focusable, say why, and ignore a second press', async ({ page }) => {
  const otp = held((r) => r.fulfill({ json: sent }));
  await page.route('/api/auth/otp', otp.handler);
  await page.goto('/login');
  await emailField(page).fill('someone@evilgov.sg');
  await emailField(page).press('Enter');
  await expect(alert(page)).toBeVisible();
  await emailField(page).fill(EMAIL);
  await emailField(page).press('Enter'); // Enter submits: a form, not a click handler
  const sending = page.getByRole('button', { name: 'Sending code…' });
  await expect(alert(page), 'the earlier answer goes when a request starts (D-138 (1))').toHaveCount(0);
  await expect(sending).toHaveAttribute('aria-disabled', 'true');
  await expect(sending).not.toHaveAttribute('disabled');
  await sending.focus();
  await expect(sending).toBeFocused();
  await sending.click({ force: true }); // force: Playwright won't click an aria-disabled button itself
  await axe(page);
  otp.release();
  await expect(codeField(page)).toBeFocused();
  expect(otp.calls()).toBe(1);

  const login = held((r) => r.fulfill({ status: 400, json: { code: 'otp_wrong', triesLeft: 4 } }));
  await page.route('/api/auth/login', login.handler);
  await codeField(page).fill('ABCD2345');
  await page.getByRole('button', { name: 'Sign in' }).click();
  const signingIn = page.getByRole('button', { name: 'Signing in…' });
  await expect(signingIn).toHaveAttribute('aria-disabled', 'true');
  await expect(alert(page)).toHaveCount(0);
  await signingIn.click({ force: true });
  await codeField(page).press('Enter');
  login.release();
  await fieldError(page, codeField(page), "That code didn't work. You have 4 more tries.");
  expect(login.calls()).toBe(1);
  await expect(page.getByRole('button', { name: 'Sign in' })).not.toHaveAttribute('aria-disabled');
});

test('code step: field set up for one-time codes; empty and wrong-length codes never reach the server', async ({ page }) => {
  await toCodeStep(page);
  const code = codeField(page);
  await expect(code).toBeFocused();
  await expect(code).toHaveAttribute('autocomplete', 'one-time-code');
  await expect(code).toHaveAttribute('autocapitalize', 'characters');
  await expect(code).toHaveAttribute('spellcheck', 'false');
  await expect(code).not.toHaveAttribute('maxlength'); // a pasted code with spaces must not be cut
  await expect(code).toHaveAccessibleDescription(new RegExp(`^We sent an 8-character code to ${EMAIL}\\. It works until \\d{1,2}:\\d{2} [ap]m SGT\\.$`));

  const bodies: string[] = [];
  await page.route('/api/auth/login', (r) => (bodies.push(r.request().postData()!), r.fulfill({ status: 400, json: { code: 'otp_wrong', triesLeft: 1 } })));
  // No auto-submit at 8 characters (WCAG 3.2.2).
  await code.pressSequentially('ABCD2345');
  await page.waitForTimeout(300);
  expect(bodies).toEqual([]);

  const signIn = page.getByRole('button', { name: 'Sign in' });
  await code.fill('');
  await signIn.click();
  await fieldError(page, code, 'Enter the code from your email.');
  for (const short of ['ABC234', 'ABCD23456', 'ABCD234O']) {
    // Too short, too long, or with a letter codes never use (I, O, 0, 1).
    await code.fill(short);
    await signIn.click();
    await fieldError(page, code, 'The code has 8 letters and numbers. Check your email and try again.');
  }
  await axe(page);
  expect(bodies).toEqual([]);

  // Spaces dropped and letters uppercased before sending; one try left reads "1 more try".
  await code.fill(' abcd 2345 ');
  await signIn.click();
  await fieldError(page, code, "That code didn't work. You have 1 more try.");
  expect(JSON.parse(bodies[0]!)).toEqual({ email: EMAIL, otp: 'ABCD2345' });
});

test("the server's answers on the code step use J13's copy", async ({ page }) => {
  await page.clock.install();
  await toCodeStep(page);
  const cases: [number, object, string | RegExp][] = [
    [400, { code: 'otp_expired' }, 'This code has expired or been tried too many times. Ask for a new code.'],
    [429, { code: 'rate_limited', retryAfterSeconds: 900 }, /^Too many tries\. Try again after \d{1,2}:\d{2} [ap]m SGT\.$/],
    [500, {}, "We couldn't sign you in. Try again in a few minutes. If it keeps happening, contact us."],
  ];
  for (const [status, json, text] of cases) {
    await page.unroute('/api/auth/login');
    await page.route('/api/auth/login', (r) => r.fulfill({ status, json }));
    await codeField(page).fill('ABCD2345');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await fieldError(page, codeField(page), text);
  }
  await expect(alert(page).getByRole('link', { name: 'contact us' })).toHaveAttribute('href', CONTACT);
  await axe(page);
  // A failed resend says "send", not "sign in", and stays on the code step.
  await page.unroute('/api/auth/otp');
  await page.route('/api/auth/otp', (r) => r.fulfill({ status: 503, json: {} }));
  await page.clock.fastForward(31_000);
  await page.getByRole('button', { name: 'Resend code' }).click();
  await fieldError(page, codeField(page), /^We couldn't send the code\./);
});

test("resend: waits the server's time, says why it's unavailable, announces the end and the new code", async ({ page }) => {
  await page.clock.install();
  await toCodeStep(page, { ...sent, resendAfterSeconds: 45 });
  const resend = page.getByRole('button', { name: 'Resend code' });
  // The wait is the server's 45 s, not a fixed 30 s, and the dimmed button points at the reason.
  const waiting = /^You can ask for a new code in 4[45] s$/;
  await expect(page.getByText(/You can ask for a new code in/)).toHaveText(waiting);
  await expect(resend).toHaveAttribute('aria-disabled', 'true');
  await expect(resend).toHaveAccessibleDescription(waiting);
  let otp = 0;
  await page.unroute('/api/auth/otp');
  await page.route('/api/auth/otp', (r) => (otp++, r.fulfill({ json: { ...sent, resendAfterSeconds: 30 } })));
  await resend.click({ force: true });
  expect(otp, 'no resend during the wait').toBe(0);
  // The ticking text isn't a live region; only the end is announced.
  await expect(page.getByRole('status').filter({ hasText: /\S/ })).toHaveCount(0);

  await page.clock.fastForward(45_000);
  await expect(page.getByRole('status').filter({ hasText: 'You can now ask for a new code.' })).toBeAttached();
  await expect(resend).not.toHaveAttribute('aria-disabled');
  await expect(page.getByText(/You can ask for a new code in/)).toHaveCount(0);

  await page.route('/api/auth/login', (r) => r.fulfill({ status: 400, json: { code: 'otp_expired' } }));
  await codeField(page).fill('ABCD2345');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(alert(page)).toBeVisible();
  await resend.click();
  expect(otp).toBe(1);
  await expect(page.getByRole('status').filter({ hasText: 'We sent a new code' })).toHaveText(`We sent a new code to ${EMAIL}. The earlier code no longer works.`);
  // Shown, not only heard, through the one live region (D-135 (1), J5).
  await expect(page.getByText(`We sent a new code to ${EMAIL}.`)).toBeVisible();
  await expect(page.getByRole('status')).toHaveCount(1);
  await expect(codeField(page)).toBeFocused();
  await expect(codeField(page)).toHaveValue('');
  await expect(alert(page)).toHaveCount(0); // the old error is cleared
  await expect(page.getByText('You can ask for a new code in 30 s')).toBeVisible();
});

test("an expiry the server didn't send isn't guessed", async ({ page }) => {
  await page.route('/api/auth/otp', (r) => r.fulfill({ status: 429, json: { code: 'otp_resend_wait', retryAfterSeconds: 20 } }));
  await page.goto('/login');
  await emailField(page).fill(EMAIL);
  await page.getByRole('button', { name: 'Get code' }).click();
  await expect(codeField(page)).toHaveAccessibleDescription(`We sent an 8-character code to ${EMAIL}.`);
  await expect(page.getByText(`We already sent a code to ${EMAIL}. Use that code, or ask for a new one when the wait ends.`)).toBeVisible();
  await expect(page.getByText('You can ask for a new code in 20 s')).toBeVisible();
});

test('"Use a different email" goes back with the address kept, focus in it, and no old error', async ({ page }) => {
  await toCodeStep(page);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(alert(page)).toHaveText('Enter the code from your email.');
  await page.getByRole('button', { name: 'Use a different email' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  await expect(emailField(page)).toBeFocused();
  await expect(emailField(page)).toHaveValue(EMAIL);
  await expect(alert(page)).toHaveCount(0);
  await expect(emailField(page)).not.toHaveAttribute('aria-invalid');
});

test('sign-out notices: J13 copy, focused first, above the form', async ({ page }) => {
  const notices = {
    idle: "You were signed out because you hadn't used Postman for 30 minutes. Your drafts are saved. Sign in to carry on.",
    absolute: 'You were signed out because sessions last 12 hours. Your drafts are saved. Sign in to carry on.',
    other: 'You were signed out. Sign in to carry on.',
    signed_out: "You've signed out.",
  };
  for (const [reason, text] of Object.entries(notices)) {
    await page.goto(`/login?reason=${reason}`);
    const notice = page.getByRole('region', { name: 'Signed out' });
    await expect(notice, reason).toHaveText(text);
    await expect(notice, reason).toBeFocused();
    // Read before the form: it comes first in the document.
    expect(await notice.evaluate((el) => !!(el.compareDocumentPosition(document.querySelector('form')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  }
  await axe(page);
  // Notices are only for a reason the page knows.
  await page.goto('/login?reason=bogus');
  await expect(page.locator('[data-slot="alert"]')).toHaveCount(0);
});
