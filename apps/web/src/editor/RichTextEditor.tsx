import { Editor } from '@tiptap/core';
import { useEffect, useReducer, useRef, useState, type FormEvent, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { legacyExtensions, markUnknownFields } from './extensions.js';
import { fromEditorHtml, toEditorHtml } from './legacy-html.js';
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
const FIELD_ONLY = /^{{\s*\w+\s*}}$/;

/** Field-only URLs stay as typed (legacy RichTextEditor.tsx:104-123); bare hosts get https://. */
export function linkHref(input: string): string {
  const url = input.trim();
  if (FIELD_ONLY.test(url) || /^(https?:|mailto:)/i.test(url)) return url;
  return `https://${url}`;
}

/** Error text, or null if the image URL is a field or on an allowed host (legacy utils/image.ts). The server checks again (S-033). */
export function imageSrcError(src: string, hosts: string[]): string | null {
  if (FIELD_ONLY.test(src.trim())) return null;
  let url: URL;
  try {
    url = new URL(src.trim());
  } catch {
    return 'Enter the full image address, starting with https://.';
  }
  if (!/^https?:$/.test(url.protocol) || !hosts.includes(url.host)) return `Use an image from ${hosts.join(', ')}.`;
  return null;
}

interface Props {
  /** Stored HTML; read once when the editor opens. */
  value: string;
  onChange: (storedHtml: string) => void;
  /** id of the visible label. */
  labelledBy: string;
  /** Recipient columns for Insert field. */
  fields: string[];
  /** Allowed image hosts (`URL.host`, so with port), from server config. */
  imageHosts: string[];
}

export function RichTextEditor({ value, onChange, labelledBy, fields, imageHosts }: Props) {
  const mount = useRef<HTMLDivElement>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [dialog, setDialog] = useState<'link' | 'image' | null>(null);
  const [said, say] = useState('');
  const opener = useRef<HTMLElement | null>(null);
  // The browser can move the caret when focus comes back from a dialog, so the selection is kept.
  const selection = useRef({ from: 0, to: 0 });
  const changed = useRef(onChange);
  changed.current = onChange;

  useEffect(() => {
    const e = new Editor({
      element: mount.current!,
      extensions: legacyExtensions,
      content: toEditorHtml(value),
      editorProps: { attributes: { role: 'textbox', 'aria-labelledby': labelledBy, 'aria-multiline': 'true' } },
      onTransaction: rerender,
      onUpdate: ({ editor }) => changed.current(fromEditorHtml(editor.getHTML())),
    });
    setEditor(e);
    return () => e.destroy();
  }, []); // value is the initial content only

  useEffect(() => {
    if (editor) markUnknownFields(editor, fields);
  }, [editor, fields]);

  const open = (d: 'link' | 'image') => {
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
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey) && editor?.isFocused) {
      event.preventDefault();
      open('link');
    }
  };

  return (
    <div className="rte" onKeyDown={onKeyDown}>
      {editor && <Toolbar editor={editor} fields={fields} openDialog={open} say={say} />}
      <div ref={mount} className="rte-body" />
      <p className="sr-only" role="status">
        {said}
      </p>
      {editor && dialog === 'link' && <LinkDialog editor={editor} at={selection.current} close={close} />}
      {editor && dialog === 'image' && <ImageDialog editor={editor} at={selection.current} hosts={imageHosts} close={close} />}
    </div>
  );
}

interface Item {
  label: string;
  glyph: ReactNode;
  pressed?: boolean;
  /** Why it can't be used now; makes the button aria-disabled. */
  unavailable?: string | false;
  shortcut?: string;
  /** Opens a dialog (aria-haspopup), so it isn't a toggle. */
  dialog?: boolean;
  run?: () => void;
  /** Menu options; `toText` choices return focus to the text, the rest to the menu button. */
  menu?: { label: string; checked?: boolean; swatch?: string; toText?: boolean; run: () => void }[];
}

function Toolbar({ editor, fields, openDialog, say }: { editor: Editor; fields: string[]; openDialog: (d: 'link' | 'image') => void; say: (s: string) => void }) {
  const [active, setActive] = useState(0);
  const [tips, setTips] = useState(true);
  const bar = useRef<HTMLDivElement>(null);
  const style = STYLES.find((s) => (s.level ? editor.isActive('heading', { level: s.level }) : editor.isActive('paragraph')));
  const colour = editor.getAttributes('textStyle').color as string | undefined;
  const aligned = (a: string) => editor.isActive({ textAlign: a }) || (a === 'left' && !['center', 'right', 'justify'].some((x) => editor.isActive({ textAlign: x })));
  const notInList = 'Put the cursor in a list to indent it';
  const colourName = colour ? (COLOURS.find((c) => c.value === colour)?.name ?? 'Custom') : 'Default';

  const items: Item[] = [
    {
      label: `Text style: ${style?.name ?? 'Mixed'}`,
      glyph: style?.name ?? 'Mixed',
      menu: STYLES.map((s) => ({
        label: s.name,
        checked: s === style,
        run: () => (s.level ? editor.chain().setHeading({ level: s.level }).run() : editor.chain().setParagraph().run()),
      })),
    },
    { label: 'Bold', glyph: <b>B</b>, shortcut: 'Control+B', pressed: editor.isActive('bold'), run: () => editor.chain().toggleBold().run() },
    { label: 'Italic', glyph: <i>I</i>, shortcut: 'Control+I', pressed: editor.isActive('italic'), run: () => editor.chain().toggleItalic().run() },
    { label: 'Underline', glyph: <u>U</u>, shortcut: 'Control+U', pressed: editor.isActive('underline'), run: () => editor.chain().toggleUnderline().run() },
    {
      label: `Text colour: ${colourName}`,
      glyph: <span className="rte-colour" style={{ borderColor: colour ?? 'currentColor' }}>A</span>,
      menu: [
        { label: 'Default', checked: !colour, run: () => editor.chain().unsetColor().run() },
        ...COLOURS.map((c) => ({ label: c.name, swatch: c.value, checked: c.value === colour, run: () => editor.chain().setColor(c.value).run() })),
      ],
    },
    ...(['left', 'center', 'right', 'justify'] as const).map((a) => ({
      label: a === 'justify' ? 'Justify' : `Align ${a === 'center' ? 'centre' : a}`,
      glyph: { left: '⇤', center: '↔', right: '⇥', justify: '☰' }[a],
      pressed: aligned(a),
      run: () => editor.chain().setTextAlign(a).run(),
    })),
    { label: 'Bulleted list', glyph: '•', pressed: editor.isActive('bulletList'), run: () => editor.chain().toggleBulletList().run() },
    { label: 'Numbered list', glyph: '1.', pressed: editor.isActive('orderedList'), run: () => editor.chain().toggleOrderedList().run() },
    { label: 'Increase indent', glyph: '→', unavailable: !editor.can().sinkListItem('listItem') && notInList, run: () => editor.chain().sinkListItem('listItem').run() },
    { label: 'Decrease indent', glyph: '←', unavailable: !editor.can().liftListItem('listItem') && notInList, run: () => editor.chain().liftListItem('listItem').run() },
    { label: 'Link', glyph: '🔗︎', shortcut: 'Control+K', dialog: true, run: () => openDialog('link') },
    { label: 'Image', glyph: '▣', dialog: true, run: () => openDialog('image') },
    {
      label: 'Insert field',
      glyph: 'Insert field',
      unavailable: !fields.length && 'Choose recipients to see their fields, or type {{field}}',
      menu: fields.map((name) => ({
        label: name,
        toText: true,
        run: () => {
          editor.chain().focus().insertContent({ type: 'field', attrs: { name, raw: `{{${name}}}` } }).run();
          // Cleared first, so inserting the same field twice is announced twice.
          say('');
          setTimeout(() => say(`Field ${name} inserted.`), 50);
        },
      })),
    },
  ];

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

  return (
    <div className={tips ? 'rte-toolbar' : 'rte-toolbar rte-notips'} role="toolbar" aria-label="Message formatting" ref={bar} onKeyDown={onKeyDown} onPointerEnter={() => setTips(true)}>
      {items.map((item, i) => {
        const props = {
          'data-tb': '',
          tabIndex: i === active ? 0 : -1,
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
        const tip = item.shortcut ? `${item.label} (${item.shortcut.replace('Control', isMac ? 'Cmd' : 'Ctrl')})` : item.label;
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
        if (item.menu) return <MenuButton key={i} button={props} glyph={item.glyph} why={why} items={item.menu} disabled={!!item.unavailable} />;
        return (
          <span key={i} className="rte-item">
            <button type="button" {...props} aria-pressed={item.dialog ? undefined : item.pressed} aria-haspopup={item.dialog ? 'dialog' : undefined} aria-keyshortcuts={isMac ? item.shortcut?.replace('Control', 'Meta') : item.shortcut} onClick={() => !item.unavailable && item.run!()}>
              <span aria-hidden="true">{item.glyph}</span>
            </button>
            {why}
          </span>
        );
      })}
    </div>
  );
}

/** ARIA menu button: Enter, Space or Down opens; Up/Down move; Escape or Tab closes. */
function MenuButton({ button, glyph, why, items, disabled }: { button: Record<string, unknown>; glyph: ReactNode; why: ReactNode; items: NonNullable<Item['menu']>; disabled: boolean }) {
  const [open, setOpen] = useState(false);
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
    if (refocus) trigger.current?.focus();
  };
  const onMenuKey = (event: KeyboardEvent) => {
    const options = [...list.current!.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
    const at = options.indexOf(document.activeElement as HTMLElement);
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: options.length - 1 }[event.key];
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (next !== undefined) {
      event.preventDefault();
      options[(next + options.length) % options.length]!.focus();
    }
  };

  return (
    <span className="rte-item" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <button
        type="button"
        {...button}
        ref={trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => !disabled && setOpen(!open)}
        onKeyDown={(e) => e.key === 'ArrowDown' && !disabled && (e.preventDefault(), setOpen(true))}
      >
        <span aria-hidden="true">{glyph} ▾</span>
      </button>
      {why}
      {open && (
        <ul role="menu" aria-label={String(button['aria-label']).split(':')[0]} className="rte-menu" ref={list} onKeyDown={onMenuKey}>
          {items.map((it) => (
            <li role="none" key={it.label}>
              <button
                type="button"
                role={radio ? 'menuitemradio' : 'menuitem'}
                aria-checked={radio ? !!it.checked : undefined}
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  it.run();
                  close(!it.toText);
                }}
              >
                {it.swatch && <span className="rte-swatch" style={{ background: it.swatch }} aria-hidden="true" />}
                {it.label}
              </button>
            </li>
          ))}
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
      className="rte-dialog"
      aria-labelledby="rte-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <form onSubmit={send} noValidate>
        <h2 id="rte-dialog-title">{title}</h2>
        {children}
        <div className="rte-actions">
          <button type="submit">{submit}</button>
          <button type="button" onClick={close}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}

function FieldInput({ name, label, error, hint, ...rest }: { name: string; label: string; error?: string | null; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const described = [hint && `rte-${name}-hint`, error && `rte-${name}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="rte-field">
      <label htmlFor={`rte-${name}`}>{label}</label>
      {hint && <p className="rte-hint" id={`rte-${name}-hint`}>{hint}</p>}
      {error && <p className="rte-error" id={`rte-${name}-error`}>{error}</p>}
      <input id={`rte-${name}`} name={name} aria-invalid={error ? true : undefined} aria-describedby={described} {...rest} />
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

function ImageDialog({ editor, at, hosts, close }: { editor: Editor; at: At; hosts: string[]; close: (inserted: boolean) => void }) {
  const [errors, setErrors] = useState<{ src?: string | null; alt?: string | null }>({});
  const [decorative, setDecorative] = useState(false);
  const onSubmit = (form: FormData) => {
    const src = String(form.get('src')).trim();
    const alt = decorative ? '' : String(form.get('alt')).trim();
    const next = {
      src: src ? imageSrcError(src, hosts) : 'Enter the image address.',
      alt: !decorative && !alt ? 'Describe the image, or tick "The image is decorative".' : null,
    };
    setErrors(next);
    if (next.src || next.alt) {
      document.getElementById(next.src ? 'rte-src' : 'rte-alt')?.focus();
      return;
    }
    // Legacy inserted images at width 100%, height auto (controls/ImageControl.tsx:93).
    editor.chain().setTextSelection(at).setImage({ src, alt, width: '100%', height: 'auto' } as never).run();
    close(true);
  };
  return (
    <Dialog title="Add image" submit="Insert image" close={() => close(false)} onSubmit={onSubmit}>
      <FieldInput name="src" label="Image address" hint={`Upload the image to ${hosts[0]} and paste its link here`} error={errors.src} type="url" autoFocus />
      <FieldInput name="alt" label="Alt text" hint="What the image shows, for people who can't see it" error={errors.alt} disabled={decorative} />
      <div className="rte-check">
        <input id="rte-decorative" type="checkbox" checked={decorative} onChange={(e) => setDecorative(e.target.checked)} />
        <label htmlFor="rte-decorative">The image is decorative (no alt text)</label>
      </div>
    </Dialog>
  );
}
