import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { CAMPAIGN_NAME_MAX, type CampaignKind, type CreatedCampaign } from '@postwoman/contracts';
import { api } from '../api.js';
import { useContactUrl } from '../contact.js';

// J1 and wireframe 01 frame 1. Legacy: legacy/frontend/src/components/dashboard/create/create-modal/CreateModal.tsx.
const KINDS: { value: CampaignKind; label: string; hint: string }[] = [
  { value: 'standard', label: 'Email', hint: 'Most campaigns' },
  { value: 'protected', label: 'Password-protected email', hint: 'Sensitive content, unlocked with a password per recipient' },
];

/** Opens when `open` turns true; `onClose` hands focus back to whatever opened it. */
export function CreateCampaignDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const contactUrl = useContactUrl();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CampaignKind>('standard');
  const [nameError, setNameError] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0); // remounts the error, so a repeated one is heard again

  useEffect(() => {
    const d = dialog.current;
    if (open && d && !d.open) d.showModal();
    if (!open && d?.open) d.close();
  }, [open]);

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
      const created = await api<CreatedCampaign>('POST', '/api/campaigns', { name: value, kind });
      dialog.current?.close();
      // The draft loads from the writer on the next page (arch §5.4); focus goes to its heading.
      navigate(`/campaigns/${created.id}/message`, { state: { focusH1: true, name: created.name } });
    } catch {
      setFailed(true); // what was typed stays (J1)
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="create-title"
      onClose={() => {
        // Cancel or Escape starts the next opening fresh (a server error keeps the dialog open, so it keeps the typing).
        setName('');
        setKind('standard');
        setNameError('');
        setFailed(false);
        setBusy(false);
        onClose();
      }}
    >
      <form noValidate onSubmit={submit}>
        <h2 id="create-title">Create a campaign</h2>
        <div className="field">
          <label htmlFor="campaign-name">Campaign name</label>
          <p id="campaign-name-hint" className="hint">
            Only you see this. For example "Flu jab reminder, Oct 2026".
          </p>
          <input
            id="campaign-name"
            ref={nameRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={nameError ? true : undefined}
            aria-describedby={`campaign-name-hint${nameError ? ' campaign-name-error' : ''}`}
          />
          {nameError && (
            <p key={attempt} id="campaign-name-error" className="error" role="alert">
              {nameError}
            </p>
          )}
        </div>
        <fieldset aria-describedby="campaign-kind-hint">
          <legend>Type</legend>
          <p id="campaign-kind-hint" className="hint">
            You can't change this later.
          </p>
          {KINDS.map((k) => (
            <div key={k.value}>
              <input
                type="radio"
                id={`kind-${k.value}`}
                name="kind"
                value={k.value}
                checked={kind === k.value}
                onChange={() => setKind(k.value)}
                aria-describedby={`kind-${k.value}-hint`}
              />
              <label htmlFor={`kind-${k.value}`}>{k.label}</label>
              <p id={`kind-${k.value}-hint`} className="hint">
                {k.hint}
              </p>
            </div>
          ))}
        </fieldset>
        {failed && (
          <p role="alert" className="error">
            We couldn't create the campaign. Try again in a few minutes. If it keeps happening,{' '}
            {contactUrl ? <a href={contactUrl}>contact us</a> : 'contact us'}.
          </p>
        )}
        <button type="submit" aria-disabled={busy || undefined}>
          {busy ? 'Creating…' : 'Create campaign'}
        </button>{' '}
        <button type="button" onClick={() => dialog.current?.close()}>
          Cancel
        </button>
      </form>
    </dialog>
  );
}
