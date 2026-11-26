import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { CircleAlertIcon, Trash2Icon } from 'lucide-react';
import { CAMPAIGN_NAME_MAX, type CampaignListItem, type CampaignRunStatus, type CreatedCampaign } from '@postwoman/contracts';
import { Field } from '@/components/field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { api, ApiError } from '../api.js';
import { copyName } from './CampaignActions.js';

// S-022's Duplicate and Delete dialogs (UX-72 list.html dup, delete*; SA-68 §3-§4, D-164 Q-A4), in their own chunk:
// the campaign list is the home page, whose JS budget is tight (D-075), and these load only when chosen.

export default function CampaignActionDialog({ dialog, campaign, onClose, onDeleted }: {
  dialog: 'duplicate' | 'delete';
  campaign: CampaignListItem;
  onClose: () => void;
  onDeleted: () => void;
}) {
  return dialog === 'duplicate' ? <DuplicateDialog campaign={campaign} onClose={onClose} /> : <DeleteDialog campaign={campaign} onCancel={onClose} onDeleted={onDeleted} />;
}

function DuplicateDialog({ campaign, onClose }: { campaign: CampaignListItem; onClose: () => void }) {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(copyName(campaign.name));
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const singpass = campaign.kind === 'singpass';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const value = name.trim();
    const problem = !value ? 'Enter a campaign name.' : value.length > CAMPAIGN_NAME_MAX ? `Campaign names can be up to ${CAMPAIGN_NAME_MAX} characters.` : '';
    setError(problem);
    setAttempt((a) => a + 1);
    if (problem) return input.current?.focus();
    setBusy(true);
    setFailed(false);
    try {
      const made = await api<CreatedCampaign>('POST', `/api/campaigns/${campaign.id}/duplicate`, { name: value });
      // As a new campaign: its page opens with the name focused (CreateCampaignDialog).
      navigate(`/campaigns/${made.id}`, { state: { focusH1: true, name: made.name } });
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent
        className="sm:max-w-[34rem]"
        aria-describedby={undefined}
        onOpenAutoFocus={(e) => (e.preventDefault(), input.current?.select())}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <form noValidate onSubmit={(e) => void submit(e)} className="space-y-6">
          <DialogHeader>
            <DialogTitle>Duplicate campaign</DialogTitle>
          </DialogHeader>
          <Field id="dup-name" label="Name of the copy" error={error} errorKey={attempt} alert>
            <Input
              id="dup-name"
              ref={input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'dup-name-error' : undefined}
            />
          </Field>
          <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[auto_minmax(0,1fr)]">
            <dt className="font-semibold">Copied</dt>
            <dd className="text-ink-soft">Sender, subject, preview text and message{singpass && ', and that it’s Singpass-verified'}</dd>
            <dt className="font-semibold">Not copied</dt>
            <dd className="text-ink-soft">
              {singpass ? 'Recipients and the private message. Write the private message again in the copy, and upload the file again.' : 'Recipients, schedule and test'}
            </dd>
          </dl>
          {failed && (
            <Alert variant="danger">
              <CircleAlertIcon aria-hidden="true" />
              <AlertDescription role="alert">We couldn't duplicate the campaign. Check your connection and try again.</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={() => !busy && onClose()}>
              Cancel
            </Button>
            <Button type="submit" size="lg" aria-disabled={busy || undefined}>
              {busy && <Spinner />}
              {busy ? 'Duplicating…' : 'Duplicate'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** What deleting gives up, by status (list.html delete, delete-sent, delete-stopped; D-164 Q-A4). */
function deleteText(c: CampaignListItem, unsent: number | null): string {
  if (c.status === 'draft') return 'It’s a draft. You can’t undo this.';
  if (c.status === 'sent') return 'Its status page and report go. Links in emails already sent, including unsubscribe, keep working. You can’t undo this.';
  const stopped = unsent === null ? 'It was stopped before everyone got it.' : `It was stopped with ${unsent.toLocaleString('en-SG')} ${unsent === 1 ? 'recipient' : 'recipients'} not sent to.`;
  return `${stopped} Once deleted it can’t be resumed. You can’t undo this.`;
}
const REFUSED: Record<string, string> = {
  not_deletable: 'It started sending or was scheduled in another tab. Stop sending or cancel the schedule first.',
  still_stopping: 'Stopping. Try again in a moment.',
};

function DeleteDialog({ campaign, onCancel, onDeleted }: { campaign: CampaignListItem; onCancel: () => void; onDeleted: () => void }) {
  const keep = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [unsent, setUnsent] = useState<number | null>(null);
  const stopped = campaign.status === 'stopped' || campaign.status === 'halted';

  // A stopped campaign's confirm says how many weren't sent to (delete-stopped): the status page's own count.
  useEffect(() => {
    if (!stopped) return;
    api<CampaignRunStatus>('GET', `/api/campaigns/${campaign.id}/run`).then((r) => setUnsent(r.counts.unsent), () => {});
  }, [campaign.id, stopped]);

  const remove = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(null);
    try {
      await api('DELETE', `/api/campaigns/${campaign.id}`);
      onDeleted();
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return onDeleted(); // already gone, from another tab
      setFailed((err instanceof ApiError && REFUSED[err.body.code]) || 'We couldn’t delete it. Check your connection and try again.');
      setBusy(false);
    }
  };
  return (
    <AlertDialog open onOpenChange={(o) => !o && !busy && onCancel()}>
      <AlertDialogContent
        className="sm:max-w-[34rem]"
        onEscapeKeyDown={(e) => busy && e.preventDefault()}
        onOpenAutoFocus={(e) => (e.preventDefault(), keep.current?.focus())}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <AlertDialogTitle className="text-sheet break-words">Delete {campaign.name}?</AlertDialogTitle>
        {failed && (
          <Alert variant="danger">
            <CircleAlertIcon aria-hidden="true" />
            <AlertDescription role="alert">{failed}</AlertDescription>
          </Alert>
        )}
        <AlertDialogDescription asChild>
          <p className="text-base text-foreground">{deleteText(campaign, unsent)}</p>
        </AlertDialogDescription>
        <div className="flex flex-wrap justify-end gap-3 max-sm:flex-col-reverse max-sm:items-stretch">
          <Button ref={keep} type="button" variant="outline" size="lg" aria-disabled={busy || undefined} onClick={() => !busy && onCancel()}>
            Keep campaign
          </Button>
          <Button type="button" variant="destructive" size="lg" aria-disabled={busy || undefined} onClick={() => void remove()}>
            {busy ? <Spinner /> : <Trash2Icon aria-hidden="true" />}
            {busy ? 'Deleting…' : failed ? 'Try again' : 'Delete campaign'}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
