import { Extension, mergeAttributes, type Editor, Node, nodeInputRule, nodePasteRule, type Extensions } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import Superscript from '@tiptap/extension-superscript';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import { BackgroundColor, Color, TextStyle } from '@tiptap/extension-text-style';
import StarterKit from '@tiptap/starter-kit';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { TableMap } from '@tiptap/pm/tables';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { attachmentFileId, fileEntry, fileFix, imageFileId, onFilesChange } from './file-status.js';
import { flaggedImage } from './flagged-image.js';
import { cellStyle, ROW_STYLE } from './word-paste.js';

// Editor schema for legacy-compatible HTML (D-020, S-031s). It keeps what legacy's draft-js
// converter stores (legacy/frontend/src/components/common/rich-text-editor/utils/Converter.ts) and
// stays inside the XSS allowlist (legacy/shared/src/templating/xss-options.ts).

/** Raw `style` passthrough, for tables: legacy stores border/padding/width inline (Converter.ts:71-84). */
const rawStyle = {
  style: {
    default: null,
    parseHTML: (el: HTMLElement) => el.getAttribute('style'),
    renderHTML: (attrs: { style?: string | null }) => (attrs.style ? { style: attrs.style } : {}),
  },
};

const noAlign = { align: { default: null, parseHTML: () => null, renderHTML: () => ({}) } };

const WIDTH = /width:\s*([\d.]+)%;?/;

/**
 * Keeps tables with the legacy look (a table `style`) looking right in email after table commands:
 * new rows and cells (add row/column, split) get the border style, and while the cell widths are
 * still the default equal ones they are spread again so they add up to 100% (a width an officer
 * set by hand, or any uneven set, is left alone).
 */
const legacyTableLook = new Plugin({
  appendTransaction(trs, _old, state) {
    if (!trs.some((tr) => tr.docChanged)) return null;
    // ponytail: walks the whole doc on each edit; fine for email-sized bodies.
    const tr = state.tr;
    state.doc.descendants((table, pos) => {
      if (table.type.name !== 'table') return table.isBlock;
      if (!table.attrs.style) return false;
      const cols = TableMap.get(table).width;
      const cells: { at: number; style: string | null; span: number; row: boolean }[] = [];
      table.descendants((child, at) => {
        const row = child.type.name === 'tableRow';
        if (row || child.type.name === 'tableCell' || child.type.name === 'tableHeader') cells.push({ at: pos + 1 + at, style: child.attrs.style, span: child.attrs.colspan ?? 1, row });
        return row;
      });
      // Default widths: every styled cell has 100/n %, either per cell (as created, or just merged)
      // or per column it spans (as spread before). Anything else was set by hand.
      const styled = cells.filter((c) => !c.row && c.style);
      const width = (c: (typeof cells)[number]) => Number(WIDTH.exec(c.style!)?.[1]);
      const even = (xs: number[]) => xs.length > 0 && xs.every((x) => Math.abs(x - xs[0]!) < 0.01) && Math.abs(xs[0]! * Math.round(100 / xs[0]!) - 100) < 0.05;
      const share = (c: (typeof cells)[number]) => (100 * c.span) / cols;
      const spread = (even(styled.map(width)) || even(styled.map((c) => width(c) / c.span))) && styled.some((c) => Math.abs(width(c) - share(c)) >= 0.01);
      for (const c of cells) {
        const fixed = `width: ${share(c).toFixed(3)}%;`;
        if (c.row) {
          if (!c.style) tr.setNodeAttribute(c.at, 'style', ROW_STYLE);
        } else if (!c.style) tr.setNodeAttribute(c.at, 'style', cellStyle(cols).replace(WIDTH, fixed));
        else if (spread) tr.setNodeAttribute(c.at, 'style', c.style.replace(WIDTH, fixed));
      }
      return false;
    });
    return tr.docChanged ? tr : null;
  },
});

/** Legacy table: inline styles kept, no TipTap colgroup or min-width (neither is in the allowlist). */
const LegacyTable = Table.extend({
  addAttributes() {
    return { ...this.parent?.(), ...rawStyle };
  },
  renderHTML({ HTMLAttributes }) {
    return ['table', mergeAttributes(HTMLAttributes), ['tbody', 0]];
  },
  addProseMirrorPlugins() {
    return [...(this.parent?.() ?? []), legacyTableLook];
  },
}).configure({ resizable: false, View: null }); // no TableView: it sets a min-width that squashes the cells

const LegacyTableRow = TableRow.extend({
  addAttributes() {
    return { ...this.parent?.(), ...rawStyle };
  },
});

// The style passthrough carries text-align too, so TipTap's own align attribute is switched off.
const LegacyTableCell = TableCell.extend({
  addAttributes() {
    return { ...this.parent?.(), ...noAlign, ...rawStyle };
  },
});

const LegacyTableHeader = TableHeader.extend({
  addAttributes() {
    return { ...this.parent?.(), ...noAlign, ...rawStyle };
  },
});

/** Inline image so a link mark can wrap it; keeps legacy's data-link (ImageControl.tsx, Converter.ts:228-245). */
const LegacyImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      'data-link': { default: null, parseHTML: (el: HTMLElement) => el.getAttribute('data-link') },
    };
  },
  // A foreign image shows as the flagged box, not fetched (S-033); saved HTML still comes from renderHTML.
  // An uploaded image is a box with its name until its file is ready (S-138), redrawn as its state changes.
  addNodeView() {
    return ({ node, HTMLAttributes }) => {
      const src = String(node.attrs.src ?? '');
      const draw = () => {
        const flagged = flaggedImage(document, src, String(node.attrs.alt ?? ''));
        if (flagged) return flagged;
        const img = document.createElement('img');
        for (const [name, value] of Object.entries(HTMLAttributes)) if (value != null) img.setAttribute(name, String(value));
        return img;
      };
      if (!imageFileId(src)) return { dom: draw() };
      const dom = document.createElement('span');
      dom.className = 'contents';
      dom.append(draw());
      return { dom, destroy: onFilesChange(() => dom.replaceChildren(draw())) };
    };
  },
}).configure({ inline: true });

const attachmentsKey = new PluginKey<DecorationSet>('attachments');
/**
 * S-036 (UX-72 attach-checking, attach-ready, attach-unsupported): an attachment link gets the paperclip, and while
 * its file is checked or once it fails, the words to match. Decorations only, so the stored link stays plain (FE-139).
 */
function attachmentDecorations(state: EditorState): DecorationSet {
  const found: Decoration[] = [];
  state.doc.descendants((node, pos) => {
    const link = node.isText ? node.marks.find((m) => m.type.name === 'link') : undefined;
    const id = link && attachmentFileId(String(link.attrs.href ?? ''));
    if (!id) return;
    const { status } = fileEntry(id);
    const wait = status === 'pending' || status === 'uploading';
    found.push(Decoration.inline(pos, pos + node.nodeSize, { class: `att${wait ? ' att--wait' : status === 'ready' ? '' : ' att--bad'}` }));
    if (wait) found.push(Decoration.widget(pos + node.nodeSize, () => Object.assign(document.createElement('span'), { className: 'att-note', textContent: ', checking for viruses…' }), { side: 1 }));
    else if (status !== 'ready') found.push(Decoration.widget(pos + node.nodeSize, () => Object.assign(document.createElement('span'), { className: 'sr-only', textContent: ` (${fileFix(status, node.text)})` }), { side: 1 }));
  });
  return DecorationSet.create(state.doc, found);
}
const Attachments = Extension.create({
  name: 'attachments',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: attachmentsKey,
        state: {
          init: (_, state) => attachmentDecorations(state),
          apply: (tr, old, _, state) => (tr.docChanged || tr.getMeta(attachmentsKey) ? attachmentDecorations(state) : old),
        },
        props: { decorations: (state) => attachmentsKey.getState(state) },
        view: (view) => ({ destroy: onFilesChange(() => !view.isDestroyed && view.dispatch(view.state.tr.setMeta(attachmentsKey, true))) }),
      }),
    ];
  },
});

/**
 * `{{name}}` field token (T4): an inline atom so it can't be half-deleted or split. `raw` keeps the
 * stored spelling (`{{ name }}` stays as is). See legacy-html.ts for load and save. `fallback` is
 * carried but not stored or shown until S-038 (D-025).
 */
export const Field = Node.create({
  name: 'field',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes() {
    return {
      name: { default: '', parseHTML: (el) => el.getAttribute('data-field') },
      raw: { default: '', parseHTML: (el) => el.textContent },
      fallback: { default: null, rendered: false },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-field]' }];
  },
  renderHTML({ node }) {
    return ['span', { 'data-field': node.attrs.name }, node.attrs.raw];
  },
  renderText({ node }) {
    return node.attrs.raw;
  },
  // Editor-only DOM (saved HTML still comes from renderHTML). Screen readers read "field: name":
  // hidden text, not aria-label (naming a generic span is prohibited and often ignored), and the
  // braces are hidden so punctuation settings don't change what is read.
  addStorage() {
    return { known: [] as string[] };
  },
  addNodeView() {
    return ({ node, editor }) => {
      const dom = document.createElement('span');
      dom.className = 'field-token';
      dom.dataset.field = node.attrs.name;
      dom.setAttribute('contenteditable', 'false');
      dom.innerHTML = '<span class="sr-only">field: </span><span aria-hidden="true">{{</span><span></span><span aria-hidden="true">}}</span><span class="sr-only"></span>';
      dom.children[2]!.textContent = node.attrs.name;
      markUnknown(dom, fieldStorage(editor).known);
      return { dom };
    };
  },
  // `{{name}}` in pasted text or HTML becomes a token too (D-057).
  addPasteRules() {
    return [nodePasteRule({ find: /\{\{\s*\w+\s*\}\}/g, type: this.type, getAttributes: (match) => ({ name: match[0].replace(/[{}\s]/g, ''), raw: match[0] }) })];
  },
  addInputRules() {
    return [
      nodeInputRule({
        // No capture group: nodeInputRule treats group 1 as text to keep.
        find: /\{\{\s*\w+\s*\}\}$/,
        type: this.type,
        getAttributes: (match) => ({ name: match[0].replace(/[{}\s]/g, ''), raw: match[0] }),
      }),
    ];
  },
});

const fieldStorage = (editor: Editor) => (editor.storage as unknown as { field: { known: string[] } }).field;

/** No columns yet means nothing to check against (journeys.md J2). */
function markUnknown(token: HTMLElement, known: string[]) {
  const unknown = known.length > 0 && !known.includes(token.dataset.field!);
  token.classList.toggle('unknown', unknown);
  token.lastElementChild!.textContent = unknown ? ', not in your recipients' : '';
}

/** Flags field tokens whose name isn't a recipient column, now and for tokens added later. */
export function markUnknownFields(editor: Editor, known: string[]) {
  fieldStorage(editor).known = known;
  editor.view.dom.querySelectorAll<HTMLElement>('.field-token').forEach((token) => markUnknown(token, known));
}

/** Legacy lists go 5 levels deep: draft-js depth 0 to MAX_LIST_DEPTH 4 (legacy RichTextEditor.tsx:47, 213-221). */
export const MAX_LIST_LEVELS = 5;

/** How many lists the caret is inside. */
export const listLevel = (state: EditorState) => {
  let n = 0;
  for (let d = state.selection.$from.depth; d > 0; d--) if (state.selection.$from.node(d).type.name === 'listItem') n++;
  return n;
};

/**
 * Tab and Shift+Tab always leave the editor (accessibility.md 2.1.2): list items and tables bind
 * them by default. Returning true from a DOM handler skips every keymap without preventDefault, so
 * the browser moves focus. Lists nest with the toolbar's indent buttons instead.
 */
const TabLeaves = Extension.create({
  name: 'tabLeaves',
  addProseMirrorPlugins() {
    return [new Plugin({ props: { handleDOMEvents: { keydown: (_view, event) => event.key === 'Tab' } } })];
  },
});

export const legacyExtensions: Extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3, 4, 5, 6] },
    // Legacy has no code, quote, rule or strike in its toolbar or allowlist.
    code: false,
    codeBlock: false,
    blockquote: false,
    horizontalRule: false,
    strike: false,
    // Links keep only what's stored: no added rel/target/class (the allowlist strips them anyway).
    link: { openOnClick: false, autolink: false, HTMLAttributes: { target: null, rel: null, class: null } },
  }),
  TextStyle,
  Color,
  BackgroundColor,
  TextAlign.configure({ types: ['heading', 'paragraph', 'listItem'] }),
  Superscript,
  LegacyImage,
  LegacyTable,
  LegacyTableRow,
  LegacyTableCell,
  LegacyTableHeader,
  Field,
  TabLeaves,
  Attachments,
];
