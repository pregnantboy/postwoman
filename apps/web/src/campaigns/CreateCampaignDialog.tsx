import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { CircleAlertIcon } from 'lucide-react';
import { CAMPAIGN_NAME_MAX, type CampaignKind, type CreatedCampaign } from '@postwoman/contracts';
import { Field } from '@/components/field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { api } from '../api.js';
import { useContactUrl } from '../contact.js';

// J1 and wireframe 01 frame 1. Legacy: legacy/frontend/src/components/dashboard/create/create-modal/CreateModal.tsx.
const KINDS: { value: CampaignKind; label: string; hint: string }[] = [
  { value: 'standard', label: 'Email', hint: 'Most campaigns' },
  { value: 'protected', label: 'Password-protected email', hint: 'Sensitive content, unlocked with a password per recipient' },
];

/** A shadcn dialog (a form, so not alert-dialog; visual-design §7). `onClose` hands focus back to whatever opened it. */
export function CreateCampaignDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nameRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const contactUrl = useContactUrl();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CampaignKind>('standard');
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
      const made = await api<CreatedCampaign>('POST', '/api/campaigns', { name: value, kind });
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
    setNameError('');
    setFailed(false);
    setBusy(false);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent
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
            hint={'Only you see this. For example "Flu jab reminder, Oct 2026".'}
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
          <fieldset aria-describedby="campaign-kind-hint">
            <legend className="text-base font-semibold">Type</legend>
            <p id="campaign-kind-hint" className="mt-1 mb-3 text-sm text-muted-foreground">
              You can't change this later.
            </p>
            <div className="grid gap-3">
              {KINDS.map((k) => (
                <div key={k.value} className="flex items-start gap-3 rounded-lg border border-border bg-card p-3 has-[:checked]:border-primary">
                  <input
                    type="radio"
                    id={`kind-${k.value}`}
                    name="kind"
                    value={k.value}
                    checked={kind === k.value}
                    onChange={() => setKind(k.value)}
                    aria-describedby={`kind-${k.value}-hint`}
                    className="mt-1 size-[18px] accent-primary"
                  />
                  <div>
                    <label htmlFor={`kind-${k.value}`} className="font-semibold">
                      {k.label}
                    </label>
                    <p id={`kind-${k.value}-hint`} className="text-sm text-muted-foreground">
                      {k.hint}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </fieldset>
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
