import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

// S-031a in a real browser: keyboard, accessible names and axe. The screen-reader pass is manual
// (docs/rewrite/notes/fullstack-engineer-editor-s031a-checklist.md).

const toolbar = (page: Page) => page.getByRole('toolbar', { name: 'Message formatting' });
const text = (page: Page) => page.getByRole('textbox', { name: 'Message' });
const saved = (page: Page) => page.getByTestId('saved-html');
// After any entrance motion settles (the dialogs' sheet-in), so axe doesn't measure a fading colour.
const axe = async (page: Page) => (await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)))), expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]));

/** Replaces the content with typed text, caret at the end. */
async function type(page: Page, content: string) {
  await text(page).click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.type(content);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/editor');
  await expect(text(page)).toBeVisible();
});

test('no axe violations: page, open menu, open dialog', async ({ page }) => {
  await axe(page);
  await page.getByRole('button', { name: /^Text colour/ }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await axe(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Image' }).click();
  await expect(page.getByRole('dialog', { name: 'Add image' })).toBeVisible();
  await axe(page);
});

test('toolbar: one Tab stop, arrow keys, Home/End, then Tab into the text and Tab out of it', async ({ page }) => {
  const buttons = toolbar(page).locator('[data-tb]');
  await expect(toolbar(page).locator('[data-tb][tabindex="0"]')).toHaveCount(1);
  await page.locator('h1').click();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: /^Text style/ })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('button', { name: 'Italic' })).toBeFocused();
  await page.keyboard.press('End');
  await expect(buttons.last()).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(buttons.first()).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(buttons.last()).toBeFocused();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Tab');
  await expect(text(page)).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('button', { name: 'Italic' }), 'Shift+Tab returns to the last-used button').toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Next: Recipients' })).toBeFocused();
});

test('every toolbar button has a name; toggles have aria-pressed; unavailable ones say why', async ({ page }) => {
  const names = await toolbar(page).locator('[data-tb]').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
  expect(names).toEqual([
    'Text style: Normal text', 'Bold', 'Italic', 'Underline', 'Text colour: Default',
    'Align left', 'Align centre', 'Align right', 'Justify', 'Bulleted list', 'Numbered list',
    'Increase indent', 'Decrease indent', 'Link', 'Image', 'Table', 'Insert field',
  ]);
  await expect(page.getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'false');
  for (const name of ['Link', 'Image']) {
    await expect(page.getByRole('button', { name })).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(page.getByRole('button', { name })).not.toHaveAttribute('aria-pressed');
  }
  await expect(text(page)).toHaveAttribute('role', 'textbox');
  await expect(page.getByRole('button', { name: 'Increase indent' })).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('button', { name: 'Increase indent' })).toHaveAccessibleDescription('Put the cursor in a list to indent it');
});

test('Tab and Shift+Tab leave the editor from a nested list item and change nothing', async ({ page }) => {
  await type(page, 'one');
  await page.getByRole('button', { name: 'Bulleted list' }).click();
  await page.keyboard.press('Enter');
  await page.keyboard.type('two');
  await page.getByRole('button', { name: 'Increase indent' }).click();
  await expect(saved(page)).toHaveText('<ul><li>one<ul><li>two</li></ul></li></ul>');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Next: Recipients' })).toBeFocused();
  await text(page).getByText('two').click();
  await page.keyboard.press('Shift+Tab');
  await expect(toolbar(page).locator('[data-tb][tabindex="0"]')).toBeFocused();
  await expect(saved(page)).toHaveText('<ul><li>one<ul><li>two</li></ul></li></ul>');
  // The focused button's tooltip may cover others; a real pointer entering the toolbar hides it
  // (editor.css), but Playwright hit-tests before it moves the mouse, so move it first.
  const bar = (await toolbar(page).boundingBox())!;
  await page.mouse.move(bar.x + bar.width / 2, bar.y + 3);
  await page.getByRole('button', { name: 'Decrease indent' }).click();
  await expect(saved(page)).toHaveText('<ul><li>one</li><li>two</li></ul>');
});

test('fields read as "field: name", type in as tokens, and save as {{name}}', async ({ page }) => {
  await expect(text(page).getByRole('paragraph').first()).toHaveText('Dear field: {{name}},');
  console.log('Accessibility tree of the editor:\n' + (await text(page).ariaSnapshot()));
  await type(page, 'Hi {{ clinic }} and ');
  await expect(text(page).locator('[data-field="clinic"]')).toHaveAttribute('contenteditable', 'false');
  await page.getByRole('button', { name: 'Insert field' }).click();
  await page.getByRole('menuitem', { name: 'date' }).click();
  await expect(saved(page)).toHaveText('<p>Hi {{ clinic }} and {{date}}</p>');
  await expect(text(page)).toBeFocused();
  await expect(page.getByRole('status')).toHaveText('Field date inserted.');
  // Same field again: the status text is cleared and set again, so it is announced again.
  const changes = page.evaluate(() => new Promise<number>((done) => {
    let n = 0;
    new MutationObserver(() => n++).observe(document.querySelector('[role=status]')!, { childList: true, subtree: true, characterData: true });
    setTimeout(() => done(n), 500);
  }));
  await page.getByRole('button', { name: 'Insert field' }).click();
  await page.getByRole('menuitem', { name: 'date' }).click();
  expect(await changes).toBeGreaterThanOrEqual(2);
  await expect(page.getByRole('status')).toHaveText('Field date inserted.');
  await page.keyboard.press('Backspace');
  await expect(text(page).locator('[data-field="clinic"]')).toContainText('not in your recipients');
  // Backspace removes a whole token, never half of it.
  await page.keyboard.press('Backspace');
  await expect(saved(page)).toHaveText('<p>Hi {{ clinic }} and </p>');
});

test('tooltips show on keyboard focus, Escape hides them; name is not read twice', async ({ page }) => {
  await page.locator('h1').click();
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  const tip = page.locator('.rte-item:has(> button[aria-label="Bold"]) .rte-tip');
  await expect(tip).toBeVisible();
  await expect(tip).toHaveText(/^Bold \((Ctrl|Cmd)\+B\)$/);
  await expect(page.getByRole('button', { name: 'Bold' })).not.toHaveAttribute('title');
  await page.keyboard.press('Escape');
  await expect(tip).toBeHidden();
  await expect(page.getByRole('button', { name: 'Bold' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.rte-item:has(> button[aria-label="Italic"]) .rte-tip')).toBeVisible();
});

test('forced colours: pressed buttons still look different', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await type(page, 'x');
  const look = (name: string) => page.getByRole('button', { name }).evaluate((el) => getComputedStyle(el).outlineStyle + getComputedStyle(el).borderTopWidth);
  expect(await look('Align left')).not.toBe(await look('Align centre'));
});

test('Tab in an open menu closes it and moves to the text, changing nothing', async ({ page }) => {
  const before = await saved(page).textContent();
  await page.getByRole('button', { name: /^Text style/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(text(page)).toBeFocused();
  await expect(saved(page)).toHaveText(before!);
});

test('bold, italic, underline by button and shortcut', async ({ page }) => {
  await type(page, 'word');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+b');
  await page.getByRole('button', { name: 'Italic' }).click();
  await expect(page.getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Italic' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ControlOrMeta+u');
  await expect(saved(page)).toHaveText('<p><strong><em><u>word</u></em></strong></p>');
});

test('menus by keyboard: style and colour; Escape returns to the button', async ({ page }) => {
  await type(page, 'Title');
  const style = page.getByRole('button', { name: 'Text style: Normal text' });
  await style.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitemradio', { name: 'Normal text' })).toBeFocused();
  await expect(page.getByRole('menuitemradio', { name: 'Normal text' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(style).toBeFocused();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(saved(page)).toHaveText('<h1>Title</h1>');
  await expect(page.getByRole('button', { name: 'Text style: Large heading' }), 'focus stays on the button').toBeFocused();

  await text(page).click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.getByRole('button', { name: 'Text colour: Default' }).click();
  await page.getByRole('menuitemradio', { name: 'Dark red' }).click();
  await expect(saved(page)).toHaveText('<h1><span style="color:rgb(175, 63, 74);">Title</span></h1>');
  await expect(page.getByRole('button', { name: 'Text colour: Dark red' })).toBeVisible();
});

test('alignment and numbered lists', async ({ page }) => {
  await type(page, 'Centred');
  await page.getByRole('button', { name: 'Align centre' }).click();
  await expect(page.getByRole('button', { name: 'Align centre' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Align left' })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Numbered list' }).click();
  await expect(saved(page)).toHaveText('<ol><li style="text-align:center;">Centred</li></ol>');
});

test('link dialog: Ctrl/Cmd+K, field-only URL kept, bare host gets https, Escape cancels', async ({ page }) => {
  await type(page, 'Go ');
  await page.keyboard.press('ControlOrMeta+k');
  const dialog = page.getByRole('dialog', { name: 'Add link' });
  await expect(dialog.getByRole('textbox', { name: 'Link text' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(text(page)).toBeFocused();

  await page.keyboard.press('ControlOrMeta+k');
  await dialog.getByRole('button', { name: 'Insert link' }).click();
  await expect(dialog.getByRole('textbox', { name: 'Web address' })).toBeFocused();
  await expect(dialog.getByRole('textbox', { name: 'Web address' })).toHaveAccessibleDescription(/Enter a web address/);
  await dialog.getByRole('textbox', { name: 'Web address' }).fill('{{link}}');
  await dialog.getByRole('textbox', { name: 'Link text' }).fill('here');
  await page.keyboard.press('Enter');
  await expect(saved(page)).toHaveText('<p>Go <a href="{{link}}">here</a></p>');

  await page.keyboard.press('ControlOrMeta+a');
  await page.getByRole('button', { name: 'Link' }).click();
  await page.getByRole('dialog', { name: 'Edit link' }).getByRole('textbox', { name: 'Web address' }).fill('www.gov.sg');
  await page.keyboard.press('Enter');
  await expect(saved(page)).toHaveText('<p><a href="https://www.gov.sg">Go here</a></p>');
});

test('image dialog: allowed hosts only, alt text or decorative', async ({ page }) => {
  await type(page, 'Logo: ');
  await page.getByRole('button', { name: 'Image' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add image' });
  const src = dialog.getByRole('textbox', { name: 'Image address' });
  await src.fill('https://example.com/a.png');
  await dialog.getByRole('textbox', { name: 'Alt text' }).fill('Crest');
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await expect(src).toBeFocused();
  await expect(src).toHaveAttribute('aria-invalid', 'true');
  await expect(src).toHaveAccessibleDescription(/This image is on example\.com\. Images can only come from file\.go\.gov\.sg, .* or api\.postman\.gov\.sg, at an address starting with https:\/\/\.$/);
  // An allowed host over http: is refused too (S-033, D-134 (3)).
  await src.fill('http://file.go.gov.sg/crest.png');
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await expect(src).toHaveAccessibleDescription(/Enter the full image address, starting with https:\/\/\.$/);
  await src.fill('https://file.go.gov.sg/crest.png');
  await dialog.getByRole('textbox', { name: 'Alt text' }).fill('');
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await expect(dialog.getByRole('textbox', { name: 'Alt text' })).toBeFocused();
  await dialog.getByRole('checkbox', { name: /decorative/ }).check();
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await expect(saved(page)).toHaveText('<p>Logo: <img src="https://file.go.gov.sg/crest.png" alt width="100%" height="auto"></p>');
});

// FE-83: the dialog states FE-85 restyles. Each is modal, an empty or partial answer is an error on its field
// with focus there, and Cancel puts focus back where it was, changing nothing: the text after a click (toolbar
// clicks never take focus from it), the button after a key press.
const modal = (page: Page) => page.locator('dialog').evaluate((d) => d.matches(':modal'));

test('link dialog: modal, empty address is an error, Cancel after a click goes back to the text', async ({ page }) => {
  await type(page, 'Go ');
  const before = await saved(page).textContent();
  await page.getByRole('button', { name: 'Link' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add link' });
  expect(await modal(page)).toBe(true);
  await expect(dialog.getByRole('textbox', { name: 'Link text' })).toBeFocused();
  await expect(dialog.getByRole('textbox', { name: 'Link text' })).toHaveAccessibleDescription('Leave blank to show the address');
  await dialog.getByRole('button', { name: 'Insert link' }).click();
  const url = dialog.getByRole('textbox', { name: 'Web address' });
  await expect(url).toBeFocused();
  await expect(url).toHaveAttribute('aria-invalid', 'true');
  await expect(url).toHaveAccessibleDescription('Or a field, such as {{link}} Enter a web address or a field.');
  await axe(page);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(text(page)).toBeFocused();
  await expect(saved(page)).toHaveText(before!);
});

test('link dialog on a link: Edit link, Save link, Remove link', async ({ page }) => {
  await type(page, 'Go ');
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('dialog', { name: 'Add link' }).getByRole('textbox', { name: 'Web address' }).fill('https://www.gov.sg');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowLeft'); // caret inside the link: the dialog edits the whole link
  await page.keyboard.press('ControlOrMeta+k');
  const dialog = page.getByRole('dialog', { name: 'Edit link' });
  await expect(dialog.getByRole('textbox', { name: 'Link text' })).toHaveCount(0);
  await expect(dialog.getByRole('textbox', { name: 'Web address' })).toHaveValue('https://www.gov.sg');
  await expect(dialog.getByRole('textbox', { name: 'Web address' })).toBeFocused();
  await expect(dialog.getByRole('button', { name: 'Save link' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Remove link' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(saved(page)).toHaveText('<p>Go https://www.gov.sg</p>');
  await expect(text(page)).toBeFocused();
});

test('image dialog: modal, each error on its field, a field-only address, Escape after a key press goes back to the button', async ({ page }) => {
  await type(page, 'Logo: ');
  const before = await saved(page).textContent();
  await page.getByRole('button', { name: 'Image' }).focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Add image' });
  expect(await modal(page)).toBe(true);
  const src = dialog.getByRole('textbox', { name: 'Image address' });
  const alt = dialog.getByRole('textbox', { name: 'Alt text' });
  await expect(src).toBeFocused();
  await expect(src).toHaveAccessibleDescription('Upload the image to file.go.gov.sg and paste its link here');
  await expect(alt).toHaveAccessibleDescription("What the image shows, for people who can't see it");
  // Both empty: both fields say so, focus on the first.
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await expect(src).toBeFocused();
  await expect(src).toHaveAccessibleDescription(/Enter the image address\.$/);
  await expect(alt).toHaveAttribute('aria-invalid', 'true');
  await expect(alt).toHaveAccessibleDescription(/Describe the image, or tick "The image is decorative"\.$/);
  await axe(page);
  await src.fill('file.go.gov.sg/crest.png');
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await expect(src).toHaveAccessibleDescription(/Enter the full image address, starting with https:\/\/\.$/);
  // Decorative: the alt text field can't be used, and its error goes, since ticking is the fix (D-140 (1)).
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await expect(alt).toHaveAttribute('aria-invalid', 'true');
  await dialog.getByRole('checkbox', { name: 'The image is decorative (no alt text)' }).check();
  await expect(alt).toBeDisabled();
  await expect(alt).not.toHaveAttribute('aria-invalid');
  await expect(dialog.getByText(/Describe the image/)).toHaveCount(0);
  await dialog.getByRole('checkbox', { name: 'The image is decorative (no alt text)' }).uncheck();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Image' })).toBeFocused();
  await expect(saved(page)).toHaveText(before!);

  // A field as the whole address is allowed (legacy utils/image.ts), as is a link to the image.
  await page.getByRole('button', { name: 'Image' }).click();
  await src.fill('{{photo}}');
  await alt.fill('Your photo');
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(saved(page)).toHaveText('<p>Logo: <img src="{{photo}}" alt="Your photo" width="100%" height="auto"></p>');
  await expect(text(page)).toBeFocused();
});

test('an image from outside the allowed hosts shows as the flagged box, is never fetched, and is kept as written (S-033)', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => r.url().includes('evil.example') && asked.push(r.url()));
  await type(page, 'Logo: ');
  await text(page).evaluate((el) => {
    const data = new DataTransfer();
    data.setData('text/html', '<img src="https://evil.example/poster.png" alt="Poster">');
    data.setData('text/plain', '');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  const box = text(page).getByRole('img', { name: 'Image from evil.example, not allowed' });
  await expect(box).toBeVisible();
  await expect(box).toHaveText('Image from evil.example');
  await expect(saved(page)).toContainText('<img src="https://evil.example/poster.png" alt="Poster"');
  await axe(page);
  expect(asked).toEqual([]);
});

// S-031s finding 6 / T8: what the editor route adds over the home page, measured in Chromium.
// vite preview serves uncompressed, so gzip is computed here from the bytes the browser loaded.
test('editor route bundle size', async ({ browser }) => {
  const origins = new Set<string>();
  // `/` is the landing page signed out (S-100); the signed-in home is the campaign list, measured with a mocked session.
  const load = async (path: string, type: 'script' | 'stylesheet' | 'font', signedIn = true) => {
    const page = await browser.newPage();
    if (signedIn) {
      await page.route('/api/**', (r) => r.fulfill({ json: [] }));
      await page.route('/api/auth/session', (r) => r.fulfill({ json: { user: { id: 1, email: 'tan_ah_kow@agency.gov.sg' } } }));
    } else {
      await page.route('/api/auth/session', (r) => r.fulfill({ status: 401, json: { code: 'unauthenticated', message: '' } }));
    }
    const bodies = new Map<string, Buffer>();
    page.on('request', (r) => origins.add(new URL(r.url()).origin));
    page.on('response', async (r) => {
      if (r.request().resourceType() === type && r.status() === 200) bodies.set(new URL(r.url()).pathname, await r.body());
    });
    await page.goto(path, { waitUntil: 'networkidle' });
    await page.close();
    return bodies;
  };
  const scripts = (path: string) => load(path, 'script');
  const home = await scripts('/campaigns');
  const editor = await scripts('/editor');
  const added = [...editor].filter(([name]) => !home.has(name));
  const kb = (n: number) => `${(n / 1024).toFixed(1)} kB`;
  const rows = added.map(([name, body]) => `${name}: ${kb(body.length)} raw, ${kb(gzipSync(body).length)} gzip`);
  const gz = added.reduce((n, [, body]) => n + gzipSync(body).length, 0);
  const homeGz = [...home.values()].reduce((n, body) => n + gzipSync(body).length, 0);
  // D-075 / SA-22 K4: CSS and fonts have their own budgets. woff2 is already compressed, so fonts count raw.
  const cssGz = [...(await load('/campaigns', 'stylesheet')).values()].reduce((n, body) => n + gzipSync(body).length, 0);
  // D-111 (2): fonts on /login, where the wordmark and the h1 use every face a signed-out page loads.
  const fonts = [...(await load('/login', 'font', false)).values()].reduce((n, body) => n + body.length, 0);
  console.log(`Home page JS: ${kb(homeGz)} gzip, CSS: ${kb(cssGz)} gzip, fonts: ${kb(fonts)}\nEditor route adds:\n  ${rows.join('\n  ')}\n  total ${kb(gz)} gzip`);
  expect(added.length).toBeGreaterThan(0);
  // D-069 (4): the editor stays out of the home page; it loads with the editor route.
  expect(homeGz, 'home page JS, gzip (D-075)').toBeLessThan(150 * 1024);
  expect(cssGz, 'home page CSS, gzip (D-075)').toBeLessThan(15 * 1024);
  expect(fonts, 'home page fonts').toBeGreaterThan(0);
  expect(fonts, 'home page fonts (D-075)').toBeLessThan(150 * 1024);
  expect(gz, 'editor route JS, gzip').toBeGreaterThan(100 * 1024);
  // D-133 (8): the lazy editor chunk has its own cap, so S-132 can't grow it unseen.
  const chunk = added.filter(([name]) => /\/RichTextEditor-[^/]*\.js$/.test(name));
  expect(chunk, 'one RichTextEditor chunk').toHaveLength(1);
  expect(gzipSync(chunk[0]![1]).length, 'editor chunk, gzip (D-133 (8))').toBeLessThan(150 * 1024);
  // infra.md "Two budgets" (FE-144): signed out, `/` is the entry plus the landing chunk, which stays small and is
  // fetched only there (no modulepreload in the entry's HTML); its CSS comes with it, not in the shared index CSS.
  const landing = await load('/', 'script', false);
  const landingChunk = [...landing].filter(([name]) => /\/Landing-[^/]*\.js$/.test(name));
  expect(landingChunk, 'one Landing chunk').toHaveLength(1);
  const landingGz = gzipSync(landingChunk[0]![1]).length;
  const landingCss = [...(await load('/', 'stylesheet', false))].filter(([name]) => /\/Landing-[^/]*\.css$/.test(name));
  expect(landingCss, 'the landing CSS in its own file').toHaveLength(1);
  console.log(`Landing chunk: ${kb(landingGz)} gzip, CSS ${kb(gzipSync(landingCss[0]![1]).length)} gzip`);
  expect(landingGz, 'landing chunk, gzip (FE-144)').toBeLessThan(15 * 1024);
  expect(home.has(landingChunk[0]![0]), 'no landing chunk on the signed-in home').toBe(false);
  const html = await (await fetch(new URL('/', test.info().project.use.baseURL!))).text();
  expect(html, 'the landing chunk is not modulepreloaded').not.toMatch(/modulepreload[^>]*Landing-/);
  // SA-37 H4: no font CDN, remote stylesheet, image or analytics; every request stays on our origin.
  expect([...origins]).toEqual([new URL(test.info().project.use.baseURL!).origin]);
});

// SA J9: the /editor harness exists only in this test build, never in the default (production) one.
test('the default build has no /editor harness', async () => {
  const out = mkdtempSync(join(tmpdir(), 'pw-build-'));
  const env = { ...process.env };
  delete env.VITE_EDITOR_HARNESS;
  execFileSync('pnpm', ['exec', 'vite', 'build', '--outDir', out, '--logLevel', 'error'], { cwd: resolve(import.meta.dirname, '..'), env });
  const files = readdirSync(join(out, 'assets'));
  expect(files.some((f) => f.startsWith('EditorPage'))).toBe(false);
  const js = files.filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(out, 'assets', f), 'utf8')).join('');
  expect(js).not.toContain('EditorPage');
  expect(js).not.toContain('saved-html');
  // P-11: template() and cheerio stay on their own subpath, out of every web bundle (cheerio.load's option).
  expect(js, 'no cheerio in the web build').not.toContain('xmlMode');
  // D-115 (1), SA-37 H2: one family, the opsz cut only, in its three subsets; Inter and Fraunces gone.
  expect(files.filter((f) => f.endsWith('.woff2')).map((f) => f.replace(/-[\w-]{8}\.woff2$/, '')).sort()).toEqual(
    ['latin', 'latin-ext', 'vietnamese'].map((s) => `bricolage-grotesque-${s}-opsz-normal`).sort(),
  );
  // D-116, IE-37: Storybook is dev-only and never in the app bundle.
  expect(js.toLowerCase(), 'no Storybook in the web build').not.toContain('storybook');
  // D-121 (1): the editor chunk loads on first use, so the page never preloads it.
  expect(readFileSync(join(out, 'index.html'), 'utf8'), 'no modulepreload of the editor').not.toContain('RichTextEditor');
  rmSync(out, { recursive: true });
});
