import { useEffect, useState, type FormEvent } from 'react';
import { InfoIcon } from 'lucide-react';
import type { OpensFilter, OpensPage } from '@postwoman/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { api } from '../api.js';
import { useDraft } from './CampaignLayout.js';
import { dayWords } from './Singpass.js';

// "Opened" on a Singpass-verified campaign's status page (S-151, UX-74 singpass-opens.html; ADR 0006 §6a, D-188, D-190,
// D-191). The count in every stage; the per-email list and its download only while the emails exist (30 days after the
// last run). An open is a Singpass login that showed the message, once per person; inbox opens never count. Never an
// NRIC, FIN, link or message here.

const n = (x: number) => x.toLocaleString('en');
const POLL_MS = 5_000;
/** "25 Nov 2026, 8:14 am SGT", exact to the minute (D-188). */
const when = (iso: string) => {
  const t = new Intl.DateTimeFormat('en-SG', { timeZone: 'Asia/Singapore', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso));
  return `${t.replace(/\s*([ap])\.?m\.?$/i, (_, m: string) => ` ${m.toLowerCase()}m`)} SGT`;
};
/** "24 Dec 2026" in SGT. */
const sgtDay = (iso: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Singapore', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
const FILTERS: [OpensFilter, string][] = [
  ['everyone', 'Everyone'],
  ['opened', 'Opened'],
  ['not_opened', 'Not opened'],
];

export function Opened({ sending }: { sending: boolean }) {
  const { draft } = useDraft();
  const [page, setPage] = useState<OpensPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<OpensFilter>('everyone');
  const [q, setQ] = useState('');
  const [find, setFind] = useState('');
  const [cursor, setCursor] = useState<{ after?: number; before?: number }>({});

  useEffect(() => {
    let live = true;
    const load = () => {
      const p = new URLSearchParams({ filter, ...(q && { q }), ...(cursor.after && { after: String(cursor.after) }), ...(cursor.before && { before: String(cursor.before) }) });
      api<OpensPage>('GET', `/api/campaigns/${draft.id}/opens?${p}`).then(
        (x) => live && (setPage(x), setFailed(false)),
        () => live && setFailed(true),
      );
    };
    load();
    // While sending, with the status page's 5-second update (UX-74 `sending`).
    const timer = sending ? setInterval(load, POLL_MS) : undefined;
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [draft.id, filter, q, cursor.after, cursor.before, sending]);

  if (!page) return failed ? <p>We couldn’t load who opened. Check your connection, then reload the page.</p> : null;
  const until = draft.singpass?.openUntil;
  const expired = !!until && until < new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
  const list = page.list;
  const pick = (f: OpensFilter) => (setFilter(f), setCursor({}));
  const search = (e: FormEvent) => (e.preventDefault(), setQ(find.trim()), setCursor({}));

  return (
    <section aria-labelledby="opened-h" className="space-y-4 rounded-lg border border-border bg-card p-6 max-sm:p-4">
      <h2 id="opened-h" className="text-section font-semibold">
        Opened
      </h2>
      <p className="m-0">
        <strong className="text-5xl font-bold tabular-nums max-sm:text-4xl">{n(page.opened)}</strong>{' '}
        <span className="text-xl font-semibold">
          {sending ? `opened so far, of ${n(page.sent)} sent so far` : expired ? `of ${n(page.sent)} opened before the messages expired` : `of ${n(page.sent)} opened`}
        </span>
      </p>
      <p className="m-0">
        {sending
          ? 'It updates as sending goes on and as people open.'
          : expired
            ? `The messages expired at the end of ${dayWords(until!)}. Nobody can open them now. Emails are removed 30 days after sending, so the list of who opened is gone.`
            : !list
              ? `Emails are removed 30 days after sending, so the list of who opened is gone. People can still open their message until the end of ${until ? dayWords(until) : ''}, and this count keeps updating.`
              : page.stoppedAt
              ? `Sending stopped at ${when(page.stoppedAt).replace(/^(.*), (.*) SGT$/, '$2 SGT on $1')}. People who got the email can still open their message until the end of ${until ? dayWords(until) : ''}. ${n(page.openedAfterStop ?? 0)} opened after you stopped.`
              : page.opened === 0
                ? 'Nobody has opened theirs yet. This updates as people do.'
                : `People can open their message until the end of ${until ? dayWords(until) : ''}.`}
      </p>
      <p className="m-0 text-sm text-muted-foreground">
        Opened means the person logged in with Singpass and saw their message. Each person counts once, at their first open. Opening the email in their inbox doesn’t count.
      </p>

      {!list ? (
        <Alert>
          <InfoIcon aria-hidden="true" />
          <AlertDescription>
            Postman removes recipients’ emails 30 days after sending, with the rest of the delivery report. The count of who opened stays with the campaign.
          </AlertDescription>
        </Alert>
      ) : (
        <>
          {page.emailsRemovedAt && (
            <Alert>
              <InfoIcon aria-hidden="true" />
              <AlertDescription>
                <strong>Emails are removed 30 days after sending, on {sgtDay(page.emailsRemovedAt)}.</strong> After that you’ll see the count only. Download the list before then if you need it.
              </AlertDescription>
            </Alert>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
              {FILTERS.map(([f, label]) => (
                <Button key={f} type="button" variant="outline" size="sm" aria-pressed={filter === f} className={cn(filter === f && 'border-2 border-primary bg-accent')} onClick={() => pick(f)}>
                  {label} <span className="font-normal tabular-nums">{n(list.counts[f === 'not_opened' ? 'notOpened' : f])}</span>
                </Button>
              ))}
            </div>
            <form role="search" onSubmit={search} className="flex gap-2">
              <Input type="email" aria-label="Find an email address" placeholder="Find an email address" value={find} onChange={(e) => setFind(e.target.value)} className="w-64 max-sm:w-full" />
              <Button type="submit" variant="outline" size="sm">
                Find
              </Button>
            </form>
          </div>
          <div className="overflow-hidden rounded-lg border border-border">
            <table role="table" className="w-full text-sm">
              <caption className="sr-only">Who opened their message</caption>
              <thead role="rowgroup" className="bg-muted text-left max-sm:sr-only">
                <tr role="row">
                  <th role="columnheader" scope="col" className="px-4 py-3 font-normal">Email</th>
                  <th role="columnheader" scope="col" className="px-4 py-3 font-normal">Opened</th>
                  <th role="columnheader" scope="col" className="px-4 py-3 font-normal">First opened</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {list.rows.map((r) => (
                  <tr key={r.rowNo} role="row" className="border-t border-border max-sm:grid max-sm:gap-1 max-sm:p-3">
                    <td role="cell" className="px-4 py-3 break-all max-sm:p-0">{r.email}</td>
                    <td role="cell" className="px-4 py-3 max-sm:p-0">
                      {r.firstOpenedAt ? <span className="rounded-full border border-success bg-success-muted px-2 py-0.5 font-semibold text-success">Opened</span> : 'Not opened'}
                    </td>
                    <td role="cell" className="px-4 py-3 tabular-nums max-sm:p-0">{r.firstOpenedAt ? when(r.firstOpenedAt) : <span aria-label="Not opened">–</span>}</td>
                  </tr>
                ))}
                {!list.rows.length && (
                  <tr role="row">
                    <td role="cell" colSpan={3} className="px-4 py-3">
                      {q ? `No one with the address ${q} got this email.` : 'Nobody here yet.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end gap-2">
            {list.hasPrevious && (
              <Button type="button" variant="outline" size="sm" onClick={() => setCursor({ before: list.rows[0]!.rowNo })}>
                Previous page
              </Button>
            )}
            {list.hasNext && list.rows.length > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={() => setCursor({ after: list.rows.at(-1)!.rowNo })}>
                Next page
              </Button>
            )}
          </div>
          <p className="m-0">
            <Button asChild variant="outline">
              <a href={`/api/campaigns/${draft.id}/opens.csv?filter=${filter}`}>Download this list (CSV)</a>
            </Button>
            <span className="mt-2 block text-sm text-muted-foreground">Email, opened or not, and first-opened time only. No NRICs, FINs, links or messages.</span>
          </p>
        </>
      )}
    </section>
  );
}
