import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { CircleAlertIcon, IdCardIcon } from 'lucide-react';
import { CAMPAIGN_NAME_MAX, SINGPASS_RETENTION_DEFAULT, type CampaignKind, type CreatedCampaign, type SingpassRetentionDays } from '@postwoman/contracts';
import { Field } from '@/components/field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { api } from '../api.js';
import { useSiteLinks } from '../contact.js';
import { RETENTION_HINT, RetentionChoice } from './retention.js';

// J1 and wireframe 01 frame 1, in Envelope (list.html #create). Legacy:
// legacy/frontend/src/components/dashboard/create/create-modal/CreateModal.tsx. The type is chosen here and fixed
// (SA-66 §3.1): standard, or Singpass-verified with how long people can open it (S-144, UX-73 `create-singpass`, D-186).
// Legacy's "Password-protected email" is gone (D-177).

/** A shadcn dialog (a form, so not alert-dialog; visual-design §7). `onClose` hands focus back to whatever opened it. */
export function CreateCampaignDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nameRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  // With Singpass-verified email off (S-158) there is one type, so no choice to show; standard is sent.
  const { contactUrl, singpassVerifiedEmail } = useSiteLinks();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CampaignKind>('standard');
  const [retention, setRetention] = useState<SingpassRetentionDays>(SINGPASS_RETENTION_DEFAULT);
  const [nameError, setNameError] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0); // remounts the error, so a repeated one is heard again
  const created = useRef(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const value = name.trim();
    const problem = !value ? 'Enter a campaign name.' : value.length > CAMPAIGN_NAME_MAX ? `Campaign names can be up to ${CAMPAIGN_NAME_MAX} characters.` : '';
    setNameError(problem);
    setAttempt((a) => a + 1);
    setFailed(false);
    if (problem) return nameRef.current?.focus();
    setBusy(true);
    try {
      const made = await api<CreatedCampaign>('POST', '/api/campaigns', singpassVerifiedEmail && kind === 'singpass' ? { name: value, kind, singpassRetentionDays: retention } : { name: value, kind });
      created.current = true;
      // The draft loads from the writer on the next page (arch §5.4); focus goes to its heading.
      // The new draft's campaign page, its name focused (D-090; campaign-page.html "new").
      navigate(`/campaigns/${made.id}`, { state: { focusH1: true, name: made.name } });
    } catch {
      setFailed(true); // what was typed stays (J1)
      setBusy(false);
    }
  };

  // Cancel or Escape starts the next opening fresh (a server error keeps the dialog open, so it keeps the typing).
  const close = () => {
    setName('');
    setKind('standard');
    setRetention(SINGPASS_RETENTION_DEFAULT);
    setNameError('');
    setFailed(false);
    setBusy(false);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent
        className="sm:max-w-[34rem]"
        aria-describedby={undefined}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          nameRef.current?.focus();
        }}
        // Focus goes back to "Create campaign" (J1), not to wherever Radix last saw it.
        onCloseAutoFocus={(e) => created.current && e.preventDefault()}
      >
        <form noValidate onSubmit={submit} className="space-y-6">
          <DialogHeader>
            <DialogTitle>Create a campaign</DialogTitle>
          </DialogHeader>
          <Field
            id="campaign-name"
            label="Campaign name"
            hint="Only you see this."
            error={nameError}
            errorKey={attempt}
            alert
          >
            <Input
              id="campaign-name"
              ref={nameRef}
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={`campaign-name-hint${nameError ? ' campaign-name-error' : ''}`}
            />
          </Field>
          {singpassVerifiedEmail && (
            <fieldset className="space-y-2">
              <legend className="font-semibold">Type</legend>
              <p className="m-0" id="type-hint">
                Can’t be changed later.
              </p>
              {(
                [
                  ['standard', 'Standard email', 'Everyone reads it in their inbox.'],
                  ['singpass', 'Singpass-verified email', 'For payslips, results and other private details. The email holds a link, and only the person you name can open the message, after logging in with Singpass.'],
                ] as const
              ).map(([value, label, hint]) => (
                <label key={value} className={`flex cursor-pointer gap-3 rounded-md border bg-card p-4 ${kind === value ? 'border-2 border-primary' : 'border-input'}`}>
                  <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} aria-describedby={`kind-${value}-hint type-hint`} className="mt-1" />
                  <span>
                    <span className="flex items-center gap-1.5 font-semibold">
                      {value === 'singpass' && <IdCardIcon className="size-4" aria-hidden="true" />}
                      {label}
                    </span>
                    <span id={`kind-${value}-hint`} className="block text-sm text-muted-foreground">
                      {hint}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {singpassVerifiedEmail && kind === 'singpass' && (
            <fieldset className="space-y-2">
              <legend className="font-semibold">People can open it for</legend>
              <p className="m-0">{RETENTION_HINT}</p>
              <RetentionChoice value={retention} onChange={setRetention} name="retention" />
            </fieldset>
          )}
          {failed && (
            <Alert variant="danger">
              <CircleAlertIcon aria-hidden="true" />
              <AlertDescription role="alert">
                We couldn't create the campaign. Try again in a few minutes. If it keeps happening,{' '}
                {contactUrl ? <a href={contactUrl}>contact us</a> : 'contact us'}.
              </AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" size="lg" aria-disabled={busy || undefined}>
              {busy && <Spinner />}
              {busy ? 'Creating…' : 'Create campaign'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
