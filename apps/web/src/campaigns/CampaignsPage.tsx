import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  CAMPAIGN_SORTS,
  type CampaignListItem,
  type CampaignListPage,
  type CampaignSort,
  type CampaignStatusFilter,
} from '@postwoman/contracts';
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, CircleAlertIcon, IdCardIcon, InfoIcon, PlusIcon } from 'lucide-react';
import { Alert, AlertDescription, alertVariants } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { kept } from '../api.js';
import { load } from '../warm.js';
import { Page } from '../shell.js';
import { CampaignActions } from './CampaignActions.js';
import { CampaignStamp } from './CampaignStamp.js';
import { CreateCampaignDialog } from './CreateCampaignDialog.js';
import { STATUS_LABEL, StatusBadge } from './StatusBadge.js';

// J8 and wireframe 04 (S-020), in Envelope (ux/redesign/envelope/list.html, D-117 (2)) on the marigold field
// (ux/redesign/flourish/BUILD.md: c/list.html with b/list.html's stamps).
// Legacy: legacy/frontend/src/components/dashboard/campaigns/Campaigns.tsx.

// D-117 (2): Needs attention is "sent with problems" (plus halted and stopped, which S-055/S-057 bring).
const FILTERS: { value: CampaignStatusFilter | ''; label: string }[] = [
  { value: '', label: 'All statuses' },
  { value: 'attention', label: 'Needs attention' },
  ...(['draft', 'scheduled', 'sending', 'sent'] as const).map((s) => ({ value: s, label: STATUS_LABEL[s] })),
];
const SORT_LABEL: Record<CampaignSort, string> = {
  created_desc: 'Newest created first',
  created_asc: 'Oldest created first',
  sent_desc: 'Most recently sent first',
  sent_asc: 'Least recently sent first',
};

const SEARCH_DELAY_MS = 300; // legacy Campaigns.tsx:307-311

const sgt = (iso: string, withYear = true) =>
  new Intl.DateTimeFormat('en-SG', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(withYear && { year: 'numeric' }),
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Singapore',
  })
    .format(new Date(iso))
    .replace(',', '') + ' SGT'; // "Sun 18 Oct 2026, 10:42 am SGT"

function SentCell({ c }: { c: CampaignListItem }) {
  if (c.status === 'scheduled' && c.scheduledAt) return <>Starts {sgt(c.scheduledAt, false)}</>;
  // While sending, when it started; once Sent, when it finished (campaign-list.html rows 3 and 6, D-102).
  if (c.status === 'sending' && c.sentAt) return <>Started {sgt(c.sentAt, false)}</>;
  const at = c.status === 'sent' && c.finishedAt ? c.finishedAt : c.sentAt;
  if (at) return <><Prefix>Sent </Prefix>{sgt(at)}</>;
  return <>Not sent</>;
}

/** "Created " and "Sent " before a date when the table stacks under 64rem, where there is no column head (D-117 (2)). */
const Prefix = ({ children }: { children: string }) => <span className="lg:hidden">{children}</span>;

export function CampaignsPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const status = (FILTERS.some((f) => f.value === params.get('status')) ? params.get('status') : '') as CampaignStatusFilter | '';
  const sort = (CAMPAIGN_SORTS as readonly string[]).includes(params.get('sort') ?? '') ? (params.get('sort') as CampaignSort) : 'created_desc';
  const page = Math.max(1, Number(params.get('page')) || 1);

  const query = new URLSearchParams({ sort, page: String(page) });
  if (q.trim()) query.set('q', q.trim());
  if (status) query.set('status', status);
  const path = `/api/campaigns?${query}`;
  const [data, setData] = useState(() => (kept.get(path) as CampaignListPage | undefined) ?? null);
  // The request `data` answers: the rows dim only while they belong to another search, sort or page, not on a refresh.
  const [shownPath, setShownPath] = useState(path);
  // Whether `data` was fetched with a search or filter: "first use" is judged on the data's own query,
  // so clearing filters doesn't flash the first-use screen (and drop focus) before the new list arrives.
  const [dataFiltered, setDataFiltered] = useState(!!q.trim() || !!status);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState(q);
  const [creating, setCreating] = useState(false);
  const createButton = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const summaryRef = useRef<HTMLParagraphElement>(null);
  const [focusSummary, setFocusSummary] = useState(false);
  // "Deleted <name>." (list.html deleted): focus goes here, since the row it came from is gone.
  const [deleted, setDeleted] = useState('');
  const deletedRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (deleted) deletedRef.current?.focus();
  }, [deleted]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setSlow(false);
    // "Loading campaigns…" only after a second (wireframe 04, same rule as J13).
    const t = setTimeout(() => live && setSlow(true), 1000);
    load<CampaignListPage>(path)
      .then(
        (d) => live && (setData(d), setShownPath(path), setDataFiltered(!!q.trim() || !!status), setFailed(false)),
        () => live && setFailed(true),
      )
      .finally(() => {
        clearTimeout(t);
        if (live) setLoading(false);
      });
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, status, sort, page, attempt]);

  useEffect(() => {
    if (focusSummary && !loading) {
      summaryRef.current?.focus();
      setFocusSummary(false);
    }
  }, [focusSummary, loading]);

  // Any control change goes back to page 1; everything lives in the URL, so Back and reload keep it.
  const update = (changes: Record<string, string>, keepPage = false) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!keepPage) next.delete('page');
    setParams(next);
  };
  useEffect(() => {
    if (search === q) return;
    const t = setTimeout(() => update({ q: search }), SEARCH_DELAY_MS);
    return () => clearTimeout(t);
  }, [search]); // only typing restarts the timer

  // The last row of a later page: step back a page rather than show an empty one.
  const onDeleted = (name: string, rows: number) => {
    setDeleted(name);
    if (rows === 1 && page > 1) update({ page: String(page - 1) }, true);
    else setAttempt((a) => a + 1);
  };
  const openCreate = (button: HTMLButtonElement) => {
    createButton.current = button;
    setCreating(true);
  };
  const createAction = (
    <Button type="button" size="lg" onClick={(e) => openCreate(e.currentTarget)}>
      <PlusIcon aria-hidden="true" />
      Create campaign
    </Button>
  );

  const firstUse = data && data.total === 0 && !dataFiltered;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const describe = `${q.trim() ? ` matching "${q.trim()}"` : ''}${status ? ` with status ${FILTERS.find((f) => f.value === status)!.label}` : ''}`;
  // One polite status for the count and for "no results", so both are heard (wireframe 04 frame 5).
  const summary = !data || firstUse
    ? ''
    : data.items.length
      ? `Showing ${(page - 1) * data.pageSize + 1} to ${(page - 1) * data.pageSize + data.items.length} of ${data.total} ${data.total === 1 ? 'campaign' : 'campaigns'}${describe}`
      : `No campaigns match${q.trim() ? ` "${q.trim()}"` : ''}${status ? ` with status ${FILTERS.find((f) => f.value === status)!.label}` : ''}.`;

  const noMatch = !!data && !firstUse && !data.items.length && !failed;
  const clear = (
    <Button
      type="button"
      variant="link"
      className="mt-1 font-semibold"
      onClick={() => {
        setSearch('');
        update({ q: '', status: '' });
        searchRef.current?.focus();
      }}
    >
      Clear search and filter
    </Button>
  );
  const status_ = (
    <p className={noMatch ? 'text-base text-foreground' : 'text-sm'} role="status" tabIndex={-1} ref={summaryRef} id="campaigns-caption">
      {loading && slow ? 'Loading campaigns…' : summary}
    </p>
  );

  let results;
  if (failed) {
    results = (
      <Alert variant="danger" role="alert">
        <CircleAlertIcon aria-hidden="true" />
        <AlertDescription>
          <p>We couldn't load your campaigns. Check your connection and try again.</p>
          <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setAttempt((a) => a + 1)}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    );
  } else if (!data) {
    results = (
      <Card aria-hidden="true" className="grid gap-4 p-6">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-4" />
        ))}
      </Card>
    );
  } else if (firstUse) {
    results = (
      <section aria-labelledby="first-h">
        <h2 id="first-h" className="mb-6 text-title">
          No campaigns yet
        </h2>
        {createAction}
      </section>
    );
  } else if (noMatch) {
    results = null; // the note around the status line says so
  } else {
    // Layout: `.clist` in globals.css. Under 64rem the rows stack as a grid (five columns don't fit at 768), so the table
    // keeps its roles explicitly (D-117 (2)).
    results = (
      <>
        <Card className={cn(loading && shownPath !== path && 'opacity-60')} aria-busy={loading || undefined}>
          <table role="table" aria-labelledby="campaigns-caption" className="clist w-full border-collapse">
            <thead role="rowgroup">
              <tr role="row" className="border-b border-border text-sm text-muted-foreground">
                <th role="columnheader" scope="col">
                  Name
                </th>
                <th role="columnheader" scope="col">
                  Status
                </th>
                <th role="columnheader" scope="col">
                  Created
                </th>
                <th role="columnheader" scope="col">
                  Sent
                </th>
                <th role="columnheader" scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {data.items.map((c) => (
                <tr
                  role="row"
                  key={c.id}
                  className="border-b border-border last:border-b-0"
                >
                  <th role="rowheader" scope="row">
                    <CampaignStamp id={c.id} cancelled={c.status === 'sent'} />
                    <Link
                      to={`/campaigns/${c.id}`}
                      className="text-foreground underline decoration-input underline-offset-[0.2em] transition-colors duration-(--dur-micro) hover:text-primary hover:decoration-primary"
                    >
                      {c.name}
                    </Link>
                    {/* F2: the campaign's type under its name (ADR 0006; the create dialog offers it from S-144). */}
                    {c.kind === 'singpass' && (
                      <span className="mt-0.5 flex items-center gap-1.5 text-sm font-normal text-muted-foreground">
                        <IdCardIcon className="size-3.5" aria-hidden="true" />
                        Singpass-verified email
                      </span>
                    )}
                  </th>
                  <td role="cell">
                    <StatusBadge status={c.status} problems={c.problems} stopping={c.stopping} />
                  </td>
                  <td role="cell" className="text-sm text-muted-foreground">
                    <Prefix>Created </Prefix>
                    {sgt(c.createdAt)}
                  </td>
                  <td role="cell" className="text-sm text-muted-foreground">
                    <SentCell c={c} />
                  </td>
                  <td role="cell">
                    <CampaignActions campaign={c} onDeleted={(name) => onDeleted(name, data.items.length)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        {pages > 1 && (
          <nav aria-label="Pages of campaigns" className="mt-4 flex flex-wrap items-center gap-4 text-muted-foreground">
            <Button
              type="button"
              variant="outline"
              size="sm"
              unavailable={page <= 1}
              aria-disabled={page <= 1 || undefined}
              onClick={() => page > 1 && (update({ page: String(page - 1) }, true), setFocusSummary(true))}
            >
              <ChevronLeftIcon aria-hidden="true" />
              Previous page
            </Button>
            <span className="text-sm whitespace-nowrap">
              Page {page} of {pages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              unavailable={page >= pages}
              aria-disabled={page >= pages || undefined}
              onClick={() => page < pages && (update({ page: String(page + 1) }, true), setFocusSummary(true))}
            >
              Next page
              <ChevronRightIcon aria-hidden="true" />
            </Button>
          </nav>
        )}
      </>
    );
  }

  const tools = data && !firstUse && (
    <form
      role="search"
      className="grid gap-4 sm:grid-cols-[minmax(0,24rem)_minmax(0,14rem)_minmax(0,16rem)]"
      onSubmit={(e) => (e.preventDefault(), update({ q: search }))}
    >
      <div>
        <Label htmlFor="campaign-search" className="mb-1 text-sm font-normal">
          Search by campaign name
        </Label>
        <Input id="campaign-search" type="search" ref={searchRef} value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div>
        <Label htmlFor="campaign-status" className="mb-1 text-sm font-normal">
          Status
        </Label>
        <NativeSelect id="campaign-status" value={status} onChange={(e) => update({ status: e.target.value })}>
          {FILTERS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div>
        <Label htmlFor="campaign-sort" className="mb-1 text-sm font-normal">
          Sort by
        </Label>
        <NativeSelect id="campaign-sort" value={sort} onChange={(e) => update({ sort: e.target.value })}>
          {CAMPAIGN_SORTS.map((s) => (
            <option key={s} value={s}>
              {SORT_LABEL[s]}
            </option>
          ))}
        </NativeSelect>
      </div>
    </form>
  );
  const note = (
    <>
      {deleted && (
        <p role="status" tabIndex={-1} ref={deletedRef} className="mb-2 flex items-center gap-2 font-semibold">
          <CheckIcon className="size-4" aria-hidden="true" />
          Deleted {deleted}.
        </p>
      )}
      {/* The status line stays one element, so it's heard; with no results it's the note (list.html #nomatch). */}
      <div className={noMatch ? alertVariants({ variant: 'info' }) : 'pb-2'}>
        {noMatch && <InfoIcon aria-hidden="true" />}
        <div className="col-start-2">
          {status_}
          {noMatch && clear}
        </div>
      </div>
    </>
  );

  return (
    <Page
      title="Campaigns"
      action={!firstUse && createAction}
      field="marigold"
      full={!!firstUse}
      tools={tools}
      note={note}
      // With no results there is no table to lean on, so he stands on the field's own edge (and goes when it's narrow).
      postie={<i className={cn('postie', firstUse ? 'postie--parcel' : 'postie--lean', noMatch && '-bottom-10 max-[52rem]:hidden')} />}
    >
      {results}
      <CreateCampaignDialog
        open={creating}
        onClose={() => {
          setCreating(false);
          createButton.current?.focus();
        }}
      />
    </Page>
  );
}
