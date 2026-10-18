// Cleans Word/Outlook clipboard HTML before TipTap parses it (TipTap's transformPastedHTML).
// Ports the rules of legacy/frontend/src/components/common/rich-text-editor/RichTextPasting.ts:
// keep what the toolbar can make (bold, italic, underline, headings, alignment, lists, links,
// tables), drop Word styles, classes and colours. Unlike legacy, merged-cell tables are kept
// (TipTap supports colspan/rowspan), so no cell text is lost (D-039).

import { Slice } from '@tiptap/pm/model';
import { toEditorHtml } from './legacy-html.js';

const KEEP: Record<string, string[]> = { A: ['href', 'title', 'target'], TD: ['colspan', 'rowspan'], TH: ['colspan', 'rowspan'] };
const ALIGNABLE = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI']);
// Legacy table look (Converter.ts:71-84, 440-448).
export const TABLE_STYLE = 'border: solid 1px #b5c4ff; border-collapse: collapse; min-width: 50%;';
export const ROW_STYLE = 'border: solid 1px #b5c4ff;';
export const cellStyle = (cols: number) => `border: solid 1px #b5c4ff; padding: 0.5rem; width: ${(100 / cols).toFixed(3)}%;`;

const msoLevel = (el: Element) => /mso-list:[^;]*level(\d+)/.exec(el.getAttribute('style') ?? '')?.[1];

export function cleanWordHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const body = doc.body;

  // Word list paragraphs -> nested <ul>/<ol>. The first child holds the bullet or number
  // (RichTextPasting.ts setListOrderedAttribute, MsoListConversion).
  for (let p = body.querySelector('p[style*="mso-list"]'); p; p = body.querySelector('p[style*="mso-list"]')) {
    const root = doc.createElement('div');
    p.before(root);
    const stack: { list: Element; level: number }[] = [];
    for (let item: Element | null = p; item && msoLevel(item); item = root.nextElementSibling) {
      const level = Number(msoLevel(item));
      const marker = item.firstElementChild;
      const ordered = /[A-Za-z0-9]+\./.test(marker?.textContent ?? '');
      marker?.remove();
      while (stack.length && stack.at(-1)!.level > level) stack.pop();
      if (!stack.length || stack.at(-1)!.level < level) {
        const list = doc.createElement(ordered ? 'ol' : 'ul');
        (stack.length ? stack.at(-1)!.list.lastElementChild! : root).append(list);
        stack.push({ list, level });
      }
      const li = doc.createElement('li');
      li.append(...item.childNodes);
      stack.at(-1)!.list.append(li);
      item.remove();
    }
    root.replaceWith(...root.childNodes);
  }

  // Nested tables (RichTextPasting.ts modifyTableDOM): a single-cell inner table becomes its text;
  // otherwise the outer table's cells become paragraphs and the inner table is kept.
  for (const inner of [...body.querySelectorAll('table table')].reverse()) {
    const cells = inner.querySelectorAll('td, th');
    if (cells.length === 1) inner.replaceWith(...cells[0]!.childNodes);
  }
  for (const outer of [...body.querySelectorAll('table')].filter((t) => t.querySelector('table'))) {
    const parts: Node[] = [];
    for (const cell of outer.querySelectorAll(':scope > tbody > tr > td, :scope > tr > td')) parts.push(...cell.childNodes);
    outer.replaceWith(...parts);
  }

  for (const el of [...body.querySelectorAll('*')]) {
    const align = ALIGNABLE.has(el.tagName) ? (el as HTMLElement).style.textAlign : '';
    for (const attr of [...el.attributes]) {
      if (!KEEP[el.tagName]?.includes(attr.name)) el.removeAttribute(attr.name);
    }
    if (align && align !== 'left') el.setAttribute('style', `text-align: ${align};`);
    // Word wraps runs in spans (fonts, colours) and uses o:p for empty paragraphs.
    if (el.tagName === 'SPAN' || el.tagName === 'FONT' || el.tagName.includes(':')) el.replaceWith(...el.childNodes);
  }
  for (const table of body.querySelectorAll('table')) {
    table.setAttribute('style', TABLE_STYLE);
    for (const tr of table.querySelectorAll('tr')) {
      tr.setAttribute('style', ROW_STYLE);
      const cells = tr.querySelectorAll('td, th');
      for (const cell of cells) cell.setAttribute('style', cellStyle(cells.length));
    }
  }
  return body.innerHTML.replace(/<!--[\s\S]*?-->/g, '');
}

/** Word and Outlook put Office namespaces or mso- styles in their clipboard HTML. */
const fromWord = (html: string) => /urn:schemas-microsoft-com:office|mso-/.test(html);

/**
 * Editor paste hooks: Word clean-up; `{{name}}` in pasted HTML becomes a token keeping its bold or
 * link (plain text goes through the Field paste rule); a single pasted paragraph keeps its alignment.
 */
export const pasteProps = {
  transformPastedHTML: (html: string) => toEditorHtml(fromWord(html) ? cleanWordHtml(html) : html),
  // A one-paragraph slice would merge into the current paragraph and lose its alignment
  // (S-031s finding 2), so it goes in as its own paragraph.
  transformPasted: (slice: Slice) => {
    const only = slice.content.childCount === 1 ? slice.content.firstChild : null;
    return only?.isTextblock && only.attrs.textAlign && slice.openStart > 0 ? new Slice(slice.content, 0, 0) : slice;
  },
};
