import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CircleAlertIcon } from 'lucide-react';
import { CAMPAIGN_NAME_MAX } from '@postwoman/contracts';
import { Field } from '@/components/field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { ApiError } from '../api.js';
import { useDraft } from './CampaignLayout.js';

// Rename (D-096): a small form dialog, the create dialog's name rule and copy (D-065). It saves under
// the draft's version with the autosave; a version conflict closes it and the page shows the
// conflict banner as for any save (J2). Focus returns to Rename (Radix's default).

export function RenameDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { draft, rename, announce } = useDraft();
  const [name, setName] = useState(draft.name);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0); // remounts the error, so a repeated one is heard again
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const close = () => {
    setName(draft.name);
    setError('');
    setFailed(false);
    onClose();
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const value = name.trim();
    const problem = !value ? 'Enter a campaign name.' : value.length > CAMPAIGN_NAME_MAX ? `Campaign names can be up to ${CAMPAIGN_NAME_MAX} characters.` : '';
    setError(problem);
    setAttempt((a) => a + 1);
    if (problem) return input.current?.focus();
    if (value === draft.name) return close();
    setBusy(true);
    setFailed(false);
    try {
      await rename(value);
      announce(`Campaign renamed to ${value}.`);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.body.code === 'version_conflict') return onClose(); // the conflict banner takes over
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent
        className="sm:max-w-[34rem]"
        aria-describedby={undefined}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          input.current?.select();
        }}
      >
        <form noValidate onSubmit={(e) => void submit(e)} className="space-y-6">
          <DialogHeader>
            <DialogTitle>Rename campaign</DialogTitle>
          </DialogHeader>
          <Field id="rename-name" label="Campaign name" hint="Only you see this." error={error} errorKey={attempt} alert>
            <Input
              id="rename-name"
              ref={input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={`rename-name-hint${error ? ' rename-name-error' : ''}`}
            />
          </Field>
          {failed && (
            <Alert variant="danger">
              <CircleAlertIcon aria-hidden="true" />
              <AlertDescription role="alert">We couldn't rename the campaign. Check your connection and try again.</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={close}>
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

/**
 * The status and scheduled pages' title with Rename beside it (UX-72 status.html; D-164 Q-A6: rename in every state,
 * legacy parity, campaign.routes.ts:76-81). Beside the h1, not in it, so the heading's name is only the campaign's.
 */
export function TitleWithRename({ children }: { children: ReactNode }) {
  const [renaming, setRenaming] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {children}
      <Button type="button" variant="ghost" size="sm" aria-label="Rename campaign" onClick={() => setRenaming(true)}>
        Rename
      </Button>
      <RenameDialog open={renaming} onClose={() => setRenaming(false)} />
    </div>
  );
}
