import { useEffect, useRef, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { ArrowLeftIcon } from 'lucide-react';
import { PREVIEW_TEXT_MAX } from '@postwoman/contracts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RichTextEditor } from '../editor/RichTextEditor.js';
import { PageHeading } from '../shell.js';
import { textOf } from './blockers.js';
import { lastSaved, SaveIndicator, useDraft, type Field, type ReturnState } from './CampaignLayout.js';

// The Message view, /campaigns/:campaignId/message (D-093 (2), D-095; mockups/campaign-page.html
// #compose): subject, preview text and body in the compose look, From as read-only context. A lazy
// route so the editor (TipTap) loads only here (D-069 (4)). Everything autosaves (D-067).
// Legacy: legacy/frontend/src/components/dashboard/create/email/EmailTemplate.tsx.

// Legacy allowedImageSources (legacy/frontend/src/locales/en/messages.po:90); S-033 moves them to config.
const IMAGE_HOSTS = ['file.go.gov.sg', 'file.for.sg', 'file.for.edu.sg', 'postman.gov.sg', 'api.postman.gov.sg'];

export function Component() {
  const { draft, message, edit, leave, readOnly, editorKey, recipients, saveState, retrySave } = useDraft();
  const editor = useRef<{ focus(): void }>(null);
  const { state } = useLocation() as { state: { focus?: Field } | null };
  // The editor offers the file's columns as fields. Before a file there are none, so no token is
  // flagged unknown and Insert field says why it's empty (components.md FieldToken, FieldPicker; UX-31 M2).
  const fields = recipients.state?.ready?.columns ?? [];

  // Focus: the field a fix link names; else Subject when it's empty, otherwise the editor (campaign-page.html).
  useEffect(() => {
    const target = state?.focus ?? (message.subject?.trim() ? 'bodyHtml' : 'subject');
    if (target === 'bodyHtml') requestAnimationFrame(() => editor.current?.focus());
    else document.getElementById(target === 'previewText' ? 'previewText' : 'subject')?.focus();
  }, []);

  const back = { focusSection: 'message' } satisfies ReturnState;
  const emptyBody = message.bodyHtml && !textOf(message.bodyHtml);
  return (
    <>
      <Link to=".." relative="path" state={back} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-3">
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        Back to {draft.name}
      </Link>
      <div className="mt-3 mb-6 flex flex-wrap items-center gap-4">
        <PageHeading className="text-[1.75rem] leading-9 sm:text-[1.75rem] sm:leading-9">Message</PageHeading>
        <SaveIndicator state={saveState} retry={retrySave} idle={lastSaved(draft)} />
        <Button asChild className="ml-auto">
          <Link to=".." relative="path" state={back}>
            Done
          </Link>
        </Button>
      </div>
      <form noValidate onSubmit={(e) => e.preventDefault()} className="max-w-[60rem] rounded-[calc(var(--radius)*1.4)] border border-border bg-card px-6 pb-6">
        <HeaderLine label="From">
          <p className="pt-2">
            {message.fromName?.trim() ? `${message.fromName.trim()} ${draft.sender.via}` : 'No sender name yet'}{' '}
            <span className="text-sm text-muted-foreground">
              · replies to {message.replyTo || draft.officerEmail} ·{' '}
              <Link to=".." relative="path" state={{ openFrom: true } satisfies ReturnState} className="text-primary underline underline-offset-3">
                change on the campaign page
              </Link>
            </span>
          </p>
        </HeaderLine>
        <HeaderLine label="Subject" htmlFor="subject">
          <Input
            id="subject"
            value={message.subject ?? ''}
            readOnly={readOnly}
            onChange={(e) => edit({ subject: e.target.value })}
            onBlur={() => leave('subject')}
            aria-describedby="subject-hint"
          />
          <p id="subject-hint" className="mt-1 text-sm text-muted-foreground">
            Keep it short. Type {'{{'} to add a field.
          </p>
        </HeaderLine>
        <HeaderLine
          label={
            <>
              Preview text <span className="font-normal text-muted-foreground">(optional)</span>
            </>
          }
          htmlFor="previewText"
        >
          <Input
            id="previewText"
            value={message.previewText ?? ''}
            maxLength={PREVIEW_TEXT_MAX}
            readOnly={readOnly}
            onChange={(e) => edit({ previewText: e.target.value })}
            onBlur={() => leave('previewText')}
            aria-describedby="previewText-hint"
          />
          <p id="previewText-hint" className="mt-1 text-sm text-muted-foreground">
            Shown after the subject in most inboxes. Leave blank to use the start of your message. Type {'{{'} to add a field.
          </p>
        </HeaderLine>
        <div className="pt-5">
          <p id="bodyHtml-label" className="text-base font-semibold">
            Message
          </p>
          {emptyBody && (
            <p id="bodyHtml-error" className="mt-1 mb-2 text-sm font-semibold text-danger">
              Your message has no text we can send. Add some text.
            </p>
          )}
          <RichTextEditor
            key={editorKey}
            ref={editor}
            value={message.bodyHtml ?? ''}
            onChange={(html) => edit({ bodyHtml: html })}
            onBlur={() => leave('bodyHtml')}
            readOnly={readOnly}
            labelledBy="bodyHtml-label"
            describedBy={emptyBody ? 'bodyHtml-error' : undefined}
            fields={fields}
            imageHosts={IMAGE_HOSTS}
          />
          <p className="mt-2 text-sm text-muted-foreground">Fields come from your recipients file. We'll check them when you add recipients.</p>
        </div>
      </form>
      <p className="mt-4 max-w-[60rem] text-sm text-muted-foreground">
        Changes save as you type. If you've already sent a test, you'll need to send another before sending.
      </p>
    </>
  );
}

/** A compose header line: label left, value right; stacked under 640 px. */
function HeaderLine({ label, htmlFor, children }: { label: ReactNode; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="grid items-start gap-x-5 gap-y-1 border-b border-border py-4 sm:grid-cols-[9rem_1fr]">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="font-semibold sm:pt-2">
          {label}
        </label>
      ) : (
        <span className="font-semibold text-muted-foreground sm:pt-2">{label}</span>
      )}
      <div className="min-w-0">{children}</div>
    </div>
  );
}
