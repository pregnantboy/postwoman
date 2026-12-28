import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { codeFor } from './signin.js';

const axe = async (page: Page) =>
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);

// S-010 happy path through the real stack: the code arrives in the fake SES sink (J13 copy).
test('sign in with an emailed code, land on the page asked for, sign out', async ({ page }) => {
  const email = `e2e-${Date.now()}@open.gov.sg`; // a fresh address, so per-email limits never bite

  // Signed out, `/` is the landing page (S-100); a signed-in page asks for sign-in and comes back after.
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Email citizens, safely and at scale.' })).toBeVisible();
  await page.goto('/campaigns');
  await expect(page).toHaveURL(/\/login\?next=%2Fcampaigns$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  await axe(page);

  // Masthead (D-077): only "How to identify" is the control; it shows the panel below the bar.
  const identify = page.getByRole('button', { name: 'How to identify' });
  await expect(identify).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('Secure websites use HTTPS')).toBeHidden();
  await identify.click();
  await expect(identify).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('Secure websites use HTTPS')).toBeVisible();
  const trusted = page.getByRole('link', { name: 'Trusted websites (opens in a new tab)' });
  await expect(trusted).toHaveAttribute('href', 'https://www.gov.sg/trusted-sites#govsites');
  await expect(trusted).toHaveAttribute('target', '_blank');
  await axe(page);
  await identify.click();
  await expect(page.getByText('Secure websites use HTTPS')).toBeHidden();

  const field = page.getByRole('textbox', { name: 'Email address' });
  await field.fill('someone@evilgov.sg');
  await page.getByRole('button', { name: 'Get code' }).click();
  await expect(page.getByRole('alert')).toHaveText('Use your .gov.sg work email. Postman is only for public officers.');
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
  await expect(page).toHaveURL(/\/campaigns$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Campaigns' })).toBeFocused();
  await expect(page.getByRole('banner').getByText(email)).toBeVisible();
  const cookie = (await page.context().cookies()).find((c) => c.name === '__Host-pw_sess');
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', path: '/' });
  await axe(page);

  await expect(page.getByRole('contentinfo')).toHaveCount(0); // the footer is the landing page's only

  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.locator('[data-slot="alert"]', { hasText: "You've signed out." })).toBeFocused();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Email citizens, safely and at scale.' })).toBeVisible();

  // Footer (D-077): these links, in this order, then "Built by" the OGP logo.
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByRole('navigation', { name: 'Footer' }).getByRole('link')).toHaveText(['Contact us', 'Terms of Use', 'Privacy Policy', 'Report Vulnerability']);
  await expect(footer.getByRole('link', { name: 'Contact us' })).toHaveAttribute('href', /^mailto:|^https:/);
  await expect(footer.getByRole('link', { name: 'Terms of Use' })).toHaveAttribute('href', 'https://go.gov.sg/postman-legal-tnc');
  await expect(footer.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', 'https://go.gov.sg/postman-privacy');
  await expect(footer.getByRole('link', { name: 'Report Vulnerability' })).toHaveAttribute('href', 'https://www.tech.gov.sg/report-vulnerability/');
  await expect(footer.getByRole('link', { name: 'Built by Open Government Products' })).toHaveAttribute('href', 'https://open.gov.sg');
});

test('S-100: the landing page sign-in sends the code and signs in to the campaign list', async ({ page }) => {
  const email = `e2e-land-${Date.now()}@open.gov.sg`;
  await page.goto('/');
  await axe(page);
  await page.getByRole('textbox', { name: 'Sign in with your .gov.sg email' }).fill(email);
  await page.getByRole('button', { name: 'Get code' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Code' })).toBeFocused();
  await page.getByRole('textbox', { name: 'Code' }).fill(await codeFor(email));
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/campaigns$/);
  await page.goto('/');
  await expect(page).toHaveURL(/\/campaigns$/);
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
  await expect(page.getByRole('status').filter({ hasText: 'We already sent' })).toHaveText('We already sent you a code. Use that one.');
  await expect(page.getByRole('textbox', { name: 'Code' })).toBeFocused();
  await expect(page.getByText(/It works until \d{1,2}:\d{2} [ap]m SGT\./)).toBeVisible(); // from the server, not guessed
  expect(await codeFor(email)).toBe(otp);
  await page.getByRole('textbox', { name: 'Code' }).fill(otp);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Campaigns' })).toBeFocused();
});
