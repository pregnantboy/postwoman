import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { CircleXIcon, InfoIcon } from 'lucide-react';
import type { DownloadKind, FieldCheck } from '@postwoman/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { api } from '../api.js';
import { FieldChecks, FindRecipients, InvalidRows, leftOutCount } from '../recipients/Review.js';
import { useDraft } from './CampaignLayout.js';
import { COUNT, COUNT_LINE, Envelope } from './Envelope.js';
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
  // A list campaign reviews its members (S-043, recipients.html #review-list): no invalid or repeated rows.
  const list = recipients.state?.target.type === 'list' ? recipients.state.target : null;
  const imp = list ? null : (recipients.state?.ready ?? null);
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
    body =
      imp || list ? (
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
        <p>Nobody yet.</p>
      );
  } else {
    const { counts } = review;
    const keep = keepSaving ?? review.keepDuplicates;
    // The field check follows the message as it is now; the server's list stands in until the parser loads.
    const columns = list ? list.columns : imp?.columns;
    const emptyOf = (f: string) => (list ? (review.fields.find((x) => x.field === f)?.empty ?? 0) : (imp?.emptyCounts[f] ?? 0));
    const fields: FieldCheck[] = current && columns ? current.map((field) => ({ field, found: columns.includes(field), empty: emptyOf(field) })) : review.fields;
    const leftOut = leftOutCount(counts, keep);
    // A Singpass-verified review has one download for every row not sent (D-184 (1)), not one per reason.
    const singpass = draft.kind === 'singpass';
    const csv = (kind: DownloadKind) => (singpass ? null : <a href={download(kind)}>Download (CSV)</a>);
    // Label, action, number (UX-68): what each means is under "What these mean".
    const rows: [label: string, count: number, extra: ReactNode][] = [
      ...(list
        ? []
        : ([
            [
              'Invalid addresses',
              counts.invalid,
              <Button type="button" variant="link" className="h-auto p-0 align-baseline" aria-expanded={showInvalid} aria-controls="invalid-rows" onClick={() => setShowInvalid((s) => !s)}>
                {showInvalid ? 'Hide' : 'View'}
                <span className="sr-only"> the invalid addresses</span>
              </Button>,
            ],
            [keep ? 'Repeated addresses kept' : 'Repeated addresses removed', counts.duplicate, csv('duplicate')],
          ] as [string, number, ReactNode][])),
      [list ? 'Unsubscribed from this list' : 'Unsubscribed', counts.unsubscribed, csv('unsubscribed')],
      ['Bounced or spam before', counts.blacklisted, csv('blacklisted')],
    ];
    const meanings: [string, string][] = [
      ...(list
        ? []
        : ([
            singpass
              ? ['Invalid addresses', 'Not valid email addresses, or an NRIC or FIN not in the right format. Fix them in your file and upload again, or send without them.']
              : ['Invalid addresses', 'Not valid email addresses. Fix them in your file and upload it again, or send without them.'],
            singpass
              ? ['Repeated addresses', 'The same email and NRIC or FIN on more than one row. Each person gets one email, unless you keep repeated addresses.']
              : ['Repeated addresses', 'Each person gets one email, unless you keep repeated addresses.'],
          ] as [string, string][])),
      ['Unsubscribed', list ? 'They unsubscribed from this list.' : 'They unsubscribed from an email you sent before.'],
      ['Bounced or spam before', 'An earlier government email to them bounced or was reported as spam.'],
      ['When you send', 'Unsubscribes and bounces are checked again, so the count can drop a little.'],
    ];
    body = (
      <div className="space-y-8">
        <div className="rv__count">
          <Envelope campaignId={draft.id}>
            <div className="min-w-0">
              <p className="text-sm font-semibold">Will receive</p>
              <p className={`${COUNT_LINE} ${COUNT.sheet}`}>
                {n(counts.willReceive)} <small className="text-xl font-semibold tracking-tight">{counts.willReceive === 1 ? 'recipient' : 'recipients'}</small>
              </p>
              <p>
                {list ? (
                  <>
                    from the mailing list <Link to={`/lists/${list.listId}`}>{list.name}</Link>
                  </>
                ) : (
                  <>from {review.filename}</>
                )}{' '}
                <Button asChild variant="link" className="h-auto p-0 align-baseline">
                  <Link to={{ hash: singpass ? 'private' : 'upload' }}>{singpass ? 'Upload again' : 'Change recipients'}</Link>
                </Button>
              </p>
            </div>
          </Envelope>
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
                {rows.map(([label, count, extra]) => (
                  <tr key={label} role="row" className="border-b border-border last:border-0 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-1 max-sm:p-3">
                    <th scope="row" role="rowheader" className="px-4 py-3 text-left align-top font-semibold max-sm:p-0">
                      {label}
                    </th>
                    <td role="cell" className="px-4 py-3 align-top max-sm:col-span-2 max-sm:row-start-2 max-sm:p-0">
                      {count > 0 && extra}
                    </td>
                    <td role="cell" className={`px-4 py-3 text-right align-top font-semibold tabular-nums max-sm:p-0 ${count === 0 ? 'text-muted-foreground' : ''}`}>
                      {n(count)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {singpass && leftOut > 0 && (
            <p className="m-0">
              <a href={download('not_sent')}>Download the {n(leftOut)} {leftOut === 1 ? 'row' : 'rows'} (CSV)</a>
              <span className="block text-sm text-muted-foreground">Row number, email and reason only. No NRICs, FINs or messages.</span>
            </p>
          )}
          {showInvalid && counts.invalid > 0 && <InvalidRows id="invalid-rows" rows={review.invalidRows} total={counts.invalid} href={download('invalid')} />}
          {list && (
            <p className="flex items-start gap-2 rounded-lg bg-accent px-4 py-3 text-primary">
              <InfoIcon className="mt-1 size-4 shrink-0" aria-hidden="true" />
              Sends to whoever is on the list when sending starts.
            </p>
          )}
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold text-primary">What these mean</summary>
            <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-[auto_minmax(0,1fr)]">
              {meanings.map(([t, d]) => (
                <div key={t} className="contents">
                  <dt className="font-semibold">{t}</dt>
                  <dd className="text-ink-soft">{d}</dd>
                </div>
              ))}
            </dl>
          </details>
          {!list && (
            // The D-008 choice as recipients.html .keep: a card box, a 20px box in a 44px row, the save error inside.
            <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 rounded-lg border border-border bg-card px-4 py-2">
              <input type="checkbox" id="keep" className="size-5 self-center accent-primary" aria-describedby="keep-hint" checked={keep} onChange={(e) => void setKeep(e.target.checked)} />
              <label htmlFor="keep" className="flex min-h-11 items-center font-semibold">
                Keep repeated addresses
              </label>
              <div className="col-start-2 pb-2">
                <p className="mb-0 text-sm text-muted-foreground" id="keep-hint">
                  One email per row. Only when each row is a different message.
                </p>
                {keepError && (
                  <p role="alert" className="mt-2 text-sm text-danger">
                    Not saved. Check your connection and try again.
                  </p>
                )}
              </div>
            </div>
          )}
        </section>

        <FieldChecks fields={fields} download={download} onEditMessage={editMessage} />
        <FindRecipients campaignId={draft.id} review={review} columns={fields.filter((f) => f.found).map((f) => f.field)} collapseFirst />
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        aria-labelledby="rv-title"
        // A right-hand drawer, full height; full screen under 40rem (DESIGN.md "Review panel").
        className="send top-0 right-0 left-auto grid h-dvh max-h-dvh w-[min(100%,50rem)] max-w-none translate-x-0 translate-y-0 grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden rounded-none p-0 sm:max-w-none"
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
        <header className="send__top relative flex items-center justify-between gap-4 pt-6 pb-4">
          <DialogTitle id="rv-title" tabIndex={-1} className="focus:outline-none">
            Recipients
          </DialogTitle>
          <DialogDescription className="sr-only">Who gets this email.</DialogDescription>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </header>
        <div className="min-h-0 overflow-y-auto bg-background px-8 py-6 max-sm:px-4">{body}</div>
        <footer className="border-t bg-card border-border px-8 py-4 max-sm:px-4">
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
