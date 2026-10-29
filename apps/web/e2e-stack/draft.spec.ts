import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './signin.js';

// S-023 on the campaign page (D-090, D-093..D-096): sections flag what's left and the Send reason
// agrees; From saves explicitly; the Message view autosaves; no lost edits on reload; the version
// conflict when another tab saved first (D-064, J2).
const axe = async (page: Page) =>
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        // axe can't run inside the preview's script-less sandbox and would wait there until the test
        // times out; the email itself is checked by the theme tests (accessibility.md §3).
        .exclude('iframe[title="Email preview"]')
        .analyze()
    ).violations,
  ).toEqual([]);

/** Creates a draft (it lands on its campaign page) and opens the Message view; returns the view's URL. */
async function newDraft(page: Page, name: string) {
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeFocused();
  await page.getByRole('link', { name: 'Write message' }).click();
  await expect(page.getByRole('textbox', { name: 'Subject' })).toBeFocused();
  return page.url();
}
const section = (page: Page, name: string) => page.getByRole('heading', { level: 2, name: new RegExp(`^${name} `) });

test('campaign page: To do sections, the Send reason, From saved in place, Message and back', async ({ page }) => {
  await signIn(page);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill('Steps');
  await page.getByRole('dialog').getByRole('button', { name: 'Create campaign' }).click();
  await expect(page).toHaveTitle('Steps · Postman');
  await expect(page.getByRole('heading', { level: 1, name: 'Steps' })).toBeFocused();
  await expect(page.getByText(/^Draft created at \d{1,2}:\d{2} [ap]m$/)).toBeVisible(); // the save line is always there (UX-31 L1)
  // A new draft is "To do" everywhere, not red (D-093 (1)); a test is only recommended (D-106).
  for (const name of ['To', 'From', 'Message']) await expect(section(page, name)).toHaveText(`${name} To do`);
  await expect(section(page, 'Test')).toHaveText('Test Recommended');
  const send = page.getByRole('button', { name: 'Send', exact: true });
  await expect(send).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByText('To send: add recipients, a sender name and a message.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send a test' }).first()).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByText('Write a subject and message first.')).toBeVisible();
  await expect(page.getByText(/Your email will appear here/)).toBeVisible();
  await axe(page);
  // An unavailable Send moves focus to the first section left to do (D-093 (3)). Pressed from the
  // keyboard: Playwright won't click an aria-disabled button, though people can activate it.
  await send.focus();
  await page.keyboard.press('Enter');
  await expect(section(page, 'To')).toBeFocused();

  // From: Edit opens in place; Save validates, saves, closes, says so, and returns focus (D-095).
  await page.getByRole('button', { name: 'Add sender' }).click();
  await expect(page.getByRole('textbox', { name: 'Sender name' })).toBeFocused();
  await page.getByRole('textbox', { name: 'Sender name' }).fill('MOH!');
  await page.getByRole('textbox', { name: 'Replies go to' }).fill('help@moh');
  await expect(page.getByText('Save or cancel your changes to From first.')).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Sender name can only use letters, numbers, spaces, dashes (-) and underscores (_).')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Sender name' })).toBeFocused();
  await expect(page.getByRole('textbox', { name: 'Sender name' })).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('textbox', { name: 'Replies go to' })).toHaveAttribute('aria-invalid', 'true');
  // Escape cancels: nothing is saved and focus goes back to the button.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Add sender' })).toBeFocused();
  await expect(section(page, 'From')).toHaveText('From To do');
  await page.getByRole('button', { name: 'Add sender' }).click();
  await page.getByRole('textbox', { name: 'Sender name' }).fill('Ministry of Health');
  await expect(page.getByText('Recipients see: Ministry of Health via Postman')).toBeVisible();
  // Leaving with unsaved From changes asks first (D-095).
  await page.getByRole('link', { name: 'Write message' }).click();
  await expect(page.getByRole('alertdialog', { name: 'Leave without saving?' })).toBeVisible();
  await page.getByRole('button', { name: 'Stay on this page' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: 'Edit sender' })).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: 'Sender saved.' })).toBeAttached();
  await expect(section(page, 'From')).toHaveText('From Done');
  await expect(page.getByText(/^Ministry of Health via Postman · replies to /)).toBeVisible();

  // Message: its own view; subject and preview text autosave; Done returns focus to its section.
  await page.getByRole('link', { name: 'Write message' }).click();
  await expect(page).toHaveTitle('Message · Steps · Postman');
  await expect(page.getByRole('textbox', { name: 'Subject' })).toBeFocused();
  await page.keyboard.type('Hello {{name}}');
  await page.getByRole('textbox', { name: /^Preview text/ }).fill('Your jab is ready');
  await page.getByRole('textbox', { name: 'Message' }).click();
  await page.keyboard.type('Dear {{name}}');
  await expect(page.getByText(/^Saved at /)).toBeVisible();
  // No file yet, so no column list: {{name}} is a normal field token, not "unknown" (FieldToken; UX-31 M2).
  await expect(page.locator('.field-token[data-field="name"]')).toBeVisible();
  await expect(page.locator('.field-token.unknown')).toHaveCount(0);
  await axe(page);
  await page.getByRole('link', { name: 'Done' }).click();
  await expect(section(page, 'Message')).toBeFocused();
  await expect(section(page, 'Message')).toHaveText('Message Done');
  await expect(page.getByText('To send: add recipients.')).toBeVisible();
  // With fields and no file, the test waits for recipients (D-086), and the preview shows the fields.
  await expect(page.getByText('Add recipients first. Your message uses fields, so the test fills them from a recipient.')).toBeVisible();
  await expect(page.getByText('Fields show as {{name}} until you add recipients.', { exact: false })).toBeVisible();
  await expect(page.frameLocator('iframe[title="Email preview"]').locator('td.pw-body')).toContainText('Dear {{name}}');

  // Rename (D-096): a small dialog; the page title follows.
  await page.getByRole('button', { name: 'Rename campaign' }).click();
  await page.getByRole('textbox', { name: 'Campaign name' }).fill('Steps, renamed');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Steps, renamed' })).toBeVisible();
  await expect(page).toHaveTitle('Steps, renamed · Postman');
  // The old wizard URLs land on the page or the To view.
  await page.goto(page.url() + '/review');
  await expect(page.getByRole('heading', { level: 1, name: 'Steps, renamed' })).toBeVisible();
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
