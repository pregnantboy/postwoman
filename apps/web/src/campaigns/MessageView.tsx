import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import {
  AlignCenterIcon,
  AlignJustifyIcon,
  AlignLeftIcon,
  AlignRightIcon,
  BaselineIcon,
  BoldIcon,
  BracesIcon,
  CircleAlertIcon,
  ImageIcon,
  IndentDecreaseIcon,
  IndentIncreaseIcon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  TableIcon,
  UnderlineIcon,
} from 'lucide-react';
import { PREVIEW_TEXT_MAX } from '@postwoman/contracts';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { EditorHandle, RichTextEditor as Rte } from '../editor/RichTextEditor.js';
import '../editor/editor.css';
import { textOf, type Blocker } from './blockers.js';
import { useDraft, type Field } from './CampaignLayout.js';

// The message written on the compose window's sheet (D-120 (1), D-121, D-123, D-124 (1); campaign-v4.html,
// DESIGN.md Message on the sheet): Subject and Preview text as plain inputs, then the toolbar and the body.
// The rich-text editor (TipTap) stays out of /campaigns/:id until it's used: before that the body is the
// saved HTML, drawn as the editor draws it, with the toolbar inert. The first focus, click or key loads it;
// keys typed meanwhile are kept. Everything autosaves (D-067).
// Legacy: legacy/frontend/src/components/dashboard/create/email/EmailTemplate.tsx.

// Legacy allowedImageSources (legacy/frontend/src/locales/en/messages.po:90); S-033 moves them to config.
const IMAGE_HOSTS = ['file.go.gov.sg', 'file.for.sg', 'file.for.edu.sg', 'postman.gov.sg', 'api.postman.gov.sg'];

const load = () => import('../editor/RichTextEditor.js');

/** Focus a message field: Subject, Preview text, or the body (waking the editor). */
export const focusMessageField = (field: Field | undefined) =>
  (field === 'subject' || field === 'previewText' ? document.getElementById(field) : document.querySelector<HTMLElement>('#sec-message [role="textbox"]'))?.focus();

export function MessageFields({ fixes }: { fixes: Blocker[] }) {
  const { message, edit, leave, readOnly, editorKey, recipients } = useDraft();
  const { state } = useLocation() as { state: { focus?: Field } | null };
  // The file's columns, for Insert field. Before a file there are none, so no chip is flagged unknown.
  const fields = recipients.state?.ready?.columns ?? [];
  const editor = useRef<EditorHandle>(null);
  const [awake, setAwake] = useState(false);
  // The editor mounts hidden behind the idle body, which stays (and keeps taking keys) until it's ready.
  const [RichTextEditor, setEditor] = useState<typeof Rte | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (awake) void load().then((m) => setEditor(() => m.RichTextEditor));
  }, [awake]);
  const typed = useRef('');

  // Preload while the officer looks around (D-121): on idle, and when the pointer nears the message.
  useEffect(() => {
    if (readOnly) return;
    // Safari has no requestIdleCallback; a short timeout stands in.
    const later = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 2000));
    const id = later(() => void load());
    return () => (window.cancelIdleCallback ?? clearTimeout)(id);
  }, [readOnly]);
  // Once it's there: the caret at the end, with whatever was typed while it loaded.
  useEffect(() => {
    if (!ready) return;
    if (typed.current) editor.current?.typeAtEnd(typed.current);
    else editor.current?.focus();
    typed.current = '';
  }, [ready]);
  // A link that names a message field focuses it (DESIGN.md "Focus on arrival").
  useEffect(() => {
    if (state?.focus) focusMessageField(state.focus);
  }, []);

  const wake = () => !readOnly && setAwake(true);
  const keep = (e: KeyboardEvent) => {
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      typed.current += e.key;
      wake();
    }
  };

  const problem = (f: Field) => fixes.find((b) => b.field === f);
  const emptyBody = !!message.bodyHtml && !textOf(message.bodyHtml);
  const bodyError = problem('bodyHtml')?.text ?? (problem('subject') || problem('previewText') ? undefined : fixes.find((b) => !b.field)?.text);
  const idle = <IdleBody html={message.bodyHtml ?? ''} readOnly={readOnly} onWake={wake} onKey={keep} describedBy={emptyBody ? 'msg-flag-body' : bodyError ? 'msg-flag-message' : undefined} />;
  return (
    <div onPointerEnter={() => void load()}>
      <MessageRow label="Subject" htmlFor="subject">
        <FieldError id="msg-flag-subject" text={problem('subject')?.text} />
        <Input
          id="subject"
          value={message.subject ?? ''}
          readOnly={readOnly}
          onChange={(e) => edit({ subject: e.target.value })}
          onBlur={() => leave('subject')}
          aria-invalid={problem('subject') ? true : undefined}
          aria-describedby={cn(problem('subject') && 'msg-flag-subject', 'subject-hint')}
          className="text-section font-semibold"
        />
        <p id="subject-hint" className="mt-1 text-sm text-muted-foreground">
          Keep it short. Type {'{{'} to add a field.
        </p>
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
          onChange={(e) => edit({ previewText: e.target.value })}
          onBlur={() => leave('previewText')}
          aria-invalid={problem('previewText') ? true : undefined}
          aria-describedby={cn(problem('previewText') && 'msg-flag-previewText', 'previewText-hint')}
        />
        <p id="previewText-hint" className="mt-1 text-sm text-muted-foreground">
          Shown after the subject in most inboxes. Leave blank to use the start of your message.
        </p>
      </MessageRow>
      <p id="msg-body-label" className="sr-only">
        Message
      </p>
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
            onChange={(html) => edit({ bodyHtml: html })}
            onBlur={() => leave('bodyHtml')}
            readOnly={readOnly}
            labelledBy="msg-body-label"
            describedBy={emptyBody ? 'msg-flag-body' : bodyError ? 'msg-flag-message' : undefined}
            fields={fields}
            imageHosts={IMAGE_HOSTS}
          />
        </div>
      )}
      {!ready && <Loading show={awake}>{idle}</Loading>}
      <p className="px-10 pb-3 text-xs text-muted-foreground max-sm:px-4">Changes save as you type.</p>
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
      <p role="status" className="absolute top-12 right-10 text-xs text-muted-foreground max-sm:right-4">
        {slow ? 'Loading editor…' : ''}
      </p>
      {children}
    </div>
  );
}

// The toolbar's buttons in the editor's order, inert (no pressed or unavailable look) until it loads.
const IDLE: { label: string; glyph: ReactNode; sep?: boolean }[] = [
  { label: 'Text style: Normal text', glyph: 'Normal text' },
  { label: 'Bold', glyph: <BoldIcon />, sep: true },
  { label: 'Italic', glyph: <ItalicIcon /> },
  { label: 'Underline', glyph: <UnderlineIcon /> },
  { label: 'Text colour: Default', glyph: <BaselineIcon /> },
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
  { label: 'Table', glyph: <TableIcon /> },
];

/** The saved body drawn as the editor draws it, with fields as chips; focusable, so using it loads the editor. */
function IdleBody({ html, readOnly, onWake, onKey, describedBy }: { html: string; readOnly: boolean; onWake: () => void; onKey: (e: KeyboardEvent) => void; describedBy?: string }) {
  const body = useMemo(() => drawn(html), [html]);
  return (
    <div className="rte rte-idle">
      {!readOnly && (
        <div role="toolbar" aria-label="Message formatting" className="rte-toolbar flex flex-wrap items-center gap-0.5 border-b border-border bg-background px-10 py-2 max-sm:px-4" onFocus={onWake} onPointerDown={onWake} onKeyDown={onKey}>
          {IDLE.map((item, i) => [
            item.sep && <span key={`s${i}`} className="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />,
            <button key={i} type="button" tabIndex={i === 0 ? 0 : -1} aria-label={item.label} className="inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-sm px-2 text-sm text-ink-soft [&_svg]:size-4">
              <span aria-hidden="true" className="contents">
                {item.glyph}
              </span>
            </button>,
          ])}
          <button type="button" tabIndex={-1} aria-label="Insert field" className="ml-auto inline-flex h-8 items-center gap-2 rounded-full border border-input bg-card px-3 text-sm font-semibold text-primary max-sm:ml-0 [&_svg]:size-4">
            <BracesIcon aria-hidden="true" />
            Insert field
          </button>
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
          {...(body ? { dangerouslySetInnerHTML: { __html: body } } : { children: 'Write your email. Type {{ to add a field from your file, like {{name}}.' })}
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
function drawn(html: string): string {
  if (!textOf(html) && !/<img/i.test(html)) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, link, meta, base, iframe, object, embed, form, input, button').forEach((el) => el.remove());
  doc.querySelectorAll('*').forEach((el) => {
    for (const a of [...el.attributes]) if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name);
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
      chip.className = 'field-token';
      chip.textContent = p.replace(/\s/g, '');
      frag.append(chip);
    });
    t.replaceWith(frag);
  }
  return doc.body.innerHTML;
}
