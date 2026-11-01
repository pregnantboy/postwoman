import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { CircleCheckIcon, CircleXIcon, DownloadIcon, SearchIcon, TriangleAlertIcon } from 'lucide-react';
import type { DownloadKind, FieldCheck, InvalidReason, RecipientRow, RecipientRowsPage, RecipientsReview, ReviewCounts } from '@postwoman/contracts';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Breakable } from '../campaigns/Breakable.js';
import { FieldChip } from '../campaigns/Envelope.js';
import { api } from '../api.js';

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
  // Field and column names as field chips, breaking after underscores (recipients.html #review-missing, UX-39 L1).
  const code = (s: string) => (
    <FieldChip wrap>
      <Breakable text={s} />
    </FieldChip>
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
