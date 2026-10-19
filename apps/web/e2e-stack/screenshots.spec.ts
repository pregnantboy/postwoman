import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { codeFor } from './signin.js';

// Screenshots of every restyled page for the visual review (UX-22). Run on purpose only:
// SCREENSHOTS=1 pnpm --filter @postwoman/web e2e:stack e2e-stack/screenshots.spec.ts
test.skip(!process.env.SCREENSHOTS, 'screenshots only on request');
const out = (name: string) => `test-results-stack/screenshots/${name}.png`;

test('sign-in, list, create, message, review, conflict, timeout', async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/login?reason=idle');
  await page.screenshot({ path: out('01-sign-in-after-idle'), fullPage: true });
  const email = `shots-${Date.now()}@open.gov.sg`;
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email address' }).fill('someone@evilgov.sg');
  await page.getByRole('button', { name: 'Get code' }).click();
  await page.screenshot({ path: out('02-sign-in-error'), fullPage: true });
  await page.getByRole('textbox', { name: 'Email address' }).fill(email);
  await page.getByRole('button', { name: 'Get code' }).click();
  await page.getByRole('heading', { name: 'Check your email' }).waitFor();
  await page.screenshot({ path: out('03-code-step'), fullPage: true });
  await page.getByRole('textbox', { name: 'Code' }).fill(await codeFor(email));
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { level: 2, name: 'Your campaigns will appear here' }).waitFor();
  await page.screenshot({ path: out('04-campaigns-first-use'), fullPage: true });

  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await page.screenshot({ path: out('05-create-dialog-error'), fullPage: true });
  await page.getByRole('textbox', { name: 'Campaign name' }).fill('Flu jab reminder, Oct 2026');
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('heading', { level: 1, name: 'Message' }).waitFor();
  await page.getByRole('textbox', { name: 'Sender name' }).fill('Ministry of Health');
  await page.getByRole('textbox', { name: 'Subject' }).fill('Your free flu jab is ready');
  await page.getByRole('textbox', { name: 'Message' }).click();
  await page.keyboard.type('Dear residents, your flu vaccination is ready.');
  await expect(page.getByText(/^Saved at /)).toBeVisible();
  await page.screenshot({ path: out('06-message-step'), fullPage: true });

  await page.getByRole('navigation', { name: 'Campaign steps' }).getByRole('link', { name: 'Review and send' }).click();
  await page.getByRole('heading', { level: 2, name: /things? to fix/ }).waitFor();
  await page.screenshot({ path: out('07-review-blockers'), fullPage: true });

  for (let i = 2; i <= 12; i++) {
    await page.goto('/campaigns');
    await page.getByRole('button', { name: 'Create campaign' }).click();
    await page.getByRole('textbox', { name: 'Campaign name' }).fill(`Campaign ${i}`);
    if (i % 3 === 0) await page.getByRole('radio', { name: 'Password-protected email' }).check();
    await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
    await page.getByRole('heading', { level: 1, name: 'Message' }).waitFor();
  }
  await page.goto('/campaigns');
  await page.getByText(/^Showing 1 to 10 of/).waitFor();
  await page.screenshot({ path: out('08-campaigns-list'), fullPage: true });

  await page.goto('/campaigns?q=Flu');
  await page.getByRole('link', { name: 'Flu jab reminder, Oct 2026' }).click();
  await page.getByRole('heading', { level: 1, name: 'Message' }).waitFor();
  const other = await context.newPage();
  await other.goto(page.url());
  await other.getByRole('textbox', { name: 'Subject' }).fill('From the other tab');
  await expect(other.getByText(/^Saved at /)).toBeVisible();
  await page.getByRole('textbox', { name: 'Subject' }).fill('From this tab');
  await page.getByRole('heading', { level: 2, name: 'This draft was changed somewhere else' }).waitFor();
  await page.screenshot({ path: out('09-conflict'), fullPage: true });

  // Age the session in Redis to 28.5 minutes idle; the page warns on its next check.
  const id = (await context.cookies()).find((c) => c.name === '__Host-pw_sess')!.value;
  const key = `sess:${createHash('sha256').update(id).digest('hex')}`;
  execSync(`docker compose exec -T redis redis-cli HSET ${key} s ${Date.now() - 28.5 * 60_000}`, { cwd: '../..' });
  // A draft page: none of its loads count as activity (D-059), so the aged session stays aged.
  const draftUrl = page.url();
  await page.close();
  await other.goto(draftUrl);
  await other.getByRole('alertdialog').waitFor({ timeout: 15_000 });
  await other.screenshot({ path: out('10-idle-warning'), fullPage: true });
});
