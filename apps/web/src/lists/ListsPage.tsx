import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { CircleAlertIcon, CircleCheckIcon, InfoIcon, PlusIcon } from 'lucide-react';
import type { ListSummary } from '@postwoman/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import index from '../assets/postie/index.svg?url';
import { api, kept } from '../api.js';
import { Page } from '../shell.js';
import { load } from '../warm.js';
import { n, NameDialog, sgtTime, usedByText } from './common.js';
import './rows.css';

// Mailing lists, the index (S-042; ux/redesign/envelope/lists.html #full..#create-busy, UX-68 copy), on the leaf field
// (S-170; ux/redesign/flourish/BUILD.md: c/lists-empty.html, and c/list.html's layout for the rows). A lazy
// route (IE-55): nothing here is imported by the home page. Officer-owned lists only (Q-008a).

/** Drawn on this page; warm.ts gets it with the chunk. */
export const art = { index };

/** "Recipients 4,812" where the rows stack under 64rem and there are no column heads (D-117 (2)). */
const Prefix = ({ children }: { children: string }) => <span className="text-muted-foreground lg:hidden">{children}</span>;

export function ListsPage() {
  const navigate = useNavigate();
  const deleted = (useLocation().state as { deleted?: string } | null)?.deleted;
  const [lists, setLists] = useState(() => (kept.get('/api/lists') as ListSummary[] | undefined) ?? null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const opener = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    setFailed(false);
    load<ListSummary[]>('/api/lists').then(
      (l) => live && setLists(l),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  const create = (
    <Button
      type="button"
      size="lg"
      onClick={(e) => {
        opener.current = e.currentTarget;
        setCreating(true);
      }}
    >
      <PlusIcon aria-hidden="true" />
      Create a list
    </Button>
  );
  const firstUse = lists?.length === 0;
  const term = q.trim().toLowerCase();
  const shown = lists?.filter((l) => l.name.toLowerCase().includes(term)) ?? [];
  const noMatch = !!lists && !firstUse && !shown.length;

  let body;
  if (failed) {
    body = (
      <Alert variant="danger" role="alert">
        <CircleAlertIcon aria-hidden="true" />
        <AlertDescription>
          <p>We couldn't load your lists. Check your connection and try again.</p>
          <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setAttempt((a) => a + 1)}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    );
  } else if (!lists) {
    body = (
      <Card aria-hidden="true" className="grid gap-4 p-6">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-4" />
        ))}
      </Card>
    );
  } else if (firstUse) {
    body = (
      <section aria-labelledby="first-h" className="lists-first">
        <h2 id="first-h" className="mb-6 text-title">
          Save people you email often as a list
        </h2>
        {create}
      </section>
    );
  } else if (noMatch) {
    body = (
      <Alert variant="info" role="status">
        <InfoIcon aria-hidden="true" />
        <AlertDescription>
          <p>No lists match “{q.trim()}”.</p>
          <Button type="button" variant="link" className="mt-1 font-semibold" onClick={() => (setQ(''), searchRef.current?.focus())}>
            Clear search
          </Button>
        </AlertDescription>
      </Alert>
    );
  } else {
    body = (
      <Card>
        {/* Explicit roles: under 64rem the rows stack as a grid, which drops the table semantics otherwise (D-117 (2)). */}
        <table role="table" aria-labelledby="lists-caption" className="rows w-full border-collapse">
          <thead role="rowgroup">
            <tr role="row" className="border-b border-border text-sm text-muted-foreground">
              <th role="columnheader" scope="col">
                Name
              </th>
              <th role="columnheader" scope="col" className="num">
                Recipients
              </th>
              <th role="columnheader" scope="col" className="num">
                Unsubscribed
              </th>
              <th role="columnheader" scope="col">
                Last updated
              </th>
              <th role="columnheader" scope="col">
                Used by
              </th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {shown.map((l) => (
              <tr role="row" key={l.id} className="border-b border-border text-sm last:border-b-0">
                <th role="rowheader" scope="row" className="text-base">
                  <Link to={`/lists/${l.id}`} className="text-foreground underline decoration-input underline-offset-[0.2em] hover:text-primary hover:decoration-primary">
                    {l.name}
                  </Link>
                </th>
                <td role="cell" className="num">
                  <Prefix>Recipients </Prefix>
                  {n(l.memberCount)}
                </td>
                <td role="cell" className="num">
                  <Prefix>Unsubscribed </Prefix>
                  {n(l.unsubscribedCount)}
                </td>
                <td role="cell" className="text-muted-foreground">
                  <Prefix>Updated </Prefix>
                  {sgtTime(l.updatedAt)}
                </td>
                <td role="cell" className="text-muted-foreground">
                  <Prefix>Used by </Prefix>
                  {usedByText(l.usedBy)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    );
  }

  const tools = lists && !firstUse && !failed && (
    <form role="search" className="max-w-[24rem]" onSubmit={(e) => e.preventDefault()}>
      <Label htmlFor="list-search" className="mb-1 text-sm font-normal">
        Search by list name
      </Label>
      <Input id="list-search" type="search" ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} />
    </form>
  );
  const note = (
    <>
      {deleted && (
        <p role="status" className="mb-2 flex items-center gap-2 font-semibold">
          <CircleCheckIcon className="size-4 shrink-0" aria-hidden="true" />
          Deleted {deleted}.
        </p>
      )}
      {!failed && !lists && (
        <p className="pb-2 text-sm" role="status">
          Loading your lists…
        </p>
      )}
      {!failed && shown.length > 0 && (
        <p id="lists-caption" className="pb-2 text-sm" role="status">
          {n(shown.length)} {shown.length === 1 ? 'list' : 'lists'}
        </p>
      )}
    </>
  );

  return (
    <Page
      title="Mailing lists"
      action={lists && !firstUse && create}
      field="leaf"
      full={firstUse}
      tools={tools}
      note={note}
      // Its size is known before it loads, so the postie's move has a place to go to.
      postie={<img src={index} width={234} height={228} alt="" decoding="sync" data-pose="index" className={cn('postie', !firstUse && 'postie--index')} />}
    >
      {body}
      <NameDialog
        open={creating}
        title="Create a list"
        submitLabel="Create list"
        busyLabel="Creating…"
        onClose={() => {
          setCreating(false);
          opener.current?.focus();
        }}
        onSubmit={async (name) => {
          const { id } = await api<{ id: number }>('POST', '/api/lists', { name });
          // The empty list, where adding recipients starts (lists.html #detail-empty).
          navigate(`/lists/${id}`, { state: { focusH1: true } });
        }}
      />
    </Page>
  );
}

/** The lazy route's export (routes.tsx). */
export { ListsPage as Component };
