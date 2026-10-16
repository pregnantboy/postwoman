// Normalised-DOM compare and classifier for S-031s (UX-7 checklist A4, B, C). Every
// normalisation is in NORMALISATION_RULES; nothing else is hidden. Differences are classed by the
// checklist's B items and named in officer language (C3).

export const NORMALISATION_RULES = [
  'Whitespace runs (space, tab, newline) in text collapse to one space; &nbsp; is kept.',
  'Attribute order is ignored.',
  '`style` declarations are re-serialised by the DOM (sorted, one spacing, `rgb(1,2,3)` = `rgb(1, 2, 3)`).',
  'Tag synonyms: <b> = <strong>, <i> = <em>, <ins> = <u> (B3).',
  'A single <p> that is a direct child of <li>, <td> or <th> is unwrapped (B9).',
  'Void tags: `<br />` = `<br>`, `<img ... />` = `<img ...>` (DOM parse).',
];

const SYNONYMS: Record<string, string> = { B: 'strong', I: 'em', INS: 'u' };
const BLOCKS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'TD', 'TH', 'DIV', 'CAPTION']);
const FIELD = /\{\{\s*\w+\s*\}\}/g;

export function normalise(html: string): HTMLElement {
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  for (const el of [...body.querySelectorAll('b, i, ins')]) {
    const renamed = el.ownerDocument.createElement(SYNONYMS[el.tagName]!);
    for (const a of el.attributes) renamed.setAttribute(a.name, a.value);
    renamed.append(...el.childNodes);
    el.replaceWith(renamed);
  }
  for (const cell of body.querySelectorAll('li, td, th')) {
    const ps = [...cell.children].filter((c) => c.tagName === 'P');
    if (ps.length === 1) ps[0]!.replaceWith(...ps[0]!.childNodes);
  }
  for (const el of body.querySelectorAll<HTMLElement>('[style]')) {
    const props = Array.from({ length: el.style.length }, (_, i) => el.style.item(i));
    const decls = props.map((p) => `${p}: ${el.style.getPropertyValue(p)}`).sort();
    if (decls.length) el.setAttribute('style', decls.join('; '));
    else el.removeAttribute('style');
  }
  const walker = body.ownerDocument.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const t = walker.currentNode as Text;
    t.data = t.data.replace(/[ \t\n\r\f]+/g, ' ');
  }
  return body;
}

/** Serialises with sorted attributes, so attribute order never counts. */
export function canonical(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return (node as Text).data;
  if (node.nodeType !== Node.ELEMENT_NODE) return [...node.childNodes].map(canonical).join('');
  const el = node as Element;
  const attrs = [...el.attributes].map((a) => ` ${a.name}="${a.value}"`).sort().join('');
  const tag = el.tagName.toLowerCase();
  const inner = [...el.childNodes].map(canonical).join('');
  return ['br', 'img'].includes(tag) ? `<${tag}${attrs}>` : `<${tag}${attrs}>${inner}</${tag}>`;
}

export const canonicalHtml = (html: string) => canonical(normalise(html));

// ---- features -------------------------------------------------------------------------------

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

function lines(body: HTMLElement) {
  const out: string[] = [];
  let cur = '';
  // Field spelling (`{{ name }}`) is B13's job, so it doesn't count as a text change here.
  const flush = () => {
    if (squash(cur)) out.push(squash(cur).replace(/\{\{\s*(\w+)\s*\}\}/g, '{{$1}}'));
    cur = '';
  };
  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) cur += (n as Text).data;
    if (n.nodeName === 'BR') flush();
    if (n.nodeName === 'IMG') cur += '[image]';
    const block = BLOCKS.has(n.nodeName) || ['TABLE', 'TR', 'UL', 'OL'].includes(n.nodeName);
    if (block) flush();
    n.childNodes.forEach(walk);
    if (block) flush();
  };
  walk(body);
  flush();
  return out;
}

const emptyParagraphs = (body: HTMLElement) =>
  [...body.querySelectorAll('p')].filter((p) => !squash(p.textContent ?? '') && !p.querySelector('img')).length;

interface Run {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  sup: boolean;
  color: string;
  bg: string;
}

function runs(body: HTMLElement): Run[] {
  const out: Run[] = [];
  const walker = body.ownerDocument.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const t = walker.currentNode as Text;
    if (!t.data.trim()) continue;
    const el = t.parentElement!;
    const styled = (prop: string) => {
      for (let e: HTMLElement | null = el; e && e !== body; e = e.parentElement) {
        const v = e.style?.getPropertyValue(prop);
        if (v) return v.replace(/\s/g, '');
      }
      return '';
    };
    out.push({
      text: squash(t.data),
      bold: !!el.closest('strong'),
      italic: !!el.closest('em'),
      underline: !!el.closest('u'),
      sup: !!el.closest('sup'),
      color: styled('color'),
      bg: styled('background-color'),
    });
  }
  return out;
}

const headings = (body: HTMLElement) =>
  [...body.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => ({ text: squash(h.textContent ?? ''), level: h.tagName }));

function listShape(el: Element): string {
  if (el.tagName === 'UL' || el.tagName === 'OL') {
    const attrs = el.tagName === 'OL' ? `[start=${el.getAttribute('start') ?? ''},type=${el.getAttribute('type') ?? ''}]` : '';
    return `${el.tagName}${attrs}(${[...el.children].map(listShape).join(',')})`;
  }
  if (el.tagName === 'LI') {
    const own = [...el.childNodes]
      .filter((n) => !['UL', 'OL'].includes(n.nodeName))
      .map((n) => n.textContent)
      .join('');
    const nested = [...el.children].filter((c) => ['UL', 'OL'].includes(c.tagName)).map(listShape);
    return `li:${squash(own)}${nested.length ? `[${nested.join(',')}]` : ''}`;
  }
  return '';
}

const lists = (body: HTMLElement) =>
  [...body.querySelectorAll('ul, ol')].filter((l) => !l.parentElement?.closest('ul, ol')).map(listShape);

const links = (body: HTMLElement) =>
  [...body.querySelectorAll('a')].map((a) => ({
    href: a.getAttribute('href') ?? '',
    text: squash(a.textContent ?? '') || (a.querySelector('img') ? '[image]' : ''),
    target: a.getAttribute('target') ?? '',
    title: a.getAttribute('title') ?? '',
  }));

const images = (body: HTMLElement) =>
  [...body.querySelectorAll('img')].map((img) => ({
    src: img.getAttribute('src') ?? '',
    link: img.closest('a')?.getAttribute('href') ?? '',
    size: `${img.getAttribute('width') ?? ''}x${img.getAttribute('height') ?? ''}`,
  }));

const tables = (body: HTMLElement) =>
  [...body.querySelectorAll('table')].map((t) => ({
    cells: [...t.querySelectorAll('tr')].map((tr) =>
      [...tr.querySelectorAll('td, th')].map(
        (c) => `${lines(c as HTMLElement).join(' ')}${c.getAttribute('colspan') ? `|cs${c.getAttribute('colspan')}` : ''}${c.getAttribute('rowspan') ? `|rs${c.getAttribute('rowspan')}` : ''}`,
      ),
    ),

    styles: [t, ...t.querySelectorAll('tr, td, th')].map((e) => e.getAttribute('style') ?? '').join('|'),
  }));

function fields(body: HTMLElement): string[] {
  const out: string[] = [];
  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) out.push(...((n as Text).data.match(FIELD) ?? []));
    if (n.nodeType === Node.ELEMENT_NODE) {
      for (const a of ['href', 'src']) {
        const v = (n as Element).getAttribute(a);
        if (v) out.push(...(v.match(FIELD) ?? []).map((f) => `${a}:${f}`));
      }
    }
    n.childNodes.forEach(walk);
  };
  walk(body);
  return out;
}

const alignments = (body: HTMLElement) =>
  [...body.querySelectorAll<HTMLElement>('p,h1,h2,h3,h4,h5,h6,li,td,th')]
    .filter((b) => b.style.textAlign)
    .map((b) => `${squash(b.textContent ?? '')}:${b.style.textAlign}`);

// ---- classification ---------------------------------------------------------------------------

export type Cls = 'identical' | 'cosmetic' | 'meaning-changing';
export interface Diff {
  item: string; // checklist item, e.g. B3
  cls: Exclude<Cls, 'identical'>;
  phrase: string; // officer language (C3)
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const countDiff = <T>(a: T[], b: T[]) => {
  const left = a.map((x) => JSON.stringify(x));
  const right = b.map((x) => JSON.stringify(x));
  return Math.max(left.filter((x) => !right.includes(x)).length, right.filter((x) => !left.includes(x)).length, 1);
};

/** Compares two sanitised HTML strings: before (legacy) and after (new editor). */
export function compare(before: string, after: string): { cls: Cls; diffs: Diff[] } {
  const a = normalise(before);
  const b = normalise(after);
  if (canonical(a) === canonical(b)) return { cls: 'identical', diffs: [] };

  const diffs: Diff[] = [];
  const add = (item: string, cls: Diff['cls'], phrase: string) => diffs.push({ item, cls, phrase });

  // Text compared line by line, so block boundaries count as spaces.
  const text = (body: HTMLElement) => lines(body).join(' ');
  if (text(a) !== text(b)) add('B1', 'meaning-changing', 'some text');
  else if (lines(b).length > lines(a).length) add('B2', 'cosmetic', 'line breaks added');
  else if (!same(lines(a), lines(b))) add('B2', 'meaning-changing', 'line breaks');
  if (emptyParagraphs(a) !== emptyParagraphs(b)) {
    add('B2', 'cosmetic', plural(Math.abs(emptyParagraphs(a) - emptyParagraphs(b)), 'blank line'));
  }

  const ra = runs(a);
  const rb = runs(b);
  const flags = (rs: Run[], k: keyof Run) => rs.flatMap((r) => [...r.text].map(() => r[k]));
  const styleLost = (k: keyof Run) => !same(flags(ra, k), flags(rb, k));
  if (same(ra.map((r) => r.text).join(''), rb.map((r) => r.text).join(''))) {
    for (const [k, name] of [['bold', 'bold'], ['italic', 'italics'], ['underline', 'underline'], ['sup', 'superscript']] as const) {
      if (styleLost(k)) add('B3', 'meaning-changing', `${name} formatting`);
    }
    const colours = (k: 'color' | 'bg') => new Set([...ra, ...rb].map((r) => r[k]).filter(Boolean)).size;
    if (styleLost('color')) add('B4', 'cosmetic', plural(colours('color'), 'text colour'));
    if (styleLost('bg')) add('B5', 'cosmetic', plural(colours('bg'), 'highlight colour'));
  }

  const ha = headings(a);
  const hb = headings(b);
  for (const h of ha) {
    const match = hb.find((x) => x.text === h.text);
    if (!match) add('B6', 'meaning-changing', `heading "${h.text}" became normal text`);
    else if (match.level !== h.level) add('B6', 'cosmetic', `heading "${h.text}" changed size`);
  }

  if (!same(lists(a), lists(b))) add('B8', 'meaning-changing', 'list structure or numbering');

  const la = links(a);
  const lb = links(b);
  const core = (ls: typeof la) => ls.map(({ href, text }) => ({ href, text }));
  if (!same(core(la), core(lb))) add('B10', 'meaning-changing', plural(countDiff(core(la), core(lb)), 'link'));
  else if (!same(la, lb)) add('B10', 'cosmetic', 'link "open in new tab" or title setting');

  const ia = images(a);
  const ib = images(b);
  const imgCore = (is: typeof ia) => is.map(({ src, link }) => ({ src, link }));
  if (!same(ia.map((i) => i.src), ib.map((i) => i.src))) add('B14', 'meaning-changing', plural(countDiff(ia, ib), 'image'));
  else if (!same(imgCore(ia), imgCore(ib))) add('B14', 'meaning-changing', plural(countDiff(imgCore(ia), imgCore(ib)), 'image link'));
  else if (!same(ia, ib)) add('B14', 'cosmetic', 'image size');

  const ta = tables(a);
  const tb = tables(b);
  if (!same(ta.map((t) => t.cells.flat().map((c) => c.split('|')[0])), tb.map((t) => t.cells.flat().map((c) => c.split('|')[0])))) {
    add('B17', 'meaning-changing', plural(countDiff(ta.flatMap((t) => t.cells.flat()), tb.flatMap((t) => t.cells.flat())), 'table cell'));
  } else if (!same(ta.map((t) => t.cells), tb.map((t) => t.cells))) {
    add('B18', 'cosmetic', 'merged cells split');
  }
  const captions = (body: HTMLElement) => [...body.querySelectorAll('caption')].map((c) => squash(c.textContent ?? ''));
  if (!same(captions(a), captions(b))) add('B18', 'meaning-changing', plural(captions(a).length, 'table caption'));
  const headerCells = (body: HTMLElement) => body.querySelectorAll('th').length;
  if (headerCells(a) > headerCells(b)) add('B18', 'cosmetic', plural(headerCells(a) - headerCells(b), 'header cell'));
  if (!same(ta.map((t) => t.styles), tb.map((t) => t.styles))) add('B17', 'cosmetic', 'table borders, widths or spacing');

  if (!same(fields(a), fields(b))) {
    const fa = fields(a).map((f) => f.replace(/\s/g, ''));
    const fb = fields(b).map((f) => f.replace(/\s/g, ''));
    if (same(fa, fb)) add('B13', 'cosmetic', 'spaces inside a field name');
    else add('B13', 'meaning-changing', plural(countDiff(fields(a), fields(b)), 'field'));
  }

  if (!same(alignments(a), alignments(b))) add('B7', 'cosmetic', plural(countDiff(alignments(a), alignments(b)), 'alignment'));

  if (!diffs.length) add('A4', 'cosmetic', 'layout tags changed (no visible content change)');
  return { cls: diffs.some((d) => d.cls === 'meaning-changing') ? 'meaning-changing' : 'cosmetic', diffs };
}
