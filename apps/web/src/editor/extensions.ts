import { Extension, mergeAttributes, type Editor, Node, nodeInputRule, nodePasteRule, type Extensions } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import Superscript from '@tiptap/extension-superscript';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import { BackgroundColor, Color, TextStyle } from '@tiptap/extension-text-style';
import StarterKit from '@tiptap/starter-kit';
import { Plugin, type EditorState } from '@tiptap/pm/state';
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

/**
 * Rows and cells that table commands create (add row/column, split) have no style, so in an email
 * they'd have no border. In a table with the legacy look they get it. Widths aren't recomputed.
 */
const legacyTableLook = new Plugin({
  appendTransaction(trs, _old, state) {
    if (!trs.some((tr) => tr.docChanged)) return null;
    // ponytail: walks the whole doc on each edit; fine for email-sized bodies.
    const tr = state.tr;
    state.doc.descendants((node, pos) => {
      if (node.type.name !== 'table') return node.isBlock;
      if (!node.attrs.style) return false;
      const cols = node.firstChild?.childCount ?? 1;
      node.descendants((child, at) => {
        if (child.attrs.style !== null || !['tableRow', 'tableCell', 'tableHeader'].includes(child.type.name)) return child.type.name === 'tableRow';
        tr.setNodeAttribute(pos + 1 + at, 'style', child.type.name === 'tableRow' ? ROW_STYLE : cellStyle(cols));
        return child.type.name === 'tableRow';
      });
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
}).configure({ inline: true });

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
];
