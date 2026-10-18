import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { SENDER_NAME_PATTERN, type CampaignDraft, type CampaignMessage } from '@postwoman/contracts';
import { api, clock } from '../api.js';
import { RichTextEditor } from '../editor/RichTextEditor.js';
import { Page } from '../routes.js';
import { useDraftSave, type SaveState } from './useDraftSave.js';

// The Message step (S-030, J2, wireframe 01 frame 2). Legacy:
// legacy/frontend/src/components/dashboard/create/email/EmailTemplate.tsx and the save rules in
// legacy/backend/src/email/services/email-template.service.ts. Drafts save anything (D-067);
// format errors show when a field is left, and block sending, not saving.

// Legacy allowedImageSources (legacy/frontend/src/locales/en/messages.po:90); S-033 moves them to config.
const IMAGE_HOSTS = ['file.go.gov.sg', 'file.for.sg', 'file.for.edu.sg', 'postman.gov.sg', 'api.postman.gov.sg'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** No recipients chosen yet, so only `recipient` is known (J2). */
const FIELDS = ['recipient'];

function SaveIndicator({ state, retry }: { state: SaveState; retry: () => void }) {
  // Routine saves aren't announced (D-067); a failure is an alert, and the first save after it is polite.
  if (state.kind === 'saving') return <p className="save-state">Saving…</p>;
  if (state.kind === 'saved') {
    return (
      <p className="save-state" role={state.afterFailure ? 'status' : undefined}>
        Saved at {clock(new Date(state.at).getTime())}
      </p>
    );
  }
  if (state.kind === 'failed') {
    return (
      <div className="save-state" role="alert">
        We couldn't save your changes. Check your connection.{' '}
        <button type="button" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }
  return null;
}

export function MessagePage() {
  const id = Number(useParams().campaignId);
  const [draft, setDraft] = useState<CampaignDraft | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api<CampaignDraft>('GET', `/api/campaigns/${id}`).then(setDraft, () => setFailed(true));
  }, [id]);
  if (failed) {
    return (
      <Page title="Message" heading="Message">
        <p role="alert">We couldn't load this campaign. Check your connection and try again.</p>
      </Page>
    );
  }
  if (!draft) return <p role="status" />;
  return <MessageForm draft={draft} />;
}

function MessageForm({ draft }: { draft: CampaignDraft }) {
  const [message, setMessage] = useState<CampaignMessage>(draft.message);
  const [stored, setStored] = useState(draft.message);
  const [touched, setTouched] = useState<Partial<Record<keyof CampaignMessage, boolean>>>({});
  const save = useDraftSave(draft.id, draft.version, (saved) => setStored(saved.message));
  const readOnly = save.state.kind === 'conflict';

  const edit = (fields: Partial<CampaignMessage>) => {
    setMessage((m) => ({ ...m, ...fields }));
    save.change(fields);
  };
  const leave = (field: keyof CampaignMessage) => {
    setTouched((t) => ({ ...t, [field]: true }));
    void save.flush();
  };

  const fromName = message.fromName ?? '';
  const replyTo = message.replyTo ?? '';
  const errors = {
    fromName: touched.fromName && !SENDER_NAME_PATTERN.test(fromName) ? 'Sender name can only use letters, numbers, spaces, dashes (-) and underscores (_).' : '',
    replyTo: touched.replyTo && replyTo.trim() && !EMAIL.test(replyTo.trim()) ? 'Enter an email address in the format name@example.com.' : '',
    // The server stored nothing sendable after cleaning (legacy email-template.service.ts:178-184).
    bodyHtml: stored.bodyHtml !== null && message.bodyHtml && !textOf(stored.bodyHtml) ? 'Your message has no text we can send. Add some text.' : '',
  };
  const describedBy = (field: keyof typeof errors) => `${field}-hint${errors[field] ? ` ${field}-error` : ''}`;
  const error = (field: keyof typeof errors) =>
    errors[field] && (
      <p id={`${field}-error`} className="error">
        {errors[field]}
      </p>
    );

  return (
    <Page title={`Message · ${draft.name}`} heading="Message">
      <p className="campaign-name">
        {draft.name} <SaveIndicator state={save.state} retry={() => void save.flush()} />
      </p>
      {readOnly && (
        <p role="alert">This draft was changed somewhere else. Reload the page to load the latest version.</p>
      )}
      <form noValidate onSubmit={(e) => (e.preventDefault(), void save.flush())}>
        <div className="field">
          <label htmlFor="fromName">Sender name</label>
          <p id="fromName-hint" className="hint">
            Recipients see: {fromName.trim() || 'your sender name'} {draft.sender.via}. Emails are sent from {draft.sender.address}. Replies go to
            the reply-to address below.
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
          <input
            id="subject"
            value={message.subject ?? ''}
            readOnly={readOnly}
            onChange={(e) => edit({ subject: e.target.value })}
            onBlur={() => leave('subject')}
            aria-describedby="subject-hint"
          />
        </div>
        <div className="field" onBlur={() => leave('bodyHtml')}>
          <p id="bodyHtml-label" className="label">
            Message
          </p>
          <RichTextEditor
            value={draft.message.bodyHtml ?? ''}
            onChange={(html) => edit({ bodyHtml: html })}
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
      </form>
    </Page>
  );
}

const textOf = (html: string) => new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? '';
