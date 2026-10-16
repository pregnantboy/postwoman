// @vitest-environment jsdom
// S-031s spike harness (UX-7 checklist). Runs both corpora through TipTap 3 and classifies every
// difference. WRITE_SPIKE_REPORT=1 also writes the side-by-side file reviewed in UX-8;
// SPIKE_SUMMARY=<path> writes the per-body summary as JSON.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Editor, type JSONContent } from '@tiptap/core';
import { afterAll, describe, expect, it } from 'vitest';
import { legacyExtensions } from '../extensions.js';
import { fromEditorHtml, toEditorHtml } from '../legacy-html.js';
import { cleanWordHtml } from '../word-paste.js';
import { compare, canonicalHtml, type Cls, type Diff } from './compare.js';
import { storedBodies, wordFixtureNames } from './corpus.js';
import { sanitise } from './xss.js';

// Paths from the repo root (vitest's root); jsdom's import.meta.url isn't a file URL.
const FIXTURES = resolve('apps/web/src/editor/spike/fixtures/word');
const SIDE_BY_SIDE = resolve('docs/rewrite/notes/fullstack-engineer-s031s-side-by-side.html');

const editor = (content = '') => new Editor({ extensions: legacyExtensions, content });

/** Stored body -> editor -> stored HTML (no sanitising). */
function roundTrip(stored: string): string {
  const e = editor(toEditorHtml(stored));
  const out = fromEditorHtml(e.getHTML());
  e.destroy();
  return out;
}

function paste(wordHtml: string): string {
  const e = new Editor({ extensions: legacyExtensions, editorProps: { transformPastedHTML: cleanWordHtml } });
  // jsdom has no ClipboardEvent; ProseMirror only needs an event object here.
  e.view.pasteHTML(wordHtml, new Event('paste') as ClipboardEvent);
  const out = fromEditorHtml(e.getHTML());
  e.destroy();
  return out;
}

interface Row {
  id: string;
  corpus: 'stored body: load → export' | 'Word paste';
  source: string;
  input: string;
  before: string; // sanitised legacy HTML
  after: string; // sanitised new-editor HTML
  cls: Cls;
  diffs: Diff[];
  stable: boolean; // A7: export -> load -> export is unchanged
  ms: number;
}
const rows: Row[] = [];

describe('stored bodies: load → export → filterXSS (A3)', () => {
  for (const body of storedBodies) {
    it(body.id, () => {
      const start = performance.now();
      const exported = roundTrip(body.html);
      const before = sanitise(body.html);
      const after = sanitise(exported);
      const { cls, diffs } = compare(before, after);
      const ms = performance.now() - start;
      const stable = roundTrip(exported) === exported;
      rows.push({ id: body.id, corpus: 'stored body: load → export', source: body.source, input: body.html, before, after, cls, diffs, stable, ms });
      expect(stable, 'second round trip drifted (A7)').toBe(true);
    });
  }
});

describe('Word paste (D)', () => {
  for (const { name, expected } of wordFixtureNames) {
    it(name, () => {
      const word = readFileSync(resolve(FIXTURES, `${name}.txt`), 'utf8');
      const start = performance.now();
      const pasted = paste(word);
      const before = sanitise(expected);
      const after = sanitise(pasted);
      const { cls, diffs } = compare(before, after);
      const ms = performance.now() - start;
      const stable = roundTrip(pasted) === pasted;
      rows.push({ id: `W ${name}`, corpus: 'Word paste', source: `fixtures/word/${name}.txt`, input: `(Word clipboard HTML, ${word.length} bytes)`, before, after, cls, diffs, stable, ms });
      expect(stable, 'second round trip drifted (A7)').toBe(true);
    });
  }
});

// T3 (E1): random editor documents export inside the allowlist: filterXSS changes nothing.
describe('T3: editor output passes filterXSS unchanged', () => {
  const RUNS = 500;
  let seed = 42;
  const rand = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2 ** 31), seed % n);
  const pick = <T,>(xs: T[]) => xs[rand(xs.length)]!;
  const marks = () =>
    [
      { type: 'bold' },
      { type: 'italic' },
      { type: 'underline' },
      { type: 'superscript' },
      { type: 'textStyle', attrs: { color: pick(['rgb(231, 87, 96)', '#2c2cdc']), backgroundColor: pick([null, 'rgb(175, 63, 74)']) } },
      { type: 'link', attrs: { href: pick(['https://www.gov.sg/a?b=1&c=2', '{{link}}', 'mailto:a@b.sg', 'https://go.gov.sg/{{id}}']), target: pick([null, '_blank']), title: null } },
    ].filter(() => rand(3) === 0);
  const inline = (): JSONContent[] =>
    Array.from({ length: 1 + rand(4) }, () =>
      rand(5) === 0
        ? { type: 'field', attrs: { name: 'name', raw: '{{name}}' } }
        : rand(9) === 0
          ? { type: 'image', attrs: { src: pick(['https://file.go.gov.sg/a.png', '{{img}}', 'cid:logo']), width: '100%', height: 'auto' } }
          : { type: 'text', text: pick(['Hello', 'A & B', '<script>', 'Line', '"quoted"']), marks: marks() },
    );
  const para = (): JSONContent => ({ type: 'paragraph', attrs: { textAlign: pick([null, 'center', 'right']) }, content: inline() });
  const block = (depth = 0): JSONContent => {
    switch (rand(depth > 1 ? 2 : 5)) {
      case 0:
        return para();
      case 1:
        return { type: 'heading', attrs: { level: 1 + rand(6) }, content: inline() };
      case 2:
        return {
          type: pick(['bulletList', 'orderedList']),
          content: [{ type: 'listItem', content: [para(), ...(rand(2) ? [block(depth + 1)] : [])] }],
        };
      case 3:
        return {
          type: 'table',
          attrs: { style: 'border: solid 1px #b5c4ff' },
          content: [{ type: 'tableRow', content: [{ type: 'tableCell', attrs: { colspan: 1 + rand(2) }, content: [para()] }] }],
        };
      default:
        return { type: 'paragraph', content: [{ type: 'text', text: 'x' }, { type: 'hardBreak' }, { type: 'text', text: 'y' }] };
    }
  };

  it(`${RUNS} random documents`, () => {
    const failures: string[] = [];
    for (let i = 0; i < RUNS; i++) {
      const e = editor();
      e.commands.setContent({ type: 'doc', content: Array.from({ length: 1 + rand(4) }, () => block()) });
      const html = fromEditorHtml(e.getHTML());
      e.destroy();
      if (canonicalHtml(sanitise(html)) !== canonicalHtml(html)) failures.push(html);
    }
    if (failures.length) console.log('T3 failures (first 3):', failures.slice(0, 3));
    expect(failures).toEqual([]);
  });
});

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

afterAll(() => {
  const summary = rows.map((r) => ({
    id: r.id,
    corpus: r.corpus,
    cls: r.cls,
    fallback: r.corpus.startsWith('stored') && r.cls === 'meaning-changing',
    drops: r.diffs.map((d) => `${d.item} ${d.cls === 'meaning-changing' ? '[M]' : '[c]'} ${d.phrase}`).join('; '),
    stable: r.stable,
    ms: Math.round(r.ms),
  }));
  if (process.env.SPIKE_SUMMARY) writeFileSync(process.env.SPIKE_SUMMARY, JSON.stringify(summary, null, 1));
  if (!process.env.WRITE_SPIKE_REPORT) return;

  const sections = rows
    .filter((r) => r.cls !== 'identical')
    .map(
      (r) => `<section id="${encodeURIComponent(r.id)}">
<h2>${escape(r.id)} <small>(${r.corpus}; ${r.cls})</small></h2>
<p>Source: <code>${escape(r.source)}</code></p>
<ul>${r.diffs.map((d) => `<li><strong>${d.item}</strong> ${d.cls}: ${escape(d.phrase)}</li>`).join('')}</ul>
<div class="pair">
  <div><h3>Legacy (stored, after filterXSS)</h3><div class="render">${r.before}</div></div>
  <div><h3>TipTap 3 export (after filterXSS)</h3><div class="render">${r.after}</div></div>
</div>
<details><summary>HTML</summary>
<h3>Input</h3><pre>${escape(r.input)}</pre>
<h3>Legacy, sanitised</h3><pre>${escape(r.before)}</pre>
<h3>TipTap 3, sanitised</h3><pre>${escape(r.after)}</pre>
</details>
</section>`,
    )
    .join('\n');
  const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>S-031s side by side · Postwoman</title>
<style>
body { font-family: system-ui, sans-serif; margin: 2rem; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
.render { border: 1px dashed #888; padding: 0.5rem; overflow: auto; }
pre { white-space: pre-wrap; word-break: break-all; background: #f4f4f4; padding: 0.5rem; }
section { border-top: 2px solid #333; margin-top: 2rem; }
</style></head><body><main>
<h1>S-031s: every non-identical body, legacy vs TipTap 3</h1>
<p>Generated by <code>apps/web/src/editor/spike/s031s.spike.test.ts</code>. Report:
<code>docs/rewrite/notes/fullstack-engineer-s031s-spike-report.md</code>. Both sides are shown after
legacy filterXSS, so this is what a citizen's mail client receives.</p>
${sections}
</main></body></html>
`;
  writeFileSync(SIDE_BY_SIDE, page);
});
