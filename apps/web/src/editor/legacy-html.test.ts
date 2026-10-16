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
