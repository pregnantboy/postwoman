import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { CircleAlertIcon, DownloadIcon, InfoIcon, TriangleAlertIcon, UploadIcon } from 'lucide-react';
import type { ImportSummary, ListSummary } from '@postwoman/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { api } from '../api.js';
import { useContactUrl } from '../contact.js';
import { cancelUpload, checkFile, fileSize, focusIfInTo, rowError, sampleCsv, startUpload, takeImported, useUpload, type FileProblem } from '../recipients/upload.js';
import { UploadZone } from '../recipients/UploadZone.js';
import { useDraft } from './CampaignLayout.js';
import { FieldChip } from './Envelope.js';
import { NEXT } from './sections.js';
import { useTemplateCheck } from './templateCheck.js';

// Recipients on the v4 compose window (D-118 (3), D-120; recipients.html, campaign-v4.html To row; DESIGN.md
// "Upload dialog"). The dialog only picks the file: choosing one closes it and the To row shows the upload,
// the checking and any error found after the choice. The upload itself lives in recipients/upload.ts, so it
// outlives the dialog. CSV only (D-079). Legacy: legacy/frontend/src/components/common/csv-upload/CsvUpload.tsx.

const n = (x: number) => x.toLocaleString('en');
const STILL_CHECKING_EVERY_MS = 30_000; // "still checking" is said at most this often (accessibility.md: not chatty)

/**
 * "Choose recipients" at `#upload` (S-043; recipients.html #choose-list..#err-*, UX-68): one of the officer's
 * mailing lists, or a CSV file for this campaign only. A list is used at once (PUT target); a file is uploaded
 * and checked on the To row, as before. The default is a list when the officer has one (D-155 (1)), unless the
 * campaign already uses its own file.
 */
export function UploadDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { draft, recipients, message, announce } = useDraft();
  const fields = useTemplateCheck(message).fields ?? recipients.state?.fields ?? [];
  const state = recipients.state;
  const ready = state?.ready ?? null;
  const target = state?.target ?? { type: 'import' as const };
  const csvInUse = target.type === 'import' && (!!ready || state?.pending?.status === 'processing');
  const [lists, setLists] = useState<ListSummary[] | 'loading' | 'error'>('loading');
  const [source, setSource] = useState<'list' | 'file'>('list');
  const [picked, setPicked] = useState<number | null>(null);
  const [q, setQ] = useState('');
  const [using, setUsing] = useState(false);
  const [useError, setUseError] = useState(false);
  const [problem, setProblem] = useState<({ name: string } & FileProblem) | null>(null);
  const chosen = useRef(false);
  const chooseButton = useRef<HTMLButtonElement>(null);

  const loadLists = () => {
    setLists('loading');
    api<ListSummary[]>('GET', '/api/lists').then(
      (l) => {
        setLists(l);
        if (!l.length) {
          setSource('file');
          // No lists: the CSV is chosen, and focus follows it if it was on the list option.
          requestAnimationFrame(() => {
            if ((document.activeElement as HTMLInputElement | null)?.name === 'source') document.querySelector<HTMLInputElement>('input[name="source"][value="file"]')?.focus();
          });
        }
        setPicked((p) => p ?? (target.type === 'list' ? target.listId : (l[0]?.id ?? null)));
      },
      () => setLists('error'),
    );
  };
  useEffect(() => {
    if (!open) return;
    setProblem(null);
    setUseError(false);
    setQ('');
    setPicked(target.type === 'list' ? target.listId : null);
    setSource(csvInUse ? 'file' : 'list');
    loadLists();
  }, [open]);

  async function choose(file: File) {
    const found = await checkFile(file);
    if (found) return setProblem({ name: file.name, ...found });
    chosen.current = true;
    onClose();
    // A list campaign going back to its own file: the target first, so the To row follows the upload.
    if (target.type === 'list') await api('PUT', `/api/campaigns/${draft.id}/recipients/target`, { type: 'import' }).catch(() => undefined);
    announce(`Uploading ${file.name}.`);
    // The upload stays on the To row until the recipients reload shows the file checking.
    await startUpload(draft.id, file, undefined, async () => {
      announce('Uploaded. Checking rows.');
      await recipients.refresh();
    });
  }

  const all = Array.isArray(lists) ? lists : [];
  const pick = all.find((l) => l.id === picked) ?? null;
  async function useList() {
    if (!pick || using) return;
    setUsing(true);
    setUseError(false);
    try {
      await api('PUT', `/api/campaigns/${draft.id}/recipients/target`, { type: 'list', listId: pick.id });
      chosen.current = true;
      await recipients.refresh();
      onClose();
      announce(`Using the list ${pick.name}.`);
    } catch {
      setUseError(true);
    } finally {
      setUsing(false);
    }
  }

  const term = q.trim().toLowerCase();
  const shown = all.filter((l) => l.name.toLowerCase().includes(term));
  const needs = fields.filter((f) => f !== 'recipient');
  const missingIn = (cols: string[]) => needs.filter((f) => !cols.includes(f));
  const or = (xs: string[]) => xs.reduce<ReactNode[]>((a, f, i) => [...a, i ? (i === xs.length - 1 ? ' or ' : ', ') : '', <FieldChip key={f}>{f}</FieldChip>], []);
  const option = 'grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-lg border border-border bg-card p-4 has-[:checked]:border-2 has-[:checked]:border-primary has-[:checked]:bg-accent';

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[50rem]"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          chosen.current = false;
          document.querySelector<HTMLInputElement>('input[name="source"]:checked')?.focus();
        }}
        // A choice moves focus to the To row, whose line shows it; otherwise focus goes back to the opener.
        onCloseAutoFocus={(e) => {
          if (!chosen.current) return;
          e.preventDefault();
          document.getElementById('sec-to')?.focus();
        }}
      >
        <DialogHeader className="px-6 pt-6 pb-4">
          <DialogTitle>{csvInUse || target.type === 'list' ? 'Change recipients' : 'Choose recipients'}</DialogTitle>
          <DialogDescription className="sr-only">A mailing list, or a CSV file for this campaign only.</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-6">
          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="sr-only">Where the recipients come from</legend>
            <label className={option}>
              <input type="radio" name="source" value="list" className="mt-1 size-[18px] accent-primary" checked={source === 'list'} onChange={() => setSource('list')} />
              <span>
                <strong>A mailing list</strong>
                {Array.isArray(lists) && !lists.length && (
                  <small className="block text-sm text-muted-foreground">
                    None yet. <Link to="/lists">Create a list</Link>
                  </small>
                )}
              </span>
            </label>
            <label className={option}>
              <input type="radio" name="source" value="file" className="mt-1 size-[18px] accent-primary" checked={source === 'file'} onChange={() => setSource('file')} />
              <strong>A CSV file, for this campaign only</strong>
            </label>
          </fieldset>

          {source === 'list' ? (
            <div className="grid gap-3">
              <div className="grid max-w-[24rem] gap-1">
                <label htmlFor="list-q" className="text-sm text-muted-foreground">
                  Search your lists
                </label>
                <Input id="list-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              {lists === 'loading' && (
                <p className="text-sm text-muted-foreground" role="status">
                  Loading your lists…
                </p>
              )}
              {lists === 'error' && (
                <Alert variant="danger" role="alert">
                  <CircleAlertIcon aria-hidden="true" />
                  <AlertDescription>
                    <p>We couldn't load your lists. Check your connection and try again.</p>
                    <Button type="button" variant="outline" size="sm" className="mt-2" onClick={loadLists}>
                      Try again
                    </Button>
                  </AlertDescription>
                </Alert>
              )}
              {Array.isArray(lists) && lists.length > 0 && (
                <div className="overflow-hidden rounded-lg border border-border bg-card">
                  <table role="table" className="w-full text-sm">
                    <caption className="sr-only">Your mailing lists{needs.length ? `. Your message uses ${needs.join(', ')}.` : ''}</caption>
                    <thead role="rowgroup" className="max-sm:hidden">
                      <tr role="row" className="border-b border-border bg-muted text-muted-foreground">
                        <th role="columnheader" scope="col" className="w-10 px-4 py-2">
                          <span className="sr-only">Choose</span>
                        </th>
                        <th role="columnheader" scope="col" className="px-4 py-2 text-left font-normal">
                          List
                        </th>
                        <th role="columnheader" scope="col" className="px-4 py-2 text-right font-normal">
                          Recipients
                        </th>
                        <th role="columnheader" scope="col" className="px-4 py-2 text-left font-normal">
                          Columns
                        </th>
                      </tr>
                    </thead>
                    <tbody role="rowgroup">
                      {shown.map((l) => {
                        const miss = missingIn(l.columns);
                        return (
                          <tr role="row" key={l.id} className="border-b border-border last:border-0 max-sm:grid max-sm:grid-cols-[auto_minmax(0,1fr)] max-sm:gap-x-2 max-sm:p-3">
                            <td role="cell" className="px-4 py-3 align-top max-sm:row-span-3 max-sm:p-0">
                              <input
                                type="radio"
                                name="list"
                                id={`pick-${l.id}`}
                                aria-describedby={`pick-cols-${l.id}`}
                                className="mt-0.5 size-[18px] accent-primary"
                                checked={picked === l.id}
                                onChange={() => setPicked(l.id)}
                              />
                            </td>
                            <th role="rowheader" scope="row" className="px-4 py-3 text-left align-top font-semibold [overflow-wrap:anywhere] max-sm:col-start-2 max-sm:p-0">
                              <label htmlFor={`pick-${l.id}`} className="cursor-pointer">
                                {l.name}
                              </label>
                            </th>
                            <td role="cell" className="px-4 py-3 text-right align-top tabular-nums max-sm:col-start-2 max-sm:p-0 max-sm:text-left">
                              <span className="text-muted-foreground sm:hidden">Recipients </span>
                              {n(l.memberCount)}
                            </td>
                            <td role="cell" id={`pick-cols-${l.id}`} className="px-4 py-3 align-top max-sm:col-start-2 max-sm:p-0">
                              <span className="text-muted-foreground">{l.columns.join(', ') || 'No columns yet'}</span>
                              {miss.length > 0 && (
                                <span className="mt-1 flex gap-1 font-semibold text-warning">
                                  <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                                  <span>No {or(miss)} column</span>
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {useError && (
                <p role="alert" className="font-semibold text-danger">
                  Not saved. Check your connection and try again.
                </p>
              )}
            </div>
          ) : (
            <div className="grid gap-3">
              {problem && <BrowserProblem problem={problem} keeping={ready} />}
              {ready && target.type === 'import' && (
                <Alert>
                  <InfoIcon aria-hidden="true" />
                  <AlertDescription>
                    <strong>{ready.filename}</strong> stays in use until the new file is checked.
                  </AlertDescription>
                </Alert>
              )}
              <ColumnsNeeded fields={needs} />
              <UploadZone onFile={(f) => void choose(f)} button={chooseButton} />
              <SampleLink fields={needs} email={draft.officerEmail} />
            </div>
          )}
        </div>
        <DialogFooter className="border-t border-border px-6 py-4">
          <Button type="button" variant="outline" size="lg" onClick={onClose}>
            Cancel
          </Button>
          {source === 'list' && (Array.isArray(lists) ? lists.length > 0 : true) && (
            <Button type="button" size="lg" unavailable={!pick} aria-disabled={!pick || using || undefined} onClick={() => void useList()}>
              {using && <Spinner />}
              {pick ? `Use ${pick.name}` : 'Use this list'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The To row's value: nobody yet, the upload, checking, an error found after the choice, or the count. */
export function RecipientsLine() {
  const { draft, recipients, announce } = useDraft();
  const { state, review } = recipients;
  const upload = useUpload(draft.id);
  const contact = useContactUrl();
  const error = useRef<HTMLSpanElement>(null);
  const checking = state?.pending?.status === 'processing' ? state.pending : null;
  const failed = state?.pending?.status === 'failed' ? state.pending : null;
  const ready = state?.ready ?? null;

  // Announcements through the page's one status region: "still checking" at most every 30 s, then the
  // result once the review has the new file's count.
  const lastStill = useRef(0);
  const watching = useRef<number | null>(null);
  useEffect(() => {
    if (!checking) return;
    if (watching.current !== checking.id) lastStill.current = Date.now(); // "Uploaded. Checking rows." was just said
    watching.current = checking.id;
    if (checking.rowCount && Date.now() - lastStill.current >= STILL_CHECKING_EVERY_MS) {
      lastStill.current = Date.now();
      announce(`Still checking. ${n(checking.rowCount)} rows checked so far.`);
    }
  }, [checking?.id, checking?.rowCount]);
  useEffect(() => {
    // The import this browser just registered, even if it was ready before the row ever saw it checking.
    if (!review || (review.importId !== watching.current && !takeImported(draft.id, review.importId))) return;
    watching.current = null;
    announce(`Recipients checked. ${n(review.counts.willReceive)} will receive this email.`);
  }, [review?.importId]);

  // An error that arrives after the choice is an alert; it takes focus only if focus is still in the To row.
  const errorKey = upload?.kind === 'stopped' ? `upload-${upload.why}` : failed ? `import-${failed.id}` : null;
  useEffect(() => {
    if (errorKey) focusIfInTo(error.current);
  }, [errorKey]);

  if (recipients.failed && !state) return <span>We couldn't load your recipients. Check your connection, then reload the page.</span>;
  if (!state) return null;
  // A mailing list (campaign-v4.html #list-ready); a deleted one is flagged under the row, so the value says nobody.
  if (state.target.type === 'list' && !upload) {
    const t = state.target;
    if (t.deleted) return <span>Nobody yet.</span>;
    return (
      <span className="inline-block max-w-full rounded-2xl bg-(--stock-leaf) px-3 py-0.5 break-words">
        {review && (
          <>
            <strong className="tabular-nums">
              {n(review.counts.willReceive)} {review.counts.willReceive === 1 ? 'recipient' : 'recipients'}
            </strong>{' '}
          </>
        )}
        from the list {t.name}
      </span>
    );
  }
  const inUse = ready && <Count ready={ready} />;
  const keeps = ready && ` This campaign still uses ${ready.filename}.`;
  const errorLine = (text: string, withContact?: boolean, after?: ReactNode) => (
    <span ref={error} role="alert" tabIndex={-1} id="to-flag-upload" className="flex items-start gap-1.5 font-semibold text-danger">
      <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>
        {text}
        {withContact && (
          <>
            {' '}
            {contact ? <a href={contact}>contact us</a> : 'contact us'}.
          </>
        )}
        {after}
      </span>
    </span>
  );

  if (upload?.kind === 'uploading') {
    return (
      <span className="grid gap-1">
        <span>
          <strong className="text-primary">Uploading…</strong> {upload.file.name}, {fileSize(upload.file.size)}. <span className="tabular-nums">{upload.pct}% uploaded.</span>
        </span>
        {/* DESIGN.md Progress: 8 px, rule track, navy value, rounded. */}
        <progress value={upload.pct} max={100} aria-label="Upload progress" className="h-2 w-full appearance-none overflow-hidden rounded-full bg-border [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary">
          {upload.pct}%
        </progress>
        <span className="text-sm text-muted-foreground">Keep this page open until the upload finishes.</span>
      </span>
    );
  }
  if (upload?.kind === 'registering') {
    // Uploaded and being registered: already checking as far as the officer is concerned (D-128 (5)).
    return (
      <span>
        <strong className="text-primary">Checking…</strong> {upload.file.name}, uploaded.
      </span>
    );
  }
  if (upload?.kind === 'stopped') {
    const e = rowError(upload.file.name, upload.why);
    return (
      <span className="grid gap-1">
        {inUse}
        {errorLine(e.text, e.contact, keeps)}
      </span>
    );
  }
  if (checking && draft.kind === 'singpass') {
    // UX-73 `b-checking`: the server checks each row again and encrypts each message.
    return (
      <span>
        <strong className="text-primary">Checking and encrypting…</strong> You can keep working.
      </span>
    );
  }
  if (checking) {
    return ready ? (
      <span className="grid gap-1">
        {inUse}
        <span className="tabular-nums">
          Checking {checking.filename}… Until it's checked, this campaign uses {ready.filename}.
        </span>
      </span>
    ) : (
      <span className="grid gap-1">
        <span>
          <strong className="text-primary">Checking…</strong> {checking.filename}, uploaded.
        </span>
        <span className="tabular-nums">Checking rows… {n(checking.rowCount)} checked so far.</span>
      </span>
    );
  }
  if (failed) {
    const e = rowError(failed.filename, failed.error ?? 'internal', failed.columns);
    return (
      <span className="grid gap-1">
        {inUse}
        {errorLine(e.text, e.contact, keeps)}
      </span>
    );
  }
  if (draft.kind === 'singpass') {
    // UX-73 `draft` and `done`: nobody until the private message and its file are uploaded; then stored encrypted.
    return ready ? (
      <span className="grid gap-1">
        {inUse}
        <span className="text-sm text-muted-foreground">Stored encrypted. Each person can open only their own message, after logging in with Singpass. To change the message, upload again.</span>
      </span>
    ) : (
      <span>Nobody yet. Write the private message, then upload recipients with their NRIC or FIN.</span>
    );
  }
  return inUse || <span>Nobody yet.</span>;
}

function Count({ ready }: { ready: ImportSummary }) {
  const { review } = useDraft().recipients;
  if (!review) return <span>{ready.filename}</span>;
  const c = review.counts;
  // Left out is in the review, once per screen (UX-68).
  return (
    <span className="inline-block max-w-full rounded-2xl bg-(--stock-leaf) px-3 py-0.5 break-words">
      <strong className="tabular-nums">
        {n(c.willReceive)} {c.willReceive === 1 ? 'recipient' : 'recipients'}
      </strong>{' '}
      from {review.filename}
    </span>
  );
}

/** The To row's buttons, in the same place in every state (D-118 (1)). The page opens `#upload` and `#review`. */
/** `next`: To is the part to do next, so its upload button carries the Next outline (D-118 (1)). */
export function RecipientsActions({ next = false }: { next?: boolean } = {}) {
  const { draft, recipients } = useDraft();
  const upload = useUpload(draft.id);
  const state = recipients.state;
  if (!state) return null;
  const list = state.target.type === 'list' ? state.target : null;
  const ready = list ? null : state.ready;
  const checking = state.pending?.status === 'processing';
  const failed = state.pending?.status === 'failed' ? state.pending : null;
  if (upload?.kind === 'uploading') {
    return (
      <Button type="button" variant="outline" size="sm" onClick={() => cancelUpload(draft.id)}>
        Cancel upload
      </Button>
    );
  }
  const review = (ready || (list && !list.deleted)) && (
    <Button asChild variant="outline" size="sm">
      <Link to={{ hash: 'review' }}>Review</Link>
    </Button>
  );
  // A Singpass-verified campaign's file comes from the private message sheet (UX-73 `b-write`), never a list.
  const singpass = draft.kind === 'singpass';
  const uploadButton = (label: string) => (
    <Button asChild variant="outline" size="sm" className={next ? NEXT : undefined}>
      <Link to={{ hash: singpass ? 'private' : 'upload' }}>
        {label === 'Upload a different file' && <UploadIcon aria-hidden="true" />}
        {label}
      </Link>
    </Button>
  );
  if (list && !upload) return (
    <>
      {review}
      {uploadButton('Change recipients')}
    </>
  );
  if (ready && checking && !upload) return review; // the new file is being checked: Review the one in use
  // A failed replacement: Keep the file in use, or choose another (campaign-v4.html newer-failed).
  return (
    <>
      {ready && failed && !upload ? <KeepButton ready={ready} failed={failed} /> : review}
      {/* The file-error fixes keep "Upload a different file" (UX-62 copy 6); a file in use is "Change recipients". */}
      {uploadButton(
        singpass
          ? !ready && !checking && !failed && !upload ? 'Write private message' : 'Upload again'
          : !ready && !checking && !failed && !upload ? 'Choose recipients' : ready && !failed && !upload && recipients.review?.counts.willReceive !== 0 ? 'Change recipients' : 'Upload a different file',
      )}
    </>
  );
}

/** "Keep <file>": set the failed replacement aside on the server, so its error stays gone (D-087). */
function KeepButton({ ready, failed }: { ready: ImportSummary; failed: ImportSummary }) {
  const { draft, recipients } = useDraft();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={async () => {
        await api('POST', `/api/campaigns/${draft.id}/imports/${failed.id}/dismiss`).catch(() => undefined);
        await recipients.refresh();
      }}
    >
      Keep {ready.filename}
    </Button>
  );
}

/** "Columns needed: recipient name clinic date" (recipients.html, UX-68). */
function ColumnsNeeded({ fields }: { fields: string[] }) {
  return (
    <p>
      Columns needed:{' '}
      {['recipient', ...fields].map((f) => (
        <span key={f}>
          <FieldChip>{f}</FieldChip>{' '}
        </span>
      ))}
    </p>
  );
}

function SampleLink({ fields, email }: { fields: string[]; email: string }) {
  return (
    <p className="text-sm">
      <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(sampleCsv(fields, email))}`} download="postman_sample.csv">
        <DownloadIcon className="mr-1 inline size-4 -translate-y-px" aria-hidden="true" />
        Download a sample file
      </a>
    </p>
  );
}

/** What the browser found before uploading: a danger note at the top of the body that takes focus. */
function BrowserProblem({ problem, keeping }: { problem: { name: string } & FileProblem; keeping: ImportSummary | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), [problem]);
  const { name } = problem;
  const [title, body]: [string, ReactNode] =
    problem.kind === 'excel'
      ? [`${name} is an Excel file`, 'In Excel, choose File > Save As > CSV UTF-8, then upload the new file.']
      : problem.kind === 'type'
        ? [`${name} isn't a CSV file`, 'Save your spreadsheet as CSV, then upload that file.']
        : problem.kind === 'size'
          ? [`${name} is ${problem.mb} MB. The limit is 200 MB.`, 'Delete unused columns, or split it into 2 files.']
          : problem.kind === 'empty'
            ? [`${name} has no recipients`, 'Check that you saved and picked the right file.']
            : [
                'No recipient column',
                <EmailColumnFix columns={'columns' in problem ? problem.columns : []} />,
              ];
  return (
    <Alert variant="danger" ref={ref} tabIndex={-1}>
      <CircleAlertIcon aria-hidden="true" />
      <AlertDescription className="space-y-2">
        <p className="font-semibold">{title}</p>
        <p>{body}</p>
        {keeping && <p>The campaign still uses {keeping.filename}.</p>}
      </AlertDescription>
    </Alert>
  );
}

/** "Rename the email column (now “Email”) to recipient" when one looks like it; else the columns found. */
function EmailColumnFix({ columns }: { columns: string[] }) {
  const guess = columns.find((c) => /e-?mail/i.test(c));
  return guess ? (
    <>
      Rename the email column (now “{guess}”) to <strong>recipient</strong>, then upload again.
    </>
  ) : (
    <>
      Your columns are: {columns.join(', ')}. Rename the column with email addresses to <strong>recipient</strong>, then upload again.
    </>
  );
}
