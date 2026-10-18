import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Link, useLocation } from 'react-router';
import { SENDER_NAME_PATTERN } from '@postwoman/contracts';
import { RichTextEditor } from '../editor/RichTextEditor.js';
import { EMAIL } from './blockers.js';
import { type Field, useDraft } from './CampaignLayout.js';

// The Message step (S-030, J2, wireframe 01 frame 2), a lazy route so the editor (TipTap) only
// loads here (D-069 (4)). Legacy: legacy/frontend/src/components/dashboard/create/email/EmailTemplate.tsx.

// Legacy allowedImageSources (legacy/frontend/src/locales/en/messages.po:90); S-033 moves them to config.
const IMAGE_HOSTS = ['file.go.gov.sg', 'file.for.sg', 'file.for.edu.sg', 'postman.gov.sg', 'api.postman.gov.sg'];
/** No recipients chosen yet, so only `recipient` is known (J2). */
const FIELDS = ['recipient'];

/** Focus a field when a Review blocker link brings the officer here (J5). */
function useFocusRequest(editor: RefObject<{ focus(): void } | null>): Field | undefined {
  const { state } = useLocation() as { state: { focus?: Field } | null };
  useEffect(() => {
    if (state?.focus === 'bodyHtml') editor.current?.focus();
    else if (state?.focus) document.getElementById(state.focus)?.focus();
  }, [state, editor]);
  return state?.focus;
}

export function Component() {
  const { draft, message, edit, leave, readOnly, touched, editorKey, blockers } = useDraft();
  const editorRef = useRef<{ focus(): void }>(null);
  const focus = useFocusRequest(editorRef);
  const shown = (f: Field) => touched[f] || focus === f;
  const fromName = message.fromName ?? '';
  const replyTo = message.replyTo ?? '';
  const errors: Record<Field, string> = {
    fromName: shown('fromName') && fromName && !SENDER_NAME_PATTERN.test(fromName) ? 'Sender name can only use letters, numbers, spaces, dashes (-) and underscores (_).' : '',
    subject: '',
    replyTo: shown('replyTo') && replyTo.trim() && !EMAIL.test(replyTo.trim()) ? 'Enter an email address in the format name@example.com.' : '',
    // From what the server stored after cleaning (legacy email-template.service.ts:178-184).
    bodyHtml: message.bodyHtml && blockers.some((b) => b.field === 'bodyHtml') ? 'Your message has no text we can send. Add some text.' : '',
  };
  const describedBy = (f: Field) => `${f}-hint${errors[f] ? ` ${f}-error` : ''}`;
  const error = (f: Field): ReactNode =>
    errors[f] && (
      <p id={`${f}-error`} className="error">
        {errors[f]}
      </p>
    );

  return (
    <form noValidate onSubmit={(e) => e.preventDefault()}>
      <div className="field">
        <label htmlFor="fromName">Sender name</label>
        <p id="fromName-hint" className="hint">
          Recipients see: {fromName.trim() || 'your sender name'} {draft.sender.via}. Emails are sent from {draft.sender.address}. Replies go to the
          reply-to address below.
        </p>
        <input
          id="fromName"
          value={fromName}
          readOnly={readOnly}
          onChange={(e) => edit({ fromName: e.target.value })}
          onBlur={() => leave('fromName')}
          aria-invalid={errors.fromName ? true : undefined}
          aria-describedby={describedBy('fromName')}
        />
        {error('fromName')}
      </div>
      <div className="field">
        <label htmlFor="subject">Subject</label>
        <p id="subject-hint" className="hint">
          Keep it short. Type {'{{field}}'} to personalise.
        </p>
        <input id="subject" value={message.subject ?? ''} readOnly={readOnly} onChange={(e) => edit({ subject: e.target.value })} onBlur={() => leave('subject')} aria-describedby="subject-hint" />
      </div>
      <div className="field">
        <p id="bodyHtml-label" className="label">
          Message
        </p>
        <RichTextEditor
          key={editorKey}
          ref={editorRef}
          value={message.bodyHtml ?? ''}
          onChange={(html) => edit({ bodyHtml: html })}
          onBlur={() => leave('bodyHtml')}
          readOnly={readOnly}
          labelledBy="bodyHtml-label"
          describedBy={errors.bodyHtml ? 'bodyHtml-error' : undefined}
          fields={FIELDS}
          imageHosts={IMAGE_HOSTS}
        />
        {error('bodyHtml')}
      </div>
      <div className="field">
        <label htmlFor="replyTo">Replies go to</label>
        <p id="replyTo-hint" className="hint">
          Leave blank to get replies at {draft.officerEmail}.
        </p>
        <input
          id="replyTo"
          type="email"
          value={replyTo === draft.officerEmail ? '' : replyTo}
          readOnly={readOnly}
          onChange={(e) => edit({ replyTo: e.target.value })}
          onBlur={() => leave('replyTo')}
          aria-invalid={errors.replyTo ? true : undefined}
          aria-describedby={describedBy('replyTo')}
        />
        {error('replyTo')}
      </div>
      <p>
        <Link to="../recipients">Next: Recipients</Link>
      </p>
    </form>
  );
}

