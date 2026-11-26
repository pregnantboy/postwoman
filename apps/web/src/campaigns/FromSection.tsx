import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { CircleAlertIcon } from 'lucide-react';
import { SENDER_NAME_PATTERN } from '@postwoman/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '../api.js';
import { isEmail, type Blocker } from './blockers.js';
import { useDraft } from './CampaignLayout.js';
import { FieldRow, NEXT } from './sections.js';

// From on the compose window (D-095, D-118 (2); campaign-v4.html #from-edit): the sender line with Edit
// sender, which opens in place into Sender name
// and Replies go to, with Save and Cancel. The one explicit Save on the page; it goes through the
// message save and its version (SA-29 S8). Unsaved values live only here; the page and the leave
// check learn only that there are some (setFromDirty).

type FieldId = 'from-name' | 'from-reply';

export function FromSection({
  next,
  fixes,
  open,
  onOpenChange,
  focus,
}: {
  next: boolean;
  fixes: Blocker[];
  open: boolean;
  /** Open or close; a fix link opens with focus in the field it names. */
  onOpenChange: (open: boolean, focus?: 'fromName' | 'replyTo') => void;
  /** Which field to focus when opening (a fix link names it); else the sender name. */
  focus?: 'fromName' | 'replyTo';
}) {
  const { draft, message, readOnly, saveNow, setFromDirty, announce } = useDraft();
  const editButton = useRef<HTMLButtonElement>(null);
  const savedName = message.fromName ?? '';
  const savedReply = message.replyTo && message.replyTo !== draft.officerEmail ? message.replyTo : '';
  const [name, setName] = useState(savedName);
  const [reply, setReply] = useState(savedReply);
  const [errors, setErrors] = useState<Partial<Record<FieldId, string>>>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const wasOpen = useRef(open);
  // Kept here, not in BccMe: that unmounts while the sender is being edited, and must come back as saved.
  const bcc = useState(draft.bccMe);

  // Opening starts from what's saved and puts focus in a field; closing returns focus to Edit.
  useEffect(() => {
    if (open && !wasOpen.current) {
      setName(savedName);
      setReply(savedReply);
      setErrors({});
      setFailed(false);
      requestAnimationFrame(() => document.getElementById(focus === 'replyTo' ? 'from-reply' : 'from-name')?.focus());
    }
    if (!open && wasOpen.current) requestAnimationFrame(() => editButton.current?.focus());
    wasOpen.current = open;
  }, [open]);

  const dirty = open && (name !== savedName || reply.trim() !== savedReply);
  useEffect(() => setFromDirty(dirty), [dirty, setFromDirty]);

  const close = () => {
    setFromDirty(false);
    onOpenChange(false);
  };
  const save = async () => {
    if (busy || readOnly) return;
    const found: Partial<Record<FieldId, string>> = {};
    const n = name.trim();
    if (!n) found['from-name'] = 'Enter a sender name.';
    else if (!SENDER_NAME_PATTERN.test(n)) found['from-name'] = 'Sender name can only use letters, numbers, spaces, dashes (-) and underscores (_).';
    if (reply.trim() && !isEmail(reply)) found['from-reply'] = 'Enter an email address in the format name@example.com.';
    setErrors(found);
    const first = (['from-name', 'from-reply'] as const).find((f) => found[f]);
    if (first) return document.getElementById(first)?.focus();
    if (!dirty) return close();
    setBusy(true);
    setFailed(false);
    const ok = await saveNow({ fromName: n, replyTo: reply.trim() || null });
    setBusy(false);
    if (!ok) return setFailed(true); // a conflict shows its own banner; anything else, try again
    close();
    announce('Sender saved.');
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      void save();
    }
  };

  const via = draft.sender.via;
  const shownName = savedName.trim();
  if (!open) {
    return (
      <FieldRow
        section="from"
        next={next}
        fixes={fixes}
        actions={
          <Button
            ref={editButton}
            type="button"
            variant="outline"
            className={next ? NEXT : undefined}
            unavailable={readOnly}
            aria-disabled={readOnly || undefined}
            aria-describedby={readOnly ? 'ro-why' : undefined}
            aria-expanded={false}
            aria-controls="from-panel"
            onClick={() => !readOnly && onOpenChange(true)}
          >
            {shownName ? 'Edit sender' : 'Add sender'}
          </Button>
        }
      >
        {shownName ? (
          <p>
            <strong className="font-semibold">
              {shownName} {via}
            </strong>{' '}
            <span className="ml-2 text-sm text-muted-foreground max-sm:ml-0 max-sm:block">Replies go to {message.replyTo || draft.officerEmail}</span>
          </p>
        ) : (
          <p className="text-ink-soft">No sender yet.</p>
        )}
        <BccMe value={bcc} />
      </FieldRow>
    );
  }
  return (
    <FieldRow section="from">
      <div id="from-panel" role="group" aria-labelledby="sec-from-h" className="grid max-w-[28rem] gap-4">
        <InlineField id="from-name" label="Sender name" error={errors['from-name']} hint={<>Recipients see: <strong>{name.trim() || 'your sender name'} {via}</strong></>}>
          <Input id="from-name" value={name} readOnly={readOnly} onChange={(e) => setName(e.target.value)} onKeyDown={onKeyDown} {...aria('from-name', errors)} />
        </InlineField>
        <InlineField id="from-reply" label="Replies go to" error={errors['from-reply']} hint={`Leave blank to get replies at ${draft.officerEmail}.`}>
          <Input id="from-reply" type="email" value={reply} readOnly={readOnly} onChange={(e) => setReply(e.target.value)} onKeyDown={onKeyDown} {...aria('from-reply', errors)} />
        </InlineField>
        {failed && (
          <Alert variant="danger">
            <CircleAlertIcon aria-hidden="true" />
            <AlertDescription role="alert">We couldn't save your changes. Check your connection and try again.</AlertDescription>
          </Alert>
        )}
        <div className="flex gap-3">
          <Button type="button" aria-disabled={busy || readOnly || undefined} unavailable={readOnly} onClick={() => void save()}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
          <Button type="button" variant="outline" onClick={close}>
            Cancel
          </Button>
        </div>
      </div>
    </FieldRow>
  );
}

/**
 * BCC me (S-035, editor.html .bcc): one copy of the first recipient's email when sending starts (D-164 Q-A1 (B),
 * a change from legacy's Bcc on every email, EmailTemplate.tsx:234-270). Saved on the campaign at once, read when
 * sending starts (F-25's fix); no version bump, so it never conflicts with the message save (SA-68 §5).
 */
function BccMe({ value: [on, setOn] }: { value: [boolean, (on: boolean) => void] }) {
  const { draft, readOnly } = useDraft();
  const [failed, setFailed] = useState(false);
  const change = async (value: boolean) => {
    setOn(value);
    setFailed(false);
    try {
      await api('PUT', `/api/campaigns/${draft.id}/bcc`, { bccMe: value });
    } catch {
      setOn(!value);
      setFailed(true);
    }
  };
  return (
    <div className="mt-1">
      <label className="flex min-h-8 w-fit items-center gap-2 text-sm">
        <input type="checkbox" className="size-5 accent-primary" checked={on} disabled={readOnly} onChange={(e) => void change(e.target.checked)} />
        Email me a copy when sending starts
      </label>
      {failed && (
        <p role="alert" className="text-sm text-danger">
          Not saved. Check your connection and try again.
        </p>
      )}
    </div>
  );
}

const aria = (id: FieldId, errors: Partial<Record<FieldId, string>>) => ({
  'aria-invalid': errors[id] ? true : undefined,
  'aria-describedby': `${errors[id] ? `${id}-error ` : ''}${id}-hint`,
});

/** Label, hint, then the error above the input (P-2), as campaign-v4.html #from-edit. */
function InlineField({ id, label, error, hint, children }: { id: FieldId; label: string; error?: string; hint: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <p id={`${id}-hint`} className="text-sm text-muted-foreground" aria-live={id === 'from-name' ? 'polite' : undefined}>
        {hint}
      </p>
      {error && (
        <p id={`${id}-error`} className="flex items-start gap-1.5 text-sm font-semibold text-danger">
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
      {children}
    </div>
  );
}
