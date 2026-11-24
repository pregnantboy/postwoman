import { useState, type FormEvent } from 'react';
import { CircleAlertIcon, IdCardIcon } from 'lucide-react';
import type { SingpassRetentionDays } from '@postwoman/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { api } from '../api.js';
import { useDraft } from './CampaignLayout.js';
import { RETENTION_HINT, RETENTION_WORDS, RetentionChoice } from './retention.js';

// Singpass-verified email on the campaign page (S-144, UX-73 singpass.html `draft`, ADR 0006 §7): the type tag, the
// "Can be opened for" row and its Change dialog. An ID-card icon, never a padlock: nothing is locked with a password.


/** "24 Nov 2027" for a `YYYY-MM-DD` day. */
export const dayWords = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function SingpassTag() {
  return (
    <p className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-0.5 text-sm font-semibold text-primary">
      <IdCardIcon className="size-4" aria-hidden="true" />
      Singpass-verified
    </p>
  );
}


/** The row under To (UX-73 `draft`): the retention, with Change until sending starts. */
export function ExpiryRow() {
  const { draft, readOnly } = useDraft();
  const [changing, setChanging] = useState(false);
  if (!draft.singpass) return null;
  const words = RETENTION_WORDS[draft.singpass.retentionDays];
  return (
    <section id="sec-expiry" aria-labelledby="sec-expiry-h" className="border-b border-border">
      <div className="grid min-h-14 grid-cols-[7rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-10 py-3 max-sm:grid-cols-[minmax(0,1fr)] max-sm:gap-y-1 max-sm:px-4">
        <h2 id="sec-expiry-h" className="text-sm font-normal tracking-normal text-muted-foreground">
          Can be opened for
        </h2>
        <p className="m-0 min-w-0">
          <strong>{words}</strong> after sending starts. <span className="text-muted-foreground">Then each message is deleted, and the person sees that it has expired.</span>
        </p>
        {!readOnly && (
          <Button type="button" variant="outline" size="sm" aria-describedby="sec-expiry-h" onClick={() => setChanging(true)}>
            Change
          </Button>
        )}
      </div>
      <ChangeExpiryDialog open={changing} onClose={() => setChanging(false)} />
    </section>
  );
}

function ChangeExpiryDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { draft, reload, announce } = useDraft();
  const current = draft.singpass?.retentionDays ?? 365;
  const [value, setValue] = useState<SingpassRetentionDays>(current);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (value === current) return onClose();
    setBusy(true);
    setFailed(false);
    try {
      await api('PUT', `/api/campaigns/${draft.id}/singpass-retention`, { retentionDays: value });
      await reload();
      announce(`People can open it for ${RETENTION_WORDS[value]} after sending starts.`);
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? (setValue(current), setFailed(false)) : onClose())}>
      <DialogContent className="sm:max-w-[34rem]">
        <form noValidate onSubmit={save} className="space-y-4">
          <DialogHeader>
            <DialogTitle>People can open it for</DialogTitle>
            <DialogDescription>{RETENTION_HINT}</DialogDescription>
          </DialogHeader>
          <fieldset>
            <legend className="sr-only">People can open it for</legend>
            <RetentionChoice value={value} onChange={setValue} name="retention-change" />
          </fieldset>
          {failed && (
            <Alert variant="danger">
              <CircleAlertIcon aria-hidden="true" />
              <AlertDescription role="alert">We couldn’t change it. Check your connection, then try again.</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="lg" aria-disabled={busy || undefined}>
              {busy && <Spinner />}
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
