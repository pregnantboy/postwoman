import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CircleAlertIcon, TriangleAlertIcon } from 'lucide-react';
import type { ListApplyMode, ListDetail, ListDiff, ListImport } from '@postwoman/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import { api, ApiError } from '../api.js';
import { FieldChip } from '../campaigns/Envelope.js';
import { useSiteLinks } from '../contact.js';
import { checkFile, rowError } from '../recipients/upload.js';
import { UploadZone } from '../recipients/UploadZone.js';
import { n } from './common.js';
import { pastedLines, pasteFile, uploadToList, waitForCheck } from './listUpload.js';
import { SAMPLE_PROBLEMS, SAMPLE_SIZES, sampleFile, sampleRecipients, sampleTag, type SampleRecipient, type SampleSize } from './sampleRecipients.js';

// Add, Replace all or Remove recipients (S-042; lists.html #add..#diff-remove, UX-68 copy; SA-59 §6, D-155 (1)).
// The file or paste is checked first, and nothing changes until the officer saves from the counted summary.
// Saving hands over to the list page, which shows the apply until it ends (lists.html #applying).

const TITLE: Record<ListApplyMode, string> = { add: 'Add recipients', replace: 'Replace all recipients', remove: 'Remove recipients' };
type How = 'file' | 'paste' | 'sample';
const HOW: Record<How, string> = { file: 'Upload a CSV file', paste: 'Paste email addresses', sample: 'Use sample recipients' };
type Step =
  | { kind: 'choose'; problem?: { title: string; body: ReactNode } }
  | { kind: 'checking'; filename: string; rows: number }
  | { kind: 'diff'; imp: ListImport & { diff: ListDiff }; pasted: number | null; saving?: boolean; changed?: boolean };

const SAVE_FAILED = 'Nothing was saved. Try again in a few minutes.';

export function ChangeDialog({
  open,
  mode,
  list,
  onClose,
  onApplying,
}: {
  open: boolean;
  mode: ListApplyMode;
  list: ListDetail;
  onClose: () => void;
  /** The apply was accepted: the page shows it until it ends. */
  onApplying: (importId: number, mode: ListApplyMode) => void;
}) {
  const [step, setStep] = useState<Step>({ kind: 'choose' });
  const [how, setHow] = useState<How>(mode === 'remove' ? 'paste' : 'file');
  const [text, setText] = useState('');
  // The demo's made-up recipients, for Add only: Replace and Remove act on people already on the list.
  const ways: How[] = useSiteLinks().demo && mode === 'add' ? ['file', 'paste', 'sample'] : ['file', 'paste'];
  const [size, setSize] = useState<SampleSize>(10);
  const [problems, setProblems] = useState(true);
  const [tag] = useState(sampleTag);
  const sample = how === 'sample' ? sampleRecipients(size, problems, tag) : [];
  const [saveError, setSaveError] = useState('');
  const last = useRef<{ file: File; pasted: number | null } | null>(null);
  const run = useRef({ stopped: false });
  const chooseButton = useRef<HTMLButtonElement>(null);
  const pasteRef = useRef<HTMLTextAreaElement>(null);
  const lines = pastedLines(text);

  useEffect(() => {
    if (!open) return;
    setStep({ kind: 'choose' });
    setHow(mode === 'remove' ? 'paste' : 'file');
    setText('');
    setSaveError('');
    return () => void (run.current.stopped = true);
  }, [open, mode]);

  async function check(file: File, pasted: number | null) {
    const found = pasted === null ? await checkFile(file) : null;
    if (found) {
      const [title, body] =
        found.kind === 'column'
          ? ["We couldn't find a recipient column", <>Your columns are: {found.columns.join(', ')}. Rename the column with email addresses to <strong>recipient</strong>, save the file, and upload it again.</>]
          : found.kind === 'excel'
            ? [`${file.name} is an Excel file`, 'In Excel, choose File > Save As > CSV UTF-8, then upload the new file.']
            : found.kind === 'type'
              ? [`${file.name} isn't a CSV file`, 'Save your spreadsheet as CSV, then upload that file.']
              : found.kind === 'size'
                ? [`${file.name} is ${found.mb} MB. The limit is 200 MB.`, 'Delete unused columns, or split it into 2 files.']
                : [`${file.name} has no recipients`, 'Check that you saved and picked the right file.'];
      return setStep({ kind: 'choose', problem: { title, body } });
    }
    last.current = { file, pasted };
    run.current = { stopped: false };
    const signal = run.current;
    const name = pasted === null ? file.name : `${n(pasted)} pasted ${pasted === 1 ? 'address' : 'addresses'}`;
    setStep({ kind: 'checking', filename: name, rows: 0 });
    try {
      const started = await uploadToList(list.id, file);
      const imp = await waitForCheck(list.id, started.id, (p) => !signal.stopped && setStep({ kind: 'checking', filename: name, rows: p.rowCount }), signal);
      if (!imp || signal.stopped) return;
      if (imp.status !== 'ready' || !imp.diff) {
        const e = rowError(name, imp.error ?? 'internal', imp.columns);
        return setStep({ kind: 'choose', problem: { title: e.text, body: null } });
      }
      setStep({ kind: 'diff', imp: imp as ListImport & { diff: ListDiff }, pasted });
    } catch {
      if (!signal.stopped) setStep({ kind: 'choose', problem: { title: `We couldn't check ${name}.`, body: 'Check your connection, then try again.' } });
    }
  }

  async function save() {
    if (step.kind !== 'diff' || step.saving) return;
    setSaveError('');
    setStep({ ...step, saving: true, changed: false });
    try {
      await api('POST', `/api/lists/${list.id}/imports/${step.imp.id}/apply`, { mode, version: step.imp.version });
      onApplying(step.imp.id, mode);
    } catch (err) {
      const code = err instanceof ApiError ? err.body.code : '';
      if (code === 'list_changed') return setStep({ ...step, saving: false, changed: true });
      setStep({ ...step, saving: false });
      setSaveError(code === 'too_many_members' ? 'A list can have up to 1,000,000 recipients. Remove some first, or use a smaller file.' : SAVE_FAILED);
    }
  }

  const close = () => {
    run.current.stopped = true;
    onClose();
  };
  const busy = step.kind === 'diff' && step.saving;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && close()}>
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[50rem]"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (mode === 'remove' ? pasteRef.current : chooseButton.current)?.focus();
        }}
      >
        <header className="space-y-1 px-6 pt-6 pb-4">
          <DialogTitle>{TITLE[mode]}</DialogTitle>
          <DialogDescription className={cn(step.kind !== 'diff' && 'sr-only')}>
            {mode === 'replace' && 'Your file replaces everyone on the list. '}Nothing changes until you save.
          </DialogDescription>
        </header>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-6">
          {step.kind === 'choose' && (
            <>
              {mode !== 'remove' && (
                <fieldset className="flex flex-wrap gap-2">
                  <legend className="sr-only">How to {mode === 'add' ? 'add' : 'replace'} recipients</legend>
                  {ways.map((h) => (
                    <label
                      key={h}
                      className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-input px-4 font-semibold has-[:checked]:border-primary has-[:checked]:bg-accent has-[:checked]:text-primary"
                    >
                      <input type="radio" name="how" className="accent-primary" checked={how === h} onChange={() => setHow(h)} />
                      {HOW[h]}
                    </label>
                  ))}
                </fieldset>
              )}
              {step.problem && <Problem title={step.problem.title} body={step.problem.body} />}
              {how === 'sample' ? (
                <SampleOptions rows={sample} size={size} setSize={setSize} problems={problems} setProblems={setProblems} />
              ) : how === 'file' ? (
                <>
                  {mode !== 'remove' && (
                    <p>
                      Needs a <FieldChip>recipient</FieldChip> column. Other columns become fields.
                    </p>
                  )}
                  <UploadZone onFile={(f) => void check(f, null)} button={chooseButton} />
                </>
              ) : (
                <div className="grid gap-1">
                  <label htmlFor="paste" className="font-semibold">
                    {mode === 'remove' ? 'Email addresses to remove' : 'Email addresses'}
                  </label>
                  <p id="paste-hint" className="text-sm text-muted-foreground">
                    {mode === 'remove' ? (
                      <>
                        One per line. Or{' '}
                        <Button type="button" variant="link" className="h-auto p-0 align-baseline text-sm" onClick={() => setHow('file')}>
                          upload a CSV file
                        </Button>
                        .
                      </>
                    ) : (
                      'One per line. Pasted recipients have no fields.'
                    )}
                  </p>
                  <textarea
                    id="paste"
                    ref={pasteRef}
                    rows={7}
                    aria-describedby="paste-hint"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    className="min-h-40 w-full resize-y rounded-md border border-input bg-card px-3 py-2 font-mono text-sm focus-visible:outline-2 focus-visible:outline-ring"
                  />
                </div>
              )}
            </>
          )}

          {step.kind === 'checking' && (
            <div className="rounded-lg border border-border bg-muted p-4">
              <p>
                <span className="font-semibold text-primary">Checking…</span> {step.filename}
              </p>
              <p role="status" className="text-sm tabular-nums">
                {step.rows ? `${n(step.rows)} rows checked so far` : ''}
              </p>
            </div>
          )}

          {step.kind === 'diff' && <Summary mode={mode} list={list} step={step} />}
          {step.kind === 'diff' && step.changed && (
            <Problem title="This list changed after your file was checked. Nothing was saved." body="Check your file again." />
          )}
          {saveError && <Problem title={saveError} body={null} />}
        </div>

        <footer className="flex flex-wrap items-center gap-2 border-t border-border px-6 py-4 max-sm:flex-col max-sm:items-stretch">
          <Button type="button" variant="outline" size="lg" aria-disabled={busy || undefined} onClick={() => !busy && close()} className="max-sm:order-last">
            Cancel
          </Button>
          <span className="ml-auto max-sm:hidden" />
          {actions()}
        </footer>
      </DialogContent>
    </Dialog>
  );

  function actions() {
    if (step.kind === 'choose' && how === 'paste') {
      return (
        <Button type="button" size="lg" unavailable={!lines.length} aria-disabled={!lines.length || undefined} onClick={() => lines.length && void check(pasteFile(lines), lines.length)}>
          {lines.length ? `Check ${n(lines.length)} ${lines.length === 1 ? 'address' : 'addresses'}` : 'Check addresses'}
        </Button>
      );
    }
    if (step.kind === 'choose' && how === 'sample') {
      return (
        <Button type="button" size="lg" onClick={() => void check(sampleFile(sample), null)}>
          Check {n(size)} recipients
        </Button>
      );
    }
    if (step.kind !== 'diff') return null;
    if (step.changed) {
      return (
        <Button type="button" size="lg" onClick={() => last.current && void check(last.current.file, last.current.pasted)}>
          Check the file again
        </Button>
      );
    }
    const d = step.imp.diff;
    const onList = d.changed + d.unchanged;
    const label =
      mode === 'add'
        ? d.new
          ? `Add ${n(d.new)} ${d.new === 1 ? 'recipient' : 'recipients'}`
          : 'Update the list'
        : mode === 'remove'
          ? `Remove ${n(onList)} ${onList === 1 ? 'recipient' : 'recipients'}`
          : [d.notInFile && `Remove ${n(d.notInFile)}`, d.new && `add ${n(d.new)}`].filter(Boolean).join(' and ').replace(/^a/, 'A') || 'Replace all recipients';
    const nothing = mode === 'remove' ? !onList : mode === 'add' && !d.new && !d.changed;
    return (
      <>
        {mode === 'replace' && d.notInFile > 0 && (
          <p className="font-semibold max-sm:order-first" id="irrev">
            {n(d.notInFile)} {d.notInFile === 1 ? 'person' : 'people'} will be removed from the list.
          </p>
        )}
        <Button
          type="button"
          size="lg"
          unavailable={nothing}
          aria-disabled={nothing || step.saving || undefined}
          aria-describedby={mode === 'replace' && d.notInFile > 0 ? 'irrev' : undefined}
          onClick={() => !nothing && void save()}
        >
          {step.saving && <Spinner />}
          {step.saving ? (mode === 'remove' ? 'Removing…' : mode === 'add' ? 'Adding…' : 'Replacing…') : label}
        </Button>
      </>
    );
  }
}

/** The demo's third way to add: how many, whether some fail, and the first rows. */
function SampleOptions({
  rows,
  size,
  setSize,
  problems,
  setProblems,
}: {
  rows: SampleRecipient[];
  size: SampleSize;
  setSize: (s: SampleSize) => void;
  problems: boolean;
  setProblems: (p: boolean) => void;
}) {
  const { bounces, complaints } = SAMPLE_PROBLEMS[size];
  const shown = rows.slice(0, 3);
  return (
    <div className="grid gap-4">
      <p>Made-up people for testing. No real email is sent.</p>
      <fieldset>
        <legend className="font-semibold">How many?</legend>
        <div className="flex flex-wrap gap-x-6">
          {SAMPLE_SIZES.map((s) => (
            <label key={s} className="inline-flex min-h-11 cursor-pointer items-center gap-2">
              <input type="radio" name="sample-size" className="size-5 accent-primary" checked={size === s} onChange={() => setSize(s)} />
              {n(s)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        <input
          id="sample-problems"
          type="checkbox"
          className="mt-0.5 size-5 accent-primary"
          aria-describedby="sample-problems-hint"
          checked={problems}
          onChange={(e) => setProblems(e.target.checked)}
        />
        <label htmlFor="sample-problems" className="font-semibold">
          Include some bounces and spam complaints
        </label>
        <p id="sample-problems-hint" className="col-start-2 text-sm text-muted-foreground">
          {problems ? `${n(bounces)} will bounce. ${n(complaints)} will report spam.` : 'Every email will be delivered.'}
        </p>
      </div>
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">The first {shown.length} sample recipients</caption>
          <thead className="border-b border-border bg-muted text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2 font-normal">
                recipient
              </th>
              <th scope="col" className="px-4 py-2 font-normal">
                name
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.recipient} className="border-b border-border align-top">
                <td className="px-4 py-2 [overflow-wrap:anywhere]">{r.recipient}</td>
                <td className="px-4 py-2">{r.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="px-4 py-2 text-sm text-muted-foreground">and {n(rows.length - shown.length)} more</p>
      </div>
    </div>
  );
}

function Problem({ title, body }: { title: string; body: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), [title]);
  return (
    <Alert variant="danger" role="alert" ref={ref} tabIndex={-1}>
      <CircleAlertIcon aria-hidden="true" />
      <AlertDescription>
        <p className="font-semibold">{title}</p>
        {body && <p>{body}</p>}
      </AlertDescription>
    </Alert>
  );
}

/** The counted change (lists.html .counts): label, what happens to them, how many. Only rows with someone in them. */
/** "Removed. 1 of them had unsubscribed and stays unsubscribed." (lists.html #diff-remove, UX-66) */
const removedLine = (unsub: number) =>
  unsub ? `Removed. ${n(unsub)} of them had unsubscribed and ${unsub === 1 ? 'stays' : 'stay'} unsubscribed.` : 'Removed.';

function Summary({ mode, list, step }: { mode: ListApplyMode; list: ListDetail; step: Step & { kind: 'diff' } }) {
  const { imp, pasted } = step;
  const d = imp.diff;
  const onList = d.changed + d.unchanged;
  const invalid = (
    <>
      Left out.{' '}
      <a href={`/api/lists/${list.id}/imports/${imp.id}/invalid`} download>
        Download {n(d.invalid)} invalid {d.invalid === 1 ? 'row' : 'rows'} (CSV)
      </a>
    </>
  );
  const unsub = "Stay unsubscribed. An upload can't subscribe someone again.";
  const rows: CountRow[] =
    mode === 'add'
      ? [
          ['New recipients', 'Added.', d.new],
          ['Already on the list', 'Details updated from your file.', onList],
          ['Unsubscribed from this list', unsub, d.unsubscribed],
          ['Invalid addresses', invalid, d.invalid, true],
          ['Repeated in your file', 'First row used.', d.duplicate],
        ]
      : mode === 'replace'
        ? [
            ['Staying on the list', 'Details updated from your file.', onList],
            ['New recipients', 'Added.', d.new],
            ['Unsubscribed from this list', unsub, d.unsubscribed],
            ['Invalid addresses', invalid, d.invalid, true],
            ['Repeated in your file', 'First row used.', d.duplicate],
          ]
        : [
            // The rows add up to the file (UX-66): the unsubscribed among them are said in the row, not counted again.
            ['On the list', removedLine(Math.min(d.unsubscribed, onList)), onList],
            ['Not on the list', 'Nothing to remove.', d.new],
          ];
  const result = { add: d.resultAdd, replace: d.resultReplace, remove: d.resultRemove }[mode];
  const chips = (cols: string[]) => cols.map((c) => <FieldChip key={c}>{c}</FieldChip>).reduce<ReactNode[]>((a, c, i) => (i ? [...a, ' ', c] : [c]), []);
  return (
    <div className="grid gap-3">
      <p className="text-ink-soft">
        From{' '}
        {pasted !== null ? (
          `${n(pasted)} pasted ${pasted === 1 ? 'address' : 'addresses'}`
        ) : (
          <>
            <strong>{imp.filename}</strong>, {n(imp.rowCount)} {imp.rowCount === 1 ? 'row' : 'rows'}
          </>
        )}
      </p>
      <CountsTable caption={pasted !== null ? `What your ${n(pasted)} pasted ${pasted === 1 ? 'address does' : 'addresses do'}` : `What your file's ${n(imp.rowCount)} rows do`} rows={rows.filter(([, , c], i) => c > 0 || i === 0)} />
      {mode === 'replace' && d.notInFile > 0 && (
        <>
          <p className="text-ink-soft">On the list but not in your file</p>
          <CountsTable caption="People on the list now who aren't in your file" rows={[['Removed from the list', null, d.notInFile, true]]} />
        </>
      )}
      <p>
        After this, the list has <strong>{n(result)} {result === 1 ? 'recipient' : 'recipients'}</strong>.
        {mode !== 'remove' && (
          <>
            {' '}
            {d.newColumns.length > 0 && (
              <>
                New {d.newColumns.length === 1 ? 'column' : 'columns'}: {chips(d.newColumns)}.{' '}
              </>
            )}
            {mode === 'replace' && d.droppedColumns.length > 0 && (
              <>
                No longer on the list: {chips(d.droppedColumns)}. Campaigns to this list that use {chips(d.droppedColumns.map((c) => `{{${c}}}`))} will be flagged.
              </>
            )}
            {!d.newColumns.length && !(mode === 'replace' && d.droppedColumns.length) && list.columns.length > 0 && <>Columns stay the same: {chips(list.columns)}</>}
          </>
        )}
      </p>
    </div>
  );
}

type CountRow = [label: string, means: ReactNode, count: number, warn?: boolean];
/** Label, what happens to them, how many (lists.html .counts). */
function CountsTable({ caption, rows }: { caption: string; rows: CountRow[] }) {
  return (
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <table role="table" className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <tbody role="rowgroup">
            {rows.map(([label, means, count, warn]) => (
                <tr key={label} role="row" className={cn('border-b border-border last:border-0 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-1 max-sm:p-3', warn && 'bg-warning-muted')}>
                  <th scope="row" role="rowheader" className="px-4 py-3 text-left align-top font-semibold max-sm:p-0">
                    {warn && <TriangleAlertIcon className="mr-2 inline size-4 -translate-y-px text-warning" aria-hidden="true" />}
                    {label}
                  </th>
                  <td role="cell" className="px-4 py-3 align-top text-ink-soft max-sm:col-span-2 max-sm:row-start-2 max-sm:p-0">
                    {means}
                  </td>
                  <td role="cell" className="px-4 py-3 text-right align-top text-lg font-semibold tabular-nums max-sm:p-0">
                    {n(count)}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
  );
}
