import { mergeAttributes, Node, type Extensions } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import Superscript from '@tiptap/extension-superscript';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import { BackgroundColor, Color, TextStyle } from '@tiptap/extension-text-style';
import StarterKit from '@tiptap/starter-kit';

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

/** Legacy table: inline styles kept, no TipTap colgroup or min-width (neither is in the allowlist). */
const LegacyTable = Table.extend({
  addAttributes() {
    return { ...this.parent?.(), ...rawStyle };
  },
  renderHTML({ HTMLAttributes }) {
    return ['table', mergeAttributes(HTMLAttributes), ['tbody', 0]];
  },
}).configure({ resizable: false });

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
 * stored spelling (`{{ name }}` stays as is). See legacy-html.ts for load and save.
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
];
