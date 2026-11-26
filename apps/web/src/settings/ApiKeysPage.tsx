import { useEffect, useRef, useState, type FormEvent } from 'react';
import { API_KEY_LABEL_MAX, type ApiKey, type CreatedApiKey } from '@postwoman/contracts';
import { CheckIcon, CircleAlertIcon, CopyIcon, PlusIcon, Trash2Icon, TriangleAlertIcon } from 'lucide-react';
import { Field } from '@/components/field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import { api, ApiError } from '../api.js';
import { BlankEnvelope } from '../campaigns/CampaignsPage.js';
import { Page } from '../shell.js';
import { day, expiringSoon, expiry, lastUsed, lastUsedSentence, parseContacts } from './keyText.js';

// S-080 API keys page (FE-121): docs/rewrite/ux/redesign/envelope/api-keys.html (UX-64, trimmed in UX-68, D-157), on the
// SA-61 §3.2 routes. Legacy: legacy/frontend/src/components/dashboard/settings/api-key/ApiKey.tsx, CreateUpdateModal.tsx,
// CopyModal.tsx. The whole key lives only in the copy-once dialog's state and is dropped on Done (L19): no cache, no store.

type Dialog = { kind: 'create' } | { kind: 'edit'; key: ApiKey } | { kind: 'created'; key: CreatedApiKey } | { kind: 'delete'; key: ApiKey } | null;

const textarea =
  'w-full min-w-0 rounded-sm border border-input bg-card px-3 py-2 text-base text-foreground aria-invalid:border-danger focus-visible:outline-offset-1';
const BADGE = { bad: 'danger', warn: 'warning', plain: 'neutral' } as const;
/** "Create a new key, switch your system to it, then delete the old one." for keys expiring within 30 days. */
const ROTATE = 'Create a new key, switch your system to it, then delete the old one.';
/** At 320 the table stacks, so each value gets its column's name (as the campaign list, D-117 (2)). */
const Prefix = ({ children }: { children: string }) => <span className="text-muted-foreground sm:hidden">{children} </span>;

function ApiKeysPage() {
  const [keys, setKeys] = useState<ApiKey[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [dialog, setDialog] = useState<Dialog>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let live = true;
    setFailed(false);
    api<ApiKey[]>('GET', '/api/api-keys').then(
      (k) => live && setKeys(k),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  const open = (d: Dialog, from: HTMLElement) => {
    opener.current = from;
    setDialog(d);
  };
  const [refocus, setRefocus] = useState(0);
  const close = () => {
    setDialog(null);
    setRefocus((n) => n + 1);
  };
  // After the dialog has gone and the list has updated: focus back to what opened it, or the heading when that row is gone.
  useEffect(() => {
    if (!refocus) return;
    (opener.current?.isConnected ? opener.current : document.querySelector<HTMLElement>('main h1'))?.focus();
  }, [refocus]);

  const createButton = (
    <Button type="button" size="lg" onClick={(e) => open({ kind: 'create' }, e.currentTarget)}>
      <PlusIcon aria-hidden="true" />
      Create an API key
    </Button>
  );
  const empty = keys?.length === 0;
  const soon = keys ? expiringSoon(keys) : [];

  let body;
  if (failed) {
    body = (
      <Alert variant="danger" role="alert">
        <CircleAlertIcon aria-hidden="true" />
        <AlertDescription>
          <p>We couldn't load your API keys. Check your connection and try again.</p>
          <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setAttempt((a) => a + 1)}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    );
  } else if (empty) {
    body = (
      <section aria-labelledby="first-h" className="mt-10 grid max-w-[60rem] items-center gap-16 md:grid-cols-[22rem_minmax(0,1fr)] max-md:gap-4">
        <BlankEnvelope />
        <div>
          <h2 id="first-h" className="mb-6 text-sheet">
            No API keys yet
          </h2>
          {createButton}
        </div>
      </section>
    );
  } else {
    const cell = 'px-6 py-3 text-left align-top max-sm:px-4 max-sm:py-1';
    body = (
      <>
        {!keys && (
          <p role="status" className="mb-1 text-sm text-muted-foreground">
            Loading your API keys…
          </p>
        )}
        {soon.length > 0 && (
          <Alert variant="warning" className="mb-4">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertDescription>
              <p>
                {soon.length === 1 ? `1 key ${expiry(soon[0]!.validUntil).text.replace('Expires', 'expires')}: ` : `${soon.length} keys expire within 30 days: `}
                {soon.map((k, i) => (
                  <span key={k.id}>
                    {i > 0 && ', '}
                    <strong>{k.label}</strong>
                  </span>
                ))}
                . {ROTATE}
              </p>
            </AlertDescription>
          </Alert>
        )}
        <Card className="overflow-x-auto">
          <table role="table" aria-label="Your API keys" className="w-full border-collapse">
            <thead role="rowgroup" className="max-sm:hidden">
              <tr role="row" className="border-b border-border bg-muted text-sm text-muted-foreground">
                {['Label', 'Key', 'Expiry', 'Last used', 'Contacts'].map((h) => (
                  <th key={h} role="columnheader" scope="col" className={cn(cell, 'font-normal')}>
                    {h}
                  </th>
                ))}
                <th role="columnheader" scope="col" className={cell}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            {keys ? (
              <tbody role="rowgroup">
                {keys.map((k) => {
                  const e = expiry(k.validUntil);
                  return (
                    <tr role="row" key={k.id} className="border-b border-border text-sm last:border-b-0 max-sm:grid max-sm:grid-cols-1 max-sm:py-3">
                      <th role="rowheader" scope="row" className={cn(cell, 'text-base font-semibold break-words sm:min-w-40')}>
                        {k.label}
                      </th>
                      <td role="cell" className={cell}>
                        <Prefix>Key</Prefix>
                        <code className="font-mono whitespace-nowrap">pw_…{k.lastFive}</code>
                      </td>
                      <td role="cell" className={cell}>
                        <Prefix>Expiry</Prefix>
                        <Badge variant={BADGE[e.tone]}>
                          {e.tone !== 'plain' && <TriangleAlertIcon aria-hidden="true" />}
                          {e.text}
                        </Badge>
                      </td>
                      <td role="cell" className={cn(cell, 'text-muted-foreground')}>
                        <Prefix>Last used</Prefix>
                        {lastUsed(k.lastUsedAt)}
                      </td>
                      <td role="cell" className={cn(cell, 'sm:whitespace-nowrap max-sm:[overflow-wrap:anywhere]')}>
                        <Prefix>Contacts</Prefix>
                        {k.notificationContacts.map((c, i) => (
                          <span key={c} className="sm:block">
                            {i > 0 && <span className="sm:hidden">, </span>}
                            {c}
                          </span>
                        ))}
                      </td>
                      <td role="cell" className={cn(cell, 'text-right whitespace-nowrap max-sm:pt-2 max-sm:text-left')}>
                        <Button type="button" variant="outline" size="sm" onClick={(ev) => open({ kind: 'edit', key: k }, ev.currentTarget)}>
                          Edit<span className="sr-only"> contacts for {k.label}</span>
                        </Button>
                        {/* Quiet until hovered or focused, so a calm list doesn't look alarming (UX-66); ghost keeps its text in forced colours. */}
                        <Button type="button" variant="ghost" size="sm" className="ml-2 hover:text-danger focus-visible:text-danger" onClick={(ev) => open({ kind: 'delete', key: k }, ev.currentTarget)}>
                          <Trash2Icon aria-hidden="true" />
                          Delete<span className="sr-only"> {k.label}</span>
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ) : (
              <tbody aria-hidden="true">
                {Array.from({ length: 3 }, (_, i) => (
                  <tr key={i} className="border-b border-border last:border-b-0">
                    {[70, 40, 50, 50, 60].map((w, j) => (
                      <td key={j} className={cell}>
                        <Skeleton className="h-4" style={{ width: `${w}%` }} />
                      </td>
                    ))}
                    <td className={cell} />
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        </Card>
      </>
    );
  }

  return (
    <Page title="API keys" action={!empty && createButton}>
      <p className="-mt-2 mb-6 max-w-[72ch] text-ink-soft">Keys let your agency's systems send email through Postman. Each works for 6 months.</p>
      {body}
      <KeyForm
        dialog={dialog?.kind === 'create' || dialog?.kind === 'edit' ? dialog : null}
        onClose={close}
        onCreated={(made) => {
          // The list keeps every field but the key itself.
          const row: ApiKey = { id: made.id, label: made.label, lastFive: made.lastFive, createdAt: made.createdAt, validUntil: made.validUntil, lastUsedAt: made.lastUsedAt, notificationContacts: made.notificationContacts };
          setKeys((k) => [row, ...(k ?? [])]);
          setDialog({ kind: 'created', key: made }); // focus returns to the opener after Done
        }}
        onSaved={(row) => {
          setKeys((k) => k?.map((x) => (x.id === row.id ? row : x)) ?? null);
          close();
        }}
      />
      {dialog?.kind === 'created' && <CreatedDialog made={dialog.key} onDone={close} />}
      {dialog?.kind === 'delete' && (
        <DeleteDialog
          apiKey={dialog.key}
          onCancel={close}
          onDeleted={() => {
            setKeys((k) => k?.filter((x) => x.id !== dialog.key.id) ?? null);
            close();
          }}
        />
      )}
    </Page>
  );
}

/** Create, or edit one key's contacts (the only editable thing, as legacy): a form, so a dialog, not alert-dialog. */
function KeyForm({
  dialog,
  onClose,
  onCreated,
  onSaved,
}: {
  dialog: { kind: 'create' } | { kind: 'edit'; key: ApiKey } | null;
  onClose: () => void;
  onCreated: (k: CreatedApiKey) => void;
  onSaved: (k: ApiKey) => void;
}) {
  const editing = dialog?.kind === 'edit' ? dialog.key : null;
  const [label, setLabel] = useState('');
  const [contacts, setContacts] = useState('');
  const [errors, setErrors] = useState<{ label?: string; contacts?: string }>({});
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const labelRef = useRef<HTMLInputElement>(null);
  const contactsRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!dialog) return;
    setLabel('');
    setContacts(editing ? editing.notificationContacts.join('\n') : '');
    setErrors({});
    setFailed(false);
    setBusy(false);
  }, [dialog]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const name = label.trim();
    const parsed = parseContacts(contacts);
    const next = {
      label: editing ? undefined : !name ? 'Enter a label.' : name.length > API_KEY_LABEL_MAX ? `Labels can be up to ${API_KEY_LABEL_MAX} characters.` : undefined,
      contacts: 'error' in parsed ? parsed.error : undefined,
    };
    setErrors(next);
    setAttempt((a) => a + 1);
    setFailed(false);
    if (next.label) return labelRef.current?.focus();
    if (next.contacts || 'error' in parsed) return contactsRef.current?.focus();
    setBusy(true);
    try {
      if (editing) onSaved(await api<ApiKey>('PUT', `/api/api-keys/${editing.id}/contacts`, { notificationContacts: parsed.contacts }));
      else onCreated(await api<CreatedApiKey>('POST', '/api/api-keys', { label: name, notificationContacts: parsed.contacts }));
    } catch {
      setFailed(true); // what was typed stays
      setBusy(false);
    }
  };

  const describe = (id: string, err?: string) => `${id}-hint${err ? ` ${id}-error` : ''}`;
  return (
    <Dialog open={!!dialog} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent
        className="sm:max-w-[34rem]"
        aria-describedby={editing ? 'kf-sub' : undefined}
        onEscapeKeyDown={(e) => busy && e.preventDefault()}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (editing ? contactsRef : labelRef).current?.focus();
        }}
        onCloseAutoFocus={(e) => e.preventDefault()} // the page puts focus back (close)
      >
        <form noValidate onSubmit={submit} className="space-y-6">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit contacts' : 'Create an API key'}</DialogTitle>
            {editing && <DialogDescription id="kf-sub">{editing.label}</DialogDescription>}
          </DialogHeader>
          {!editing && (
            <Field id="kl" label="Label" hint="Name the system and where it runs." error={errors.label} errorKey={attempt} alert>
              <Input
                id="kl"
                ref={labelRef}
                maxLength={API_KEY_LABEL_MAX}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                aria-invalid={errors.label ? true : undefined}
                aria-describedby={describe('kl', errors.label)}
              />
            </Field>
          )}
          <Field id="kc" label="Contacts" hint="Who looks after the system. Postman reminds them before the key expires. One per line, up to 10." error={errors.contacts} errorKey={attempt} alert>
            <textarea
              id="kc"
              ref={contactsRef}
              rows={3}
              className={cn(textarea, 'resize-y')}
              value={contacts}
              onChange={(e) => setContacts(e.target.value)}
              aria-invalid={errors.contacts ? true : undefined}
              aria-describedby={describe('kc', errors.contacts)}
            />
          </Field>
          {failed && (
            <Alert variant="danger">
              <CircleAlertIcon aria-hidden="true" />
              <AlertDescription role="alert">
                {editing ? "We couldn't save the contacts. Try again in a few minutes." : "We couldn't create the key. Try again in a few minutes."}
              </AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" aria-disabled={busy || undefined} onClick={() => !busy && onClose()}>
              Cancel
            </Button>
            <Button type="submit" size="lg" aria-disabled={busy || undefined}>
              {busy && <Spinner />}
              {editing ? (busy ? 'Saving…' : 'Save') : busy ? 'Creating…' : 'Create key'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The key, shown once (SA-61 §3.2, L19): an alert-dialog with no close button; Escape and the backdrop do nothing.
 * Done stays unavailable until "I've saved this key somewhere safe" is ticked (SA-65); pressed unticked, it says so
 * and moves focus to the box, as the send sheet's 8l.
 */
function CreatedDialog({ made, onDone }: { made: CreatedApiKey; onDone: () => void }) {
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [ticked, setTicked] = useState(false);
  const [tickError, setTickError] = useState(false);
  const keyBox = useRef<HTMLTextAreaElement>(null);
  const tick = useRef<HTMLInputElement>(null);
  const copyButton = useRef<HTMLButtonElement>(null);

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(made.key);
      setCopy('copied');
    } catch {
      setCopy('failed');
      keyBox.current?.focus();
      keyBox.current?.select();
    }
  };
  const done = () => {
    if (!ticked) {
      setTickError(true);
      tick.current?.focus();
      return;
    }
    onDone(); // the dialog unmounts, and the key with it
  };

  return (
    <AlertDialog open>
      <AlertDialogContent
        className="sm:max-w-[40rem]"
        aria-describedby="sk-d"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          copyButton.current?.focus();
        }}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <div className="flex flex-col gap-1">
          <AlertDialogTitle className="text-sheet">Copy your new API key</AlertDialogTitle>
          <p className="text-muted-foreground">
            {made.label}. Works until {day(Date.parse(made.validUntil))}.
          </p>
        </div>
        <Alert variant="warning" id="sk-d">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription>
            <p>
              <strong>This is the only time you'll see this key.</strong> Store it now. Don't send it by email or chat.
            </p>
          </AlertDescription>
        </Alert>
        <div className="grid gap-2">
          <label htmlFor="kv" className="font-semibold">
            API key
          </label>
          <div className="flex items-center gap-2 max-sm:flex-col max-sm:items-stretch">
            {/* No form around it, and nothing that would send it to a spell checker or form restore (FE-109). */}
            <textarea
              id="kv"
              ref={keyBox}
              readOnly
              rows={3}
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              value={made.key}
              className={cn(textarea, 'flex-1 resize-none bg-muted font-mono text-sm leading-normal break-all [field-sizing:content]', copy === 'failed' && 'bg-accent outline-2 outline-ring')}
            />
            <Button ref={copyButton} type="button" variant="outline" onClick={() => void copyKey()}>
              {copy === 'copied' ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
              {copy === 'copied' ? 'Copied' : 'Copy key'}
            </Button>
          </div>
          <p role="status" className={cn('text-sm font-semibold', copy === 'failed' ? 'text-warning' : 'text-success')}>
            {copy === 'copied' ? 'Copied to your clipboard.' : copy === 'failed' ? "Couldn't copy. The key is selected: press Ctrl+C (⌘C on a Mac)." : ''}
          </p>
        </div>
        <div className="grid gap-2 rounded-lg border border-border bg-muted p-4">
          {tickError && !ticked && (
            <p id="tick-err" className="flex items-start gap-1.5 text-sm font-semibold text-danger">
              <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Tick the box to show you've saved the key.
            </p>
          )}
          <div className="flex items-center gap-3">
            <input
              ref={tick}
              id="saved"
              type="checkbox"
              className="size-5 accent-primary"
              checked={ticked}
              aria-invalid={(tickError && !ticked) || undefined}
              aria-describedby={tickError && !ticked ? 'tick-err' : undefined}
              onChange={(e) => setTicked(e.target.checked)}
            />
            <label htmlFor="saved" className="font-semibold">
              I've saved this key somewhere safe
            </label>
          </div>
        </div>
        {/* Full width at 320, as every sheet's footer (DESIGN.md, UX-65). */}
        <div className="flex justify-end max-sm:flex-col max-sm:items-stretch">
          <Button type="button" size="lg" unavailable={!ticked} aria-disabled={!ticked || undefined} aria-describedby={ticked ? undefined : 'done-why'} onClick={done}>
            Done
          </Button>
          <span id="done-why" className="sr-only">
            Tick the box to continue.
          </span>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Delete confirm (SA-65's sentence word for word); the safe choice first and focused. */
function DeleteDialog({ apiKey, onCancel, onDeleted }: { apiKey: ApiKey; onCancel: () => void; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  const remove = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await api('DELETE', `/api/api-keys/${apiKey.id}`);
      onDeleted();
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return onDeleted(); // already gone, from another tab
      setFailed(true);
      setBusy(false);
    }
  };
  return (
    <AlertDialog open onOpenChange={(o) => !o && !busy && onCancel()}>
      <AlertDialogContent
        className="sm:max-w-[34rem]"
        onEscapeKeyDown={(e) => busy && e.preventDefault()}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          keep.current?.focus();
        }}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <AlertDialogTitle className="text-sheet break-words">Delete “{apiKey.label}”?</AlertDialogTitle>
        <AlertDialogDescription asChild>
          <p className="text-base text-foreground">
            <strong>{lastUsedSentence(apiKey.lastUsedAt)}</strong>{' '}
            {"A system using this key stops being able to send email as soon as you delete it. You can't undo this."}
          </p>
        </AlertDialogDescription>
        {failed && (
          <Alert variant="danger">
            <CircleAlertIcon aria-hidden="true" />
            <AlertDescription role="alert">We couldn't delete the key. Try again in a few minutes.</AlertDescription>
          </Alert>
        )}
        <div className="flex flex-wrap justify-end gap-3 max-sm:flex-col-reverse max-sm:items-stretch">
          <Button ref={keep} type="button" variant="outline" size="lg" aria-disabled={busy || undefined} onClick={() => !busy && onCancel()}>
            Keep the key
          </Button>
          <Button type="button" variant="destructive" size="lg" aria-disabled={busy || undefined} onClick={() => void remove()}>
            {busy ? <Spinner /> : <Trash2Icon aria-hidden="true" />}
            {busy ? 'Deleting…' : 'Delete key'}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export { ApiKeysPage as Component };
