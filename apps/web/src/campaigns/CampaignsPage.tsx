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
import { api } from '../api.js';
import { Page } from '../routes.js';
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
  if (c.sentAt) return <>{sgt(c.sentAt)}</>;
  return (
    <>
      <span aria-hidden="true">–</span>
      <span className="visually-hidden">Not sent</span>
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
        (d) => live && (setData(d), setFailed(false)),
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
    <button type="button" className="primary" onClick={(e) => openCreate(e.currentTarget)}>
      Create campaign
    </button>
  );

  const filtered = !!q.trim() || !!status;
  const firstUse = data && data.total === 0 && !filtered;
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
      <div role="alert">
        <p>We couldn't load your campaigns. Check your connection and try again.</p>
        <button type="button" onClick={() => setAttempt((a) => a + 1)}>
          Try again
        </button>
      </div>
    );
  } else if (!data) {
    results = (
      <table aria-hidden="true" className="skeleton">
        <tbody>
          {Array.from({ length: 5 }, (_, i) => (
            <tr key={i}>
              <td colSpan={5}>&nbsp;</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  } else if (firstUse) {
    results = (
      <div className="empty">
        <h2>Your campaigns will appear here</h2>
        <p>Create your first campaign to send an email to a list or a file of recipients.</p>
        {createAction}
      </div>
    );
  } else if (!data.items.length) {
    results = (
      <div>
        <button
          type="button"
          onClick={() => {
            setSearch('');
            update({ q: '', status: '' });
            searchRef.current?.focus();
          }}
        >
          Clear search and filters
        </button>
      </div>
    );
  } else {
    results = (
      <>
        <div
          role="region"
          aria-labelledby="campaigns-caption"
          aria-busy={loading || undefined}
          tabIndex={0}
          className={`table-region${loading ? ' dimmed' : ''}`}
        >
          <table>
            <caption id="campaigns-caption">Your campaigns, {SORT_LABEL[sort].toLowerCase()}</caption>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Type</th>
                <th scope="col">Status</th>
                <th scope="col">Created</th>
                <th scope="col">Sent</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link to={`/campaigns/${c.id}/message`}>{c.name}</Link>
                  </td>
                  <td>{TYPE_LABEL[c.kind]}</td>
                  <td>
                    {STATUS_LABEL[c.status]}
                    {(c.status === 'halted' || c.status === 'stopped') && <span className="badge"> Needs attention</span>}
                  </td>
                  <td>{sgt(c.createdAt)}</td>
                  <td>
                    <SentCell c={c} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <nav aria-label="Pages of campaigns" className="pager">
            <button
              type="button"
              aria-disabled={page <= 1 || undefined}
              onClick={() => page > 1 && (update({ page: String(page - 1) }, true), setFocusSummary(true))}
            >
              Previous page
            </button>
            <span>
              Page {page} of {pages}
            </span>
            <button
              type="button"
              aria-disabled={page >= pages || undefined}
              onClick={() => page < pages && (update({ page: String(page + 1) }, true), setFocusSummary(true))}
            >
              Next page
            </button>
          </nav>
        )}
      </>
    );
  }

  return (
    <Page title="Campaigns">
      <p>{!firstUse && createAction}</p>
      {data && !firstUse && (
        <form role="search" className="controls" onSubmit={(e) => (e.preventDefault(), update({ q: search }))}>
          <div>
            <label htmlFor="campaign-search">Search by campaign name</label>
            <input id="campaign-search" type="search" ref={searchRef} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div>
            <label htmlFor="campaign-status">Status</label>
            <select id="campaign-status" value={status} onChange={(e) => update({ status: e.target.value })}>
              {FILTERS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="campaign-sort">Sort by</label>
            <select id="campaign-sort" value={sort} onChange={(e) => update({ sort: e.target.value })}>
              {CAMPAIGN_SORTS.map((s) => (
                <option key={s} value={s}>
                  {SORT_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
        </form>
      )}
      <p className="summary" role="status" tabIndex={-1} ref={summaryRef}>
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

