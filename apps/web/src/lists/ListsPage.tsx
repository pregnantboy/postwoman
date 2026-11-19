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
import { api } from '../api.js';
import { Mark, Page } from '../shell.js';
import { n, NameDialog, sgtTime, usedByText } from './common.js';

// Mailing lists, the index (S-042; ux/redesign/envelope/lists.html #full..#create-busy, UX-68 copy). A lazy
// route (IE-55): nothing here is imported by the home page. Officer-owned lists only (Q-008a).

/** "Recipients 4,812" where the rows stack at 320 and there are no column heads (D-117 (2)). */
const Prefix = ({ children }: { children: string }) => <span className="text-muted-foreground sm:hidden">{children}</span>;

export function ListsPage() {
  const navigate = useNavigate();
  const deleted = (useLocation().state as { deleted?: string } | null)?.deleted;
  const [lists, setLists] = useState<ListSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const opener = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    setFailed(false);
    api<ListSummary[]>('GET', '/api/lists').then(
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
  const th = 'px-6 py-3 text-left max-sm:px-4 max-sm:py-1';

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
      <>
        <p className="mb-2 text-sm text-muted-foreground" role="status">
          Loading your lists…
        </p>
        <Card aria-hidden="true" className="grid gap-4 p-6">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-4" />
          ))}
        </Card>
      </>
    );
  } else if (firstUse) {
    body = (
      <section aria-labelledby="first-h" className="mt-10 grid max-w-[60rem] items-center gap-16 md:grid-cols-[22rem_minmax(0,1fr)] max-md:gap-4">
        <div aria-hidden="true" className="grid h-56 justify-items-end rounded-lg bg-brand-kraft p-4 shadow-envelope max-sm:h-36">
          <div className="grid h-28 w-24 rotate-[4deg] place-items-center border-[6px] border-dotted border-card bg-card bg-clip-padding outline outline-1 -outline-offset-[12px] outline-input">
            <Mark height={40} />
          </div>
        </div>
        <div>
          <h2 id="first-h" className="mb-6 text-sheet">
            Save people you email often as a list
          </h2>
          {create}
        </div>
      </section>
    );
  } else {
    body = (
      <>
        <form role="search" className="mb-4 max-w-[24rem]" onSubmit={(e) => e.preventDefault()}>
          <Label htmlFor="list-search" className="mb-1 text-sm font-normal text-muted-foreground">
            Search by list name
          </Label>
          <Input id="list-search" type="search" ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        {shown.length ? (
          <p id="lists-caption" className="mb-2 text-sm text-muted-foreground" role="status">
            {n(shown.length)} {shown.length === 1 ? 'list' : 'lists'}
          </p>
        ) : (
          <Alert variant="info" role="status">
            <InfoIcon aria-hidden="true" />
            <AlertDescription>
              <p>No lists match “{q.trim()}”.</p>
              <Button type="button" variant="link" className="mt-1 font-semibold" onClick={() => (setQ(''), searchRef.current?.focus())}>
                Clear search
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {shown.length > 0 && (
          <Card className="overflow-hidden">
            {/* Explicit roles: at 320 the rows stack as a grid, which drops the table semantics otherwise (D-117 (2)). */}
            <table role="table" aria-labelledby="lists-caption" className="w-full border-collapse">
              <thead role="rowgroup" className="max-sm:hidden">
                <tr role="row" className="border-b border-border bg-muted text-sm text-muted-foreground">
                  <th role="columnheader" scope="col" className={cn(th, 'font-normal')}>
                    Name
                  </th>
                  <th role="columnheader" scope="col" className={cn(th, 'text-right font-normal')}>
                    Recipients
                  </th>
                  <th role="columnheader" scope="col" className={cn(th, 'text-right font-normal')}>
                    Unsubscribed
                  </th>
                  <th role="columnheader" scope="col" className={cn(th, 'font-normal')}>
                    Last updated
                  </th>
                  <th role="columnheader" scope="col" className={cn(th, 'font-normal')}>
                    Used by
                  </th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {shown.map((l) => (
                  <tr role="row" key={l.id} className="border-b border-border align-baseline text-sm last:border-b-0 max-sm:grid max-sm:py-3">
                    <th role="rowheader" scope="row" className={cn(th, 'text-base font-semibold [overflow-wrap:anywhere]')}>
                      <Link to={`/lists/${l.id}`} className="text-foreground underline decoration-input underline-offset-[0.2em] hover:text-primary hover:decoration-primary">
                        {l.name}
                      </Link>
                    </th>
                    <td role="cell" className={cn(th, 'text-right tabular-nums max-sm:text-left')}>
                      <Prefix>Recipients </Prefix>
                      {n(l.memberCount)}
                    </td>
                    <td role="cell" className={cn(th, 'text-right tabular-nums max-sm:text-left')}>
                      <Prefix>Unsubscribed </Prefix>
                      {n(l.unsubscribedCount)}
                    </td>
                    <td role="cell" className={cn(th, 'text-muted-foreground')}>
                      <Prefix>Updated </Prefix>
                      {sgtTime(l.updatedAt)}
                    </td>
                    <td role="cell" className={cn(th, 'text-muted-foreground')}>
                      <Prefix>Used by </Prefix>
                      {usedByText(l.usedBy)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </>
    );
  }

  return (
    <Page title="Mailing lists" action={lists && !firstUse && create}>
      {deleted && (
        <p role="status" className="mb-4 flex items-center gap-2 font-semibold">
          <CircleCheckIcon className="size-4 text-success" aria-hidden="true" />
          Deleted {deleted}.
        </p>
      )}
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
