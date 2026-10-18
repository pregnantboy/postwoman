// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import { legacyExtensions } from './extensions.js';
import { fromEditorHtml } from './legacy-html.js';
import { cleanWordHtml, pasteProps } from './word-paste.js';

const fixture = (name: string) => readFileSync(resolve('apps/web/src/editor/fixtures/word', `${name}.txt`), 'utf8');
const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

describe('cleanWordHtml', () => {
  it('keeps alignment, drops Word styles and classes', () => {
    const html = squash(cleanWordHtml(fixture('alignRight')));
    expect(html).toContain('<p style="text-align: right;">test</p>');
    expect(html).not.toMatch(/class=|mso-|<span|<o:p/);
  });

  it('turns mso-list paragraphs into nested lists without the bullet characters', () => {
    const html = squash(cleanWordHtml(fixture('orderedList')));
    expect(html).toMatch(/^<ol><li>test1 ?<ol><li>test1\.1 ?<\/li><li>test1\.2 ?<ol><li>test1\.2\.1/);
  });

  // The fixture has 5 cells: test1.1 spans two rows. Legacy flattened it to paragraphs (D-039).
  it('keeps a merged-cell table as a table with every cell', () => {
    const html = cleanWordHtml(fixture('tableMerged'));
    for (const text of ['test1.1', 'test1.2', 'test1.3', 'test2.2', 'test2.3']) expect(html).toContain(text);
    expect(html).toContain('rowspan="2"');
  });
});

describe('pasteProps', () => {
  it('a single pasted Word paragraph keeps its alignment, even mid-text (S-031s finding 2)', () => {
    const e = new Editor({ extensions: legacyExtensions, editorProps: pasteProps, content: '<p>Hello</p>' });
    e.commands.setTextSelection(6);
    e.view.pasteHTML(fixture('alignRight'), new Event('paste') as ClipboardEvent);
    expect(fromEditorHtml(e.getHTML())).toContain('<p style="text-align: right;">test</p>');
    expect(fromEditorHtml(e.getHTML())).toContain('<p>Hello</p>');
    e.destroy();
  });

  it('leaves non-Word HTML to TipTap, with {{fields}} as tokens that keep their marks', () => {
    expect(pasteProps.transformPastedHTML('<p class="x">a</p>')).toBe('<p class="x">a</p>');
    const e = new Editor({ extensions: legacyExtensions, editorProps: pasteProps, content: '<p></p>' });
    e.view.pasteHTML('<p>Ref <b>{{ref}}</b></p>', new Event('paste') as ClipboardEvent);
    expect(e.view.dom.querySelectorAll('[data-field]').length).toBe(1);
    expect(fromEditorHtml(e.getHTML())).toBe('<p>Ref <strong>{{ref}}</strong></p>');
    // Copy and paste inside the editor: tokens stay single tokens.
    e.view.pasteHTML(e.getHTML(), new Event('paste') as ClipboardEvent);
    expect(e.view.dom.querySelectorAll('[data-field]').length).toBe(2);
    e.destroy();
  });
});
