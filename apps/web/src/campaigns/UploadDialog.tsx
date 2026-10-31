import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useBlocker } from 'react-router';
import { CircleAlertIcon, DownloadIcon, InfoIcon, UploadIcon } from 'lucide-react';
import { IMPORT_MAX_ROWS, type ImportSummary } from '@postwoman/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { api } from '../api.js';
import { useContactUrl } from '../contact.js';
import { cancelUpload, checkFile, fileSize, focusIfInTo, rowError, sampleCsv, startUpload, useUpload, type FileProblem } from '../recipients/upload.js';
import { leftOutCount } from '../recipients/Review.js';
import { useDraft } from './CampaignLayout.js';
import { useTemplateCheck } from './templateCheck.js';

// Recipients on the v4 compose window (D-118 (3), D-120; recipients.html, campaign-v4.html To row; DESIGN.md
// "Upload dialog"). The dialog only picks the file: choosing one closes it and the To row shows the upload,
// the checking and any error found after the choice. The upload itself lives in recipients/upload.ts, so it
// outlives the dialog. CSV only (D-079). Legacy: legacy/frontend/src/components/common/csv-upload/CsvUpload.tsx.

const n = (x: number) => x.toLocaleString('en');
const STILL_CHECKING_EVERY_MS = 30_000; // "still checking" is said at most this often (accessibility.md: not chatty)

/** Opened by the page at `#upload`. Upload a different file when a file is in use (the title and note say so). */
export function UploadDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { draft, recipients, message, announce } = useDraft();
  const fields = useTemplateCheck(message).fields ?? recipients.state?.fields ?? [];
  const ready = recipients.state?.ready ?? null;
  const [problem, setProblem] = useState<({ name: string } & FileProblem) | null>(null);
  const chosen = useRef(false);
  const chooseButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) setProblem(null);
  }, [open]);

  async function choose(file: File) {
    const found = await checkFile(file);
    if (found) return setProblem({ name: file.name, ...found });
    chosen.current = true;
    onClose();
    announce(`Uploading ${file.name}.`);
    if ((await startUpload(draft.id, file)) === 'imported') {
      announce('Uploaded. Checking rows.');
      await recipients.refresh();
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="flex max-h-[calc(100dvh-3rem)] max-w-[34rem] flex-col gap-0 overflow-hidden p-0"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          chosen.current = false;
          chooseButton.current?.focus();
        }}
        // A chosen file moves focus to the To row, whose line shows the progress; otherwise focus goes back to the opener.
        onCloseAutoFocus={(e) => {
          if (!chosen.current) return;
          e.preventDefault();
          document.getElementById('sec-to')?.focus();
        }}
      >
        <DialogHeader className="px-6 pt-6 pb-4">
          <DialogTitle>{ready ? 'Upload a different file' : 'Upload recipients'}</DialogTitle>
          <DialogDescription>Upload a CSV file with the people who should get this email.</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-6">
          {problem && <BrowserProblem problem={problem} keeping={ready} />}
          {ready && (
            <Alert>
              <InfoIcon aria-hidden="true" />
              <AlertDescription>
                This campaign keeps using <strong>{ready.filename}</strong> until your new file is checked. If the new file has a problem, {ready.filename} stays.
              </AlertDescription>
            </Alert>
          )}
          <ColumnsNeeded fields={fields} />
          <UploadZone onFile={(f) => void choose(f)} button={chooseButton} />
          <SampleLink fields={fields} email={draft.officerEmail} />
          <p className="text-sm text-muted-foreground">Choosing a file starts the upload and closes this. The To row shows its progress.</p>
        </div>
        <DialogFooter className="border-t border-border px-6 py-4">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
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
    if (watching.current === null || review?.importId !== watching.current) return;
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
  const inUse = ready && <Count ready={ready} />;
  const keeps = ready && ` This campaign keeps using ${ready.filename}${review ? ` (${n(review.counts.willReceive)} recipients)` : ''}.`;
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
          <strong>Uploading…</strong> {upload.file.name}, {fileSize(upload.file.size)}. <span className="tabular-nums">{upload.pct}% uploaded.</span>
        </span>
        <progress value={upload.pct} max={100} aria-label="Upload progress" className="w-full">
          {upload.pct}%
        </progress>
        <span className="text-sm text-muted-foreground">Keep this page open until the upload finishes. After that you can leave while we check the rows.</span>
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
  if (checking) {
    return ready ? (
      <span className="grid gap-1">
        {inUse}
        <span className="tabular-nums">
          Checking {checking.filename}… {n(checking.rowCount)} checked so far. This campaign keeps using {ready.filename}
          {review && ` (${n(review.counts.willReceive)} recipients)`} until your new file is checked.
        </span>
      </span>
    ) : (
      <span className="grid gap-1">
        <span>
          <strong>Checking…</strong> {checking.filename}, uploaded.
        </span>
        <span className="tabular-nums">Checking rows… {n(checking.rowCount)} checked so far. You can keep working.</span>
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
  return inUse || <span>Nobody yet. Upload a CSV file with a column named recipient.</span>;
}

function Count({ ready }: { ready: ImportSummary }) {
  const { review } = useDraft().recipients;
  if (!review) return <span>{ready.filename}</span>;
  const c = review.counts;
  const leftOut = leftOutCount(c, review.keepDuplicates);
  return (
    <span>
      <span className="rounded-full bg-brand-kraft px-3 py-0.5 [box-decoration-break:clone]">
        <strong className="tabular-nums">
          {n(c.willReceive)} {c.willReceive === 1 ? 'recipient' : 'recipients'}
        </strong>{' '}
        from {review.filename}
      </span>
      {leftOut > 0 && (
        <span className="ml-2 text-sm text-muted-foreground tabular-nums">
          {n(leftOut)} {leftOut === 1 ? 'row' : 'rows'} left out
        </span>
      )}
    </span>
  );
}

/** The To row's buttons, in the same place in every state (D-118 (1)). The page opens `#upload` and `#review`. */
export function RecipientsActions() {
  const { draft, recipients } = useDraft();
  const upload = useUpload(draft.id);
  const state = recipients.state;
  if (!state) return null;
  const ready = state.ready;
  const checking = state.pending?.status === 'processing';
  const failed = state.pending?.status === 'failed' ? state.pending : null;
  if (upload?.kind === 'uploading') {
    return (
      <Button type="button" variant="outline" size="sm" onClick={() => cancelUpload(draft.id)}>
        Cancel upload
      </Button>
    );
  }
  const review = ready && (
    <Button asChild variant="outline" size="sm">
      <Link to={{ hash: 'review' }}>Review</Link>
    </Button>
  );
  const uploadButton = (label: string) => (
    <Button asChild variant="outline" size="sm">
      <Link to={{ hash: 'upload' }}>
        <UploadIcon aria-hidden="true" />
        {label}
      </Link>
    </Button>
  );
  if (ready && checking && !upload) return review; // the new file is being checked: Review the one in use
  // A failed replacement: Keep the file in use, or choose another (campaign-v4.html newer-failed).
  return (
    <>
      {ready && failed && !upload ? <KeepButton ready={ready} failed={failed} /> : review}
      {uploadButton(ready || checking || failed || upload ? 'Upload a different file' : 'Upload recipients')}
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

/**
 * Leaving the campaign page while the browser is still uploading asks first, because the upload stops;
 * checking on the server carries on (PM, FE-43; campaign-v4.html upload-leave). The page mounts it once.
 */
export function UploadLeaveGuard() {
  const { draft } = useDraft();
  const uploading = useUpload(draft.id)?.kind === 'uploading';
  const blocker = useBlocker(({ currentLocation, nextLocation }) => uploading && currentLocation.pathname !== nextLocation.pathname);
  // Closing or reloading the tab mid-upload gets the browser's own prompt.
  useEffect(() => {
    if (!uploading) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', ask);
    return () => removeEventListener('beforeunload', ask);
  }, [uploading]);
  if (blocker.state !== 'blocked') return null;
  return (
    <AlertDialog open onOpenChange={(o) => !o && blocker.reset()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave and cancel the upload?</AlertDialogTitle>
          <AlertDialogDescription>Your file hasn't finished uploading. If you leave now, the upload stops and you'll need to choose the file again.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel size="lg" onClick={() => blocker.reset()}>
            Stay on this page
          </AlertDialogCancel>
          <AlertDialogAction
            size="lg"
            onClick={() => {
              cancelUpload(draft.id);
              blocker.proceed();
            }}
          >
            Leave and cancel the upload
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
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

/** Drop zone with one tab stop, Choose file (2.5.7: dragging is optional); the file input is hidden. */
function UploadZone({ onFile, button }: { onFile: (file: File) => void; button: React.Ref<HTMLButtonElement> }) {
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
      <Button ref={button} type="button" onClick={() => input.current?.click()}>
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

/** What the browser found before uploading: a danger note at the top of the body that takes focus. */
function BrowserProblem({ problem, keeping }: { problem: { name: string } & FileProblem; keeping: ImportSummary | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), [problem]);
  const { name } = problem;
  const [title, body]: [string, ReactNode] =
    problem.kind === 'excel'
      ? [`${name} is an Excel file`, 'Postman needs a CSV file. In Excel, choose File > Save As, pick “CSV UTF-8 (Comma delimited) (.csv)”, then upload the new file.']
      : problem.kind === 'type'
        ? [`${name} isn't a CSV file`, 'Upload a file that ends in .csv. To make one from a spreadsheet, choose File > Save As (or Download) and pick CSV.']
        : problem.kind === 'size'
          ? [`${name} is ${problem.mb} MB. The limit is 200 MB.`, "Delete columns your message doesn't use, or split the rows into 2 files and create a campaign for each."]
          : problem.kind === 'empty'
            ? [`${name} has no recipients`, 'We found the column names but no rows under them. Check that you saved and picked the right file.']
            : [
                "We couldn't find a recipient column",
                <>
                  Your columns are: {'columns' in problem && problem.columns.join(', ')}. Rename the column with email addresses to <code>recipient</code>, save the file, and upload it again.
                </>,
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
