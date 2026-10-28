import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  CAMPAIGN_SORTS,
  type CampaignListItem,
  type CampaignListPage,
  type CampaignSort,
  type CampaignStatus,
  type CampaignStatusFilter,
} from '@postwoman/contracts';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  CirclePauseIcon,
  ClockIcon,
  LockIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  SendIcon,
  SquareIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { api } from '../api.js';
import { Page } from '../shell.js';
import { CreateCampaignDialog } from './CreateCampaignDialog.js';

// J8 and wireframe 04 (S-020). Legacy: legacy/frontend/src/components/dashboard/campaigns/Campaigns.tsx.

const STATUS_LABEL: Record<CampaignStatus, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  sending: 'Sending',
  stopped: 'Stopped',
  halted: 'Halted',
  sent: 'Sent',
};
const FILTERS: { value: CampaignStatusFilter | ''; label: string }[] = [
  { value: '', label: 'All statuses' },
  { value: 'attention', label: 'Needs attention' },
  ...(['draft', 'scheduled', 'sending', 'sent', 'stopped', 'halted'] as const).map((s) => ({ value: s, label: STATUS_LABEL[s] })),
];
const SORT_LABEL: Record<CampaignSort, string> = {
  created_desc: 'Newest created first',
  created_asc: 'Oldest created first',
  sent_desc: 'Most recently sent first',
  sent_asc: 'Least recently sent first',
};
const TYPE_LABEL = { standard: 'Email', protected: 'Password-protected email' } as const;
// Badges are icon + word (visual-design §2, 1.4.1).
const STATUS_LOOK: Record<CampaignStatus, { variant: 'neutral' | 'scheduled' | 'progress' | 'success' | 'danger'; icon: LucideIcon }> = {
  draft: { variant: 'neutral', icon: PencilIcon },
  stopped: { variant: 'neutral', icon: SquareIcon },
  scheduled: { variant: 'scheduled', icon: ClockIcon },
  sending: { variant: 'progress', icon: SendIcon },
  sent: { variant: 'success', icon: CircleCheckIcon },
  halted: { variant: 'danger', icon: CirclePauseIcon },
};

function StatusBadges({ status }: { status: CampaignStatus }) {
  const { variant, icon: Icon } = STATUS_LOOK[status];
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      <Badge variant={variant}>
        <Icon aria-hidden="true" />
        {STATUS_LABEL[status]}
      </Badge>
      {(status === 'halted' || status === 'stopped') && (
        <Badge variant="warning">
          <TriangleAlertIcon aria-hidden="true" />
          Needs attention
        </Badge>
      )}
    </span>
  );
}

/** The flat envelope for empty states (§1 Imagery): decorative. */
function Envelope() {
  return (
    <svg width="120" height="84" viewBox="0 0 120 84" aria-hidden="true" focusable="false" className="mb-6">
      <rect x="4" y="10" width="112" height="70" rx="6" fill="#ead9bc" />
      <path d="M4 16 60 50l56-34" fill="none" stroke="#d6c19c" strokeWidth="3" strokeLinejoin="round" />
      <rect x="84" y="18" width="22" height="26" rx="1" fill="#c8402a" />
      <rect x="84" y="18" width="22" height="26" rx="1" fill="none" stroke="#ead9bc" strokeWidth="3" strokeDasharray="0 4.1" strokeLinecap="round" />
      <circle cx="80" cy="28" r="12" fill="none" stroke="#1f2f5c" strokeWidth="2.5" />
    </svg>
  );
}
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
    .replace(',', ''); // "Sun 18 Oct 2026, 10:42 am"

function SentCell({ c }: { c: CampaignListItem }) {
  if (c.status === 'scheduled' && c.scheduledAt) return <>Scheduled for {sgt(c.scheduledAt, false)}</>;
  // While sending, when it started; once Sent, when it finished (campaign-list.html rows 3 and 6, D-102).
  if (c.status === 'sending' && c.sentAt) return <>Started {sgt(c.sentAt, false)}</>;
  if (c.status === 'sent' && c.finishedAt) return <>{sgt(c.finishedAt)}</>;
  if (c.sentAt) return <>{sgt(c.sentAt)}</>;
  return (
    <>
      <span aria-hidden="true" className="text-muted-foreground">–</span>
      <span className="sr-only">Not sent</span>
    </>
  );
}

export function CampaignsPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const status = (FILTERS.some((f) => f.value === params.get('status')) ? params.get('status') : '') as CampaignStatusFilter | '';
  const sort = (CAMPAIGN_SORTS as readonly string[]).includes(params.get('sort') ?? '') ? (params.get('sort') as CampaignSort) : 'created_desc';
  const page = Math.max(1, Number(params.get('page')) || 1);

  const [data, setData] = useState<CampaignListPage | null>(null);
  // Whether `data` was fetched with a search or filter: "first use" is judged on the data's own query,
  // so clearing filters doesn't flash the first-use screen (and drop focus) before the new list arrives.
  const [dataFiltered, setDataFiltered] = useState(false);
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

  useEffect(() => {
    let live = true;
    setLoading(true);
    setSlow(false);
    // "Loading campaigns…" only after a second (wireframe 04, same rule as J13).
    const t = setTimeout(() => live && setSlow(true), 1000);
    const query = new URLSearchParams({ sort, page: String(page) });
    if (q.trim()) query.set('q', q.trim());
    if (status) query.set('status', status);
    api<CampaignListPage>('GET', `/api/campaigns?${query}`)
      .then(
        (d) => live && (setData(d), setDataFiltered(!!q.trim() || !!status), setFailed(false)),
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

  const openCreate = (button: HTMLButtonElement) => {
    createButton.current = button;
    setCreating(true);
  };
  const createAction = (
    <Button type="button" onClick={(e) => openCreate(e.currentTarget)}>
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
      <Card aria-hidden="true" className="space-y-3 p-4">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-8" />
        ))}
      </Card>
    );
  } else if (firstUse) {
    results = (
      <Card className="flex flex-col items-center px-6 py-16 text-center">
        <Envelope />
        <h2 className="text-[1.75rem] leading-9">Your campaigns will appear here</h2>
        <p className="mt-2 mb-6 max-w-md text-muted-foreground">Create your first campaign to send an email to a list or a file of recipients.</p>
        {createAction}
      </Card>
    );
  } else if (!data.items.length) {
    results = (
      <div>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setSearch('');
            update({ q: '', status: '' });
            searchRef.current?.focus();
          }}
        >
          Clear search and filters
        </Button>
      </div>
    );
  } else {
    results = (
      <>
        {/* Scrolls sideways inside its card on narrow screens (1.4.10); focusable so keyboards can scroll. */}
        <Card
          role="region"
          aria-labelledby="campaigns-caption"
          aria-busy={loading || undefined}
          tabIndex={0}
          className={cn('relative overflow-x-auto', loading && 'opacity-60')}
        >
          <Table className="min-w-[48rem]">
            <TableCaption id="campaigns-caption" className="sr-only">
              Your campaigns, {SORT_LABEL[sort].toLowerCase()}
            </TableCaption>
            <TableHeader>
              <tr>
                <TableHead scope="col">Name</TableHead>
                <TableHead scope="col">Type</TableHead>
                <TableHead scope="col">Status</TableHead>
                <TableHead scope="col">Created</TableHead>
                <TableHead scope="col">Sent</TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {data.items.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="min-w-56">
                    <Link to={`/campaigns/${c.id}`} className="font-semibold text-primary underline underline-offset-3">
                      {c.name}
                    </Link>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {c.kind === 'protected' ? (
                      <span className="inline-flex items-center gap-1.5">
                        <LockIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                        {TYPE_LABEL.protected}
                      </span>
                    ) : (
                      TYPE_LABEL.standard
                    )}
                  </TableCell>
                  <TableCell>
                    <StatusBadges status={c.status} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">{sgt(c.createdAt)}</TableCell>
                  <TableCell className="tabular-nums">
                    <SentCell c={c} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
        {pages > 1 && (
          <nav aria-label="Pages of campaigns" className="mt-4 flex flex-wrap items-center gap-3">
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
            <span className="text-sm whitespace-nowrap tabular-nums">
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

  return (
    <Page title="Campaigns" action={!firstUse && createAction}>
      {data && !firstUse && (
        <form role="search" className="mb-4 flex flex-wrap items-end gap-4" onSubmit={(e) => (e.preventDefault(), update({ q: search }))}>
          <div className="min-w-64 flex-1">
            <Label htmlFor="campaign-search" className="mb-1">
              Search by campaign name
            </Label>
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input id="campaign-search" type="search" ref={searchRef} value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
            </div>
          </div>
          <div className="w-52">
            <Label htmlFor="campaign-status" className="mb-1">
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
          <div className="w-64">
            <Label htmlFor="campaign-sort" className="mb-1">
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
      )}
      <p className="mb-3 text-sm text-muted-foreground" role="status" tabIndex={-1} ref={summaryRef}>
        {loading && slow ? 'Loading campaigns…' : summary}
      </p>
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

