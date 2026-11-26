import { Editor } from '@tiptap/core';
import { useEffect, useImperativeHandle, useReducer, useRef, useState, type DragEvent, type FormEvent, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { flushSync } from 'react-dom';
import {
  AlignCenterIcon,
  AlignJustifyIcon,
  AlignLeftIcon,
  AlignRightIcon,
  BaselineIcon,
  BoldIcon,
  BracesIcon,
  CheckIcon,
  CircleAlertIcon,
  ChevronDownIcon,
  ImageIcon,
  IndentDecreaseIcon,
  IndentIncreaseIcon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  PaperclipIcon,
  TableIcon,
  UnderlineIcon,
} from 'lucide-react';
import { FIELD_ONLY, IMAGE_HOSTS, IMAGE_HOSTS_RULE, imageHost, isAllowedImageSrc, type FileKind } from '@postwoman/contracts';
import { Field } from '@/components/field';
import { buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { fileSize } from '../recipients/upload.js';
import { getFilesOrigin } from './file-status.js';
import { legacyExtensions, listLevel, markUnknownFields, MAX_LIST_LEVELS } from './extensions.js';
import { toEditorHtml, toStored } from './legacy-html.js';
import { announce, describeCellSelection, MAX_TABLE, newTable, tableItems } from './table.js';
import { pasteProps } from './word-paste.js';
import './editor.css';

// Email body editor (S-031a, ux/components.md RichTextEditor, wireframe 01 f2). Toolbar per the
// ARIA toolbar pattern: one Tab stop, arrow keys inside (roving tabindex), toggles with
// aria-pressed, unavailable buttons aria-disabled (not disabled) so their reason can be heard.
// Toggles keep focus on the button; menu choices and dialogs return focus to the text. Mouse
// clicks never take focus from the text (mousedown is cancelled).

/**
 * Legacy text colours (legacy/frontend/src/components/common/rich-text-editor/RichTextEditor.tsx:72-85)
 * minus light grey and red, which fail 4.5:1 on white (ux/components.md). Loaded text keeps its colour.
 */
export const COLOURS = [
  { name: 'Black', value: 'rgb(0,0,0)' },
  { name: 'Grey', value: 'rgb(100,112,125)' },
  { name: 'Blue', value: 'rgb(44,44,220)' },
  { name: 'Teal', value: 'rgb(0,124,143)' },
  { name: 'Dark blue', value: 'rgb(33,33,165)' },
  { name: 'Dark teal', value: 'rgb(0,99,114)' },
  { name: 'Dark red', value: 'rgb(175,63,74)' },
  { name: 'Navy', value: 'rgb(4,6,81)' },
  { name: 'Deep teal', value: 'rgb(0,74,86)' },
  { name: 'Maroon', value: 'rgb(139,52,58)' },
];

/** Normal, H1, H2, H4 as in legacy (RichTextEditor.tsx:67-70). */
const STYLES = [
  { name: 'Normal text', level: 0 },
  { name: 'Large heading', level: 1 },
  { name: 'Medium heading', level: 2 },
  { name: 'Small heading', level: 4 },
] as const;

const isMac = typeof navigator !== 'undefined' && /Mac|iP(hone|ad)/.test(navigator.platform);

/**
 * Toolbar button (editor.html): 32 px, 4 px radius, 16 px icons at weight 400, the same as the idle toolbar
 * (MessageView.tsx IdleBody) so nothing moves when the editor wakes (D-133 (6)); pressed navy wash + navy.
 */
const TB =
  'inline-flex h-8 min-w-8 cursor-pointer items-center justify-center gap-1 rounded-md border border-transparent text-sm text-foreground hover:bg-muted aria-pressed:bg-accent aria-pressed:text-primary aria-disabled:cursor-not-allowed aria-disabled:text-muted-foreground aria-disabled:hover:bg-transparent [&_svg]:size-4 [&_svg]:shrink-0';

/**
 * Field-only URLs stay as typed (legacy RichTextEditor.tsx:104-123), with a fallback too, so the server's
 * fallback_in_attribute blocker sees it rather than a valid https://{{…}} (D-160 (2)); bare hosts get https://.
 */
export function linkHref(input: string): string {
  const url = input.trim();
  if (FIELD_ONLY.test(url) || /^(https?:|mailto:)/i.test(url)) return url;
  return `https://${url}`;
}

/**
 * The image dialog's error for an address, or null if a message may use it: the shared S-033 rule (https on
 * one of IMAGE_HOSTS, or a field), so the dialog refuses exactly what test and send refuse (D-134, SA-47 J9).
 */
export function imageSrcError(src: string): string | null {
  const value = src.trim();
  if (isAllowedImageSrc(value, { filesOrigin: getFilesOrigin() })) return null;
  const host = /^https?:\/\//i.test(value) ? imageHost(value) : undefined;
  // Not a web address, or an allowed host over http:.
  if (!host || (IMAGE_HOSTS as readonly string[]).includes(host)) return 'Enter the full image address, starting with https://.';
  return `This image is on ${host}. ${IMAGE_HOSTS_RULE}`;
}

interface Props {
  /** Stored HTML; read once when the editor opens. */
  value: string;
  onChange: (storedHtml: string) => void;
  /** id of the visible label. */
  labelledBy: string;
  /** Recipient columns for Insert field. */
  fields: string[];
  /** id of error text for the message, if any. */
  describedBy?: string;
  /** Sets aria-invalid; defaults to whether describedBy is set. */
  invalid?: boolean;
  /** No editing and no toolbar (e.g. the draft changed elsewhere). */
  readOnly?: boolean;
  /** Focus left the whole editor: text, toolbar, menus and dialogs count as inside (autosave on blur). */
  onBlur?: () => void;
  /** `focus()` puts the caret back in the text, e.g. from a Review blocker link. */
  ref?: Ref<EditorHandle>;
  /** Called once the editor exists (it loads on first use on the campaign page, D-121). */
  onReady?: () => void;
  /** Drawn on the compose window's sheet: no frame of its own (campaign-v4.html). */
  onSheet?: boolean;
  /** The draft that uploads belong to: shows image upload, Attach file and drop (S-138, S-036). */
  campaignId?: number;
}
/** What the officer did before the editor loaded (D-121, D-128): replayed in order once it's ready. */
export type Early = { text: string } | { key: 'Enter' | 'Backspace' } | { command: string };
export interface EditorHandle {
  focus: () => void;
  /**
   * Caret at the end, then each early input as if it happened now: text typed or pasted, Enter and
   * Backspace as keys, and a toolbar command (by its button's name) through the toolbar itself.
   * `focus` false: the officer has moved on, so the edits land without taking focus back.
   */
  replay: (early: Early[], focus: boolean) => void;
}


/** The uploader, loaded on first use (SA-67 §10). */
const uploader = () => import('./upload.js');

/** The browser's file chooser, from an input made for the purpose: none sits in the page (S-036 Attach file). */
function chooseFile(onFile: (file: File) => void) {
  const input = Object.assign(document.createElement('input'), { type: 'file' });
  input.onchange = () => input.files?.[0] && onFile(input.files[0]);
  input.click();
}

/** Takes an uploaded file's URL out of the message again: its upload stopped, so it would never be checked. */
function removeUrl(editor: Editor, url: string) {
  const ranges: { from: number; to: number }[] = [];
  editor.state.doc.descendants((node, pos) => {
    if ((node.type.name === 'image' && node.attrs.src === url) || (node.isText && node.marks.some((m) => m.type.name === 'link' && m.attrs.href === url))) ranges.push({ from: pos, to: pos + node.nodeSize });
  });
  const tr = editor.state.tr;
  for (const r of ranges.reverse()) tr.delete(r.from, r.to);
  if (ranges.length) editor.view.dispatch(tr);
}

export function RichTextEditor({ value, onChange, labelledBy, fields, describedBy, invalid = !!describedBy, readOnly = false, onBlur, ref, onReady, onSheet = false, campaignId }: Props) {
  const mount = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [dialog, setDialog] = useState<Dialogs | null>(null);
  const [said, say] = useState('');
  // Where a typed `{{` starts, while the field picker it opened is up (D-057).
  const [picker, setPicker] = useState<number | null>(null);
  const known = useRef(fields);
  known.current = fields;
  const opener = useRef<HTMLElement | null>(null);
  // The browser can move the caret when focus comes back from a dialog, so the selection is kept.
  const selection = useRef({ from: 0, to: 0 });
  const changed = useRef(onChange);
  changed.current = onChange;
  // Uploads (S-138, S-036): a refusal or a stopped upload, shown under the toolbar; the file chosen or dropped.
  const [uploadError, setUploadError] = useState('');
  const [dropping, setDropping] = useState(false);
  const [chosen, setChosen] = useState<File | null>(null);

  useEffect(() => {
    const e = new Editor({
      element: mount.current!,
      extensions: legacyExtensions,
      content: toEditorHtml(value),
      editorProps: {
        attributes: { role: 'textbox', 'aria-labelledby': labelledBy, 'aria-multiline': 'true' },
        ...pasteProps,
        handleTextInput: (view, from, _to, text) => {
          if (text === '{' && known.current.length && view.state.doc.textBetween(Math.max(0, from - 1), from) === '{') {
            // After the second brace is in, and only if the caret is still right after it.
            setTimeout(() => {
              const { state } = view;
              if (state.selection.empty && state.selection.from === from + 1 && state.doc.textBetween(from - 1, from + 1) === '{{') setPicker(from - 1);
            });
          }
          return false;
        },
      },
      onTransaction: rerender,
      onSelectionUpdate: ({ editor }) => {
        const cells = describeCellSelection(editor);
        // Cleared when the cell selection ends, so a stale count isn't left in the region.
        say((was) => cells ?? (/ selected, /.test(was) ? '' : was));
      },
      onUpdate: ({ editor }) => changed.current(toStored(editor.getHTML())),
    });
    setEditor(e);
    onReady?.();
    return () => e.destroy();
  }, []); // value is the initial content only

  useEffect(() => {
    if (editor) markUnknownFields(editor, fields);
  }, [editor, fields]);

  useEffect(() => {
    const dom = editor?.view.dom;
    if (!dom) return;
    // Not editorProps.attributes: those are fixed when the editor is made.
    const set = (name: string, value: string | false) => (value ? dom.setAttribute(name, value) : dom.removeAttribute(name));
    set('aria-describedby', describedBy ?? false);
    set('aria-invalid', invalid && 'true');
    set('aria-readonly', readOnly && 'true');
    if (editor!.isEditable === readOnly) editor!.setEditable(!readOnly, false); // no update event, so no autosave
  }, [editor, describedBy, invalid, readOnly]);

  useImperativeHandle(
    ref,
    () => ({
      focus: () => editor?.view.focus(),
      // view.focus() now, not focus() on the next frame: keys typed meanwhile must land in the text (D-121).
      replay: (early, focus) => {
        if (!editor) return;
        if (focus) editor.view.focus();
        editor.commands.setTextSelection(editor.state.doc.content.size);
        for (const e of early) {
          if ('text' in e) editor.commands.insertContent(e.text, { applyInputRules: true });
          // The command the officer woke the editor with: its own button, so it runs exactly as a click would.
          else if ('command' in e) [...(root.current?.querySelectorAll<HTMLButtonElement>('[role="toolbar"] button') ?? [])].find((b) => b.getAttribute('aria-label')?.startsWith(e.command))?.click();
          // Backspace inside a line is the browser's own deletion, which the keymap doesn't do: delete one character.
          else if (e.key === 'Backspace' && editor.state.selection.$from.parentOffset > 0) editor.commands.deleteRange({ from: editor.state.selection.from - 1, to: editor.state.selection.from });
          else editor.commands.keyboardShortcut(e.key);
        }
      },
    }),
    [editor],
  );

  const open = (d: Dialogs) => {
    // Caret in a link: edit the whole link.
    if (d === 'link' && editor!.state.selection.empty) editor!.commands.extendMarkRange('link');
    opener.current = document.activeElement as HTMLElement;
    selection.current = { from: editor!.state.selection.from, to: editor!.state.selection.to };
    setDialog(d);
  };
  /** After inserting, back to the text; after Cancel or Escape, back to what opened the dialog. */
  const close = (inserted: boolean) => {
    flushSync(() => setDialog(null)); // the open modal makes the text inert until it's gone
    if (!inserted && opener.current && opener.current !== editor!.view.dom) return opener.current.focus();
    const { from, to } = inserted ? editor!.state.selection : selection.current;
    editor!.commands.setTextSelection({ from, to });
    editor!.view.focus(); // now, not on the next frame like commands.focus()
  };
  /** Upload, put its URL in the message at once, and take it out again if the upload stops (SA-67 §6). */
  const upload = async (kind: FileKind, file: File, insert: (url: string) => void): Promise<string | null> => {
    const { startUpload } = await uploader();
    const started = await startUpload(campaignId!, kind, file);
    if (!started.ok) return started.error;
    insert(started.publicUrl);
    void started.done.then((ok) => {
      if (ok) return;
      removeUrl(editor!, started.publicUrl);
      setUploadError(`The upload of ${file.name} stopped. Check your connection, then upload it again.`);
    });
    return null;
  };
  /** Attach file (UX-72): the link at the cursor, "clinic-map.pdf (1.2 MB)", as legacy's InlineAttachmentControl. */
  const attach = async (file: File) => {
    setUploadError('');
    const error = await upload('attachment', file, (href) =>
      editor!
        .chain()
        .focus()
        .insertContent([{ type: 'text', text: file.name, marks: [{ type: 'link', attrs: { href } }] }, { type: 'text', text: ` (${fileSize(file.size)})` }])
        .run(),
    );
    if (error) setUploadError(error);
  };
  /** A file dropped on the message: an image opens Add image with it chosen, for its alt text; anything else is attached. */
  const onDrop = (event: DragEvent) => {
    setDropping(false);
    const file = event.dataTransfer.files[0];
    if (!campaignId || readOnly || !file) return;
    event.preventDefault();
    const at = editor!.view.posAtCoords({ left: event.clientX, top: event.clientY });
    if (at) editor!.commands.setTextSelection(at.pos);
    if (file.type.startsWith('image/')) {
      setChosen(file);
      open('image');
    } else void attach(file);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey) && editor?.isFocused) {
      event.preventDefault();
      open('link');
    }
  };

  return (
    <div ref={root} className={onSheet ? 'rte rte--sheet' : 'rte rounded-xl border border-input bg-card'} onKeyDown={onKeyDown} onBlur={(e) => onBlur && !e.currentTarget.contains(e.relatedTarget) && onBlur()}>
      {editor && !readOnly && (
        <Toolbar
          editor={editor}
          fields={fields}
          openDialog={open}
          attach={campaignId ? () => chooseFile((file) => void attach(file)) : undefined}
          say={say}
          picker={picker}
          closePicker={(refocus, typed) => {
            const at = picker;
            setPicker(null);
            if (refocus && at !== null) {
              // The caret is still where typing stopped (the menu only took DOM focus), which may be
              // past the braces if keys arrived before the menu opened, so it isn't moved.
              editor.view.focus();
              // Typing on after `{{`: the key goes into the text, so `{{name}}` can still be typed;
              // Backspace deletes as it would have, as if the menu had never opened.
              const { from } = editor.state.selection;
              if (typed === 'Backspace') editor.commands.deleteRange({ from: from - 1, to: from });
              else if (typed) editor.commands.insertContent(typed, { applyInputRules: true });
            }
          }}
        />
      )}
      {campaignId && !readOnly && uploadError && (
        <p role="alert" className="flex items-start gap-1.5 px-10 pt-3 text-sm font-semibold text-danger max-sm:px-4">
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {uploadError}
        </p>
      )}
      <div
        className={cn('relative', dropping && 'rte--drop')}
        onDragOver={(e) => campaignId && !readOnly && e.dataTransfer.types.includes('Files') && (e.preventDefault(), setDropping(true))}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDropping(false)}
        onDrop={onDrop}
      >
        <div ref={mount} className="rte-body rounded-b-xl" />
        {/* A browser shows a file's name only once it's dropped, so the overlay can't name it (UX-72 drop). */}
        {dropping && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-2 grid place-items-center rounded-lg border-2 border-dashed border-primary bg-accent/85 p-4 text-center text-lg font-semibold text-primary">
            Drop to upload
          </div>
        )}
      </div>
      <p className="sr-only" role="status">
        {said}
      </p>
      {editor && dialog === 'link' && <LinkDialog editor={editor} at={selection.current} close={close} />}
      {editor && dialog === 'image' && (
        <ImageDialog
          editor={editor}
          at={selection.current}
          close={(inserted) => (setChosen(null), close(inserted))}
          upload={campaignId ? (file, insert) => upload('image', file, insert) : undefined}
          dropped={chosen}
        />
      )}
      {editor && dialog === 'table' && <TableDialog editor={editor} at={selection.current} close={close} />}
    </div>
  );
}

type Dialogs = 'link' | 'image' | 'table';

export interface Item {
  label: string;
  glyph: ReactNode;
  pressed?: boolean;
  /** Why it can't be used now; makes the button aria-disabled. */
  unavailable?: string | false;
  shortcut?: string;
  /** Opens a dialog (aria-haspopup), so it isn't a toggle. */
  dialog?: boolean;
  /** A rule before it: starts a group (visual-design.md §7). */
  sep?: boolean;
  /** Text label button ("Normal text", Table group) rather than a 32 px icon. */
  wide?: boolean;
  /** Outline `sm` button at the end ("Insert field"). */
  outline?: boolean;
  run?: () => void;
  /** Menu options; `toText` choices return focus to the text, the rest to the menu button. */
  menu?: { label: string; checked?: boolean; swatch?: string; toText?: boolean; run: () => void }[];
}

interface ToolbarProps {
  editor: Editor;
  fields: string[];
  openDialog: (d: Dialogs) => void;
  say: (s: string) => void;
  /** Start of a typed `{{` while it has the field picker open. */
  picker: number | null;
  closePicker: (refocus: boolean, typed?: string) => void;
  /** Attach file opens the file chooser (S-036); absent, no button. */
  attach?: () => void;
}

function Toolbar({ editor, fields, openDialog, say, picker, closePicker, attach }: ToolbarProps) {
  const [active, setActive] = useState(0);
  const [tips, setTips] = useState(true);
  const bar = useRef<HTMLDivElement>(null);
  const style = STYLES.find((s) => (s.level ? editor.isActive('heading', { level: s.level }) : editor.isActive('paragraph')));
  const colour = editor.getAttributes('textStyle').color as string | undefined;
  const aligned = (a: string) => editor.isActive({ textAlign: a }) || (a === 'left' && !['center', 'right', 'justify'].some((x) => editor.isActive({ textAlign: x })));
  const notInList = 'Put the cursor in a list to indent it';
  const colourName = colour ? (COLOURS.find((c) => c.value === colour)?.name ?? 'Custom') : 'Default';

  const table = tableItems(editor, say);
  const items: Item[] = [
    {
      label: `Text style: ${style?.name ?? 'Mixed'}`,
      glyph: style?.name ?? 'Mixed',
      wide: true,
      menu: STYLES.map((s) => ({
        label: s.name,
        checked: s === style,
        run: () => (s.level ? editor.chain().setHeading({ level: s.level }).run() : editor.chain().setParagraph().run()),
      })),
    },
    { label: 'Bold', glyph: <BoldIcon />, sep: true, shortcut: 'Control+B', pressed: editor.isActive('bold'), run: () => editor.chain().toggleBold().run() },
    { label: 'Italic', glyph: <ItalicIcon />, shortcut: 'Control+I', pressed: editor.isActive('italic'), run: () => editor.chain().toggleItalic().run() },
    { label: 'Underline', glyph: <UnderlineIcon />, shortcut: 'Control+U', pressed: editor.isActive('underline'), run: () => editor.chain().toggleUnderline().run() },
    {
      label: `Text colour: ${colourName}`,
      // The icon takes the current colour; every palette colour passes 4.5:1 on the toolbar.
      glyph: <BaselineIcon style={colour ? { color: colour } : undefined} />,
      wide: true,
      menu: [
        { label: 'Default', checked: !colour, run: () => editor.chain().unsetColor().run() },
        ...COLOURS.map((c) => ({ label: c.name, swatch: c.value, checked: c.value === colour, run: () => editor.chain().setColor(c.value).run() })),
      ],
    },
    ...(['left', 'center', 'right', 'justify'] as const).map((a) => ({
      label: a === 'justify' ? 'Justify' : `Align ${a === 'center' ? 'centre' : a}`,
      glyph: { left: <AlignLeftIcon />, center: <AlignCenterIcon />, right: <AlignRightIcon />, justify: <AlignJustifyIcon /> }[a],
      sep: a === 'left',
      pressed: aligned(a),
      run: () => editor.chain().setTextAlign(a).run(),
    })),
    { label: 'Bulleted list', glyph: <ListIcon />, sep: true, pressed: editor.isActive('bulletList'), run: () => editor.chain().toggleBulletList().run() },
    { label: 'Numbered list', glyph: <ListOrderedIcon />, pressed: editor.isActive('orderedList'), run: () => editor.chain().toggleOrderedList().run() },
    {
      label: 'Increase indent',
      glyph: <IndentIncreaseIcon />,
      unavailable: listLevel(editor.state) >= MAX_LIST_LEVELS ? `Lists can have up to ${MAX_LIST_LEVELS} levels` : !editor.can().sinkListItem('listItem') && notInList,
      run: () => editor.chain().sinkListItem('listItem').run(),
    },
    { label: 'Decrease indent', glyph: <IndentDecreaseIcon />, unavailable: !editor.can().liftListItem('listItem') && notInList, run: () => editor.chain().liftListItem('listItem').run() },
    { label: 'Link', glyph: <LinkIcon />, sep: true, shortcut: 'Control+K', dialog: true, run: () => openDialog('link') },
    { label: 'Image', glyph: <ImageIcon />, dialog: true, run: () => openDialog('image') },
    ...(attach ? [{ label: 'Attach file', glyph: <PaperclipIcon />, run: attach }] : []),
    { label: 'Table', glyph: <TableIcon />, dialog: true, unavailable: !!table && "Tables can't go inside tables", run: () => openDialog('table') },
    {
      label: 'Insert field',
      glyph: (
        <>
          <BracesIcon />
          Insert field
        </>
      ),
      outline: true,
      unavailable: !fields.length && 'Choose recipients to see their fields, or type {{field}}',
      menu: fields.map((name) => ({
        label: name,
        toText: true,
        run: () => {
          const chain = editor.chain().focus();
          // From a typed `{{`: the braces become the field.
          if (picker !== null && editor.state.doc.textBetween(picker, picker + 2) === '{{') chain.deleteRange({ from: picker, to: picker + 2 });
          chain.insertContent({ type: 'field', attrs: { name, raw: `{{${name}}}` } }).run();
          announce(say, `Field ${name} inserted.`);
        },
      })),
    },
  ];

  const all = [...items, ...(table ?? [])];
  const first = items.length;
  const current = Math.min(active, all.length - 1); // the table group can disappear under it

  const onKeyDown = (event: KeyboardEvent) => {
    const buttons = [...bar.current!.querySelectorAll<HTMLElement>('[data-tb]')];
    const at = buttons.indexOf(event.target as HTMLElement);
    if (at < 0) return; // inside a menu
    if (event.key === 'Escape') return setTips(false); // 1.4.13: dismiss the tooltip without moving focus
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: buttons.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    buttons[(next + buttons.length) % buttons.length]!.focus();
  };

  const render = (item: Item, i: number) => {
      const props = {
        'data-tb': '',
        // Insert field in navy, as idle (D-133 (6)); muted when it can't be used.
        className: item.outline ? cn(buttonVariants({ variant: 'outline', size: 'sm', unavailable: !!item.unavailable }), !item.unavailable && 'text-primary') : cn(TB, (item.wide || i >= first) && 'px-2'),
        tabIndex: i === current ? 0 : -1,
        onFocus: () => {
          setActive(i);
          setTips(true);
        },
        onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault(),
        'aria-label': item.label,
        'aria-disabled': item.unavailable ? true : undefined,
        'aria-describedby': item.unavailable ? `rte-why-${i}` : undefined,
      };
      // Visible tooltip on hover and keyboard focus (title only shows on hover). aria-hidden: the
      // name is already aria-label and the shortcut aria-keyshortcuts.
      const named = item.shortcut ? `${item.label} (${item.shortcut.replace('Control', isMac ? 'Cmd' : 'Ctrl')})` : item.label;
      // Unavailable: the tooltip shows the reason, not only to screen readers (D-124 (2), UX-49).
      const tip = item.unavailable || named;
      const why = (
        <>
          <span className="rte-tip" aria-hidden="true">
            {tip}
          </span>
          {item.unavailable && (
            <span id={`rte-why-${i}`} hidden>
              {item.unavailable}
            </span>
          )}
        </>
      );
      const sep = item.sep && <span key={`sep${i}`} className="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />;
      if (item.menu) {
        const fromBraces = item.label === 'Insert field' && picker !== null;
        return [
          sep,
          <MenuButton key={i} button={props} glyph={item.glyph} why={why} items={item.menu} disabled={!!item.unavailable} autoOpen={fromBraces} onDismiss={fromBraces ? closePicker : undefined} hint={item.outline ? 'Arrow keys to choose, Enter to insert, Escape to close.' : undefined} end={item.outline} />,
        ];
      }
      return [
        sep,
        <span key={i} className="rte-item">
          <button type="button" {...props} aria-pressed={item.dialog ? undefined : item.pressed} aria-haspopup={item.dialog ? 'dialog' : undefined} aria-keyshortcuts={isMac ? item.shortcut?.replace('Control', 'Meta') : item.shortcut} onClick={() => !item.unavailable && item.run!()}>
            <span aria-hidden="true" className="contents">
              {item.glyph}
            </span>
          </button>
          {why}
        </span>,
      ];

  };

  return (
    <div
      className={cn('rte-toolbar flex flex-wrap items-center gap-0.5 rounded-t-xl border-b border-border bg-background p-1.5', !tips && 'rte-notips')}
      role="toolbar"
      aria-label="Message formatting"
      ref={bar}
      onKeyDown={onKeyDown}
      onPointerEnter={() => setTips(true)}
    >
      {items.map((item, i) => render(item, i))}
      {table && (
        <span role="group" aria-label="Table" className="mt-1 flex basis-full flex-wrap items-center gap-0.5 border-t border-border pt-1.5">
          <span className="mr-1 text-sm font-semibold text-muted-foreground" aria-hidden="true">
            Table:
          </span>
          {table.map((item, j) => render(item, first + j))}
        </span>
      )}
    </div>
  );
}

/** ARIA menu button: Enter, Space or Down opens; Up/Down move; Escape or Tab closes. */
interface MenuProps {
  button: Record<string, unknown>;
  glyph: ReactNode;
  why: ReactNode;
  items: NonNullable<Item['menu']>;
  disabled: boolean;
  /** Opened from outside (typed `{{`): then closing goes through onDismiss, not back to the button. */
  autoOpen?: boolean;
  onDismiss?: (refocus: boolean, typed?: string) => void;
  /** Hint line at the bottom of the menu (FieldPicker). */
  hint?: string;
  /** Pushed to the end of the toolbar, menu opening to the left. */
  end?: boolean;
}

function MenuButton({ button, glyph, why, items, disabled, autoOpen, onDismiss, hint, end }: MenuProps) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (autoOpen) setOpen(true);
  }, [autoOpen]);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const radio = items.some((it) => it.checked !== undefined);

  useEffect(() => {
    if (!open) return;
    const options = [...list.current!.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
    (options.find((o) => o.getAttribute('aria-checked') === 'true') ?? options[0])?.focus();
  }, [open]);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (onDismiss) onDismiss(refocus);
    else if (refocus) trigger.current?.focus();
  };
  const onMenuKey = (event: KeyboardEvent) => {
    const options = [...list.current!.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
    const at = options.indexOf(document.activeElement as HTMLElement);
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: options.length - 1 }[event.key];
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (onDismiss && (event.key.length === 1 || event.key === 'Backspace') && !event.ctrlKey && !event.metaKey && !event.altKey) {
      // Opened by typing `{{`: typing on (Space included) or Backspace closes it and goes to the text.
      event.preventDefault();
      setOpen(false);
      onDismiss(true, event.key);
    } else if (next !== undefined) {
      event.preventDefault();
      options[(next + options.length) % options.length]!.focus();
    }
  };

  return (
    <span className={cn('rte-item', end && 'ml-auto')} onBlur={(e) => open && !e.currentTarget.contains(e.relatedTarget) && close(false)}>
      <button
        type="button"
        {...button}
        ref={trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => !disabled && setOpen(!open)}
        onKeyDown={(e) => e.key === 'ArrowDown' && !disabled && (e.preventDefault(), setOpen(true))}
      >
        <span aria-hidden="true" className="contents">
          {glyph}
          <ChevronDownIcon className="size-4" />
        </span>
      </button>
      {why}
      {open && (
        <ul
          role="menu"
          aria-label={String(button['aria-label']).split(':')[0]}
          // editor.html menus: card paper, the strong rule, 6 px radius, the letter shadow.
          className={cn('absolute top-full z-20 mt-1 min-w-56 rounded-lg border border-input bg-card p-1 text-card-foreground shadow-letter', end ? 'right-0' : 'left-0')}
          ref={list}
          onKeyDown={onMenuKey}
        >
          {items.map((it) => (
            <li role="none" key={it.label}>
              <button
                type="button"
                role={radio ? 'menuitemradio' : 'menuitem'}
                aria-checked={radio ? !!it.checked : undefined}
                tabIndex={-1}
                className="flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:text-primary aria-checked:font-semibold aria-checked:text-primary"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  it.run();
                  close(!it.toText);
                }}
              >
                {it.swatch && <span className="size-4 shrink-0 rounded-sm border border-foreground/40" style={{ background: it.swatch }} aria-hidden="true" />}
                {it.label}
                {it.checked && <CheckIcon className="ml-auto size-4" aria-hidden="true" />}
              </button>
            </li>
          ))}
          {hint && (
            <li role="none" aria-hidden="true" className="mt-1 border-t border-border px-2 pt-1 text-xs text-muted-foreground">
              {hint}
            </li>
          )}
        </ul>
      )}
    </span>
  );
}

/**
 * Native modal dialog: focus moves in, the page behind is inert. It is never close()d, only
 * unmounted, because the browser's focus restore on close() puts the caret at the start of the text.
 */
function Dialog({ title, submit, close, onSubmit, children }: { title: string; submit: string; close: () => void; onSubmit: (form: FormData) => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current!.open) ref.current!.showModal();
  }, []);
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(new FormData(event.currentTarget));
  };
  return (
    <dialog
      ref={ref}
      // Drawn as the app's sheet (editor.html dialogs, D-133): paper with a card footer, the sheet shadow, a
      // transparent border that forced colours draws, and the sheet-in motion (instant under reduced motion).
      className="m-auto max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-[34rem] overflow-y-auto rounded-lg border border-transparent bg-background p-0 text-foreground shadow-sheet animate-sheet-in backdrop:bg-foreground/45"
      aria-labelledby="rte-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <form onSubmit={send} noValidate>
        <h2 id="rte-dialog-title" className="px-10 pt-6 pb-3 text-sheet font-semibold max-sm:px-4">
          {title}
        </h2>
        <div className="grid gap-4 px-10 pt-3 pb-6 max-sm:px-4">{children}</div>
        {/* Safe button first, then the action; at 320 they stack with the action on top. Enter still submits. */}
        <div className="flex flex-wrap justify-end gap-3 border-t border-border bg-card px-10 py-4 max-sm:flex-col-reverse max-sm:px-4">
          <button type="button" className={cn(buttonVariants({ variant: 'outline' }))} onClick={close}>
            Cancel
          </button>
          <button type="submit" className={cn(buttonVariants())}>
            {submit}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function FieldInput({ name, label, error, hint, ...rest }: { name: string; label: string; error?: string | null; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = `rte-${name}`;
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <Input id={id} name={name} aria-invalid={error ? true : undefined} aria-describedby={described} {...rest} />
    </Field>
  );
}

/** Native checkbox, navy, 20 px in a 44 px row, label to the right (editor.html `.check`). */
function Check({ id, label, ...rest }: { id: string; label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="flex min-h-11 items-center gap-3">
      <input id={id} type="checkbox" className="size-5 cursor-pointer accent-primary" {...rest} />
      <label htmlFor={id} className="cursor-pointer font-semibold">
        {label}
      </label>
    </div>
  );
}

type At = { from: number; to: number };

function LinkDialog({ editor, at, close }: { editor: Editor; at: At; close: (inserted: boolean) => void }) {
  const [error, setError] = useState<string | null>(null);
  const existing = editor.getAttributes('link').href as string | undefined;
  const { from, to } = at;
  const onSubmit = (form: FormData) => {
    const url = String(form.get('url')).trim();
    const text = String(form.get('text') ?? '').trim();
    if (!url) {
      setError('Enter a web address or a field.');
      return document.getElementById('rte-url')?.focus();
    }
    const href = linkHref(url);
    if (from === to) editor.chain().setTextSelection(at).insertContent({ type: 'text', text: text || url, marks: [{ type: 'link', attrs: { href } }] }).run();
    else editor.chain().setTextSelection(at).setLink({ href }).run();
    close(true);
  };
  return (
    <Dialog title={existing ? 'Edit link' : 'Add link'} submit={existing ? 'Save link' : 'Insert link'} close={() => close(false)} onSubmit={onSubmit}>
      {from === to && <FieldInput name="text" label="Link text" hint="Leave blank to show the address" autoFocus />}
      <FieldInput name="url" label="Web address" hint="Or a field, such as {{link}}" error={error} defaultValue={existing ?? ''} autoFocus={from !== to} />
      {existing && (
        <button
          type="button"
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'justify-self-start')}
          onClick={() => {
            editor.chain().setTextSelection(at).unsetLink().run();
            close(true);
          }}
        >
          Remove link
        </button>
      )}
    </Dialog>
  );
}

function ImageDialog({
  editor,
  at,
  close,
  upload,
  dropped,
}: {
  editor: Editor;
  at: At;
  close: (inserted: boolean) => void;
  /** Uploads and inserts (S-138); absent, images come by address only. Answers an error to show, or null. */
  upload?: (file: File, insert: (src: string) => void) => Promise<string | null>;
  /** A file dropped on the message, already chosen. */
  dropped?: File | null;
}) {
  const [errors, setErrors] = useState<{ src?: string | null; alt?: string | null; file?: string | null }>({});
  const [decorative, setDecorative] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [byAddress, setByAddress] = useState(!upload);
  const busy = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  // UX-72 image-big, image-type: refused before anything is uploaded, under Image.
  const choose = async (f: File | undefined) => {
    if (!f) return;
    const problem = (await uploader()).refusal('image', f);
    setErrors((was) => ({ ...was, file: problem }));
    setFile(problem ? null : f);
  };
  useEffect(() => void choose(dropped ?? undefined), [dropped]);

  const onSubmit = async (form: FormData) => {
    if (busy.current) return;
    const src = file ? '' : String(form.get('src') ?? '').trim();
    const alt = decorative ? '' : String(form.get('alt')).trim();
    const next = {
      src: file || !byAddress ? null : src ? imageSrcError(src) : 'Enter the image address.',
      alt: !decorative && !alt ? 'Describe the image, or tick "The image is decorative".' : null,
      file: upload && !file && !byAddress ? 'Choose an image, or use an image address instead.' : null,
    };
    setErrors(next);
    if (next.file || next.src || next.alt) {
      document.getElementById(next.file ? 'rte-choose' : next.src ? 'rte-src' : 'rte-alt')?.focus();
      return;
    }
    // Legacy inserted images at width 100%, height auto, and stored a click-through link as an <a>
    // round the image plus data-link (controls/ImageControl.tsx:93, 150; utils/Converter.ts:242-244).
    const link = String(form.get('link')).trim();
    const href = link && linkHref(link);
    const insert = (url: string) =>
      editor
        .chain()
        .setTextSelection(at)
        .insertContent({
          type: 'image',
          attrs: { src: url, alt, width: '100%', height: 'auto', 'data-link': href || null },
          marks: href ? [{ type: 'link', attrs: { href } }] : [],
        })
        .run();
    if (!file) {
      insert(src);
      return close(true);
    }
    busy.current = true;
    const failed = await upload!(file, insert);
    busy.current = false;
    if (!failed) return close(true);
    setErrors((was) => ({ ...was, file: failed }));
    setFile(null);
    requestAnimationFrame(() => document.getElementById('rte-choose')?.focus()); // once it's drawn again
  };
  return (
    <Dialog title="Add image" submit="Insert image" close={() => close(false)} onSubmit={(form) => void onSubmit(form)}>
      {upload && (
        // UX-72 image dialog: upload first; the address path stays behind a disclosure (S-033).
        <div className="grid gap-1">
          <p className="font-semibold">Image</p>
          {file ? (
            <p className="flex flex-wrap items-center gap-x-2">
              <CheckIcon className="size-4 text-success" aria-hidden="true" />
              <span>
                <strong className="font-semibold">{file.name}</strong>, {fileSize(file.size)}
              </span>
              <button type="button" className="font-semibold text-primary underline underline-offset-[0.2em]" onClick={() => (setFile(null), requestAnimationFrame(() => input.current?.click()))}>
                Choose a different image
              </button>
            </p>
          ) : (
            <>
              {errors.file && (
                <p id="rte-file-error" role="alert" className="flex items-start gap-1.5 text-sm font-semibold text-danger">
                  <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {errors.file}
                </p>
              )}
              <div
                className="grid justify-items-center gap-2 rounded-lg border-[1.5px] border-dashed border-input bg-card p-4 text-center"
                onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void choose(e.dataTransfer.files[0]);
                }}
              >
                <p>Drag an image here, or</p>
                <button
                  type="button"
                  id="rte-choose"
                  className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
                  aria-describedby={errors.file ? 'rte-file-error rte-file-hint' : 'rte-file-hint'}
                  onClick={() => input.current?.click()}
                >
                  Choose image
                </button>
                <p id="rte-file-hint" className="text-sm text-muted-foreground">
                  PNG, JPEG or GIF, up to 5 MB
                </p>
              </div>
            </>
          )}
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/gif"
            hidden
            tabIndex={-1}
            onChange={(e) => {
              void choose(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      )}
      {upload && !file ? (
        <details open={byAddress} onToggle={(e) => setByAddress(e.currentTarget.open)}>
          <summary className="cursor-pointer font-semibold text-primary">Use an image address instead</summary>
          <div className="mt-3">
            <FieldInput name="src" label="Image address" hint={`From ${IMAGE_HOSTS[0]} or another allowed site`} error={errors.src} type="url" />
          </div>
        </details>
      ) : (
        !upload && <FieldInput name="src" label="Image address" hint={`Upload the image to ${IMAGE_HOSTS[0]} and paste its link here`} error={errors.src} type="url" autoFocus />
      )}
      {/* Unavailable but still focusable, so its hint is heard (editor.html#image-decorative). */}
      <FieldInput
        name="alt"
        label="Alt text"
        hint="What the image shows, for people who can't see it"
        error={errors.alt}
        readOnly={decorative}
        aria-disabled={decorative || undefined}
        // Typing the alt text is the fix the error asks for, so it goes (as the decorative tick, D-140 (1)).
        onInput={(e) => e.currentTarget.value.trim() && setErrors((was) => (was.alt ? { ...was, alt: null } : was))}
      />
      <Check
        id="rte-decorative"
        label="The image is decorative (no alt text)"
        checked={decorative}
        onChange={(e) => {
          setDecorative(e.target.checked);
          // Ticking it is the fix the alt error asks for, so the error goes (D-140 (1)).
          if (e.target.checked) setErrors((was) => ({ ...was, alt: null }));
        }}
      />
      <FieldInput name="link" label="Link to (optional)" hint="A web address or a field" />
    </Dialog>
  );
}

/** Insert table (legacy controls/TableControl.tsx picked a grid size; here, two numbers). */
function TableDialog({ editor, at, close }: { editor: Editor; at: At; close: (inserted: boolean) => void }) {
  const [errors, setErrors] = useState<{ rows?: string | null; cols?: string | null }>({});
  const onSubmit = (form: FormData) => {
    const size = (name: string) => {
      const n = Number(form.get(name));
      return Number.isInteger(n) && n >= 1 && n <= MAX_TABLE ? n : null;
    };
    const [rows, cols] = [size('rows'), size('cols')];
    const bad = `Enter a number from 1 to ${MAX_TABLE}.`;
    setErrors({ rows: rows ? null : bad, cols: cols ? null : bad });
    if (!rows || !cols) return document.getElementById(rows ? 'rte-cols' : 'rte-rows')?.focus();
    editor.chain().setTextSelection(at).insertContent(newTable(rows, cols, form.get('header') === 'on')).run();
    // Caret into the first cell of the new table.
    let cell = -1;
    editor.state.doc.descendants((node, pos) => {
      if (cell < 0 && node.type.name === 'table' && pos >= at.from - 2) cell = pos + 4;
      return cell < 0;
    });
    if (cell > 0) editor.commands.setTextSelection(cell);
    close(true);
  };
  return (
    <Dialog title="Add table" submit="Insert table" close={() => close(false)} onSubmit={onSubmit}>
      <FieldInput name="rows" label="Rows" hint={`1 to ${MAX_TABLE}`} error={errors.rows} type="number" min={1} max={MAX_TABLE} defaultValue={3} autoFocus />
      <FieldInput name="cols" label="Columns" hint={`1 to ${MAX_TABLE}`} error={errors.cols} type="number" min={1} max={MAX_TABLE} defaultValue={3} />
      <Check id="rte-header" name="header" label="First row is a header row" />
    </Dialog>
  );
}
