// @vitest-environment jsdom
import { Editor } from '@tiptap/core';
import { afterEach, describe, expect, it } from 'vitest';
import { legacyExtensions, markUnknownFields } from './extensions.js';
import { fromEditorHtml, toEditorHtml } from './legacy-html.js';

let editor: Editor;
const load = (stored: string) => (editor = new Editor({ extensions: legacyExtensions, content: toEditorHtml(stored) }));
afterEach(() => editor?.destroy());

/** Puts the caret inside the first text that matches. */
function caret(text: string) {
  let pos = -1;
  editor.state.doc.descendants((node, p) => {
    if (pos < 0 && node.isText && node.text?.includes(text)) pos = p + 1;
  });
  editor.commands.setTextSelection(pos);
}

function press(init: KeyboardEventInit) {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  editor.view.dom.dispatchEvent(event);
  return event;
}

describe('Tab leaves the editor (accessibility.md 2.1.2)', () => {
  const stored = '<ul><li>one</li><li>two<ul><li>three</li></ul></li></ul><table><tbody><tr><td>a</td><td>b</td></tr></tbody></table>';

  for (const [where, text] of [['a list item', 'two'], ['a nested list item', 'three'], ['a table cell', 'b']]) {
    for (const shiftKey of [false, true]) {
      it(`${shiftKey ? 'Shift+Tab' : 'Tab'} in ${where} is left to the browser and changes nothing`, () => {
        load(stored);
        caret(text!);
        const before = editor.getHTML();
        const event = press({ key: 'Tab', shiftKey });
        expect(event.defaultPrevented).toBe(false);
        expect(editor.getHTML()).toBe(before);
      });
    }
  }

  it('other keys still reach the keymaps (Mod-b bolds)', () => {
    load('<p>word</p>');
    editor.commands.selectAll();
    const event = press({ key: 'b', ctrlKey: true });
    expect(event.defaultPrevented).toBe(true);
    expect(editor.getHTML()).toContain('<strong>word</strong>');
  });
});

describe('field token', () => {
  it('reads as "field: name" in the editor, and saves as the stored spelling', () => {
    load('<p>Dear {{ name }},</p>');
    const token = editor.view.dom.querySelector('[data-field]')!;
    expect(token.getAttribute('contenteditable')).toBe('false');
    // What a screen reader gets: aria-hidden parts removed.
    const clone = token.cloneNode(true) as Element;
    clone.querySelectorAll('[aria-hidden="true"]').forEach((el) => el.remove());
    expect(clone.textContent).toBe('field: name');
    expect(fromEditorHtml(editor.getHTML())).toBe('<p>Dear {{ name }},</p>');
  });

  it('carries a fallback attribute that is never saved (D-025)', () => {
    load('<p>{{name}}</p>');
    editor.commands.updateAttributes('field', { fallback: 'there' });
    editor.commands.selectAll();
    editor.commands.updateAttributes('field', { fallback: 'there' });
    expect(fromEditorHtml(editor.getHTML())).toBe('<p>{{name}}</p>');
  });
  it('flags a field that is not a recipient column, only once columns are known', () => {
    load('<p>{{name}} {{clinic}}</p>');
    const read = () => [...editor.view.dom.querySelectorAll('[data-field]')].map((t) => {
      const c = t.cloneNode(true) as Element;
      c.querySelectorAll('[aria-hidden="true"]').forEach((el) => el.remove());
      return c.textContent;
    });
    expect(read()).toEqual(['field: name', 'field: clinic']);
    markUnknownFields(editor, ['name']);
    expect(read()).toEqual(['field: name', 'field: clinic, not in your recipients']);
    editor.commands.insertContent({ type: 'field', attrs: { name: 'date', raw: '{{date}}' } });
    expect(read()).toContain('field: date, not in your recipients');
    expect(fromEditorHtml(editor.getHTML())).not.toContain('recipients');
  });

  it('{{name}} in pasted plain text becomes a token (D-057)', () => {
    load('<p></p>');
    editor.view.pasteText('Dear {{name}} and {{ clinic }}', new Event('paste') as ClipboardEvent);
    expect(editor.view.dom.querySelectorAll('[data-field]').length).toBe(2);
    expect(fromEditorHtml(editor.getHTML())).toBe('<p>Dear {{name}} and {{ clinic }}</p>');
  });

  // Typing {{name}} into a token is an input rule, tested by typing in a real browser (e2e/editor.spec.ts).
});

describe('legacy table look', () => {
  const widths = () => [...editor.view.dom.querySelectorAll<HTMLElement>('td')].map((td) => td.style.width);
  const table = (w: string[]) =>
    `<table style="border: solid 1px #b5c4ff;"><tbody><tr>${w.map((x, i) => `<td style="border: solid 1px #b5c4ff; width: ${x};">c${i}</td>`).join('')}</tr></tbody></table>`;

  it('spreads default equal widths again after adding or deleting a column', () => {
    load(table(['33.333%', '33.333%', '33.333%']));
    caret('c0');
    editor.commands.addColumnAfter();
    expect(widths()).toEqual(['25%', '25%', '25%', '25%']);
    editor.commands.deleteColumn();
    expect(widths()).toEqual(['33.333%', '33.333%', '33.333%']);
    expect(editor.view.dom.querySelector('td')!.style.border).toBe('1px solid rgb(181, 196, 255)');
  });

  it('leaves widths an officer set alone; the new cell gets the border', () => {
    load(table(['50%', '30%', '20%']));
    caret('c0');
    editor.commands.addColumnAfter();
    expect(widths()).toEqual(['50%', '25%', '30%', '20%']);
  });

  it('a merged cell keeps its share', () => {
    load(table(['33.333%', '33.333%', '33.333%']));
    editor.commands.setCellSelection({ anchorCell: 2, headCell: 8 });
    editor.commands.mergeCells();
    expect(widths()).toEqual(['66.667%', '33.333%']);
    caret('c2');
    editor.commands.addColumnAfter();
    expect(widths()).toEqual(['50%', '25%', '25%']);
  });
});
