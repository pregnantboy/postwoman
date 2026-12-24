import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ChevronLeftIcon, ChevronRightIcon, CircleAlertIcon, CircleCheckIcon, MinusIcon, PlusIcon, Trash2Icon, UploadIcon } from 'lucide-react';
import type { ListApplyMode, ListDetail, ListImport, ListMembersPage, ListUnsubscribesPage, ListUse } from '@postwoman/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import { api, ApiError } from '../api.js';
import { FieldChip } from '../campaigns/Envelope.js';
import { Page, PageHeading } from '../shell.js';
import { ChangeDialog } from './ChangeDialog.js';
import { n, NameDialog, sgtDate, sgtTime } from './common.js';
import './rows.css';

// A mailing list (S-042; lists.html #detail..#delete-list-busy, UX-68 copy; SA-59 §5, §8, D-155 (1)): who is on
// it and who unsubscribed from it, its columns, the campaigns using it, and Add, Replace all, Remove and Delete.
// On the leaf field (S-170; ux/redesign/flourish/BUILD.md): not drawn, so c/list.html's layout.

const POSTIE = <i className="postie postie--lean" />;

const BACK = (
  <Link to="/lists" className="self-start text-sm text-foreground underline underline-offset-3">
    Back to mailing lists
  </Link>
);

const APPLY_POLL_MS = 1_500;
const REASONS: Record<string, string> = {
  none: 'I don’t want these emails any more',
  never: 'I never signed up for these emails',
  inappropriate: 'The emails are inappropriate',
  spam: 'The emails look like spam',
};

/** "Added 120 recipients. The list now has 4,932." after an apply ends (lists.html #saved). */
function savedLine(mode: ListApplyMode, imp: ListImport, total: number) {
  const d = imp.diff;
  const people = (x: number) => `${n(x)} ${x === 1 ? 'recipient' : 'recipients'}`;
  const did =
    mode === 'add' ? `Added ${people(d?.new ?? 0)}.` : mode === 'remove' ? `Removed ${people((d?.changed ?? 0) + (d?.unchanged ?? 0))}.` : `Replaced all recipients.`;
  return `${did} The list now has ${n(total)}.`;
}

export function ListPage() {
  const id = Number(useParams().listId);
  const navigate = useNavigate();
  const [list, setList] = useState<ListDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<'members' | 'unsub'>('members');
  const [dialog, setDialog] = useState<null | ListApplyMode | 'rename' | 'delete'>(null);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const [version, setVersion] = useState(0); // bumps the members and unsubscribes after a change
  const opener = useRef<HTMLElement | null>(null);

  const load = useCallback(async () => {
    try {
      const l = await api<ListDetail>('GET', `/api/lists/${id}`);
      setList(l);
      setFailed(false);
      return l;
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) navigate('/lists', { replace: true });
      else setFailed(true);
      return null;
    }
  }, [id]);
  useEffect(() => void load(), [load]);

  // While an apply runs (also after a reload), poll the list; then read the import for how it ended.
  const applying = list?.applying ?? null;
  useEffect(() => {
    if (!applying) return;
    let live = true;
    const t = setInterval(async () => {
      // Read without setting the list until the apply ends: setting it would end this effect mid-poll.
      const l = await api<ListDetail>('GET', `/api/lists/${id}`).catch(() => null);
      if (!live || !l || l.applying) return;
      clearInterval(t);
      const imp = await api<ListImport>('GET', `/api/lists/${id}/imports/${applying.importId}`).catch(() => null);
      if (!live) return;
      setList(l);
      setVersion((v) => v + 1);
      if (imp?.status === 'applied') setSaid({ ok: true, text: savedLine(applying.mode, imp, l.memberCount) });
      else if (imp?.error === 'list_changed') setSaid({ ok: false, text: 'This list changed after your file was checked. Nothing was saved. Check your file again.' });
      else setSaid({ ok: false, text: 'Nothing was saved. Try again in a few minutes.' });
    }, APPLY_POLL_MS);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [applying?.importId]);

  const open = (d: NonNullable<typeof dialog>) => (e: { currentTarget: HTMLElement }) => {
    opener.current = e.currentTarget;
    setSaid(null);
    setDialog(d);
  };
  const close = () => {
    setDialog(null);
    opener.current?.focus();
  };

  if (failed && !list) {
    return (
      <Page title="Mailing list" heading={null} field="leaf" before={BACK} tools={<PageHeading className="text-hero">Mailing list</PageHeading>} note={<></>}>
        <Alert variant="danger" role="alert">
          <CircleAlertIcon aria-hidden="true" />
          <AlertDescription>
            <p>We couldn't load this list. Check your connection and try again.</p>
            <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => void load()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      </Page>
    );
  }
  if (!list) {
    return (
      <Page
        title="Mailing list"
        heading={null}
        field="leaf"
        note={
          <p className="pb-2" role="status">
            Loading the list…
          </p>
        }
      />
    );
  }

  const empty = list.memberCount === 0;
  const actions = !empty && !applying && (
    <div className="mt-4 flex flex-wrap gap-2">
      <Button type="button" onClick={open('add')}>
        <PlusIcon aria-hidden="true" />
        Add recipients
      </Button>
      <Button type="button" variant="outline" onClick={open('replace')}>
        <UploadIcon aria-hidden="true" />
        Replace all recipients
      </Button>
      <Button type="button" variant="outline" onClick={open('remove')}>
        <MinusIcon aria-hidden="true" />
        Remove recipients
      </Button>
    </div>
  );

  return (
    <Page
      title={list.name}
      heading={null}
      field="leaf"
      className="list-page"
      before={BACK}
      tools={
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <PageHeading className="text-hero [overflow-wrap:anywhere]">{list.name}</PageHeading>
            <Button type="button" variant="link" size="sm" className="text-foreground" onClick={open('rename')}>
              Rename<span className="sr-only"> list</span>
            </Button>
          </div>
          {actions}
        </>
      }
      note={
        <>
          {applying && (
            <Alert variant="info" role="status" className="mb-4">
              <Spinner aria-hidden="true" />
              <AlertDescription>
                <strong>Saving your changes to this list…</strong> A large list can take a minute.
              </AlertDescription>
            </Alert>
          )}
          {said &&
            (said.ok ? (
              <p role="status" className="mb-4 flex items-start gap-2 font-semibold">
                <CircleCheckIcon className="mt-1 size-4 shrink-0" aria-hidden="true" />
                {said.text}
              </p>
            ) : (
              // On its own paper: red text on the field is under 4.5:1.
              <Alert variant="danger" role="alert" className="mb-4 font-semibold">
                <CircleAlertIcon aria-hidden="true" />
                <AlertDescription>{said.text}</AlertDescription>
              </Alert>
            ))}
          <section aria-label="Who is on this list" className="grid justify-items-start gap-1 pb-4">
            <span className="text-sm font-semibold">On this list</span>
            {empty ? (
              <>
                <strong className="text-3xl font-bold">Nobody yet</strong>
                {!applying && (
                  <Button type="button" className="mt-2" onClick={open('add')}>
                    <PlusIcon aria-hidden="true" />
                    Add recipients
                  </Button>
                )}
              </>
            ) : (
              <>
                <strong className="list-count text-count font-bold tabular-nums">
                  {n(list.memberCount)} <small className="text-xl font-semibold">{list.memberCount === 1 ? 'recipient' : 'recipients'}</small>
                </strong>
                {list.unsubscribedCount > 0 && <p>{n(list.unsubscribedCount)} unsubscribed</p>}
              </>
            )}
          </section>
        </>
      }
      postie={POSTIE}
    >
      {/* Under 64rem the side (columns, used by, delete) comes after the count and before the members (UX-65 P3); wide, it's the right column. */}
      <div className={cn('list-cols', !empty && 'list-cols--two')}>
        <Side list={list} onDelete={open('delete')} />
        {!empty && (
          <Card className="list-people">
            <People list={list} tab={tab} setTab={setTab} version={version} />
          </Card>
        )}
      </div>

      <NameDialog
        open={dialog === 'rename'}
        title="Rename list"
        initial={list.name}
        submitLabel="Save"
        busyLabel="Saving…"
        onClose={close}
        onSubmit={async (name) => {
          await api('PUT', `/api/lists/${id}/name`, { name });
          await load();
          close();
        }}
      />
      {(dialog === 'add' || dialog === 'replace' || dialog === 'remove') && (
        <ChangeDialog
          open
          mode={dialog}
          list={list}
          onClose={close}
          onApplying={(importId, mode) => {
            setDialog(null);
            setList({ ...list, applying: { importId, mode } });
          }}
        />
      )}
      <DeleteDialog open={dialog === 'delete'} list={list} onClose={close} onDeleted={() => navigate('/lists', { state: { deleted: list.name } })} />
    </Page>
  );
}

/** Recipients and Unsubscribed, as tabs with arrow keys (ARIA tabs pattern). */
function People({ list, tab, setTab, version }: { list: ListDetail; tab: 'members' | 'unsub'; setTab: (t: 'members' | 'unsub') => void; version: number }) {
  const tabs = [
    { key: 'members' as const, label: `Recipients (${n(list.memberCount)})` },
    { key: 'unsub' as const, label: `Unsubscribed (${n(list.unsubscribedCount)})` },
  ];
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const next = tab === 'members' ? 'unsub' : 'members';
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };
  return (
    <>
      <div role="tablist" aria-label="People on this list" className="mb-4 flex gap-6 border-b border-border" onKeyDown={onKey}>
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`tab-${t.key}`}
            aria-controls={`panel-${t.key}`}
            aria-selected={tab === t.key}
            tabIndex={tab === t.key ? 0 : -1}
            onClick={() => setTab(t.key)}
            className="min-h-11 cursor-pointer py-1 font-semibold text-muted-foreground aria-selected:text-foreground aria-selected:shadow-[inset_0_-2px_0_var(--primary)]"
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="panel-members" aria-labelledby="tab-members" hidden={tab !== 'members'}>
        {tab === 'members' && <Members list={list} version={version} />}
      </div>
      <div role="tabpanel" id="panel-unsub" aria-labelledby="tab-unsub" hidden={tab !== 'unsub'}>
        {tab === 'unsub' && <Unsubscribed list={list} version={version} />}
      </div>
    </>
  );
}

const cell = 'text-left text-sm align-baseline'; // padding: .list-table in rows.css
/** A value with no space for 25 characters (a second address, a link) may break anywhere; ordinary words never do. */
const unbroken = (v = '') => /\S{25}/.test(v) && 'list-long';
const Prefix = ({ children }: { children: string }) => <span className="text-muted-foreground sm:hidden">{children}</span>;

function Pager({ label, from, count, total, prev, next }: { label: string; from: number; count: number; total: number; prev?: () => void; next?: () => void }) {
  return (
    <nav aria-label={label} className="mt-4 flex flex-wrap items-center gap-4 text-muted-foreground">
      <Button type="button" variant="outline" size="sm" unavailable={!prev} aria-disabled={!prev || undefined} onClick={prev}>
        <ChevronLeftIcon aria-hidden="true" />
        Previous page
      </Button>
      <span className="text-sm tabular-nums" role="status">
        {count ? `${n(from)} to ${n(from + count - 1)} of ${n(total)}` : ''}
      </span>
      <Button type="button" variant="outline" size="sm" unavailable={!next} aria-disabled={!next || undefined} onClick={next}>
        Next page
        <ChevronRightIcon aria-hidden="true" />
      </Button>
    </nav>
  );
}

function Members({ list, version }: { list: ListDetail; version: number }) {
  const [page, setPage] = useState<ListMembersPage | null>(null);
  const [at, setAt] = useState<{ query: string; from: number }>({ query: '', from: 1 });
  const [find, setFind] = useState('');
  const [found, setFound] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    api<ListMembersPage>('GET', `/api/lists/${list.id}/members${at.query}`).then(
      (p) => live && (setPage(p), setFailed(false)),
      () => live && setFailed(true),
    );
    return () => void (live = false);
  }, [at.query, version]);
  const columns = list.columns.filter((c) => c !== 'recipient');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = find.trim();
    setFound(q || null);
    setAt({ query: q ? `?q=${encodeURIComponent(q)}` : '', from: 1 });
  };
  const size = page?.members.length ?? 0;
  return (
    <>
      <form role="search" onSubmit={submit} className="mb-4 grid max-w-[30rem] gap-1">
        <label htmlFor="member-q" className="text-sm text-muted-foreground">
          Find a recipient
        </label>
        <div className="flex items-center gap-2">
          <Input id="member-q" type="search" placeholder="Email address" value={find} onChange={(e) => setFind(e.target.value)} />
          <Button type="submit" variant="outline" size="sm">
            Find
          </Button>
        </div>
      </form>
      {failed && <p role="alert" className="text-danger">We couldn't load the recipients. Check your connection and try again.</p>}
      {found && page && (
        <p role="status" className="mb-2">
          {size ? `${found} is on this list.` : `${found} isn't on this list.`}{' '}
          <Button type="button" variant="link" className="h-auto p-0 align-baseline" onClick={() => (setFind(''), setFound(null), setAt({ query: '', from: 1 }))}>
            Clear search
          </Button>
        </p>
      )}
      {page && size > 0 && (
        <div className="list-table">
          <table role="table" className="w-full border-collapse">
            <caption className="sr-only">Recipients, newest first</caption>
            <thead role="rowgroup" className="max-sm:hidden">
              <tr role="row" className="border-b border-border bg-muted text-sm text-muted-foreground">
                {['recipient', ...columns, 'Added'].map((c) => (
                  <th key={c} role="columnheader" scope="col" className={cn(cell, 'font-normal')}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {page.members.map((m) => (
                <tr role="row" key={m.recipient} className="border-b border-border last:border-b-0 max-sm:grid max-sm:gap-1">
                  <th role="rowheader" scope="row" className={cn(cell, 'font-semibold [overflow-wrap:anywhere]')}>
                    {m.recipient}
                  </th>
                  {columns.map((c) => (
                    <td key={c} role="cell" className={cn(cell, unbroken(m.params[c]))}>
                      <Prefix>{`${c} `}</Prefix>
                      {m.params[c] ?? ''}
                    </td>
                  ))}
                  <td role="cell" className={cn(cell, 'whitespace-nowrap text-muted-foreground')}>
                    <Prefix>Added </Prefix>
                    {sgtDate(m.addedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {page && !found && (
        <Pager
          label="Pages of recipients"
          from={at.from}
          count={size}
          total={list.memberCount}
          prev={page.prev ? () => setAt({ query: `?before=${page.prev}`, from: Math.max(1, at.from - 50) }) : undefined}
          next={page.next ? () => setAt({ query: `?after=${page.next}`, from: at.from + size }) : undefined}
        />
      )}
    </>
  );
}

function Unsubscribed({ list, version }: { list: ListDetail; version: number }) {
  const [pages, setPages] = useState<(number | undefined)[]>([undefined]); // the `after` of each page seen
  const [page, setPage] = useState<ListUnsubscribesPage | null>(null);
  const after = pages.at(-1);
  useEffect(() => {
    let live = true;
    api<ListUnsubscribesPage>('GET', `/api/lists/${list.id}/unsubscribed${after ? `?after=${after}` : ''}`).then(
      (p) => live && setPage(p),
      () => undefined,
    );
    return () => void (live = false);
  }, [after, version]);
  if (!page) return null;
  if (!page.items.length && pages.length === 1) return <p className="text-muted-foreground">Nobody has unsubscribed from this list.</p>;
  return (
    <>
      <p className="mb-4 max-w-[70ch] text-ink-soft">Campaigns to this list skip them, even if a later upload includes them.</p>
      <div className="list-table">
        <table role="table" className="w-full border-collapse">
          <caption className="sr-only">Unsubscribed, newest first</caption>
          <thead role="rowgroup" className="max-sm:hidden">
            <tr role="row" className="border-b border-border bg-muted text-sm text-muted-foreground">
              {['recipient', 'Unsubscribed', 'From', 'Reason'].map((c) => (
                <th key={c} role="columnheader" scope="col" className={cn(cell, 'font-normal')}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {page.items.map((u) => (
              <tr role="row" key={u.id} className="border-b border-border last:border-b-0 max-sm:grid max-sm:gap-1">
                <th role="rowheader" scope="row" className={cn(cell, 'font-semibold [overflow-wrap:anywhere]')}>
                  {u.recipient}
                </th>
                <td role="cell" className={cell}>
                  <Prefix>Unsubscribed </Prefix>
                  {sgtTime(u.at)}
                </td>
                <td role="cell" className={cell}>
                  <Prefix>From </Prefix>
                  {u.campaign ? <Link to={`/campaigns/${u.campaign.id}`}>{u.campaign.name}</Link> : '–'}
                </td>
                <td role="cell" className={cell}>
                  <Prefix>Reason </Prefix>
                  {u.reason === 'other' ? u.reasonDetail || 'Another reason' : (u.reason && REASONS[u.reason]) || <span className="text-muted-foreground">No reason given</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager
        label="Pages of unsubscribed people"
        from={(pages.length - 1) * 50 + 1}
        count={page.items.length}
        total={list.unsubscribedCount}
        prev={pages.length > 1 ? () => setPages(pages.slice(0, -1)) : undefined}
        next={page.next ? () => setPages([...pages, page.next!]) : undefined}
      />
    </>
  );
}

/** Columns, campaigns using the list, recent sends, dates and Delete (lists.html .side). */
function Side({ list, onDelete }: { list: ListDetail; onDelete: (e: { currentTarget: HTMLElement }) => void }) {
  const h = 'text-base font-semibold';
  return (
    <aside aria-label="About this list" className="list-facts rounded-lg border border-border bg-card">
      <div>
        <h2 className={h}>Columns</h2>
        {list.columns.length ? (
          <p className="flex flex-wrap gap-1">
            {list.columns.map((c) => (
              <FieldChip key={c}>{c}</FieldChip>
            ))}
          </p>
        ) : (
          <p className="text-muted-foreground">None yet</p>
        )}
      </div>
      <div>
        <h2 className={h}>Used by</h2>
        {list.usedBy.length ? (
          <ul className="grid gap-3">
            {list.usedBy.map((u) => (
              <li key={u.id}>
                <Link to={`/campaigns/${u.id}`}>{u.name}</Link>
                <br />
                <UseChip use={u} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">None yet</p>
        )}
        {list.recentCampaigns.length > 0 && (
          <>
            <h2 className={cn(h, 'mt-4')}>Recent campaigns</h2>
            <ul className="grid gap-3">
              {list.recentCampaigns.map((c) => (
                <li key={c.id}>
                  <Link to={`/campaigns/${c.id}`}>{c.name}</Link>
                  <br />
                  <span className="text-sm text-muted-foreground">
                    Sent {sgtDate(c.sentAt)} to {n(c.recipientCount)}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div>
        <dl className="mb-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
          <dt className="text-muted-foreground">Created</dt>
          <dd>{sgtDate(list.createdAt)}</dd>
          <dt className="text-muted-foreground">Updated</dt>
          <dd>{sgtTime(list.updatedAt)}</dd>
        </dl>
        <Button type="button" variant="ghost" size="sm" className="text-danger hover:text-danger" onClick={onDelete}>
          <Trash2Icon aria-hidden="true" />
          Delete list
        </Button>
      </div>
    </aside>
  );
}

function UseChip({ use }: { use: ListUse }) {
  const label = use.status === 'scheduled' ? 'Scheduled' : use.status === 'sending' ? 'Sending' : 'Draft';
  return (
    <span className="text-sm">
      <span className={cn('mt-1 inline-block rounded-full border px-2 font-semibold', use.status === 'draft' ? 'border-border' : 'border-primary text-primary')}>{label}</span>
      {use.scheduledAt && <span className="ml-2 text-muted-foreground">{sgtTime(use.scheduledAt)}</span>}
    </span>
  );
}

/** Delete, or why it can't be deleted yet (lists.html #delete, #delete-blocked, #delete-list-busy). */
function DeleteDialog({ open, list, onClose, onDeleted }: { open: boolean; list: ListDetail; onClose: () => void; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<'busy' | 'failed' | null>(null);
  const [blocking, setBlocking] = useState<ListUse[]>([]);
  useEffect(() => {
    if (!open) return;
    setProblem(null);
    setBusy(false);
    setBlocking(list.usedBy.filter((u) => u.status !== 'draft'));
  }, [open]);
  const drafts = list.usedBy.filter((u) => u.status === 'draft');
  const first = blocking[0];

  const remove = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await api('DELETE', `/api/lists/${list.id}`);
      onDeleted();
    } catch (err) {
      setBusy(false);
      const body = err instanceof ApiError ? (err.body as { code: string; campaigns?: ListUse[] }) : null;
      if (body?.code === 'list_in_use') setBlocking(body.campaigns ?? []);
      else setProblem(body?.code === 'list_busy' ? 'busy' : 'failed');
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <AlertDialogContent className="sm:max-w-[34rem]">
        <AlertDialogHeader>
          <AlertDialogTitle>{first ? "You can't delete this list yet" : `Delete ${list.name}?`}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="grid gap-3 text-base text-foreground">
              {problem && (
                <Alert variant="danger" role="alert">
                  <CircleAlertIcon aria-hidden="true" />
                  <AlertDescription>
                    {problem === 'busy' ? (
                      <>
                        <p className="font-semibold">This list is being updated, so it wasn't deleted.</p>
                        <p>Try again in a minute, once the changes are saved.</p>
                      </>
                    ) : (
                      <p>Nothing was deleted. Try again in a few minutes.</p>
                    )}
                  </AlertDescription>
                </Alert>
              )}
              {first ? (
                <>
                  <p>
                    <strong>{first.name}</strong>{' '}
                    {first.status === 'scheduled' && first.scheduledAt ? `is scheduled to send to this list on ${sgtTime(first.scheduledAt)}.` : 'is sending to this list.'}
                  </p>
                  <p>Cancel its schedule first, or wait until it has sent.</p>
                </>
              ) : (
                <>
                  <p>
                    This deletes the list and its {n(list.memberCount)} {list.memberCount === 1 ? 'recipient' : 'recipients'}. You can't undo this.
                  </p>
                  {drafts.length > 0 && (
                    <p>
                      {drafts.length === 1 ? '1 draft uses this list: ' : `${drafts.length} drafts use this list: `}
                      <strong>{drafts.map((d) => d.name).join(', ')}</strong>. {drafts.length === 1 ? 'It' : 'They'} will have no recipients until you choose some.
                    </p>
                  )}
                </>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          {first ? (
            <>
              <Button type="button" variant="outline" size="lg" onClick={onClose}>
                Close
              </Button>
              <Button asChild size="lg" className="h-auto py-3 text-center" style={{ whiteSpace: 'normal' }}>
                <Link to={`/campaigns/${first.id}`}>Go to {first.name}</Link>
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" size="lg" aria-disabled={busy || undefined} onClick={() => !busy && onClose()}>
                Keep the list
              </Button>
              <Button type="button" variant="destructive" size="lg" aria-disabled={busy || undefined} onClick={() => void remove()}>
                {busy ? <Spinner /> : <Trash2Icon aria-hidden="true" />}
                {busy ? 'Deleting…' : problem === 'busy' ? 'Try again' : 'Delete list'}
              </Button>
            </>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The lazy route's export (routes.tsx). */
export { ListPage as Component };
