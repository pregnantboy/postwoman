import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { CircleAlertIcon, DownloadIcon, FileIcon, InfoIcon, LoaderCircleIcon, RotateCwIcon, UploadIcon } from 'lucide-react';
import { IMPORT_MAX_ROWS, type ImportSummary, type StartedImport, type UploadUrl } from '@postwoman/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { api, ApiError } from '../api.js';
import { useDraft } from '../campaigns/CampaignLayout.js';
import { useTemplateCheck } from '../campaigns/templateCheck.js';
import { useContactUrl } from '../contact.js';
import { Review } from './Review.js';
import { checkFile, megabytes, putFile, sampleCsv, type FileProblem } from './upload.js';

// The To view's body: upload states and the review (S-040, S-041, J3; mockups/recipients-step.html and
// campaign-page.html #to-*; a11y in accessibility.md "Upload, checking and test send"). CSV upload only
// (D-079). Recipients state is the page's one copy from useRecipients (SA-29 S1); this view only adds
// what lives in the browser: the upload in progress and file problems found before upload. Legacy:
// legacy/frontend/src/components/common/csv-upload/CsvUpload.tsx.

/** The server's field list (from the saved message), until the browser has parsed the message as it is now. */
const savedFields = (s: { fields: string[] } | null) => s?.fields ?? [];
const STILL_CHECKING_EVERY_MS = 30_000; // the region says "still checking" at most this often
const n = (x: number) => x.toLocaleString('en');

type Problem = { file: File } & (FileProblem | { kind: 'network' | 'server' });
interface Uploading {
  file: File;
  pct: number;
  cancel: () => void;
}

/** `onUploadingChange` tells the view a browser upload is running, so leaving can ask first. */
export function RecipientsPanel({ onUploadingChange }: { onUploadingChange?: (uploading: boolean) => void }) {
  const { draft, recipients, message } = useDraft();
  const fieldsNow = useTemplateCheck(message).fields ?? savedFields(recipients.state);
  const { state, review } = recipients;
  const [uploading, setUploadingRaw] = useState<Uploading | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [status, setStatus] = useState('');
  const lastStill = useRef(0);
  const watching = useRef<number | null>(null); // the import being checked while this view is open
  const setUploading = (u: Uploading | null | ((u: Uploading | null) => Uploading | null)) => setUploadingRaw(u);
  useEffect(() => onUploadingChange?.(!!uploading), [!!uploading]);
  // Leaving the view stops an upload in progress (the view asked first).
  const cancelUpload = useRef<(() => void) | null>(null);
  useEffect(() => () => cancelUpload.current?.(), []);

  // Announcements while this view is open (not chatty): "still checking" at most every 30 s, then the
  // result once the review has its count. Checking that ends elsewhere isn't announced.
  useEffect(() => {
    const pending = state?.pending;
    if (pending?.status === 'processing') {
      watching.current = pending.id;
      if (Date.now() - lastStill.current >= STILL_CHECKING_EVERY_MS) {
        lastStill.current = Date.now();
        if (pending.rowCount) setStatus(`Still checking. ${n(pending.rowCount)} rows checked so far.`);
      }
    } else if (watching.current !== null && state?.pending?.id === watching.current) watching.current = null; // it failed: the alert speaks
  }, [state]);
  useEffect(() => {
    if (watching.current === null || review?.importId !== watching.current) return;
    watching.current = null;
    setStatus(`Recipients checked. ${n(review.counts.willReceive)} will receive this email.`);
  }, [review]);

  async function start(file: File) {
    setProblem(null);
    const found = await checkFile(file);
    if (found) return setProblem({ file, ...found });
    lastStill.current = Date.now();
    setStatus(`Uploading ${file.name}.`);
    let put: ReturnType<typeof putFile> | undefined;
    let cancelled = false;
    const cancel = () => {
      cancelled = true;
      put?.cancel();
    };
    cancelUpload.current = cancel;
    setUploading({ file, pct: 0, cancel });
    try {
      const { url, key } = await api<UploadUrl>('POST', `/api/campaigns/${draft.id}/upload`, { filename: file.name, size: file.size });
      if (cancelled) throw new DOMException('cancelled', 'AbortError'); // cancelled while the URL was being signed
      put = putFile(url, file, (pct) => setUploading((u) => u && { ...u, pct }));
      await put.done;
      await api<StartedImport>('POST', `/api/campaigns/${draft.id}/imports`, { key, filename: file.name });
      setStatus('Uploaded. Checking rows.');
      setReplacing(false);
      await recipients.refresh();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return setStatus('');
      if (err instanceof ApiError && err.body.code === 'empty_file') return setProblem({ file, kind: 'empty' });
      setProblem({ file, kind: err instanceof ApiError ? 'server' : 'network' });
    } finally {
      cancelUpload.current = null;
      setUploading(null);
    }
  }

  // "Keep <old file>": set the failed replacement aside on the server, so its error stays gone (D-087).
  async function keepOld(importId: number) {
    await api('POST', `/api/campaigns/${draft.id}/imports/${importId}/dismiss`).catch(() => undefined);
    await recipients.refresh();
  }
  // "Keep <old file>" after a file the browser refused (UX-27 M1): nothing reached the server.
  const keepReady = () => {
    setProblem(null);
    setReplacing(false);
  };

  const checking = state?.pending?.status === 'processing' ? state.pending : null;
  const failed = state?.pending?.status === 'failed' ? state.pending : null;
  const ready = state?.ready ?? null;
  let view: ReactNode;
  let viewKey: string;
  const heading = useRef<HTMLHeadingElement>(null);
  const choose = <UploadZone onFile={start} />;
  const columnsLine = <ColumnsNeeded fields={fieldsNow} />;
  const sample = <SampleLink fields={fieldsNow} email={draft.officerEmail} />;
  const keepButton = (onClick: () => void) =>
    ready && (
      <Button variant="outline" className="ml-auto" onClick={onClick}>
        Keep {ready.filename}
      </Button>
    );

  if (recipients.failed && !state) {
    viewKey = 'load-failed';
    view = (
      <Alert variant="danger" role="alert">
        <CircleAlertIcon aria-hidden="true" />
        <AlertDescription>
          <p>We couldn't load your recipients. Check your connection and try again.</p>
          <Button variant="outline" className="mt-3" onClick={() => void recipients.refresh()}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    );
  } else if (!state) {
    viewKey = 'loading';
    view = null;
  } else if (uploading) {
    viewKey = 'uploading';
    view = (
      <UploadCard title="Uploading your file" heading={heading}>
        <FileLine file={uploading.file.name} detail={megabytes(uploading.file.size)} />
        <div
          className="h-2 overflow-hidden rounded-full bg-muted shadow-[inset_0_0_0_1px_var(--input)]"
          role="progressbar"
          aria-label={`Uploading ${uploading.file.name}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={uploading.pct}
        >
          <span className="block h-full bg-primary" style={{ width: `${uploading.pct}%` }} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <p className="tabular-nums">{uploading.pct}% uploaded</p>
          <Button variant="outline" size="sm" className="ml-auto" onClick={uploading.cancel}>
            Cancel upload
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">Keep this page open until the upload finishes. After that you can leave while we check the rows.</p>
      </UploadCard>
    );
  } else if (problem) {
    viewKey = `problem-${problem.kind}`;
    view = (
      <UploadCard title={ready ? 'Upload a different file' : 'Upload a file'} heading={heading}>
        <ProblemAlert problem={problem} keeping={ready} onRetry={() => void start(problem.file)} />
        {choose}
        <div className="flex flex-wrap items-center gap-4">
          {sample}
          {keepButton(keepReady)}
        </div>
      </UploadCard>
    );
  } else if (checking) {
    viewKey = 'checking';
    view = (
      <UploadCard title="Checking your file" heading={heading}>
        <FileLine file={checking.filename} detail="uploaded" />
        <p className="flex items-center gap-2 text-lg">
          <LoaderCircleIcon className="size-5 text-primary motion-safe:animate-spin" aria-hidden="true" />
          <span className="tabular-nums">Checking rows… {n(checking.rowCount)} checked so far</span>
        </p>
        {ready && (
          <Alert>
            <InfoIcon aria-hidden="true" />
            <AlertDescription>
              You can't send until checking finishes. If {checking.filename} has a problem, the campaign goes back to {ready.filename} ({n(ready.rowCount)} recipients).
            </AlertDescription>
          </Alert>
        )}
        <p className="text-sm text-muted-foreground">
          You can go back to the campaign or work on the message. We'll keep checking; the To section shows "Checking…" until it's done.
        </p>
      </UploadCard>
    );
  } else if (failed) {
    viewKey = 'failed';
    view = (
      <UploadCard title={ready ? 'Upload a different file' : 'Upload a file'} heading={heading}>
        <ServerFailure imp={failed} keeping={ready} />
        {choose}
        <div className="flex flex-wrap items-center gap-4">
          {sample}
          {keepButton(() => void keepOld(failed.id))}
        </div>
      </UploadCard>
    );
  } else if (ready && replacing) {
    viewKey = 'replace';
    view = (
      <UploadCard title="Upload a different file" heading={heading}>
        <Alert>
          <InfoIcon aria-hidden="true" />
          <AlertDescription>
            This campaign keeps using <strong>{ready.filename}</strong> ({n(ready.rowCount)} recipients) until your new file is checked. If the new file has a problem,{' '}
            {ready.filename} stays.
          </AlertDescription>
        </Alert>
        {columnsLine}
        {choose}
        <div className="flex flex-wrap items-center gap-4">
          {sample}
          {keepButton(() => setReplacing(false))}
        </div>
      </UploadCard>
    );
  } else if (ready) {
    viewKey = 'ready';
    view = (
      <>
        <Card className="flex flex-wrap items-center gap-3 p-4">
          <FileIcon className="size-6 text-muted-foreground" aria-hidden="true" />
          <div>
            <h2 ref={heading} tabIndex={-1} className="font-sans text-base font-semibold">
              {ready.filename}
            </h2>
            <p className="text-sm tabular-nums text-muted-foreground">{n(ready.rowCount)} rows</p>
          </div>
          <Button variant="outline" className="ml-auto" onClick={() => setReplacing(true)}>
            <UploadIcon aria-hidden="true" />
            Upload a different file
          </Button>
        </Card>
        <Review campaignId={draft.id} announce={setStatus} />
      </>
    );
  } else {
    viewKey = 'idle';
    view = (
      <UploadCard title="Upload a file" heading={heading}>
        {columnsLine}
        {choose}
        {sample}
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold text-primary">How to save a spreadsheet as a CSV file</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Excel: File &gt; Save As, then pick "CSV UTF-8 (Comma delimited) (.csv)".</li>
            <li>Google Sheets: File &gt; Download &gt; Comma Separated Values (.csv).</li>
            <li>Numbers: File &gt; Export To &gt; CSV.</li>
          </ul>
        </details>
      </UploadCard>
    );
  }

  useKeepFocus(viewKey, heading);
  return (
    <div className="space-y-7">
      {/* The step's one status region, always mounted (accessibility.md: not chatty). */}
      <p className="sr-only" role="status">
        {status}
      </p>
      {state && !ready && <p>Upload a CSV file with the people who should get this email.</p>}
      {view}
    </div>
  );
}

/** Focus never drops to body: when the focused control went away with the old state, go to the new heading. */
function useKeepFocus(viewKey: string, heading: RefObject<HTMLHeadingElement | null>) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) return void (first.current = false);
    const active = document.activeElement;
    if (!active || active === document.body || !active.isConnected) heading.current?.focus();
  }, [viewKey]);
}

function UploadCard({ title, heading, children }: { title: string; heading: RefObject<HTMLHeadingElement | null>; children: ReactNode }) {
  return (
    <Card className="space-y-4 p-6">
      <h2 ref={heading} tabIndex={-1} className="font-sans text-xl font-semibold">
        {title}
      </h2>
      {children}
    </Card>
  );
}

function FileLine({ file, detail }: { file: string; detail: string }) {
  return (
    <p className="flex items-center gap-2">
      <FileIcon className="size-5 text-muted-foreground" aria-hidden="true" />
      <strong>{file}</strong>
      <span className="text-muted-foreground">· {detail}</span>
    </p>
  );
}

function ColumnsNeeded({ fields }: { fields: string[] }) {
  if (!fields.length) {
    return (
      <p>
        Your file needs a column named <code>recipient</code> with email addresses. Add more columns if you want to personalise the message.
      </p>
    );
  }
  return (
    <p>
      Your file needs a column named <code>recipient</code> with email addresses, and a column for each field in your message:{' '}
      {fields.map((f, i) => (
        <span key={f}>
          {i > 0 && ', '}
          <code>{f}</code>
        </span>
      ))}
      .
    </p>
  );
}

function SampleLink({ fields, email }: { fields: string[]; email: string }) {
  return (
    <p className="text-sm">
      <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(sampleCsv(fields, email))}`} download="postman_sample.csv">
        <DownloadIcon className="mr-1 inline size-4 -translate-y-px" aria-hidden="true" />
        Download a sample file with your columns (CSV)
      </a>
    </p>
  );
}

/**
 * Drop zone with the one tab stop, "Choose file" (2.5.7: dragging is optional). The zone itself has
 * no role and isn't focusable; the file input is hidden and out of the tab order.
 */
function UploadZone({ onFile }: { onFile: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      className={`rounded-[calc(var(--radius)*1.4)] border-2 border-dashed px-6 py-8 text-center ${over ? 'border-primary bg-accent' : 'border-input bg-background'}`}
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const file = e.dataTransfer.files[0];
        if (file) onFile(file);
      }}
    >
      <UploadIcon className="mx-auto mb-2 size-8 text-muted-foreground" aria-hidden="true" />
      <p className="mb-3">Drag a CSV file here, or</p>
      <Button type="button" onClick={() => input.current?.click()}>
        Choose file
      </Button>
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ''; // picking the same file again still fires change
          if (file) onFile(file);
        }}
      />
      <p className="mt-3 mb-0 text-sm text-muted-foreground">CSV files only (.csv). Up to {n(IMPORT_MAX_ROWS)} rows and 200 MB.</p>
    </div>
  );
}

/** Errors the browser found when the officer picked the file take focus; the rest are alerts (accessibility.md). */
function ProblemAlert({ problem, keeping, onRetry }: { problem: Problem; keeping: ImportSummary | null; onRetry: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const byBrowser = problem.kind !== 'network' && problem.kind !== 'server';
  useEffect(() => {
    if (byBrowser) ref.current?.focus();
  }, [problem]);
  const name = problem.file.name;
  const contact = useContactUrl();
  const [title, body]: [string, ReactNode] =
    problem.kind === 'excel'
      ? [`${name} is an Excel file`, 'Postman needs a CSV file. In Excel, choose File > Save As, pick "CSV UTF-8 (Comma delimited) (.csv)", then upload the new file.']
      : problem.kind === 'type'
        ? [`${name} isn't a CSV file`, 'Upload a file that ends in .csv. To make one from a spreadsheet, choose File > Save As (or Download) and pick CSV.']
        : problem.kind === 'size'
          ? [`${name} is ${problem.mb} MB. The limit is 200 MB.`, "Delete columns your message doesn't use, or split the rows into 2 files and create a campaign for each."]
          : problem.kind === 'empty'
            ? [`${name} has no recipients`, 'We found the column names but no rows under them. Check that you saved and picked the right file.']
            : problem.kind === 'column'
              ? ["We couldn't find a recipient column", <ColumnsFound columns={problem.columns} />]
              : problem.kind === 'network'
                ? ['The upload stopped', `Check your connection, then try again. ${name} is still selected.`]
                : [
                    `We couldn't check ${name}`,
                    <>
                      Something went wrong on our side, not in your file. Upload it again. If it keeps happening, <a href={contact}>contact us</a>.
                    </>,
                  ];
  return (
    <Alert variant="danger" ref={ref} {...(byBrowser ? { tabIndex: -1 } : { role: 'alert' })}>
      <CircleAlertIcon aria-hidden="true" />
      <AlertDescription className="space-y-2">
        <p className="font-semibold">{title}</p>
        <p>{body}</p>
        {keeping && <p>The campaign still uses {keeping.filename}.</p>}
        {problem.kind === 'network' && (
          <p>
            <Button size="lg" onClick={onRetry}>
              <RotateCwIcon aria-hidden="true" />
              Try again
            </Button>
          </p>
        )}
      </AlertDescription>
    </Alert>
  );
}

function ColumnsFound({ columns }: { columns: string[] }) {
  return (
    <>
      Your columns are: {columns.join(', ')}. Rename the column with email addresses to <code>recipient</code>, save the file, and upload it again.
    </>
  );
}

/** Errors jobs:import found (imports.error), as alerts without a focus move: they arrive while the officer reads. */
function ServerFailure({ imp, keeping }: { imp: ImportSummary; keeping: ImportSummary | null }) {
  const contact = useContactUrl();
  const name = imp.filename;
  const [title, body]: [string, ReactNode] =
    imp.error === 'no_recipient_column'
      ? ["We couldn't find a recipient column", <ColumnsFound columns={imp.columns} />]
      : imp.error === 'too_many_rows'
        ? [`${name} has more than ${n(IMPORT_MAX_ROWS)} rows`, `That's the limit for one file. Split it into files of up to ${n(IMPORT_MAX_ROWS)} rows each, and create a campaign for each file.`]
        : imp.error === 'no_rows'
          ? [`${name} has no recipients`, 'We found the column names but no rows under them. Check that you saved and picked the right file.']
          : imp.error === 'file_too_large'
            ? [`${name} is over 200 MB`, "Delete columns your message doesn't use, or split the rows into 2 files and create a campaign for each."]
            : imp.error === 'not_utf8'
              ? [`${name} isn't saved as CSV UTF-8`, 'In Excel, choose File > Save As, pick "CSV UTF-8 (Comma delimited) (.csv)", then upload the new file.']
              : imp.error === 'malformed_csv'
                ? [`We couldn't read ${name}. It may have a missing closing quote mark or a very long row.`, 'Open it in Excel, choose File > Save As > CSV UTF-8, then upload the new file.']
                : [
                  `We couldn't check ${name}`,
                  <>
                    Something went wrong on our side, not in your file. Upload it again. If it keeps happening, <a href={contact}>contact us</a>.
                  </>,
                ];
  return (
    <Alert variant="danger" role="alert">
      <CircleAlertIcon aria-hidden="true" />
      <AlertDescription className="space-y-2">
        <p className="font-semibold">{title}</p>
        <p>{body}</p>
        {keeping && <p>The campaign still uses {keeping.filename}.</p>}
      </AlertDescription>
    </Alert>
  );
}

/** The wizard's Recipients step, until FE-42 replaces the wizard with the campaign page. */
export const Component = () => <RecipientsPanel />;
