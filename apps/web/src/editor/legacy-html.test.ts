// @vitest-environment jsdom
import { Editor } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { legacyExtensions } from './extensions.js';
import { fromEditorHtml, toEditorHtml } from './legacy-html.js';

const load = (stored: string) => new Editor({ extensions: legacyExtensions, content: toEditorHtml(stored) });

describe('legacy HTML load and save', () => {
  it('loads {{fields}} in text as field tokens and saves them back unchanged', () => {
    const stored = '<p>Dear {{ name }}, see <a href="https://go.gov.sg/{{id}}">your {{doc}}</a></p>';
    const editor = load(stored);
    const inline = (editor.getJSON().content?.[0]?.content ?? []) as { type: string; attrs?: { name?: string } }[];
    const fields = inline.filter((n) => n.type === 'field').map((n) => n.attrs?.name);
    expect(fields).toEqual(['name', 'doc']);
    expect(fromEditorHtml(editor.getHTML())).toBe(stored);
  });

  it('stores list items and table cells without the <p> TipTap adds', () => {
    const stored = '<ul><li>a<ul><li>b</li></ul></li></ul><table><tbody><tr><td>c</td><td></td></tr></tbody></table>';
    expect(fromEditorHtml(load(stored).getHTML())).toBe(stored);
  });
});

describe('save shape', () => {
  const resave = (stored: string) => fromEditorHtml(load(stored).getHTML());
  it('moves a list item paragraph alignment onto the item, stably', () => {
    const e = load('<ol><li>Centred</li></ol>');
    e.commands.setTextSelection(3);
    e.commands.setTextAlign('center');
    const saved = fromEditorHtml(e.getHTML());
    expect(saved).toBe('<ol><li style="text-align: center;">Centred</li></ol>');
    expect(resave(saved)).toBe(saved);
  });
  it('drops the empty paragraph TipTap adds after a final list or table, stably', () => {
    for (const stored of ['<ul><li>a</li></ul>', '<table><tbody><tr><td>c</td></tr></tbody></table>', '<p>a</p><p></p><p>b</p>']) {
      const e = load(stored);
      e.commands.setTextSelection(1); // a transaction makes TipTap add the trailing paragraph
      expect(fromEditorHtml(e.getHTML())).toBe(stored);
    }
  });
});

describe('S-031b save shape', () => {
  const resave = (stored: string) => fromEditorHtml(load(stored).getHTML());
  it('stores an image-only paragraph as <div>, an aligned one as <p>, and re-saves stably', () => {
    for (const [stored, saved] of [
      ['<p><img src="https://file.go.gov.sg/a.png" alt="A"></p>', '<div><img src="https://file.go.gov.sg/a.png" alt="A"></div>'],
      ['<p><a href="https://www.gov.sg"><img src="{{img}}" alt="" data-link="https://www.gov.sg"></a></p>', '<div><a href="https://www.gov.sg"><img src="{{img}}" alt="" data-link="https://www.gov.sg"></a></div>'],
      ['<p style="text-align: center;"><img src="https://file.go.gov.sg/a.png" alt="A"></p>', '<p style="text-align: center;"><img src="https://file.go.gov.sg/a.png" alt="A"></p>'],
      ['<p>Logo <img src="https://file.go.gov.sg/a.png" alt="A"></p>', '<p>Logo <img src="https://file.go.gov.sg/a.png" alt="A"></p>'],
    ]) {
      expect(resave(stored!)).toBe(saved);
      expect(resave(saved!)).toBe(saved);
    }
  });

  it('stores a merged cell’s paragraphs as lines, stably', () => {
    const e = load('<table><tbody><tr><td>a</td><td>b</td><td></td></tr></tbody></table>');
    e.commands.setCellSelection({ anchorCell: 2, headCell: 12 });
    expect(e.commands.mergeCells()).toBe(true);
    const saved = fromEditorHtml(e.getHTML());
    expect(saved).toBe('<table><tbody><tr><td colspan="3">a<br>b</td></tr></tbody></table>');
    expect(resave(saved)).toBe(saved);
  });
});
