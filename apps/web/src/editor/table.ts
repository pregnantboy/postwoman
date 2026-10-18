import type { Editor, JSONContent } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import { CellSelection, isInTable, rowIsHeader, selectedRect } from '@tiptap/pm/tables';
import type { Item } from './RichTextEditor.js';
import { cellStyle, ROW_STYLE, TABLE_STYLE } from './word-paste.js';

// TableToolbar (ux/components.md, wireframe 01 f8, S-031b, D-047). Every button follows the
// command's can() check; unavailable ones say why. No text is ever removed (D-039).

export const MAX_TABLE = 20;
const LIMIT = `Tables can have up to ${MAX_TABLE} rows and ${MAX_TABLE} columns`;
const isMac = typeof navigator !== 'undefined' && /Mac|iP(hone|ad)/.test(navigator.platform);

/** A new table in the legacy look (legacy controls/TableControl.tsx, utils/Converter.ts:71-84). */
export function newTable(rows: number, cols: number, header: boolean): JSONContent {
  const cell = (type: string) => ({ type, attrs: { style: cellStyle(cols) }, content: [{ type: 'paragraph' }] });
  return {
    type: 'table',
    attrs: { style: TABLE_STYLE },
    content: Array.from({ length: rows }, (_, r) => ({
      type: 'tableRow',
      attrs: { style: ROW_STYLE },
      content: Array.from({ length: cols }, () => cell(header && r === 0 ? 'tableHeader' : 'tableCell')),
    })),
  };
}

const span = (from: number, to: number, one: string, many: string) => (from === to ? `${one} ${from}` : `${many} ${from} to ${to}`);

/** "3 cells selected, row 2, columns 1 to 3", for the polite live region; null if not a cell selection. */
export function describeCellSelection(editor: Editor): string | null {
  const { selection } = editor.state;
  if (!(selection instanceof CellSelection)) return null;
  const { top, bottom, left, right } = selectedRect(editor.state);
  const cells = selection.ranges.length;
  return `${cells} ${cells === 1 ? 'cell' : 'cells'} selected, ${span(top + 1, bottom, 'row', 'rows')}, ${span(left + 1, right, 'column', 'columns')}.`;
}

/** Table group buttons, or null when the caret isn't in a table (the group is hidden). */
export function tableItems(editor: Editor, say: (s: string) => void): Item[] | null {
  if (!isInTable(editor.state)) return null;
  const { map, table } = selectedRect(editor.state);
  const can = editor.can();
  const fullRows = map.height >= MAX_TABLE && LIMIT;
  const fullCols = map.width >= MAX_TABLE && LIMIT;
  const cellAttrs = editor.getAttributes(editor.isActive('tableHeader') ? 'tableHeader' : 'tableCell') as { colspan?: number; rowspan?: number };
  const button = (label: string, run: () => boolean, unavailable: string | false = false, pressed?: boolean): Item => ({
    label,
    glyph: label,
    unavailable,
    pressed,
    run: () => void run(),
  });
  return [
    button('Add row above', () => editor.chain().addRowBefore().run(), fullRows),
    button('Add row below', () => editor.chain().addRowAfter().run(), fullRows),
    button('Add column left', () => editor.chain().addColumnBefore().run(), fullCols),
    button('Add column right', () => editor.chain().addColumnAfter().run(), fullCols),
    button('Delete row', () => editor.chain().deleteRow().run(), !can.deleteRow() && 'Use Delete table to remove the only row'),
    button('Delete column', () => editor.chain().deleteColumn().run(), !can.deleteColumn() && 'Use Delete table to remove the only column'),
    button('Header row', () => editor.chain().toggleHeaderRow().run(), false, rowIsHeader(map, table, 0)),
    button(
      'Merge cells',
      () => editor.chain().mergeCells().run() && (announce(say, 'Cells merged. Their text is now in one cell.'), true),
      !can.mergeCells() && 'Select 2 or more cells next to each other to merge',
    ),
    button(
      'Split cell',
      () => {
        const n = (cellAttrs.colspan ?? 1) * (cellAttrs.rowspan ?? 1);
        return editor.chain().splitCell().run() && (announce(say, `Cell split into ${n}.`), true);
      },
      !can.splitCell() && 'Put the cursor in a merged cell to split it',
    ),
    button('Delete table', () => {
      // Its own undo step, so Ctrl/Cmd+Z brings back just the table.
      const done = editor
        .chain()
        .command(({ tr }) => (closeHistory(tr), true))
        .deleteTable()
        .run();
      // The group goes with the table, so focus goes back to the text.
      editor.view.focus();
      if (done) announce(say, `Table deleted. Press ${isMac ? 'Cmd' : 'Ctrl'}+Z to undo.`);
      return done;
    }),
  ];
}

/** Cleared first, so the same message twice is announced twice. */
export function announce(say: (s: string) => void, message: string) {
  say('');
  setTimeout(() => say(message), 50);
}
