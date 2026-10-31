import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { CircleCheckIcon, CircleXIcon, DownloadIcon, SearchIcon, TriangleAlertIcon } from 'lucide-react';
import type { DownloadKind, FieldCheck, InvalidReason, RecipientRow, RecipientRowsPage, RecipientsReview, ReviewCounts } from '@postwoman/contracts';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Breakable } from '../campaigns/Breakable.js';
import { api } from '../api.js';
import { useDraft } from '../campaigns/CampaignLayout.js';
import { useTemplateCheck } from '../campaigns/templateCheck.js';

// Recipient review (S-041, J3 item 4, D-008, D-083, D-088; mockups/recipients-step.html states 5-9,
// campaign-page.html #to-review). Counts come from the server's one classification (SA-23 P-3), held
// once for the page by useRecipients (SA-29 S1); this only shows them.

const n = (x: number) => x.toLocaleString('en');
/** Rows that won't get the email: repeated ones only when removed (D-008). */
export const leftOutCount = (c: ReviewCounts, keepDuplicates: boolean) => c.invalid + (keepDuplicates ? 0 : c.duplicate) + c.unsubscribed + c.blacklisted;
export const plural = (x: number, one: string, many: string) => `${n(x)} ${x === 1 ? one : many}`;
/** The validator answers valid or not, so "Not a valid email address" covers every bad address (PM, FE-31). */
export const REASON: Record<InvalidReason, string> = {
  invalid_email: 'Not a valid email address',
  missing_recipient: 'No email address',
  field_count: 'Wrong number of columns',
};

export function Review({ campaignId, announce }: { campaignId: number; announce: (text: string) => void }) {
  const { recipients, message } = useDraft();
  const review = recipients.review;
  const current = useTemplateCheck(message).fields;
  const [showInvalid, setShowInvalid] = useState(false);
  const [keepError, setKeepError] = useState(false);
  const [keepSaving, setKeepSaving] = useState<boolean | null>(null); // the box's value while it saves

  if (!review && recipients.state?.ready) {
    return (
      <Alert variant="danger" role="alert">
        <CircleXIcon aria-hidden="true" />
        <AlertDescription>
          <p>We couldn't load the check results. Check your connection and try again.</p>
          <Button variant="outline" className="mt-3" onClick={() => void recipients.refreshReview()}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    );
  }
  if (!review) return null;
  const { counts } = review;
  // The field check follows the message as it is now (fields parsed in the browser against the file's
  // columns and empty counts); the server's list stands in until the parser loads.
  const imp = recipients.state?.ready;
  const fields: FieldCheck[] =
    current && imp ? current.map((field) => ({ field, found: imp.columns.includes(field), empty: imp.emptyCounts[field] ?? 0 })) : review.fields;
  const names = fields.map((f) => f.field);
  const otherColumns = imp ? imp.columns.filter((c) => c !== 'recipient' && !names.includes(c)) : review.otherColumns;
  const keep = keepSaving ?? review.keepDuplicates;
  const download = (kind: DownloadKind, field?: string) =>
    `/api/campaigns/${campaignId}/recipients/download?kind=${kind}${field ? `&field=${encodeURIComponent(field)}` : ''}`;

  async function setKeep(value: boolean) {
    setKeepError(false);
    setKeepSaving(value);
    try {
      await api('PUT', `/api/campaigns/${campaignId}/recipients/settings`, { keepDuplicates: value });
      const r = await recipients.refreshReview();
      if (r) announce(`${n(r.counts.willReceive)} will receive this email.`);
    } catch {
      setKeepError(true);
    } finally {
      setKeepSaving(null);
    }
  }

  return (
    <div className="space-y-10">
      <section aria-labelledby="who" className="space-y-4">
        <h2 id="who" className="font-sans text-xl font-semibold">
          Who will get this email
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Tile
            main
            count={counts.willReceive}
            title="Will receive this email"
            description={keep && counts.duplicate ? `Valid addresses. ${plural(counts.duplicate, 'repeated row gets its', 'repeated rows get their')} own email.` : 'Valid addresses, one email each.'}
          />
          <Tile count={counts.invalid} title="Invalid addresses" description="We can't send to these. Fix them in your file and upload it again, or send without them." zero="None. Every address can receive email.">
            <button type="button" className="text-left text-sm font-semibold text-primary underline underline-offset-3" aria-expanded={showInvalid} aria-controls="invalid-rows" onClick={() => setShowInvalid((s) => !s)}>
              {showInvalid ? 'Hide invalid addresses' : `View ${plural(counts.invalid, 'invalid address', 'invalid addresses')}`}
            </button>
          </Tile>
          <Tile
            count={counts.duplicate}
            title={keep ? 'Repeated addresses kept' : 'Repeated addresses removed'}
            description={keep ? 'These people get one email per row.' : 'Each person gets one email.'}
          >
            <a href={download('duplicate')}>Download {plural(counts.duplicate, 'repeated row', 'repeated rows')} (CSV)</a>
          </Tile>
          <Tile count={counts.unsubscribed} title="Unsubscribed" description="They unsubscribed from an email you sent before, so they won't get this one.">
            <a href={download('unsubscribed')}>Download {plural(counts.unsubscribed, 'unsubscribed row', 'unsubscribed rows')} (CSV)</a>
          </Tile>
          <Tile
            count={counts.blacklisted}
            title="Bounced or reported as spam before"
            description="Emails to these addresses bounced, or the person reported a government email as spam. We won't send to them."
          >
            <a href={download('blacklisted')}>Download {plural(counts.blacklisted, 'row', 'rows')} (CSV)</a>
          </Tile>
        </div>
        <p className="text-sm text-muted-foreground">Each row is counted once. We check unsubscribes and bounces again when you send, so these numbers can go down a little.</p>

        {showInvalid && counts.invalid > 0 && <InvalidRows id="invalid-rows" rows={review.invalidRows} total={counts.invalid} href={download('invalid')} />}

        <div className="flex items-start gap-3">
          <input type="checkbox" id="keep" className="mt-1 size-[18px] accent-primary" aria-describedby="keep-hint" checked={keep} onChange={(e) => void setKeep(e.target.checked)} />
          <div>
            <label htmlFor="keep" className="font-semibold">
              Keep repeated addresses
            </label>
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

      <FieldChecks fields={fields} otherColumns={otherColumns} download={download} />
      <FindRecipients campaignId={campaignId} review={review} columns={fields.filter((f) => f.found).map((f) => f.field)} />
    </div>
  );
}

function Tile({ count, title, description, zero = 'None in your file.', main, children }: { count: number; title: string; description: string; zero?: string; main?: boolean; children?: ReactNode }) {
  const none = count === 0 && !main;
  return (
    <div className={`flex flex-col gap-1 rounded-[calc(var(--radius)*1.4)] border border-border bg-card px-5 py-4 ${main ? 'border-l-4 border-l-primary sm:col-span-2 xl:col-span-1' : ''}`}>
      <span className={`text-[2rem] leading-10 font-bold tabular-nums ${none ? 'text-muted-foreground' : ''}`}>{n(count)}</span>
      <span className="font-semibold">{title}</span>
      <p className="m-0 text-sm text-muted-foreground">{none ? zero : description}</p>
      {!none && children && <div className="mt-auto pt-2 text-sm font-semibold">{children}</div>}
    </div>
  );
}

export function InvalidRows({ id, rows, total, href }: { id: string; rows: RecipientRow[]; total: number; href: string }) {
  return (
    <Card className="space-y-3 p-5" id={id}>
      <h3 className="font-sans font-semibold">{plural(total, 'invalid address', 'invalid addresses')}</h3>
      <RowsTable caption="Invalid addresses. Row numbers match your spreadsheet: row 1 is the header." captionHidden rows={rows} columns={[]} reason />
      <p className="text-sm text-muted-foreground">
        {rows.length < total ? `Showing the first ${n(rows.length)} of ${n(total)}.` : `Showing all ${n(total)}.`} The download has all of them, with a "reason" column.
      </p>
      <p>
        <a href={href} className="font-semibold text-primary underline underline-offset-3">
          <DownloadIcon className="mr-1 inline size-4 -translate-y-px" aria-hidden="true" />
          Download {plural(total, 'invalid row', 'invalid rows')} (CSV)
        </a>
      </p>
      <p className="text-sm">To send to them, fix the addresses in your file and upload it again. If you don't, they're left out and everyone else still gets the email.</p>
    </Card>
  );
}

/** A row's status in Find results (D-088). */
function statusText(r: RecipientRow): string {
  if (r.status === 'invalid') return `Invalid: ${REASON[r.reason ?? 'invalid_email'].toLowerCase()}`;
  if (r.status === 'duplicate') return r.receives ? 'Repeated, kept' : 'Repeated, removed';
  if (r.status === 'unsubscribed') return "Unsubscribed, won't receive";
  if (r.status === 'blacklisted') return "Bounced or reported as spam before, won't receive";
  return 'Will receive';
}

function RowsTable({
  caption,
  captionHidden,
  rows,
  columns,
  reason,
  status,
}: {
  caption: string;
  captionHidden?: boolean;
  rows: RecipientRow[];
  columns: string[];
  reason?: boolean;
  status?: boolean;
}) {
  const empty = <em className="text-muted-foreground">empty</em>;
  // Row numbers stay narrow on one line (UX-27 M2); Status comes right after recipient (D-088).
  const rowCol = 'w-px whitespace-nowrap text-right tabular-nums';
  return (
    <Card className="overflow-x-auto">
      <Table>
        <TableCaption className={captionHidden ? 'sr-only' : 'px-4 py-3 text-sm text-muted-foreground'}>{caption}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className={rowCol}>
              Row
            </TableHead>
            <TableHead scope="col">recipient</TableHead>
            {status && <TableHead scope="col">Status</TableHead>}
            {reason && <TableHead scope="col">Why we can't send</TableHead>}
            {columns.map((c) => (
              <TableHead scope="col" key={c}>
                {c}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.rowNo}>
              <TableCell className={rowCol}>{n(r.rowNo)}</TableCell>
              <TableCell>{r.params.recipient || empty}</TableCell>
              {status && <TableCell>{statusText(r)}</TableCell>}
              {reason && <TableCell>{REASON[r.reason ?? 'invalid_email']}</TableCell>}
              {columns.map((c) => (
                <TableCell key={c}>{r.params[c] || empty}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

export function FieldChecks({
  fields,
  otherColumns,
  download,
  onEditMessage,
}: {
  fields: FieldCheck[];
  otherColumns: string[];
  download: (kind: DownloadKind, field?: string) => string;
  /** In the review panel: close it and go to the message on the sheet (D-118 (3)). */
  onEditMessage?: () => void;
}) {
  // Column names break after underscores, not mid-word (UX-39 L1).
  const code = (s: string) => (
    <code className="rounded bg-muted px-1">
      <Breakable text={s} />
    </code>
  );
  return (
    <section aria-labelledby="fields" className="space-y-2">
      <h2 id="fields" className="font-sans text-xl font-semibold">
        Fields in your message
      </h2>
      {!fields.length && <p>Your message has no fields.</p>}
      {fields.length > 0 && (
        <Card className="px-5">
          <ul>
            {fields.map(({ field, found, empty }) => (
              <li key={field} className="grid grid-cols-[20px_1fr] gap-3 border-b border-border py-3 last:border-0">
                {!found ? (
                  <>
                    <CircleXIcon className="mt-0.5 size-5 text-danger" aria-hidden="true" />
                    <div>
                      {code(field)} <strong>missing</strong>. Your message uses {code(`{{${field}}}`)}, but your file has no {code(field)} column. Add the column and upload the file again, or{' '}
                      {onEditMessage ? (
                        <Button variant="link" className="h-auto p-0 align-baseline" onClick={onEditMessage}>
                          edit the message
                        </Button>
                      ) : (
                        <Link to="../message" state={{ focusH1: true }}>
                          edit the message
                        </Link>
                      )}
                      . You can't send until this is fixed.
                    </div>
                  </>
                ) : empty ? (
                  <>
                    <TriangleAlertIcon className="mt-0.5 size-5 text-warning" aria-hidden="true" />
                    <div>
                      {code(field)} found, but <strong>{plural(empty, 'row is', 'rows are')} empty</strong>. Their email will show nothing where {code(`{{${field}}}`)} is.{' '}
                      <a href={download('empty', field)} className="text-primary underline underline-offset-3">
                        Download {plural(empty, 'row', 'rows')} with an empty <Breakable text={field} /> (CSV)
                      </a>
                    </div>
                  </>
                ) : (
                  <>
                    <CircleCheckIcon className="mt-0.5 size-5 text-success" aria-hidden="true" />
                    <div>{code(field)} found. Every row has a value.</div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {otherColumns.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Other columns in your file, not used in the message:{' '}
          {otherColumns.map((c, i) => (
            <span key={c}>
              {i > 0 && ', '}
              {code(c)}
            </span>
          ))}
          .
        </p>
      )}
    </section>
  );
}

export function FindRecipients({ campaignId, review, columns, collapseFirst }: { campaignId: number; review: RecipientsReview; columns: string[]; collapseFirst?: boolean }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ q: string; rows: RecipientRow[] } | null>(null);
  async function find(e: FormEvent) {
    e.preventDefault();
    const query = q.trim();
    if (!query) return setFound(null);
    const { rows } = await api<RecipientRowsPage>('GET', `/api/campaigns/${campaignId}/recipients/rows?q=${encodeURIComponent(query)}`);
    setFound({ q: query, rows });
  }
  const [showFirst, setShowFirst] = useState(false);
  const clear = () => (setFound(null), setQ(''), document.getElementById('find')?.focus());
  return (
    <section aria-labelledby="peek" className="space-y-3">
      <h2 id="peek" className="font-sans text-xl font-semibold">
        Check a few recipients
      </h2>
      <form className="flex flex-wrap items-end gap-2" role="search" onSubmit={(e) => void find(e)}>
        <div className="max-w-sm grow">
          <label className="block font-semibold" htmlFor="find">
            Find a recipient
          </label>
          <p className="text-sm text-muted-foreground" id="find-hint">
            Email address or row number
          </p>
          <Input id="find" type="search" aria-describedby="find-hint" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Button variant="outline" type="submit">
          <SearchIcon aria-hidden="true" />
          Find
        </Button>
      </form>
      {/* The result line is the status for search (accessibility.md). */}
      <p className="text-sm" role="status">
        {found &&
          (found.rows.length
            ? `${plural(found.rows.length, 'row matches', 'rows match')} "${found.q}". `
            : /^\d+$/.test(found.q)
              ? `${review.filename} has no row ${found.q}. `
              : `No row in ${review.filename} has the address "${found.q}". Check the spelling. `)}
        {found && (
          <button type="button" className="text-primary underline underline-offset-3" onClick={clear}>
            Clear search
          </button>
        )}
      </p>
      {found ? (
        found.rows.length > 0 && (
          <RowsTable caption={`Rows matching "${found.q}", with their status. Row numbers match your spreadsheet.`} captionHidden rows={found.rows} columns={columns} status />
        )
      ) : (
        <>
          {/* At 320 the long table waits behind its button (DESIGN.md "Review panel"). */}
          {collapseFirst && (
            <Button type="button" variant="outline" size="sm" className="sm:hidden" aria-expanded={showFirst} aria-controls="first-rows" onClick={() => setShowFirst((v) => !v)}>
              {showFirst ? 'Hide the first 5 recipients' : 'View the first 5 recipients'}
            </Button>
          )}
          <div id="first-rows" className={collapseFirst && !showFirst ? 'max-sm:hidden' : undefined}>
            <RowsTable
              caption={`First ${Math.min(5, review.firstRows.length)} of ${plural(review.counts.willReceive, 'recipient', 'recipients')}, with the columns your message uses. Row numbers match your spreadsheet: row 1 is the header.`}
              rows={review.firstRows}
              columns={columns}
            />
          </div>
        </>
      )}
      <p className="text-sm text-muted-foreground">Searches every row in your file.{found ? '' : ' Before searching, this shows the first 5 recipients.'}</p>
    </section>
  );
}
