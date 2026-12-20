import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { CircleAlertIcon, InfoIcon, RefreshCwIcon, TriangleAlertIcon } from 'lucide-react';
import type { DemoMailItem, DemoMailPage, DemoMailSource, DemoMailStatus } from '@postwoman/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { api } from '../api.js';
import { useLoadedSiteLinks } from '../contact.js';
import { NotFound } from '../routes.js';
import { Page } from '../shell.js';

// The Vercel demo's shared inbox (S-163; UX-75 docs/rewrite/ux/demo-screens.md §3). A lazy route; the api serves it
// only under DEMO_MODE, so elsewhere the load fails and the page says so. Newest first, the newest 200.

const SGT = 'Asia/Singapore';
const day = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: SGT });
const clockOf = (d: Date) => d.toLocaleTimeString('en-SG', { timeZone: SGT, hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s*([ap])\.?m\.?/i, ' $1m');
/** "10:41 am SGT" today, "19 Dec, 4:12 pm SGT" before (UX-75 §3). */
export function sentAt(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const time = `${clockOf(d)} SGT`;
  return day(d) === day(now) ? time : `${d.toLocaleDateString('en-SG', { timeZone: SGT, day: 'numeric', month: 'short' })}, ${time}`;
}

/** "10:41 am SGT, 20 Dec 2026", for one message's facts (UX-75 §3). */
export const sentAtFull = (iso: string) => {
  const d = new Date(iso);
  return `${clockOf(d)} SGT, ${d.toLocaleDateString('en-SG', { timeZone: SGT, day: 'numeric', month: 'short', year: 'numeric' })}`;
};

/** The status page's own words (RunStatus.tsx); bounces and complaints are problem rows (DESIGN.md Tables). */
export const STATUS: Record<DemoMailStatus, { word: string; problem: boolean }> = {
  sent: { word: 'Sent', problem: false },
  delivered: { word: 'Delivered', problem: false },
  bounced: { word: 'Bounced', problem: true },
  complained: { word: 'Reported as spam', problem: true },
};

export function SourceText({ source }: { source: DemoMailSource | null }) {
  if (!source) return <span className="text-muted-foreground">Not from a campaign</span>;
  if ('other' in source) return <span className="text-muted-foreground">{source.other === 'transactional' ? 'Transactional API' : 'Officer notice'}</span>;
  return <>{source.test ? `${source.campaign} (test)` : source.campaign}</>;
}

export function StatusText({ status }: { status: DemoMailStatus }) {
  const s = STATUS[status];
  return (
    <span className={cn(s.problem && 'font-semibold text-warning')}>
      {s.problem && <TriangleAlertIcon aria-hidden="true" className="mr-1.5 inline size-4 align-[-0.125em]" />}
      {s.word}
    </span>
  );
}

/** A row's label at 320 px, where the rows stack and there are no column heads (DESIGN.md Tables). */
const Prefix = ({ children }: { children: string }) => <span className="text-muted-foreground sm:hidden">{children}</span>;

/** Only the demo has an inbox: anywhere else this is the normal Page not found (UX-75 §3). */
function DemoOnly({ children }: { children: ReactNode }) {
  const links = useLoadedSiteLinks();
  if (!links) return null;
  return links.demo ? children : <NotFound />;
}

function Inbox() {
  const [page, setPage] = useState<DemoMailPage | null>(null);
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const filterRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    setBusy(true);
    api<DemoMailPage>('GET', '/api/demo/mail').then(
      (p) => {
        if (!live) return;
        setPage(p);
        setLoadedAt(new Date());
        setFailed(false);
        setBusy(false);
      },
      () => {
        if (!live) return;
        setFailed(true);
        setBusy(false);
      },
    );
    return () => {
      live = false;
    };
  }, [attempt]);
  // A load error takes focus, as everywhere in Envelope (UX-75 §5).
  useEffect(() => {
    if (failed) errorRef.current?.focus();
  }, [failed]);

  const retry = () => setAttempt((a) => a + 1);
  const term = q.trim().toLowerCase();
  const shown = page?.items.filter((m) => m.to.toLowerCase().includes(term)) ?? [];
  const th = 'px-4 py-3 text-left align-baseline max-sm:px-4 max-sm:py-0.5';

  const error = failed && (
    <Alert variant="danger" className="mb-4" tabIndex={-1} ref={errorRef}>
      <CircleAlertIcon aria-hidden="true" />
      <AlertDescription role="alert">
        <p>{page && loadedAt ? `We couldn't refresh the inbox. The list is from ${sentAt(loadedAt.toISOString())}.` : "We couldn't load the demo inbox."}</p>
        <Button type="button" variant="outline" size="sm" className="mt-2" onClick={retry}>
          Try again
        </Button>
      </AlertDescription>
    </Alert>
  );

  let body;
  if (!page) {
    body = failed ? null : (
      <>
        <p className="sr-only" role="status">
          Loading the demo inbox…
        </p>
        <Card aria-hidden="true" className="grid gap-4 p-6">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-4" />
          ))}
        </Card>
      </>
    );
  } else if (!page.items.length) {
    body = (
      <Card className="grid justify-items-start gap-3 p-6">
        <p>No emails yet. Send a test from a campaign, and it lands here.</p>
        <Button asChild variant="outline" size="sm">
          <Link to="/campaigns">Go to campaigns</Link>
        </Button>
      </Card>
    );
    body = (
      <>
        {body}
        <div className="mt-4">
          <SimulatorHint />
        </div>
      </>
    );
  } else {
    body = (
      <>
        <form role="search" className="mb-4 max-w-[24rem]" onSubmit={(e) => e.preventDefault()}>
          <Label htmlFor="inbox-filter" className="mb-1 text-sm font-normal text-muted-foreground">
            Filter by recipient
          </Label>
          <Input id="inbox-filter" type="search" ref={filterRef} value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        <SimulatorHint />
        {shown.length ? (
          <p id="inbox-caption" className="sr-only" role="status">
            {shown.length} {shown.length === 1 ? 'email' : 'emails'}
          </p>
        ) : (
          <Alert variant="info" role="status" className="mb-4">
            <InfoIcon aria-hidden="true" />
            <AlertDescription>
              <p>No emails to an address with “{q.trim()}”.</p>
              <Button type="button" variant="link" className="mt-1 font-semibold" onClick={() => (setQ(''), filterRef.current?.focus())}>
                Clear filter
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {shown.length > 0 && (
          <Card className="overflow-hidden">
            {/* Explicit roles: at 320 the rows stack as a grid, which drops the table semantics otherwise (D-117 (2)). */}
            <table role="table" aria-labelledby="inbox-caption" className="w-full table-fixed border-collapse max-sm:table-auto">
              <thead role="rowgroup" className="max-sm:hidden">
                <tr role="row" className="border-b border-border bg-muted text-sm text-muted-foreground">
                  {['Time', 'To', 'Subject', 'Campaign', 'Status'].map((h) => (
                    <th key={h} role="columnheader" scope="col" className={cn(th, 'font-normal')}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody role="rowgroup">
                {shown.map((m) => (
                  <Row key={m.id} m={m} th={th} />
                ))}
              </tbody>
            </table>
          </Card>
        )}
        {page.more && <p className="mt-2 text-sm text-muted-foreground">Showing the newest 200.</p>}
      </>
    );
  }

  return (
    <Page
      title="Demo inbox"
      action={
        <Button type="button" variant="outline" size="sm" aria-disabled={busy || undefined} onClick={() => !busy && retry()}>
          <RefreshCwIcon aria-hidden="true" />
          Refresh
        </Button>
      }
    >
      <p className="-mt-4 mb-1">Everyone testing the demo shares this inbox. It is wiped every night at 3:00 am SGT.</p>
      <p className="mb-6 text-sm text-muted-foreground">{loadedAt ? `Updated ${sentAt(loadedAt.toISOString())}` : ' '}</p>
      {error}
      {body}
    </Page>
  );
}

function Row({ m, th }: { m: DemoMailItem; th: string }) {
  const problem = STATUS[m.status].problem;
  return (
    <tr role="row" className={cn('border-b border-border text-sm last:border-b-0 max-sm:grid max-sm:py-3', problem && 'bg-warning-muted')}>
      {/* Stacked at 320: Subject first, then To, then Campaign and Time, then the status (UX-75 §3). */}
      <td role="cell" className={cn(th, 'text-muted-foreground max-sm:order-3')}>
        <Prefix>Sent </Prefix>
        {sentAt(m.sentAt)}
      </td>
      {/* The whole address stays in the DOM; CSS clips it (UX-75 §3). */}
      <td role="cell" className={cn(th, 'truncate max-sm:order-2 max-sm:whitespace-normal max-sm:[overflow-wrap:anywhere]')}>
        <Prefix>To </Prefix>
        {m.to}
      </td>
      <th role="rowheader" scope="row" className={cn(th, 'font-semibold [overflow-wrap:anywhere] max-sm:order-1 max-sm:text-base')}>
        <Link to={`/demo/inbox/${m.id}`} state={{ focusH1: true }} className="text-foreground underline decoration-input underline-offset-[0.2em] hover:text-primary hover:decoration-primary">
          {m.subject || 'No subject'}
        </Link>
      </th>
      <td role="cell" className={cn(th, '[overflow-wrap:anywhere] max-sm:order-3')}>
        <Prefix>Campaign </Prefix>
        <SourceText source={m.source} />
      </td>
      <td role="cell" className={cn(th, 'max-sm:order-4')}>
        <StatusText status={m.status} />
      </td>
    </tr>
  );
}

/** Closed by default (UX-75 §3 "Simulator hint"): the two test addresses a tester wants. */
function SimulatorHint() {
  return (
    <details className="mb-4 max-w-[48rem] rounded-lg border border-border bg-card px-4 py-3 text-sm [&_code]:[overflow-wrap:break-word]">
      <summary className="min-h-6 cursor-pointer font-semibold">Try a bounce or a spam complaint</summary>
      <div className="mt-2 grid gap-2">
        <p>Demo email only goes to @example.gov.sg addresses and these test addresses. A list with any other address can’t be sent.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <code>bounce@<wbr />simulator.amazonses.com</code>: shows as Bounced.
          </li>
          <li>
            <code>complaint@<wbr />simulator.amazonses.com</code>: shows as Delivered, then Reported as spam.
          </li>
        </ul>
        <p>
          Add <code>+</code> and anything before the @ to make more of them, for example <code>bounce+1@<wbr />simulator.amazonses.com</code>.
        </p>
      </div>
    </details>
  );
}

export const InboxPage = () => (
  <DemoOnly>
    <Inbox />
  </DemoOnly>
);
export { DemoOnly };

/** The lazy route's export (routes.tsx). */
export { InboxPage as Component };
