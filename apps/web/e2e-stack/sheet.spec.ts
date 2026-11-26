import { expect, test, type Page, type Request } from '@playwright/test';
import { signIn } from './signin.js';

// The message on the sheet before its editor loads (D-121 (1), FE-83): what the restyle (FE-85) must keep.
// The editor isn't fetched until used or hovered; the idle toolbar is the editor's own, inert; a read-only
// draft never loads it. Typing through the handoff is in compose.spec.ts.

const chunk = (r: Request) => /\/RichTextEditor[-.][^/]*$/.test(new URL(r.url()).pathname);
const toolbar = (page: Page) => page.getByRole('toolbar', { name: 'Message formatting' });
const body = (page: Page) => page.getByRole('textbox', { name: 'Message' });

/** A new draft, optionally with a body; returns its id. */
async function draft(page: Page, bodyHtml?: string) {
  const call = (method: 'POST' | 'PUT', path: string, data: unknown) => page.request.fetch(path, { method, data, headers: { 'x-postwoman-csrf': '1' } });
  const { id } = (await (await call('POST', '/api/campaigns', { name: `Sheet ${Date.now()}`, kind: 'standard' })).json()) as { id: number };
  if (bodyHtml !== undefined) await call('PUT', `/api/campaigns/${id}/message`, { version: 1, subject: 'Hello', bodyHtml });
  return id;
}

/** No idle preload and the pointer off the page, so only the officer's own use loads the editor. */
async function quiet(page: Page) {
  await page.addInitScript(() => (window.requestIdleCallback = () => 0));
  const fetched: string[] = [];
  page.on('request', (r) => chunk(r) && fetched.push(r.url()));
  return fetched;
}

test('the editor is fetched on first use, not with the page; the empty body shows its placeholder', async ({ page }) => {
  const fetched = await quiet(page);
  await signIn(page);
  await page.mouse.move(0, 0);
  await page.goto(`/campaigns/${await draft(page)}`);
  await expect(body(page)).toHaveText('Write your email. Type {{ to add a field from your file, like {{name}}.');
  await page.waitForTimeout(1500);
  expect(fetched, 'no editor chunk before use').toEqual([]);
  await body(page).focus();
  await expect(toolbar(page).getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'false'); // the editor's own
  expect(fetched.length).toBeGreaterThan(0);
});

test('pointing at the message preloads the editor without waking it', async ({ page }) => {
  const fetched = await quiet(page);
  await signIn(page);
  await page.mouse.move(0, 0);
  await page.goto(`/campaigns/${await draft(page, '<p>Start</p>')}`);
  await body(page).waitFor();
  await page.waitForTimeout(500);
  expect(fetched).toEqual([]);
  await body(page).hover();
  await expect.poll(() => fetched.length).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  // Still the idle toolbar: no pressed state until the officer uses it.
  const bold = toolbar(page).getByRole('button', { name: 'Bold' });
  await expect(bold).toBeVisible(); // so the next line can't pass on a missing button
  await expect(bold).not.toHaveAttribute('aria-pressed');
  await expect(body(page)).toHaveText('Start');
});

test("the idle toolbar is the editor's, in the same order, drawn inert; the idle body is a labelled textbox", async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>((done) => (release = done));
  await quiet(page);
  await page.route(/\/RichTextEditor[-.][^/]*$/, async (r) => (await held, r.continue()));
  await signIn(page);
  await page.mouse.move(0, 0);
  await page.goto(`/campaigns/${await draft(page, '<p>Dear {{name}},</p>')}`);
  const names = () => toolbar(page).getByRole('button').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
  await body(page).waitFor();
  const idle = await names();
  expect(idle).toHaveLength(18); // Attach file joined after Image (S-036)
  // Inert, never the unavailable look (checklist D-121 (1), J8): no pressed state, one Tab stop, and only Insert
  // field shows its real state (D-141): with no checked file, unavailable with the live button's reason.
  const reason = 'Choose recipients to see their fields, or type {{field}}';
  await expect(toolbar(page).locator('[aria-pressed]')).toHaveCount(0);
  await expect(toolbar(page).locator('[aria-disabled]')).toHaveCount(1);
  const insert = toolbar(page).getByRole('button', { name: 'Insert field' });
  await expect(insert).toHaveAttribute('aria-disabled', 'true');
  await expect(insert).toHaveAccessibleDescription(reason);
  await expect(toolbar(page).locator('button[tabindex="0"]')).toHaveCount(1);
  await expect(body(page)).toHaveAttribute('aria-multiline', 'true');
  await expect(body(page)).toHaveAttribute('tabindex', '0');
  await expect(body(page).locator('.field-token[data-field="name"]')).toBeVisible(); // fields drawn as the editor's chips

  await body(page).focus();
  release();
  await expect(toolbar(page).getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'false');
  expect(await names()).toEqual(idle);
  // The live Insert field says the same, so nothing flips on wake (D-141).
  await expect(insert).toHaveAttribute('aria-disabled', 'true');
  await expect(insert).toHaveAccessibleDescription(reason);
});

test('a read-only draft keeps the editor unloaded: no toolbar, aria-readonly, nothing fetched on focus', async ({ page, context }) => {
  const fetched = await quiet(page);
  await signIn(page);
  await page.mouse.move(0, 0);
  const id = await draft(page, '<p>Start</p>');
  await page.goto(`/campaigns/${id}`);
  await body(page).waitFor();
  // Another tab saves first, so this one goes read-only (draft.spec.ts covers the banner).
  const other = await context.newPage();
  await other.goto(`/campaigns/${id}`);
  const saved = other.waitForResponse((r) => r.request().method() === 'PUT' && r.status() === 200);
  await other.getByRole('textbox', { name: 'Subject' }).fill('From the other tab');
  await saved;
  await other.close();
  await page.getByRole('textbox', { name: 'Subject' }).fill('From this tab');
  await expect(page.getByRole('heading', { level: 2, name: 'This draft was changed somewhere else' })).toBeVisible();

  await expect(toolbar(page)).toHaveCount(0);
  await expect(body(page)).toHaveAttribute('aria-readonly', 'true');
  await expect(body(page)).toHaveAttribute('contenteditable', 'false');
  await body(page).focus();
  await page.keyboard.type('x');
  await page.waitForTimeout(500);
  await expect(body(page)).toHaveText('Start');
  expect(fetched).toEqual([]);
});

test('nothing in the toolbar moves when the editor wakes (D-133 (6))', async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>((done) => (release = done));
  await quiet(page);
  await page.route(/\/RichTextEditor[-.][^/]*$/, async (r) => (await held, r.continue()));
  await signIn(page);
  await page.mouse.move(0, 0);
  await page.goto(`/campaigns/${await draft(page, '<p>Start</p>')}`);
  await body(page).waitFor();
  // The page has settled (Send is there, fonts are in) before the idle boxes are measured.
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const boxes = () =>
    toolbar(page)
      .getByRole('button')
      .evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }));
  const idle = await boxes();
  await body(page).focus();
  release();
  await expect(toolbar(page).getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'false');
  expect(await boxes()).toEqual(idle);
});

test('an image from outside the allowed hosts: the flagged box before and after the editor loads, the flag, and Send held (S-033)', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => r.url().includes('evil.example') && asked.push(r.url()));
  await quiet(page);
  await signIn(page);
  await page.mouse.move(0, 0);
  await page.goto(`/campaigns/${await draft(page, '<p>Poster:</p><p><img src="https://evil.example/poster.png" alt="Poster"></p>')}`);
  const box = body(page).getByRole('img', { name: 'Image from evil.example, not allowed' });
  await expect(box).toBeVisible(); // the idle body
  const flag = page.locator('#msg-flag-message');
  await expect(flag).toHaveText(/^Replace the image from evil\.example\. Images can only come from .* at an address starting with https:\/\/\.$/);
  await expect(body(page)).toHaveAttribute('aria-describedby', 'msg-flag-message');
  await expect(page.getByText('Fix the flagged section first: Message.')).toBeVisible();
  await body(page).focus();
  await expect(toolbar(page).getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'false');
  await expect(box).toBeVisible(); // the live editor
  expect(asked).toEqual([]);
});
