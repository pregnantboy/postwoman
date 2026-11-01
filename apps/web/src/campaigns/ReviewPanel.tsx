import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { CircleXIcon } from 'lucide-react';
import type { DownloadKind, FieldCheck } from '@postwoman/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { api } from '../api.js';
import { FieldChecks, FindRecipients, InvalidRows, leftOutCount, plural } from '../recipients/Review.js';
import { useDraft } from './CampaignLayout.js';
import { useTemplateCheck } from './templateCheck.js';

// The review panel at #review (D-118 (3); recipients.html #review*, DESIGN.md "Review panel"): the whole
// review of the file in use, in a right-hand drawer, full screen under 40rem. Counts come from the server's
// one classification (SA-23 P-3), held once for the page by useRecipients (SA-29 S1).

const n = (x: number) => x.toLocaleString('en');

export function ReviewPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { draft, recipients, message } = useDraft();
  // Its own status region: while the panel is open, the page (and its region) is aria-hidden.
  const [said, setSaid] = useState({ text: '', n: 0 });
  const announce = (text: string) => setSaid((x) => ({ text, n: x.n + 1 }));
  const review = recipients.review;
  const imp = recipients.state?.ready ?? null;
  const current = useTemplateCheck(message).fields;
  const [showInvalid, setShowInvalid] = useState(false);
  const [keepError, setKeepError] = useState(false);
  const [keepSaving, setKeepSaving] = useState<boolean | null>(null); // the box's value while it saves

  const download = (kind: DownloadKind, field?: string) => `/api/campaigns/${draft.id}/recipients/download?kind=${kind}${field ? `&field=${encodeURIComponent(field)}` : ''}`;
  async function setKeep(value: boolean) {
    setKeepError(false);
    setKeepSaving(value);
    try {
      await api('PUT', `/api/campaigns/${draft.id}/recipients/settings`, { keepDuplicates: value });
      const r = await recipients.refreshReview();
      if (r) announce(`${n(r.counts.willReceive)} will receive this email.`);
    } catch {
      setKeepError(true);
    } finally {
      setKeepSaving(null);
    }
  }
  // "edit the message": close and go to the message on the sheet (onCloseAutoFocus below, not the opener).
  const toMessage = useRef(false);
  const editMessage = () => {
    toMessage.current = true;
    onClose();
  };

  let body;
  if (!review) {
    body = imp ? (
      <Alert variant="danger" role="alert">
        <CircleXIcon aria-hidden="true" />
        <AlertDescription>
          <p>We couldn't load the check results. Check your connection and try again.</p>
          <Button variant="outline" className="mt-3" onClick={() => void recipients.refreshReview()}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    ) : (
      <p>Nobody yet. Upload a CSV file with a column named recipient.</p>
    );
  } else {
    const { counts } = review;
    const keep = keepSaving ?? review.keepDuplicates;
    // The field check follows the message as it is now; the server's list stands in until the parser loads.
    const fields: FieldCheck[] = current && imp ? current.map((field) => ({ field, found: imp.columns.includes(field), empty: imp.emptyCounts[field] ?? 0 })) : review.fields;
    const names = fields.map((f) => f.field);
    const otherColumns = imp ? imp.columns.filter((c) => c !== 'recipient' && !names.includes(c)) : review.otherColumns;
    const leftOut = leftOutCount(counts, keep);
    const rows: [label: string, count: number, means: string, extra?: ReactNode][] = [
      [
        'Invalid addresses',
        counts.invalid,
        "We can't send to these. Fix them in your file and upload it again, or send without them.",
        <Button key="v" type="button" variant="link" className="h-auto p-0 align-baseline" aria-expanded={showInvalid} aria-controls="invalid-rows" onClick={() => setShowInvalid((s) => !s)}>
          {showInvalid ? 'Hide the invalid addresses' : `View ${plural(counts.invalid, 'invalid address', 'invalid addresses')}`}
        </Button>,
      ],
      [
        keep ? 'Repeated addresses kept' : 'Repeated addresses removed',
        counts.duplicate,
        keep ? 'These people get one email per row.' : 'Each person gets one email.',
        <a key="d" href={download('duplicate')}>
          Download {plural(counts.duplicate, 'repeated row', 'repeated rows')} (CSV)
        </a>,
      ],
      [
        'Unsubscribed',
        counts.unsubscribed,
        "They unsubscribed from an email you sent before, so they won't get this one.",
        <a key="u" href={download('unsubscribed')}>
          Download {plural(counts.unsubscribed, 'unsubscribed row', 'unsubscribed rows')} (CSV)
        </a>,
      ],
      [
        'Bounced or reported as spam before',
        counts.blacklisted,
        "Emails to these addresses bounced, or the person reported a government email as spam. We won't send to them.",
        <a key="b" href={download('blacklisted')}>
          Download {plural(counts.blacklisted, 'row', 'rows')} (CSV)
        </a>,
      ],
    ];
    body = (
      <div className="space-y-8">
        <div className="rounded-lg bg-brand-kraft p-5 shadow-envelope">
          <p className="text-sm font-semibold">Will receive this email</p>
          <p className="text-count font-bold tabular-nums">
            {n(counts.willReceive)} <small className="text-xl font-semibold">{counts.willReceive === 1 ? 'recipient' : 'recipients'}</small>
          </p>
          {keep && counts.duplicate > 0 && <p>Valid addresses. {plural(counts.duplicate, 'repeated row gets its', 'repeated rows get their')} own email.</p>}
          <p>
            from {review.filename}, {plural(review.rowCount, 'row', 'rows')}{' '}
            <Button asChild variant="link" className="h-auto p-0 align-baseline">
              <Link to={{ hash: 'upload' }}>Upload a different file</Link>
            </Button>
          </p>
        </div>

        <section aria-labelledby="rv-left" className="space-y-3">
          <h3 id="rv-left" className="text-section font-semibold tabular-nums">
            Left out ({n(leftOut)})
          </h3>
          {/* Explicit roles: under 40rem the rows stack, which drops the table semantics otherwise (D-117 (2)). */}
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <table role="table" className="w-full text-sm">
              <caption className="sr-only">Rows that won't get this email, and why</caption>
              <tbody role="rowgroup">
                {rows.map(([label, count, means, extra]) => (
                  <tr key={label} role="row" className="border-b border-border last:border-0 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-1 max-sm:p-3">
                    <th scope="row" role="rowheader" className="px-4 py-3 text-left align-top font-semibold max-sm:p-0">
                      {label}
                    </th>
                    <td role="cell" className="px-4 py-3 align-top max-sm:col-span-2 max-sm:row-start-2 max-sm:p-0">
                      {count === 0 ? (
                        <span className="text-muted-foreground">{label === 'Invalid addresses' ? 'None. Every address can receive email.' : 'None in your file.'}</span>
                      ) : (
                        <>
                          {means} {extra}
                        </>
                      )}
                    </td>
                    <td role="cell" className={`px-4 py-3 text-right align-top font-semibold tabular-nums max-sm:p-0 ${count === 0 ? 'text-muted-foreground' : ''}`}>
                      {n(count)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {showInvalid && counts.invalid > 0 && <InvalidRows id="invalid-rows" rows={review.invalidRows} total={counts.invalid} href={download('invalid')} />}
          <p className="text-sm text-muted-foreground">Each row is counted once. We check unsubscribes and bounces again when you send, so these numbers can go down a little.</p>
          {/* The D-008 choice as recipients.html .keep: a card box, a 20px box in a 44px row, the save error inside. */}
          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 rounded-lg border border-border bg-card px-4 py-2">
            <input type="checkbox" id="keep" className="size-5 self-center accent-primary" aria-describedby="keep-hint" checked={keep} onChange={(e) => void setKeep(e.target.checked)} />
            <label htmlFor="keep" className="flex min-h-11 items-center font-semibold">
              Keep repeated addresses
            </label>
            <div className="col-start-2 pb-2">
              <p className="mb-0 text-sm text-muted-foreground" id="keep-hint">
                Send one email per row, even when an address appears more than once. Turn this on only if each row is a different message, for example one row per appointment.
              </p>
              {keepError && (
                <p role="alert" className="mt-2 text-sm text-danger">
                  We couldn't save this. Check your connection and try again.
                </p>
              )}
            </div>
          </div>
        </section>

        <FieldChecks fields={fields} otherColumns={otherColumns} download={download} onEditMessage={editMessage} />
        <FindRecipients campaignId={draft.id} review={review} columns={fields.filter((f) => f.found).map((f) => f.field)} collapseFirst />
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        aria-labelledby="rv-title"
        // A right-hand drawer, full height; full screen under 40rem (DESIGN.md "Review panel").
        className="top-0 right-0 left-auto grid h-dvh max-h-dvh w-[min(100%,50rem)] max-w-none translate-x-0 translate-y-0 grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden rounded-none p-0 sm:max-w-none"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          toMessage.current = false;
          document.getElementById('rv-title')?.focus();
        }}
        onCloseAutoFocus={(e) => {
          if (!toMessage.current) return; // back to Review
          e.preventDefault();
          document.getElementById('sec-message')?.focus();
        }}
      >
        <p className="sr-only" role="status">
          <span key={said.n}>{said.text}</span>
        </p>
        <header className="flex items-center justify-between gap-4 border-b border-border px-8 pt-6 pb-4 max-sm:px-4">
          <DialogTitle id="rv-title" tabIndex={-1} className="focus:outline-none">
            Recipients
          </DialogTitle>
          <DialogDescription className="sr-only">The file in use and who gets this email.</DialogDescription>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </header>
        <div className="min-h-0 overflow-y-auto px-8 py-6 max-sm:px-4">{body}</div>
        <footer className="border-t border-border px-8 py-4 max-sm:px-4">
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
