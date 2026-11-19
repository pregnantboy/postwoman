import { useRef, useState, type FormEvent } from 'react';
import { CircleAlertIcon } from 'lucide-react';
import { LIST_NAME_MAX, type ListUse } from '@postwoman/contracts';
import { Field } from '@/components/field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';

// Shared by the lists pages (S-042; ux/redesign/envelope/lists.html, UX-68 copy).

export const n = (x: number) => x.toLocaleString('en');
const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-SG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Singapore', ...opts });
/** "Fri 30 Oct 2026, 9:40 am SGT" */
export const sgtTime = (iso: string) => fmt({ hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso)).replace(',', '') + ' SGT';
/** "Fri 30 Oct 2026" */
export const sgtDate = (iso: string) => fmt({}).format(new Date(iso)).replace(',', '');

/** The index's Used by cell (lists.html): what blocks delete first, then drafts. */
export function usedByText(uses: ListUse[]): string {
  const live = uses.find((u) => u.status === 'scheduled') ?? uses.find((u) => u.status === 'sending');
  if (live) return `${live.status === 'scheduled' ? 'Scheduled' : 'Sending'}: ${live.name}`;
  const drafts = uses.filter((u) => u.status === 'draft').length;
  return drafts ? `${drafts} ${drafts === 1 ? 'draft' : 'drafts'}` : 'Not in use';
}

/** Create a list, or rename one (lists.html #create): a name, "Only you see this.", then Create list. */
export function NameDialog({
  open,
  title,
  initial = '',
  submitLabel,
  busyLabel,
  onSubmit,
  onClose,
}: {
  open: boolean;
  title: string;
  initial?: string;
  submitLabel: string;
  busyLabel: string;
  onSubmit: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(initial);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const value = name.trim();
    const problem = !value ? 'Enter a list name.' : value.length > LIST_NAME_MAX ? `List names can be up to ${LIST_NAME_MAX} characters.` : '';
    setError(problem);
    setAttempt((a) => a + 1);
    setFailed(false);
    if (problem) return ref.current?.focus();
    setBusy(true);
    try {
      await onSubmit(value);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="sm:max-w-[34rem]"
        aria-describedby={undefined}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          setName(initial);
          setError('');
          setFailed(false);
          ref.current?.focus();
        }}
      >
        <form noValidate onSubmit={submit} className="space-y-6">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <Field id="list-name" label="List name" hint="Only you see this." error={error} errorKey={attempt} alert>
            <Input
              id="list-name"
              ref={ref}
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={`list-name-hint${error ? ' list-name-error' : ''}`}
            />
          </Field>
          {failed && (
            <Alert variant="danger">
              <CircleAlertIcon aria-hidden="true" />
              <AlertDescription role="alert">Nothing was saved. Try again in a few minutes.</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="lg" aria-disabled={busy || undefined}>
              {busy && <Spinner />}
              {busy ? busyLabel : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
