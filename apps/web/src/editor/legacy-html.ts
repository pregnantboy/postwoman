// Load and save stored HTML around the editor. Fields are plain `{{name}}` text in stored HTML
// (legacy/shared/src/templating), and field tokens in the editor.

const FIELD = /\{\{\s*\w+\s*\}\}/g;
const HAS_FIELD = /\{\{\s*\w+\s*\}\}/;

/** Wraps `{{name}}` in text (not attributes) as `<span data-field>`, which the Field node parses. */
export function toEditorHtml(stored: string): string {
  const doc = new DOMParser().parseFromString(stored, 'text/html');
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const text of texts) {
    const value = text.data;
    if (!HAS_FIELD.test(value)) continue;
    const parts = doc.createDocumentFragment();
    let last = 0;
    for (const match of value.matchAll(FIELD)) {
      parts.append(value.slice(last, match.index));
      const span = doc.createElement('span');
      span.dataset.field = match[0].replace(/[{}\s]/g, '');
      span.textContent = match[0];
      parts.append(span);
      last = match.index + match[0].length;
    }
    parts.append(value.slice(last));
    text.replaceWith(parts);
  }
  return doc.body.innerHTML;
}

/**
 * Back to stored shape: field tokens become `{{name}}` text, and the single `<p>` TipTap puts in
 * every list item and table cell is unwrapped, as legacy stored them (Converter.ts:475-476). In
 * email clients that `<p>` adds margins inside lists and cells. Its alignment moves to the item.
 * The empty paragraph TipTap keeps after a final list or table (so the caret can get below it) is
 * dropped; loading adds it back, so re-saving is stable.
 */
export function fromEditorHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const span of doc.body.querySelectorAll('span[data-field]')) {
    span.replaceWith(span.textContent ?? '');
  }
  for (const cell of doc.body.querySelectorAll('li, td, th')) {
    const ps = [...cell.children].filter((c) => c.tagName === 'P');
    const p = ps.length === 1 ? (ps[0] as HTMLElement) : null;
    if (!p || [...p.attributes].some((a) => a.name !== 'style')) continue;
    if (p.style.cssText) (cell as HTMLElement).style.cssText += p.style.cssText;
    p.replaceWith(...p.childNodes);
  }
  const last = doc.body.lastElementChild;
  if (last?.tagName === 'P' && !last.attributes.length && !last.childNodes.length && last.previousElementSibling) last.remove();
  return doc.body.innerHTML;
}
