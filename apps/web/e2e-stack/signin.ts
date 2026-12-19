import type { Page } from '@playwright/test';
import { ports } from '../ports.js';

const SINK = process.env.MAIL_SINK_URL ?? `http://127.0.0.1:${ports.ses}`;

/** Newest code mailed to `email` in the fake SES sink. */
export async function codeFor(email: string): Promise<string> {
  const messages = (await (await fetch(`${SINK}/messages`)).json()) as { to: string[]; html: string; receivedAt: string }[];
  const mine = messages.filter((m) => m.to.includes(email)).sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
  return /<b>([A-Z2-9]{8})<\/b>/.exec(mine.at(-1)?.html ?? '')?.[1] ?? '';
}

/** Signs a fresh officer in through the real login page; ends on the campaign list. */
export async function signIn(page: Page, email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@open.gov.sg`) {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email address' }).fill(email);
  await page.getByRole('button', { name: 'Get code' }).click();
  await page.getByRole('heading', { level: 1, name: 'Check your email' }).waitFor(); // the mail is in the sink by now
  await page.getByRole('textbox', { name: 'Code' }).fill(await codeFor(email));
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { level: 1, name: 'Campaigns' }).waitFor();
  return email;
}
