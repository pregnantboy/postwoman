import { useEffect, useRef, type RefObject } from 'react';
import { ArrowRightIcon } from 'lucide-react';
import { Field as FormField } from '@/components/field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Link, useLocation } from 'react-router';
import { SENDER_NAME_PATTERN } from '@postwoman/contracts';
import { RichTextEditor } from '../editor/RichTextEditor.js';
import { EMAIL, textOf } from './blockers.js';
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
  const { draft, message, edit, leave, readOnly, touched, editorKey } = useDraft();
  const editorRef = useRef<{ focus(): void }>(null);
  const focus = useFocusRequest(editorRef);
  const shown = (f: Field) => touched[f] || focus === f;
  const fromName = message.fromName ?? '';
  const replyTo = message.replyTo ?? '';
  // Arriving from a Review blocker on an empty field shows that blocker's words (J5, UX-18).
  const isEmpty = (f: Field) => !(f === 'bodyHtml' ? textOf(message.bodyHtml ?? '') : (message[f] ?? '').trim());
  const empty = (f: Field, text: string) => (focus === f && isEmpty(f) ? text : '');
  const errors: Record<Field, string> = {
    fromName:
      empty('fromName', 'Add a sender name.') ||
      (shown('fromName') && fromName && !SENDER_NAME_PATTERN.test(fromName) ? 'Sender name can only use letters, numbers, spaces, dashes (-) and underscores (_).' : ''),
    subject: empty('subject', 'Add a subject.'),
    previewText: '', // optional (P-16); the field arrives with the new campaign page (FE-42)
    replyTo: shown('replyTo') && replyTo.trim() && !EMAIL.test(replyTo.trim()) ? 'Enter an email address in the format name@example.com.' : '',
    // From what the server stored after cleaning (legacy email-template.service.ts:178-184).
    bodyHtml:
      empty('bodyHtml', 'Write your message.') ||
      (message.bodyHtml && !textOf(message.bodyHtml) ? 'Your message has no text we can send. Add some text.' : ''),
  };
  const describedBy = (f: Field) => `${f}-hint${errors[f] ? ` ${f}-error` : ''}`;
  const aria = (f: Field) => ({ 'aria-invalid': errors[f] ? true : undefined, 'aria-describedby': describedBy(f) });

  return (
    <form noValidate onSubmit={(e) => e.preventDefault()} className="space-y-7">
      <FormField
        id="fromName"
        label="Sender name"
        hint={`Recipients see: ${fromName.trim() || 'your sender name'} ${draft.sender.via}. Emails are sent from ${draft.sender.address}. Replies go to the reply-to address below.`}
        error={errors.fromName}
      >
        <Input id="fromName" value={fromName} readOnly={readOnly} onChange={(e) => edit({ fromName: e.target.value })} onBlur={() => leave('fromName')} {...aria('fromName')} />
      </FormField>
      <FormField id="subject" label="Subject" hint="Keep it short. Type {{field}} to personalise." error={errors.subject}>
        <Input
          id="subject"
          value={message.subject ?? ''}
          readOnly={readOnly}
          onChange={(e) => edit({ subject: e.target.value })}
          onBlur={() => leave('subject')}
          {...aria('subject')}
        />
      </FormField>
      <FormField id="bodyHtml" label="Message" labelId="bodyHtml-label" error={errors.bodyHtml}>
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
      </FormField>
      <FormField id="replyTo" label="Replies go to" hint={`Leave blank to get replies at ${draft.officerEmail}.`} error={errors.replyTo}>
        <Input
          id="replyTo"
          type="email"
          className="max-w-md"
          value={replyTo === draft.officerEmail ? '' : replyTo}
          readOnly={readOnly}
          onChange={(e) => edit({ replyTo: e.target.value })}
          onBlur={() => leave('replyTo')}
          {...aria('replyTo')}
        />
      </FormField>
      <div className="border-t border-border pt-6">
        <Button asChild size="lg">
          <Link to="../recipients" state={{ focusH1: true }}>
            Next: Recipients
            <ArrowRightIcon aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </form>
  );
}
