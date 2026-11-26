import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import {
  AlignCenterIcon,
  AlignJustifyIcon,
  AlignLeftIcon,
  AlignRightIcon,
  BaselineIcon,
  BoldIcon,
  BracesIcon,
  ChevronDownIcon,
  CircleAlertIcon,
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
import { PREVIEW_TEXT_MAX } from '@postwoman/contracts';
import { buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { EditorHandle, Early, RichTextEditor as Rte } from '../editor/RichTextEditor.js';
import '../editor/editor.css';
import { attachmentFileId, fileEntry, useFilesVersion } from '../editor/file-status.js';
import { flaggedImage } from '../editor/flagged-image.js';
import { textOf, type Blocker } from './blockers.js';
import { FieldChip } from './Envelope.js';
import { useDraft, type Field } from './CampaignLayout.js';

// The message written on the compose window's sheet (D-120 (1), D-121, D-123, D-124 (1); campaign-v4.html,
// DESIGN.md Message on the sheet): Subject and Preview text as plain inputs, then the toolbar and the body.
// The rich-text editor (TipTap) stays out of /campaigns/:id until it's used: before that the body is the
// saved HTML, drawn as the editor draws it, with the toolbar inert. The first focus, click or key loads it;
// keys typed meanwhile are kept. Everything autosaves (D-067).
// Legacy: legacy/frontend/src/components/dashboard/create/email/EmailTemplate.tsx.


const load = () => import('../editor/RichTextEditor.js');

/** Focus a message field: Subject, Preview text, or the body (waking the editor). */
export const focusMessageField = (field: Field | undefined) =>
  (field === 'subject' || field === 'previewText' ? document.getElementById(field) : document.querySelector<HTMLElement>('#sec-message [role="textbox"]'))?.focus();

export function MessageFields({ fixes }: { fixes: Blocker[] }) {
  const { draft, message, edit, leave, readOnly, editorKey, recipients } = useDraft();
  const { state } = useLocation() as { state: { focus?: Field } | null };
  const singpass = draft.kind === 'singpass';
  // The file's columns, for Insert field. Before a file there are none, so no chip is flagged unknown. A Singpass
  // campaign's email takes only recipient and the link (SA-66 §3.2).
  const st = recipients.state;
  const fields = singpass ? ['recipient', 'protectedlink'] : ((st?.target.type === 'list' ? st.target.columns : st?.ready?.columns) ?? []);
  const editor = useRef<EditorHandle>(null);
  const [awake, setAwake] = useState(false);
  // The editor mounts hidden behind the idle body, which stays (and keeps taking keys) until it's ready.
  const [RichTextEditor, setEditor] = useState<typeof Rte | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (awake) void load().then((m) => setEditor(() => m.RichTextEditor));
  }, [awake]);
  // What the officer did while the editor loaded, in order (D-128 (1)), and whether focus is still in the
  // idle body or toolbar, so readiness never takes focus from where they've moved on (D-128 (2)).
  const early = useRef<Early[]>([]);
  const inside = useRef(false);

  // Preload while the officer looks around (D-121): on idle, and when the pointer nears the message.
  useEffect(() => {
    if (readOnly) return;
    // Safari has no requestIdleCallback; a short timeout stands in.
    const later = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 2000));
    const id = later(() => void load());
    return () => (window.cancelIdleCallback ?? clearTimeout)(id);
  }, [readOnly]);
  // Once it's there: the caret at the end, with whatever was typed while it loaded. A layout effect, so
  // focus moves in the same task the idle body goes away: no key can land in between (D-121, IE-36).
  useLayoutEffect(() => {
    if (!ready) return;
    // The caret at the end (DESIGN.md), then whatever was done while it loaded.
    editor.current?.replay(early.current, inside.current);
    early.current = [];
  }, [ready]);
  // A link that names a message field focuses it (DESIGN.md "Focus on arrival").
  useEffect(() => {
    if (state?.focus) focusMessageField(state.focus);
  }, []);

  const wake = () => !readOnly && setAwake(true);
  const add = (e: Early) => {
    const last = early.current.at(-1);
    if ('text' in e && last && 'text' in last) last.text += e.text;
    else early.current.push(e);
    wake();
  };
  const SHORTCUT: Record<string, string> = { b: 'Bold', i: 'Italic', u: 'Underline' };
  // Keys the body would take: text, Enter, Backspace, and the formatting shortcuts. Anything else (Tab,
  // arrows, an IME composing) is left alone: it moves focus or waits behind "Loading editor…".
  const keep = (e: KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    if (e.nativeEvent.isComposing || e.altKey) return;
    if (!mod && e.key.length === 1) add({ text: e.key });
    else if (!mod && (e.key === 'Enter' || e.key === 'Backspace')) add({ key: e.key });
    else if (mod && !e.shiftKey && SHORTCUT[e.key.toLowerCase()]) add({ command: SHORTCUT[e.key.toLowerCase()]! });
    else return;
    e.preventDefault();
  };
  const paste = (e: ClipboardEvent) => {
    const text = e.clipboardData.getData('text/plain');
    e.preventDefault();
    if (text) add({ text });
  };
  // Composed text (an IME) arrives whole at compositionend (D-129).
  const composed = (text: string) => text && add({ text });
  // A toolbar button pressed before the editor exists runs once it does (D-128 (1)).
  const command = (label: string) => add({ command: label.split(':')[0]! });

  // A field's flag note waits until the officer leaves it (D-124 (4)): no error for a `{{` still being typed.
  // Send's reason follows the edit live.
  const [typing, setTyping] = useState<Field | null>(null);
  const change = (f: Field, value: string) => (setTyping(f), edit({ [f]: value }));
  const left = (f: Field) => (setTyping(null), leave(f));
  const problem = (f: Field) => (typing === f ? undefined : fixes.find((b) => b.field === f));
  const emptyBody = !!message.bodyHtml && !textOf(message.bodyHtml);
  const bodyError = typing === 'bodyHtml' ? undefined : (problem('bodyHtml')?.text ?? (problem('subject') || problem('previewText') ? undefined : fixes.find((b) => !b.field)?.text));
  const idle = <IdleBody html={message.bodyHtml ?? ''} known={fields} readOnly={readOnly} onWake={wake} onKey={keep} onPaste={paste} onComposed={composed} onCommand={command} describedBy={emptyBody ? 'msg-flag-body' : bodyError ? 'msg-flag-message' : undefined} />;
  return (
    <div onPointerEnter={() => void load()}>
      <MessageRow label="Subject" htmlFor="subject">
        <FieldError id="msg-flag-subject" text={problem('subject')?.text} />
        <Input
          id="subject"
          value={message.subject ?? ''}
          readOnly={readOnly}
          onChange={(e) => change('subject', e.target.value)}
          onBlur={() => left('subject')}
          aria-invalid={problem('subject') ? true : undefined}
          aria-describedby={problem('subject') ? 'msg-flag-subject' : undefined}
          className="text-section font-semibold"
        />
      </MessageRow>
      <MessageRow
        label={
          <>
            Preview text <span className="block text-xs">(optional)</span>
          </>
        }
        htmlFor="previewText"
      >
        <FieldError id="msg-flag-previewText" text={problem('previewText')?.text} />
        <Input
          id="previewText"
          value={message.previewText ?? ''}
          maxLength={PREVIEW_TEXT_MAX}
          readOnly={readOnly}
          onChange={(e) => change('previewText', e.target.value)}
          onBlur={() => left('previewText')}
          aria-invalid={problem('previewText') ? true : undefined}
          aria-describedby={cn(problem('previewText') && 'msg-flag-previewText', 'previewText-hint')}
        />
        <p id="previewText-hint" className="mt-1 text-sm text-muted-foreground">
          Shown after the subject in the inbox.
        </p>
      </MessageRow>
      <p id="msg-body-label" className="sr-only">
        Message
      </p>
      {singpass && (
        // UX-73 `draft`: Message A carries only these two fields; the rest is the private message (SA-66 §3.2).
        <p className="m-0 border-t border-border bg-background px-10 py-2 text-sm text-muted-foreground max-sm:px-4">
          The email in the inbox. Fields: <FieldChip>{'{{recipient}}'}</FieldChip> and <FieldChip>{'{{protectedlink}}'}</FieldChip> only. Everything personal goes in the private message.
        </p>
      )}
      {(bodyError || emptyBody) && (
        <div className="px-10 pt-3 max-sm:px-4">
          <FieldError id={emptyBody ? 'msg-flag-body' : 'msg-flag-message'} text={emptyBody ? 'Your message has no text we can send. Add some text.' : bodyError} />
        </div>
      )}
      {RichTextEditor && (
        <div hidden={!ready}>
          <RichTextEditor
            key={editorKey}
            ref={editor}
            onReady={() => setReady(true)}
            onSheet
            value={message.bodyHtml ?? ''}
            onChange={(html) => change('bodyHtml', html)}
            onBlur={() => left('bodyHtml')}
            readOnly={readOnly}
            labelledBy="msg-body-label"
            describedBy={emptyBody ? 'msg-flag-body' : bodyError ? 'msg-flag-message' : undefined}
            fields={fields}
            campaignId={draft.id}
          />
        </div>
      )}
      {!ready && (
        <div
          onFocus={() => (inside.current = true)}
          onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && (inside.current = false)}
        >
          <Loading show={awake}>{idle}</Loading>
        </div>
      )}
    </div>
  );
}

/** A label-left row like the header fields (campaign-v4.html `.mrow`). */
function MessageRow({ label, htmlFor, children }: { label: ReactNode; htmlFor: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-x-4 gap-y-1 border-b border-border px-10 py-3 max-sm:grid-cols-[minmax(0,1fr)] max-sm:px-4">
      <label htmlFor={htmlFor} className="pt-2 text-sm text-muted-foreground max-sm:pt-0">
        {label}
      </label>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** A field's error above it, in danger 600 with the warning icon; a focus landing for 8g. */
function FieldError({ id, text }: { id: string; text?: string }) {
  if (!text) return null;
  return (
    <p id={id} tabIndex={-1} className="mb-1 flex items-start gap-1.5 text-sm font-semibold text-danger focus:outline-2 focus:outline-offset-2 focus:outline-ring">
      <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{/[.)]$/.test(text) ? text : `${text}.`}</span>
    </p>
  );
}

/** "Loading editor…" only if the load takes over 300 ms (DESIGN.md, campaign-v4.html #editor-loading). */
function Loading({ show, children }: { show: boolean; children: ReactNode }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => setSlow(true), 300);
    return () => clearTimeout(t);
  }, [show]);
  return (
    <div className="relative">
      {/* Under the toolbar at its end; on a narrow screen the toolbar wraps, so at the body's foot instead. */}
      <p role="status" className="absolute top-[3.75rem] right-10 text-xs text-muted-foreground max-sm:top-auto max-sm:right-4 max-sm:bottom-2">
        {slow ? 'Loading editor…' : ''}
      </p>
      {children}
    </div>
  );
}

// The toolbar's buttons in the editor's order, inert (no pressed or unavailable look) until it loads.
const IDLE: { label: string; glyph: ReactNode; sep?: boolean; wide?: boolean }[] = [
  { label: 'Text style: Normal text', glyph: <>Normal text<ChevronDownIcon /></>, wide: true },
  { label: 'Bold', glyph: <BoldIcon />, sep: true },
  { label: 'Italic', glyph: <ItalicIcon /> },
  { label: 'Underline', glyph: <UnderlineIcon /> },
  { label: 'Text colour: Default', glyph: <><BaselineIcon /><ChevronDownIcon /></>, wide: true },
  { label: 'Align left', glyph: <AlignLeftIcon />, sep: true },
  { label: 'Align centre', glyph: <AlignCenterIcon /> },
  { label: 'Align right', glyph: <AlignRightIcon /> },
  { label: 'Justify', glyph: <AlignJustifyIcon /> },
  { label: 'Bulleted list', glyph: <ListIcon />, sep: true },
  { label: 'Numbered list', glyph: <ListOrderedIcon /> },
  { label: 'Increase indent', glyph: <IndentIncreaseIcon /> },
  { label: 'Decrease indent', glyph: <IndentDecreaseIcon /> },
  { label: 'Link', glyph: <LinkIcon />, sep: true },
  { label: 'Image', glyph: <ImageIcon /> },
  { label: 'Attach file', glyph: <PaperclipIcon /> }, // S-036: the live editor has it for a campaign
  { label: 'Table', glyph: <TableIcon /> },
];

/** The live Insert field's reason when there are no fields (RichTextEditor.tsx Toolbar); sheet.spec checks they agree. */
const NO_FIELDS = 'Choose recipients to see their fields, or type {{field}}';
const PLACEHOLDER = 'Write your email. Type {{ to add a field from your file, like {{name}}.';

/** The saved body drawn as the editor draws it, with fields as chips; focusable, so using it loads the editor. */
function IdleBody({
  html,
  known,
  readOnly,
  onWake,
  onKey,
  onPaste,
  onComposed,
  onCommand,
  describedBy,
}: {
  html: string;
  known: string[];
  readOnly: boolean;
  onWake: () => void;
  onKey: (e: KeyboardEvent) => void;
  onPaste: (e: ClipboardEvent) => void;
  onComposed: (text: string) => void;
  onCommand: (label: string) => void;
  describedBy?: string;
}) {
  // Redrawn as uploaded files are checked (S-138, S-036).
  const files = useFilesVersion();
  const body = useMemo(() => drawn(html, known), [html, known, files]);
  // React's onBeforeInput isn't the native event (react-dom builds it from keypress, paste and the like),
  // so Delete, cut, undo and spell-check replacements would still edit the DOM: the native one refuses
  // every edit but an IME composing (D-128 (1), SA-43).
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const refuse = (e: InputEvent) => !e.isComposing && e.preventDefault();
    el.addEventListener('beforeinput', refuse);
    return () => el.removeEventListener('beforeinput', refuse);
  }, []);
  return (
    <div className="rte rte-idle">
      {!readOnly && (
        <div role="toolbar" aria-label="Message formatting" className="rte-toolbar flex flex-wrap items-center gap-0.5 border-b border-border bg-background px-10 py-2 max-sm:px-4"
          onFocus={onWake}
          onPointerDown={onWake}
          // Letters typed on the toolbar before it loads land in the text, as they did; Enter and Space still
          // press the button, and Backspace on a button deletes nothing.
          onKeyDown={(e) => !['Enter', ' ', 'Backspace'].includes(e.key) && onKey(e)}
        >
          {IDLE.map((item, i) => [
            item.sep && <span key={`s${i}`} className="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />,
            <button key={i} type="button" tabIndex={i === 0 ? 0 : -1} aria-label={item.label} onClick={() => onCommand(item.label)} className={cn('inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-sm border border-transparent text-sm text-ink-soft [&_svg]:size-4', item.wide && 'px-2')}>
              <span aria-hidden="true" className="contents">
                {item.glyph}
              </span>
            </button>,
          ])}
          {/* Insert field shows its real state, as the live one does (D-141): with no checked file it is unavailable,
              with the live button's reason, so nothing changes when the editor wakes. The other buttons stay inert. */}
          <button
            type="button"
            tabIndex={-1}
            aria-label="Insert field"
            aria-disabled={!known.length || undefined}
            aria-describedby={known.length ? undefined : 'idle-insert-why'}
            onClick={() => onCommand('Insert field')}
            className={cn(buttonVariants({ variant: 'outline', size: 'sm', unavailable: !known.length }), known.length && 'text-primary', 'ml-auto max-sm:ml-0')}
          >
            <BracesIcon aria-hidden="true" />
            Insert field
            <ChevronDownIcon aria-hidden="true" />
          </button>
          {!known.length && (
            <span id="idle-insert-why" hidden>
              {NO_FIELDS}
            </span>
          )}
        </div>
      )}
      <div className="rte-body">
        <div
          className={cn('tiptap', !body && 'text-muted-foreground')}
          role="textbox"
          aria-labelledby="msg-body-label"
          aria-multiline="true"
          aria-readonly={readOnly || undefined}
          aria-describedby={describedBy}
          tabIndex={0}
          onFocus={onWake}
          onPointerDown={onWake}
          onKeyDown={onKey}
          onPaste={onPaste}
          // Editable only so an IME can compose here (browsers compose only in editable elements, D-129): the
          // keys above are taken before they edit, other input is refused, and what a composition leaves in
          // the DOM is put back once its text is in the buffer.
          contentEditable={!readOnly}
          suppressContentEditableWarning
          ref={box}
          onDrop={(e) => e.preventDefault()}
          onCompositionEnd={(e) => {
            onComposed(e.data);
            if (body) e.currentTarget.innerHTML = body;
            else e.currentTarget.textContent = PLACEHOLDER;
          }}
          {...(body ? { dangerouslySetInnerHTML: { __html: body } } : { children: PLACEHOLDER })}
        />
      </div>
    </div>
  );
}

/**
 * The stored body for display: parsed inert (DOMParser runs no scripts), anything active or loading removed
 * (the server sanitises it on save, packages/core/src/campaigns/index.ts saveMessage; this is belt and
 * braces, since style-src allows https:), and each `{{field}}` drawn as the editor's chip.
 */
function drawn(html: string, known: string[]): string {
  if (!textOf(html) && !/<img/i.test(html)) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, link, meta, base, iframe, object, embed, form, input, button').forEach((el) => el.remove());
  doc.querySelectorAll('*').forEach((el) => {
    for (const a of [...el.attributes]) if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name);
  });
  // A foreign image is the editor's flagged box, never fetched (S-033).
  doc.querySelectorAll('img').forEach((img) => {
    const flagged = flaggedImage(doc, img.getAttribute('src') ?? '', img.alt);
    if (flagged) img.replaceWith(flagged);
  });
  // An attachment link as the editor draws it (extensions.ts Attachments): paperclip, and its check while it runs.
  doc.querySelectorAll('a[href]').forEach((a) => {
    const id = attachmentFileId(a.getAttribute('href') ?? '');
    if (!id) return;
    const { status } = fileEntry(id);
    const wait = status === 'pending' || status === 'uploading';
    a.className = `att${wait ? ' att--wait' : status === 'ready' ? '' : ' att--bad'}`;
    if (wait) a.after(Object.assign(doc.createElement('span'), { className: 'att-note', textContent: ', checking for viruses…' }));
  });
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const t of texts) {
    const parts = t.data.split(/(\{\{\s*\w+\s*\}\})/);
    if (parts.length < 2) continue;
    const frag = doc.createDocumentFragment();
    parts.forEach((p, i) => {
      if (i % 2 === 0) return p && frag.append(p);
      const chip = doc.createElement('span');
      // The editor's chip (extensions.ts addNodeView, markUnknown): flagged once a file is checked (D-083).
      const name = p.replace(/[{}\s]/g, '');
      const unknown = known.length > 0 && !known.includes(name.toLowerCase());
      chip.className = unknown ? 'field-token unknown' : 'field-token';
      chip.dataset.field = name;
      chip.innerHTML = '<span class="sr-only">field: </span><span aria-hidden="true">{{</span><span></span><span aria-hidden="true">}}</span><span class="sr-only"></span>';
      chip.children[2]!.textContent = name;
      chip.lastElementChild!.textContent = unknown ? ', not in your recipients' : '';
      frag.append(chip);
    });
    t.replaceWith(frag);
  }
  return doc.body.innerHTML;
}
