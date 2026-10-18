import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// S-031b in a real browser: TableToolbar (ux/components.md, wireframe 01 f8), paste, `{{` picker,
// list depth, image link. Screen-reader pass: docs/rewrite/notes/fullstack-engineer-editor-s031a-checklist.md.

const text = (page: Page) => page.getByRole('textbox', { name: 'Message' });
const saved = (page: Page) => page.getByTestId('saved-html');
const group = (page: Page) => page.getByRole('toolbar', { name: 'Message formatting' }).getByRole('group', { name: 'Table' });
const status = (page: Page) => page.getByRole('status');

async function type(page: Page, content: string) {
  await text(page).click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.type(content);
}

async function insertTable(page: Page, rows: number, cols: number) {
  await page.getByRole('button', { name: 'Table', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add table' });
  await dialog.getByRole('spinbutton', { name: 'Rows' }).fill(String(rows));
  await dialog.getByRole('spinbutton', { name: 'Columns' }).fill(String(cols));
  await dialog.getByRole('button', { name: 'Insert table' }).click();
  await expect(dialog).toHaveCount(0);
}

/**
 * Runs `fill`, then puts the caret right after `word` through the editor API. Setup only: mouse
 * clicks land unreliably in cells and End doesn't move the caret on macOS. The keys under test are
 * still pressed for real.
 */
async function caretAfter(page: Page, word: string, fill: () => Promise<void>) {
  await fill();
  await text(page).evaluate((el, word) => {
    const editor = (el as unknown as { editor: { state: { doc: { descendants: (f: (n: { isText: boolean; text?: string }, p: number) => void) => void } }; commands: { setTextSelection: (p: number) => void } } }).editor;
    let at = -1;
    editor.state.doc.descendants((n, p) => {
      if (at < 0 && n.isText && n.text === word) at = p + word.length;
    });
    editor.commands.setTextSelection(at);
  }, word);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/editor');
  await expect(text(page)).toBeVisible();
});

test('insert a table: caret in the first cell, Table group appears, no axe violations', async ({ page }) => {
  await expect(group(page)).toHaveCount(0);
  await type(page, 'Before');
  await insertTable(page, 2, 3);
  await expect(text(page)).toBeFocused();
  await page.keyboard.type('a1');
  await expect(saved(page)).toContainText(/<td style="[^"]*padding:0\.5rem; width:33\.333%;">a1<\/td>/);
  await expect(text(page).locator('tr')).toHaveCount(2);
  const names = await group(page).locator('[data-tb]').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
  expect(names).toEqual(['Add row above', 'Add row below', 'Add column left', 'Add column right', 'Delete row', 'Delete column', 'Header row', 'Merge cells', 'Split cell', 'Delete table']);
  await expect(page.getByRole('button', { name: 'Merge cells' })).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('button', { name: 'Merge cells' })).toHaveAccessibleDescription('Select 2 or more cells next to each other to merge');
  await expect(page.getByRole('button', { name: 'Split cell' })).toHaveAccessibleDescription('Put the cursor in a merged cell to split it');
  await expect(page.getByRole('button', { name: 'Header row' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: 'Table', exact: true })).toHaveAccessibleDescription("Tables can't go inside tables");
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
});

test('the Table group is in the toolbar arrow order, and Tab still leaves from a cell', async ({ page }) => {
  await type(page, '');
  await insertTable(page, 2, 2);
  await page.getByRole('button', { name: 'Insert field' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('button', { name: 'Add row above' })).toBeFocused();
  await page.keyboard.press('End');
  await expect(page.getByRole('button', { name: 'Delete table' })).toBeFocused();
  await text(page).locator('td').first().click();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Next: Recipients' })).toBeFocused();
  await expect(text(page).locator('tr')).toHaveCount(2);
});

test('Shift+Arrow selects cells and is announced; merge and split keep every word', async ({ page }) => {
  await type(page, '');
  await insertTable(page, 2, 3);
  await page.keyboard.type('one');
  await caretAfter(page, 'one', async () => {
    await page.keyboard.press('ArrowRight');
    await page.keyboard.type('two');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.type('three');
  });
  await page.keyboard.press('Shift+ArrowRight');
  await expect(status(page)).toHaveText('2 cells selected, row 1, columns 1 to 2.');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(status(page)).toHaveText('3 cells selected, row 1, columns 1 to 3.');
  await expect(page.getByRole('button', { name: 'Merge cells' })).not.toHaveAttribute('aria-disabled');
  await page.getByRole('button', { name: 'Merge cells' }).click();
  await expect(status(page)).toHaveText('Cells merged. Their text is now in one cell.');
  await expect(saved(page)).toContainText('colspan="3"');
  await expect(saved(page)).toContainText('one<br>two<br>three');
  await expect(page.getByRole('button', { name: 'Split cell' })).not.toHaveAttribute('aria-disabled');
  await page.getByRole('button', { name: 'Split cell' }).click();
  await expect(status(page)).toHaveText('Cell split into 3.');
  await expect(saved(page)).not.toContainText('colspan');
  await expect(saved(page)).toContainText('one<br>two<br>three');
});

test('header row toggles; header cells merge too (D-048)', async ({ page }) => {
  await type(page, '');
  await insertTable(page, 2, 2);
  await page.getByRole('button', { name: 'Header row' }).click();
  await expect(page.getByRole('button', { name: 'Header row' })).toHaveAttribute('aria-pressed', 'true');
  await expect(text(page).locator('th')).toHaveCount(2);
  await text(page).locator('th').first().click();
  await page.keyboard.press('Shift+ArrowRight');
  await page.getByRole('button', { name: 'Merge cells' }).click();
  await expect(saved(page)).toContainText('<th colspan="2"');
});

test('20×20 limit: add row and column are unavailable with the reason', async ({ page }) => {
  await type(page, '');
  await insertTable(page, 20, 20);
  for (const name of ['Add row above', 'Add row below', 'Add column left', 'Add column right']) {
    await expect(page.getByRole('button', { name })).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByRole('button', { name })).toHaveAccessibleDescription('Tables can have up to 20 rows and 20 columns');
  }
  await page.getByRole('button', { name: 'Add row below' }).click({ force: true }); // aria-disabled: does nothing
  await expect(text(page).locator('tr')).toHaveCount(20);
  await page.getByRole('button', { name: 'Table', exact: true }).focus();
  await page.getByRole('button', { name: 'Delete row' }).click();
  await expect(page.getByRole('button', { name: 'Add row below' })).not.toHaveAttribute('aria-disabled');
  await expect(page.getByRole('button', { name: 'Add column right' })).toHaveAttribute('aria-disabled', 'true');
});

test('table dialog rejects sizes outside 1 to 20', async ({ page }) => {
  await type(page, '');
  await page.getByRole('button', { name: 'Table', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add table' });
  await dialog.getByRole('spinbutton', { name: 'Rows' }).fill('21');
  await dialog.getByRole('button', { name: 'Insert table' }).click();
  await expect(dialog.getByRole('spinbutton', { name: 'Rows' })).toBeFocused();
  await expect(dialog.getByRole('spinbutton', { name: 'Rows' })).toHaveAccessibleDescription(/Enter a number from 1 to 20\./);
});

test('delete table: announced, focus to the text, Ctrl/Cmd+Z restores it', async ({ page }) => {
  await type(page, 'Keep');
  await insertTable(page, 2, 2);
  await page.keyboard.type('cell');
  await page.getByRole('button', { name: 'Delete table' }).click();
  await expect(status(page)).toHaveText(/^Table deleted\. Press (Ctrl|Cmd)\+Z to undo\.$/);
  await expect(text(page)).toBeFocused();
  await expect(saved(page)).not.toContainText('<table');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(saved(page)).toContainText('cell</td>');
});

test('typing on after {{ goes into the text, so {{name}} can still be typed', async ({ page }) => {
  await type(page, 'Hi {{ clinic }}!');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(text(page)).toBeFocused();
  await expect(saved(page)).toHaveText('<p>Hi {{ clinic }}!</p>');
  await expect(text(page).locator('[data-field="clinic"]')).toHaveCount(1);
});

test('Backspace after {{ closes the picker and takes back one brace', async ({ page }) => {
  await type(page, 'Hi {{');
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Backspace');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(text(page)).toBeFocused();
  await expect(saved(page)).toHaveText('<p>Hi {</p>');
  await page.keyboard.type('x');
  await expect(saved(page)).toHaveText('<p>Hi {x</p>');
});

test('typing {{ opens the field picker; Enter inserts, Escape leaves the braces', async ({ page }) => {
  await type(page, 'Hi {{');
  await expect(page.getByRole('menu', { name: 'Insert field' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'name' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(saved(page)).toHaveText('<p>Hi {{name}}</p>');
  await expect(text(page)).toBeFocused();
  await expect(status(page)).toHaveText('Field name inserted.');
  await page.keyboard.type(' {{');
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(text(page)).toBeFocused();
  await page.keyboard.type('date}}');
  await expect(saved(page)).toHaveText('<p>Hi {{name}} {{date}}</p>');
  await expect(text(page).locator('[data-field]')).toHaveCount(2);
});

test('lists nest 5 levels, then Increase indent says why not', async ({ page }) => {
  await type(page, 'l1');
  await page.getByRole('button', { name: 'Bulleted list' }).click();
  for (let level = 2; level <= 5; level++) {
    await page.keyboard.press('Enter');
    await page.keyboard.type(`l${level}`);
    await page.getByRole('button', { name: 'Increase indent' }).click();
  }
  await expect(text(page).locator('ul ul ul ul ul')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Increase indent' })).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('button', { name: 'Increase indent' })).toHaveAccessibleDescription('Lists can have up to 5 levels');
});

test('image with a click-through link saves as legacy did, in a <div>', async ({ page }) => {
  await type(page, '');
  await page.getByRole('button', { name: 'Image' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add image' });
  await dialog.getByRole('textbox', { name: 'Image address' }).fill('https://file.go.gov.sg/crest.png');
  await dialog.getByRole('textbox', { name: 'Alt text' }).fill('Crest');
  await dialog.getByRole('textbox', { name: 'Link to (optional)' }).fill('www.gov.sg');
  await dialog.getByRole('button', { name: 'Insert image' }).click();
  await expect(saved(page)).toHaveText('<div><a href="https://www.gov.sg"><img src="https://file.go.gov.sg/crest.png" alt="Crest" width="100%" height="auto" data-link="https://www.gov.sg"></a></div>');
});

async function paste(page: Page, html: string, plain = '') {
  await text(page).evaluate(
    (el, { html, plain }) => {
      const data = new DataTransfer();
      if (html) data.setData('text/html', html);
      data.setData('text/plain', plain);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    },
    { html, plain },
  );
}

test('paste: Word clean-up, a merged Word table stays a table, plain {{fields}} become tokens', async ({ page }) => {
  const word = (name: string) => readFileSync(resolve(import.meta.dirname, '../src/editor/fixtures/word', `${name}.txt`), 'utf8');
  await type(page, 'Start');
  await paste(page, word('alignRight'));
  await expect(saved(page)).toContainText('<p style="text-align:right;">test</p>');
  await expect(saved(page)).not.toContainText('mso');
  await paste(page, word('tableMerged'));
  await expect(saved(page)).toContainText('rowspan="2"');
  for (const cell of ['test1.1', 'test1.2', 'test1.3', 'test2.2', 'test2.3']) await expect(saved(page)).toContainText(cell);
  await type(page, '');
  await paste(page, '', 'Dear {{name}},');
  await expect(text(page).locator('[data-field="name"]')).toHaveCount(1);
  await expect(saved(page)).toHaveText('<p>Dear {{name}},</p>');
});

test('copy and paste inside the editor keeps fields as single tokens', async ({ page }) => {
  await text(page).click();
  await page.keyboard.press('ControlOrMeta+a');
  const before = await saved(page).textContent();
  const html = await text(page).evaluate((el) => {
    const data = new DataTransfer();
    el.dispatchEvent(new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true }));
    return data.getData('text/html');
  });
  expect(html).not.toContain('field: ');
  await paste(page, html);
  await expect(text(page).locator('[data-field]')).toHaveCount(3);
  await expect(saved(page)).toHaveText(before!);
});

test('Message-step props: onBlur only when focus leaves the whole editor; focus(); readOnly; describedBy', async ({ page }) => {
  const blurs = page.getByTestId('blurs');
  await text(page).click();
  await page.getByRole('button', { name: 'Bold' }).click();
  await page.getByRole('button', { name: /^Text colour/ }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Image' }).click();
  await page.keyboard.press('Escape');
  await expect(blurs).toHaveText('0');
  await text(page).click();
  await page.keyboard.press('Tab');
  await expect(blurs).toHaveText('1');
  await page.getByRole('button', { name: 'Write your message' }).click();
  await expect(text(page)).toBeFocused();

  await page.goto('/editor?readonly=1&error=1');
  await expect(page.getByRole('toolbar')).toHaveCount(0);
  await expect(text(page)).toHaveAttribute('aria-readonly', 'true');
  await expect(text(page)).toHaveAttribute('contenteditable', 'false');
  await expect(text(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(text(page)).toHaveAccessibleDescription('Your message has no text we can send. Add some text.');
});
