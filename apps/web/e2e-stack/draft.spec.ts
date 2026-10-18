import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';

// S-023: free step navigation, Review blockers with links, no lost edits on reload, and the
// version conflict when another tab saved first (D-064, J2, J5).
const axe = async (page: Page) =>
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);

async function newDraft(page: Page, name: string) {
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Message' })).toBeFocused();
  return page.url();
}

test('any step opens; Review lists every blocker and each link focuses its field', async ({ page }) => {
  await signIn(page);
  await newDraft(page, 'Steps');
  await page.getByRole('navigation', { name: 'Campaign steps' }).getByRole('link', { name: 'Review and send' }).click();
  await expect(page).toHaveTitle('Review and send · Steps · Postwoman');
  // Focus goes to the blocker summary (it opens with blockers); without them it would be the h1.
  const summary = page.getByRole('heading', { level: 2, name: '5 things to fix before you can send' });
  await expect(summary).toBeVisible();
  await expect(page.locator('.error-summary')).toBeFocused();
  for (const text of ['Add a sender name', 'Add a subject', 'Write your message', 'Choose recipients', 'Send a test email']) {
    await expect(page.getByRole('link', { name: text })).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Send now' })).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByText('Fix the 5 items above first.')).toBeVisible();
  await axe(page);

  await page.getByRole('link', { name: 'Add a subject' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Message' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Subject' })).toBeFocused();
  await expect(page.getByText('Add a subject.', { exact: true })).toBeVisible(); // the field's own error, same words
  await expect(page.getByRole('textbox', { name: 'Subject' })).toHaveAttribute('aria-invalid', 'true');
  await page.keyboard.type('Hello');
  await page.getByRole('navigation', { name: 'Campaign steps' }).getByRole('link', { name: 'Review and send' }).click();
  await expect(page.getByRole('heading', { level: 2, name: '4 things to fix before you can send' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Campaign steps' }).getByRole('link', { name: 'Recipients' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Recipients' })).toBeFocused(); // step change moves focus (2.4.3)
});

test('an edit made just before a reload is not lost', async ({ page }) => {
  await signIn(page);
  await newDraft(page, 'Reload');
  await page.getByRole('textbox', { name: 'Subject' }).fill('Typed then reloaded at once');
  page.on('dialog', (d) => void d.accept()); // the browser's own "leave site?" warning
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Subject' })).toHaveValue('Typed then reloaded at once');
  await expect(page.getByText(/^Saved at /)).toBeVisible(); // restored edits go to the server
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Subject' })).toHaveValue('Typed then reloaded at once');
});

test('another tab saved first: nothing is overwritten, the officer copies and loads the latest', async ({ page, context }) => {
  await signIn(page);
  const url = await newDraft(page, 'Two tabs');
  const other = await context.newPage();
  await other.goto(url);
  await other.getByRole('textbox', { name: 'Subject' }).fill('From the other tab');
  await expect(other.getByText(/^Saved at /)).toBeVisible();

  await page.getByRole('textbox', { name: 'Subject' }).fill('From this tab');
  const banner = page.getByRole('heading', { level: 2, name: 'This draft was changed somewhere else' });
  await expect(banner).toBeVisible();
  await expect(page.locator('.notice')).toBeFocused();
  await expect(page.getByRole('textbox', { name: 'Subject' })).toHaveAttribute('readonly', '');
  const panel = page.getByRole('region', { name: 'Your unsaved changes' });
  await expect(panel).toContainText('From this tab');
  await expect(panel.getByRole('button', { name: 'Copy subject' })).toBeVisible();
  await axe(page);

  await page.getByRole('button', { name: 'Load the latest version' }).click();
  await expect(page.getByRole('textbox', { name: 'Subject' })).toHaveValue('From the other tab');
  await expect(page.getByRole('textbox', { name: 'Subject' })).not.toHaveAttribute('readonly', '');
  await expect(page.getByRole('heading', { level: 1, name: 'Message' })).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: 'Loaded the version saved at' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Your earlier changes (not saved)' })).toContainText('From this tab');
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('region', { name: 'Your earlier changes (not saved)' })).toBeHidden();

  await page.getByRole('textbox', { name: 'Subject' }).fill('Merged by hand');
  await expect(page.getByText(/^Saved at /)).toBeVisible();
});

test('edits restored after a reload keep their base version, so a newer save elsewhere is not overwritten (SA I7)', async ({ page, context }) => {
  await signIn(page);
  const url = await newDraft(page, 'Restore vs other tab');
  // Tab A's saves fail, so its edit stays unsaved (in sessionStorage, based on version 1).
  await page.route('**/api/campaigns/*/message', (r) => r.abort());
  await page.getByRole('textbox', { name: 'Subject' }).fill('Typed in A');
  await expect(page.getByText("We couldn't save your changes. Check your connection.")).toBeVisible();

  const b = await context.newPage();
  await b.goto(url);
  await b.getByRole('textbox', { name: 'Subject' }).fill('Saved in B');
  await expect(b.getByText(/^Saved at /)).toBeVisible();

  await page.unroute('**/api/campaigns/*/message');
  page.on('dialog', (d) => void d.accept());
  await page.reload();
  await expect(page.getByRole('heading', { level: 2, name: 'This draft was changed somewhere else' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Your unsaved changes' })).toContainText('Typed in A');
  await page.getByRole('button', { name: 'Load the latest version' }).click();
  await expect(page.getByRole('textbox', { name: 'Subject' })).toHaveValue('Saved in B');
});
