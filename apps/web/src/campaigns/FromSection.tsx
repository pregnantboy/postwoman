import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { CircleAlertIcon } from 'lucide-react';
import { SENDER_NAME_PATTERN } from '@postwoman/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { isEmail, type Blocker, type SectionStatus } from './blockers.js';
import { useDraft } from './CampaignLayout.js';
import { SectionRow } from './sections.js';

// From on the campaign page (D-095): the sender line with Edit, which opens in place into Sender name
// and Replies go to, with Save and Cancel. The one explicit Save on the page; it goes through the
// message save and its version (SA-29 S8). Unsaved values live only here; the page and the leave
// check learn only that there are some (setFromDirty).

type FieldId = 'from-name' | 'from-reply';

export function FromSection({
  status,
  fixes,
  open,
  onOpenChange,
  focus,
}: {
  status: SectionStatus;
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
  const replyLine = `replies to ${message.replyTo || draft.officerEmail}`;
  if (!open) {
    return (
      <SectionRow
        section="from"
        status={status}
        fixes={fixes}
        onFix={(b) => onOpenChange(true, b.field === 'replyTo' ? 'replyTo' : 'fromName')}
        action={
          <Button
            ref={editButton}
            type="button"
            size="sm"
            variant={status === 'fix' ? 'default' : 'outline'}
            aria-expanded={false}
            aria-controls="from-panel"
            aria-label={shownName ? 'Edit sender' : undefined}
            onClick={() => onOpenChange(true)}
          >
            {shownName ? 'Edit' : 'Add sender'}
          </Button>
        }
      >
        {shownName ? (
          <p>
            {shownName} {via} · {replyLine}
          </p>
        ) : (
          <>
            <p>Not set</p>
            <p className="text-sm text-muted-foreground">The sender name citizens see, and where replies go.</p>
          </>
        )}
      </SectionRow>
    );
  }
  return (
    <SectionRow section="from" status={status} fixes={[]} onFix={() => undefined}>
      <div id="from-panel" role="group" aria-labelledby="sec-from" className="mt-2 space-y-1">
        <InlineField id="from-name" label="Sender name" error={errors['from-name']} hint={<>Recipients see: <strong>{name.trim() || 'your sender name'} {via}</strong></>}>
          <Input id="from-name" value={name} readOnly={readOnly} onChange={(e) => setName(e.target.value)} onKeyDown={onKeyDown} {...aria('from-name', errors)} />
        </InlineField>
        <InlineField id="from-reply" label="Replies go to" error={errors['from-reply']} hint={`Leave blank to get replies at ${draft.officerEmail}.`}>
          <Input id="from-reply" type="email" value={reply} readOnly={readOnly} onChange={(e) => setReply(e.target.value)} onKeyDown={onKeyDown} {...aria('from-reply', errors)} />
        </InlineField>
        {failed && (
          <Alert variant="danger" className="mt-3">
            <CircleAlertIcon aria-hidden="true" />
            <AlertDescription role="alert">We couldn't save your changes. Check your connection and try again.</AlertDescription>
          </Alert>
        )}
        <div className="flex gap-3 pt-3 sm:pl-[8.25rem]">
          <Button type="button" aria-disabled={busy || readOnly || undefined} unavailable={readOnly} onClick={() => void save()}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
          <Button type="button" variant="outline" onClick={close}>
            Cancel
          </Button>
        </div>
      </div>
    </SectionRow>
  );
}

const aria = (id: FieldId, errors: Partial<Record<FieldId, string>>) => ({
  'aria-invalid': errors[id] ? true : undefined,
  'aria-describedby': `${errors[id] ? `${id}-error ` : ''}${id}-hint`,
});

/** Label left, then the error above the input and the hint under it (P-2); labels go on top under 640 px. */
function InlineField({ id, label, error, hint, children }: { id: FieldId; label: string; error?: string; hint: ReactNode; children: ReactNode }) {
  return (
    <div className="mt-2.5 grid gap-1 sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:gap-3">
      <label htmlFor={id} className="text-[0.9375rem] font-semibold sm:pt-2">
        {label}
      </label>
      <div className="min-w-0">
        {error && (
          <p id={`${id}-error`} className="mb-1 flex items-start gap-1.5 text-sm font-semibold text-danger">
            <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}
        {children}
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted-foreground">
          {hint}
        </p>
      </div>
    </div>
  );
}
