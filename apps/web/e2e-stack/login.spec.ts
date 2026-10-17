import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// S-010 happy path through the real stack: the code arrives in the fake SES sink (J13 copy).
const SINK = process.env.MAIL_SINK_URL ?? 'http://127.0.0.1:8005';
const axe = async (page: Page) =>
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);

async function codeFor(email: string): Promise<string> {
  const messages = (await (await fetch(`${SINK}/messages`)).json()) as { to: string[]; html: string; receivedAt: string }[];
  const mine = messages.filter((m) => m.to.includes(email)).sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
  return /<b>([A-Z2-9]{8})<\/b>/.exec(mine.at(-1)?.html ?? '')?.[1] ?? '';
}

test('sign in with an emailed code, land on the page asked for, sign out', async ({ page }) => {
  const email = `e2e-${Date.now()}@open.gov.sg`; // a fresh address, so per-email limits never bite

  await page.goto('/');
  await expect(page).toHaveURL(/\/login\?next=%2F$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  await axe(page);

  const field = page.getByRole('textbox', { name: 'Email address' });
  await field.fill('someone@evilgov.sg');
  await page.getByRole('button', { name: 'Get code' }).click();
  await expect(page.getByRole('alert')).toHaveText('Use your .gov.sg work email. Postwoman is only for public officers.');
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('aria-invalid', 'true');

  await field.fill(email);
  await page.getByRole('button', { name: 'Get code' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
  const code = page.getByRole('textbox', { name: 'Code' });
  await expect(code).toBeFocused();
  await expect(page.getByText(`We sent an 8-character code to ${email}.`)).toBeVisible();
  await expect(page.getByText(/You can ask for a new code in \d+ s/)).toBeVisible();
  await axe(page);

  await code.fill('AAAAAAAA');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText("That code didn't work. You have 3 more tries.");

  const otp = await codeFor(email);
  await code.fill(`${otp.slice(0, 4).toLowerCase()} ${otp.slice(4)}`); // pasted with a space
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeFocused();
  await expect(page.getByText(`Signed in as ${email}.`)).toBeVisible();
  const cookie = (await page.context().cookies()).find((c) => c.name === '__Host-pw_sess');
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', path: '/' });
  await axe(page);

  await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Contact us' })).toHaveAttribute('href', /^mailto:|^https:/);

  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByText("You've signed out.")).toBeFocused();
  await page.goto('/');
  await expect(page).toHaveURL(/\/login\?next=%2F$/);
});

test('same address again during the resend wait: no new mail, the earlier code still works', async ({ page }) => {
  const email = `e2e-wait-${Date.now()}@open.gov.sg`;
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email address' }).fill(email);
  await page.getByRole('button', { name: 'Get code' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
  const otp = await codeFor(email);

  await page.reload(); // the page forgets the code's expiry
  await page.getByRole('textbox', { name: 'Email address' }).fill(email);
  await page.getByRole('button', { name: 'Get code' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'We already sent a code' })).toHaveText(
    `We already sent a code to ${email}. Use that code, or ask for a new one when the wait ends.`,
  );
  await expect(page.getByRole('textbox', { name: 'Code' })).toBeFocused();
  await expect(page.getByText(/It works until \d{1,2}:\d{2} [ap]m\./)).toBeVisible(); // from the server, not guessed
  expect(await codeFor(email)).toBe(otp);
  await page.getByRole('textbox', { name: 'Code' }).fill(otp);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeFocused();
});
