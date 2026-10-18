// @vitest-environment jsdom
// T3 (S-031s E1): whatever the editor can make, it saves inside the email allowlist the api uses
// on save (sanitise.ts, from @postwoman/templating), so filterXSS changes nothing.
// Random documents over every node and mark the schema has.
import { Editor, type JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { legacyExtensions } from './extensions.js';
import { fromEditorHtml } from './legacy-html.js';
import { COLOURS } from './RichTextEditor.js';
import { sanitise } from './sanitise.js';

/** DOM-canonical HTML: attributes sorted, `style` re-serialised, so only real changes count. */
function canonical(html: string): string {
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return (node as Text).data;
    const el = node as HTMLElement;
    const inner = [...el.childNodes].map(walk).join('');
    if (node.nodeType !== Node.ELEMENT_NODE) return inner;
    if (el.hasAttribute('style')) el.setAttribute('style', el.style.cssText);
    const attrs = [...el.attributes].map((a) => ` ${a.name}="${a.value}"`).sort().join('');
    return `<${el.localName}${attrs}>${inner}</${el.localName}>`;
  };
  return walk(new DOMParser().parseFromString(html, 'text/html').body);
}

describe('T3: editor output passes filterXSS unchanged', () => {
  const RUNS = 500;
  let seed = 42;
  // High bits: an LCG's low bits repeat with a short period, so `seed % 2` alternates.
  const rand = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2 ** 31), Math.floor((seed / 2 ** 31) * n));
  const pick = <T,>(xs: T[]) => xs[rand(xs.length)]!;
  const marks = () =>
    [
      { type: 'bold' },
      { type: 'italic' },
      { type: 'underline' },
      { type: 'superscript' },
      { type: 'textStyle', attrs: { color: pick(COLOURS.map((c) => c.value)), backgroundColor: pick([null, 'rgb(175, 63, 74)']) } },
      { type: 'link', attrs: { href: pick(['https://www.gov.sg/a?b=1&c=2', '{{link}}', 'mailto:a@b.sg', 'https://go.gov.sg/{{id}}']), target: pick([null, '_blank']), title: null } },
    ].filter(() => rand(3) === 0);
  const inline = (): JSONContent[] =>
    Array.from({ length: 1 + rand(4) }, () =>
      rand(5) === 0
        ? { type: 'field', attrs: { name: 'name', raw: pick(['{{name}}', '{{ name }}']), fallback: pick([null, 'there']) } }
        : rand(9) === 0
          ? { type: 'image', attrs: { src: pick(['https://file.go.gov.sg/a.png', '{{img}}', 'cid:logo']), alt: pick(['', 'Logo', '"x" & <y>']) } }
          : { type: 'text', text: pick(['Hello', 'A & B', '<script>', 'Line', '"quoted"']), marks: marks() },
    );
  const align = () => pick([null, 'center', 'right', 'justify']);
  const para = (): JSONContent => ({ type: 'paragraph', attrs: { textAlign: align() }, content: inline() });
  const block = (depth = 0): JSONContent => {
    switch (rand(depth > 1 ? 2 : 5)) {
      case 0:
        return para();
      case 1:
        return { type: 'heading', attrs: { level: pick([1, 2, 4]), textAlign: align() }, content: inline() };
      case 2:
        return {
          type: pick(['bulletList', 'orderedList']),
          content: [{ type: 'listItem', content: [para(), ...(rand(2) ? [block(depth + 1)] : [])] }],
        };
      case 3:
        return {
          type: 'table',
          attrs: { style: 'border: solid 1px #b5c4ff' },
          content: [
            {
              type: 'tableRow',
              content: [
                // D-048: merged header cells keep their spans through the sanitiser.
                { type: pick(['tableCell', 'tableHeader']), attrs: { colspan: 1 + rand(3), rowspan: 1 + rand(3) }, content: [para()] },
                { type: pick(['tableCell', 'tableHeader']), content: [para(), ...(rand(2) ? [para()] : [])] },
              ],
            },
          ],
        };
      default:
        return { type: 'paragraph', content: [{ type: 'text', text: 'x' }, { type: 'hardBreak' }, { type: 'text', text: 'y' }] };
    }
  };

  it('keeps colspan and rowspan on th as on td (D-048)', () => {
    const html = '<table><tbody><tr><th colspan="2" rowspan="3">a</th><td colspan="2" rowspan="2">b</td></tr></tbody></table>';
    expect(canonical(sanitise(html))).toBe(canonical(html));
  });

  it('the compare notices what filterXSS strips', () => {
    for (const html of ['<p class="x">a</p>', '<p><span style="position: fixed">a</span></p>', '<a href="javascript:x">a</a>']) {
      expect(canonical(sanitise(html))).not.toBe(canonical(html));
    }
  });

  it(`${RUNS} random documents`, () => {
    const failures: string[] = [];
    let thSpans = 0;
    for (let i = 0; i < RUNS; i++) {
      const e = new Editor({ extensions: legacyExtensions });
      e.commands.setContent({ type: 'doc', content: Array.from({ length: 1 + rand(4) }, () => block()) });
      const html = fromEditorHtml(e.getHTML());
      e.destroy();
      if (canonical(sanitise(html)) !== canonical(html)) failures.push(html);
      if (/<th[^>]*span/.test(html)) thSpans++;
    }
    if (failures.length) console.log('T3 failures (first 3):', failures.slice(0, 3));
    expect(failures).toEqual([]);
    expect(thSpans, 'documents with a spanned th').toBeGreaterThan(10);
  });
});
