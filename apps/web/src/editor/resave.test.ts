// @vitest-environment jsdom
// Re-save stability over the whole corpus (S-031s A7, restored by D-057) and the legacy Word paste
// fixtures (S-031b): pasting keeps every word, link, heading, list, table and alignment legacy kept.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Editor } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { storedBodies, wordFixtureNames } from './corpus.js';
import { legacyExtensions } from './extensions.js';
import { fromEditorHtml, toEditorHtml, toStored } from './legacy-html.js';
import { canonical } from './canonical.js';
import { sanitise } from './sanitise.js';
import { pasteProps } from './word-paste.js';

const FIXTURES = resolve('apps/web/src/editor/fixtures/word');

function resave(stored: string): string {
  const e = new Editor({ extensions: legacyExtensions, content: toEditorHtml(stored) });
  e.commands.setTextSelection(1); // a transaction, as when an officer clicks in
  const out = toStored(e.getHTML());
  e.destroy();
  return out;
}

function unsanitised(stored: string): string {
  const e = new Editor({ extensions: legacyExtensions, content: toEditorHtml(stored) });
  e.commands.setTextSelection(1);
  const out = fromEditorHtml(e.getHTML());
  e.destroy();
  return out;
}

function paste(html: string): string {
  const e = new Editor({ extensions: legacyExtensions, editorProps: pasteProps });
  // jsdom has no ClipboardEvent; ProseMirror only needs an event object here.
  e.view.pasteHTML(html, new Event('paste') as ClipboardEvent);
  const out = toStored(e.getHTML());
  e.destroy();
  return out;
}

const body = (html: string) => new DOMParser().parseFromString(html, 'text/html').body;
// Line and block breaks count as spaces, so words that only touch across a break don't merge.
const words = (html: string) => body(html.replace(/<br\s*\/?>|<\/(p|li|td|th|h\d|div|caption)>/g, ' $&')).textContent!.replace(/\s+/g, ' ').trim();
const hrefs = (html: string) => [...body(html).querySelectorAll('a')].map((a) => a.getAttribute('href'));
const TAGS = { strong: 'strong, b', em: 'em, i', u: 'u, ins', h1: 'h1', h2: 'h2', h4: 'h4', ul: 'ul', ol: 'ol', table: 'table', li: 'li' };
const tags = (html: string) => Object.entries(TAGS).map(([name, sel]) => `${name}:${body(html).querySelectorAll(sel).length}`);
const aligns = (html: string) => [...body(html).querySelectorAll<HTMLElement>('[style*="text-align"]')].map((el) => el.style.textAlign);

describe('re-save is stable (A7)', () => {
  for (const { id, html } of storedBodies) {
    it(id, () => {
      const once = resave(html);
      // Loading what was stored and emitting it gives the same bytes: no phantom autosave (SA J3).
      expect(resave(once)).toBe(once);
      // The api's sanitiser changes nothing, byte for byte (SA J3).
      expect(sanitise(once)).toBe(once);
      // ...and took out nothing that matters (same elements, attributes, text and styles).
      expect(canonical(once)).toBe(canonical(unsanitised(html)));
      expect(words(once)).toBe(words(html));
    }, 20_000); // the 20x20 table takes 3 to 5 s on a CI runner
  }
});

describe('Word paste fixtures (legacy RichTextPasting.test.ts)', () => {
  for (const { name, expected } of wordFixtureNames) {
    it(name, () => {
      const pasted = paste(readFileSync(resolve(FIXTURES, `${name}.txt`), 'utf8'));
      expect(words(pasted)).toBe(words(expected));
      expect(hrefs(pasted)).toEqual(hrefs(expected));
      expect(aligns(pasted)).toEqual(aligns(expected));
      // Merged-cell tables stay tables here; legacy flattened them (D-039), so only text counts.
      if (name !== 'tableMerged') expect(tags(pasted)).toEqual(tags(expected));
      expect(resave(pasted)).toBe(pasted);
      expect(sanitise(pasted)).toBe(pasted);
    });
  }
});
