import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { failedCount, type CampaignRunStatus } from '@postwoman/contracts';
import { ArrowLeftIcon, CircleCheckIcon, SendIcon, TriangleAlertIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, clock } from '../api.js';
import { useSignedIn } from '../auth/RequireSession.js';
import { useSiteLinks } from '../contact.js';
import { PageHeading } from '../shell.js';
import { useDraft } from './CampaignLayout.js';
import { Preview } from './Preview.js';

// The read-only page after Send (S-051 minimal status, D-098 (2), D-102; mockups/campaign-page.html 9a-9f,
// components.md RunStatus, accessibility.md "Send and status"). Counts are the run status API's
// current-status counters (SA-30 P-9); S-061 grows this into live progress.

const n = (x: number) => x.toLocaleString('en-SG');
const SENDING_POLL_MS = 5_000;
const SENT_POLL_MS = 60_000;
const SENT_POLL_FOR_MS = 24 * 60 * 60_000; // bounces and complaints arrive after Sent
const SLOW_START_MS = 2 * 60_000;

type Phase = 'starting' | 'sending' | 'sent' | 'none';
const phaseOf = (r: CampaignRunStatus): Phase =>
  r.status === 'materialising' ? 'starting' : r.status === 'done' ? (r.recipientCount === 0 ? 'none' : 'sent') : 'sending';

/**
 * The page's outcome word and tone. "Sent with problems" is the server's flag (D-117 (1), D-124 (8)), the
 * same one the list's StatusBadge reads, so the two always say the same.
 */
export function lookOf(r: CampaignRunStatus) {
  const phase = phaseOf(r);
  if (phase === 'starting' || phase === 'sending') return { variant: 'progress' as const, Icon: SendIcon, word: phase === 'starting' ? 'Starting' : 'Sending' };
  return r.problems ? { variant: 'warning' as const, Icon: TriangleAlertIcon, word: 'Sent with problems' } : { variant: 'success' as const, Icon: CircleCheckIcon, word: 'Sent' };
}

/** The mockup's rows (D-102 (7), (8)): opened folds into Delivered, every other not-sent status into Failed. */
export function rows(r: CampaignRunStatus) {
  const c = r.counts;
  const delivered = c.delivered + c.opened;
  const failed = failedCount(c);
  return {
    sentTo: c.accepted + delivered + c.complained,
    done: r.recipientCount - r.notFinished,
    table: [
      ['Delivered', "The recipient's email provider accepted it.", delivered],
      ['Waiting for a result', "Handed over for delivery. The recipient's email provider hasn't replied yet.", c.accepted],
      ...(phaseOf(r) === 'sent' ? [] : [['Not sent yet', 'Waiting its turn.', r.notFinished] as const]),
      ['Bounced', "The address doesn't exist or the mailbox refused it. Postman won't email this address again.", c.bounced],
      ['Reported as spam', "Delivered, then the recipient marked it as spam. Postman won't email them again.", c.complained],
      ['Failed', "Postman couldn't send it, or the email service refused it. It didn't reach the recipient.", failed],
      ['Unconfirmed', "Handed over, but no result came back, so it may have arrived. Postman doesn't send these again, so nobody gets it twice.", c.unconfirmed],
    ] as const,
    problems: { bounced: c.bounced, failed, unconfirmed: c.unconfirmed },
  };
}

const join = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
/** "12 bounced, 3 failed and 2 are unconfirmed.", naming only the non-zero ones; '' when none. */
export function problemSentence({ bounced, failed, unconfirmed }: { bounced: number; failed: number; unconfirmed: number }) {
  const parts = [
    bounced && `${n(bounced)} bounced`,
    failed && `${n(failed)} failed`,
    unconfirmed && `${n(unconfirmed)} ${unconfirmed === 1 ? 'is' : 'are'} unconfirmed`,
  ].filter((p): p is string => !!p);
  return parts.length ? `${join(parts)}.` : '';
}

const heading = (r: CampaignRunStatus) => {
  const { sentTo, done } = rows(r);
  return { starting: 'Starting…', sending: `Sending: ${n(done)} of ${n(r.recipientCount)} done`, sent: `Sent to ${n(sentTo)} of ${n(r.recipientCount)}`, none: 'Nobody was left to send to' }[phaseOf(r)];
};

/** What the page's status region says when the state changes (UX-34): never counts as they tick. */
export function changeSaid(from: Phase, r: CampaignRunStatus): string | null {
  const to = phaseOf(r);
  if (from === to) return null;
  if (to === 'sending') return 'Sending started.';
  if (to === 'sent') return `Sending finished. Sent to ${n(rows(r).sentTo)} of ${n(r.recipientCount)}.`;
  if (to === 'none') return 'Finished. Nobody was left to send to, so no emails were sent.';
  return null;
}

/**
 * Polls the run: every 5 s while Starting or Sending, every 60 s for 24 h after Sent, then stops.
 * Paused while the tab is hidden, and polls at once when it's shown again. A failed poll keeps the
 * last numbers and retries at the same pace.
 */
function useRun(campaignId: number, announce: (text: string) => void) {
  const [run, setRun] = useState<CampaignRunStatus | null>(null);
  const [failedAt, setFailedAt] = useState<number | null>(null);
  const [refresh, setRefresh] = useState(0);
  const last = useRef<CampaignRunStatus | null>(null);
  const failing = useRef(false);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    const pace = () => {
      const r = last.current;
      if (!r || r.status !== 'done') return SENDING_POLL_MS;
      return r.finishedAt && Date.parse(r.asOf) - Date.parse(r.finishedAt) > SENT_POLL_FOR_MS ? null : SENT_POLL_MS;
    };
    const poll = async () => {
      clearTimeout(timer);
      if (busy || document.hidden || (last.current && pace() === null)) return;
      busy = true;
      try {
        const r = await api<CampaignRunStatus>('GET', `/api/campaigns/${campaignId}/run`);
        if (!live) return;
        const said = last.current && changeSaid(phaseOf(last.current), r);
        if (said) announce(said);
        last.current = r;
        failing.current = false;
        setRun(r);
        setFailedAt(null);
      } catch {
        if (!live) return;
        if (!failing.current) announce("Couldn't refresh. Retrying.");
        failing.current = true;
        setFailedAt(Date.now());
      } finally {
        busy = false;
      }
      const wait = pace();
      if (live && wait !== null) timer = setTimeout(() => void poll(), wait);
    };
    const shown = () => !document.hidden && void poll();
    document.addEventListener('visibilitychange', shown);
    void poll();
    return () => {
      live = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', shown);
    };
  }, [campaignId, refresh]);
  return { run, failedAt, refreshNow: () => setRefresh((x) => x + 1) };
}

const seconds = (iso: string) =>
  new Intl.DateTimeFormat('en-SG', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Singapore' }).format(new Date(iso));
const dateTime = (iso: string) =>
  new Intl.DateTimeFormat('en-SG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Singapore' })
    .format(new Date(iso))
    .replace(/^(\w+),/, '$1'); // "Wed 28 Oct 2026, 10:56 am"

export function RunStatusPage() {
  const { draft, recipients, announce } = useDraft();
  const { message } = draft; // what was sent, never edits left in this browser
  const { user } = useSignedIn();
  const { feedbackUrl, contactUrl } = useSiteLinks();
  const { run, failedAt, refreshNow } = useRun(draft.id, announce);
  const review = recipients.review;
  const phase = run ? phaseOf(run) : null;
  const look = run && lookOf(run);
  const r = run && rows(run);
  // Arriving from the send dialog: focus the status heading once it's there (accessibility.md "Send and status").
  const { state } = useLocation() as { state: { focusRun?: boolean } | null };
  const focused = useRef(false);
  useEffect(() => {
    if (run && state?.focusRun && !focused.current) {
      focused.current = true;
      document.getElementById('run-h')?.focus();
    }
  }, [run, state]);

  return (
    <>
      <Link to="/campaigns" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-3">
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        Back to campaigns
      </Link>
      <div className="mt-3 mb-6 flex flex-wrap items-center gap-3">
        <PageHeading>{draft.name}</PageHeading>
        {look && (
          <Badge variant={look.variant}>
            <look.Icon aria-hidden="true" />
            {look.word}
          </Badge>
        )}
      </div>

      {!run && (failedAt ? <RefreshFailed at={failedAt} refreshNow={refreshNow} /> : <p className="mb-8 text-muted-foreground">Loading sending status…</p>)}
      {run && r && (
        <section
          aria-labelledby="run-h"
          className="mb-8 space-y-2 rounded-[calc(var(--radius)*1.4)] border border-l-4 border-border bg-card p-6"
          style={{ borderLeftColor: phase === 'sent' || phase === 'none' ? 'var(--success)' : 'var(--primary)' }}
        >
          <h2 id="run-h" tabIndex={-1} className="text-[1.75rem] leading-tight">
            {heading(run)}
          </h2>
          {phase === 'starting' &&
            (Date.parse(run.asOf) - Date.parse(run.startedAt) > SLOW_START_MS ? (
              <p>
                This is taking longer than usual. You don't need to do anything, and nobody gets the email twice. If it's still starting at{' '}
                {clock(Date.parse(run.startedAt) + 15 * 60_000)}, {contactUrl ? <a href={contactUrl}>contact us</a> : 'contact us'}.
              </p>
            ) : (
              <>
                <p>Postman has your campaign and is getting {review ? `${n(review.counts.willReceive)} emails` : 'the emails'} ready. Sending begins in a few seconds.</p>
                <p>You can leave this page. Sending carries on.</p>
              </>
            ))}
          {phase === 'sending' && (
            <>
              <p>Started at {clock(Date.parse(run.startedAt))} SGT. You can leave this page. Sending carries on.</p>
              <progress
                className="h-2 w-full appearance-none overflow-hidden rounded-full bg-muted [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary" value={r.done} max={Math.max(run.recipientCount, 1)} aria-label="Sending progress">
                {n(r.done)} of {n(run.recipientCount)} done
              </progress>
            </>
          )}
          {phase === 'sent' && (
            <>
              {problemSentence(r.problems) && <p>{problemSentence(r.problems)} What each means is below.</p>}
              <p>
                Finished at {clock(Date.parse(run.finishedAt ?? run.asOf))} SGT. Results from email providers can keep arriving for a few hours, so{' '}
                {problemSentence(r.problems) ? 'these numbers' : 'the numbers below'} may still change.
              </p>
            </>
          )}
          {phase === 'none' && (
            <>
              <p>
                Between your review and the start of sending, everyone who was going to get this email either unsubscribed or had an earlier email bounce or get
                reported as spam. Postman didn't send any emails.
              </p>
              <p>Finished at {clock(Date.parse(run.finishedAt ?? run.asOf))} SGT. To send this message to other people, create a new campaign.</p>
            </>
          )}
          {(phase === 'sent' || phase === 'none') && feedbackUrl && (
            <p>
              <a href={`${feedbackUrl}${encodeURIComponent(user.email)}`} target="_blank" rel="noopener">
                Tell us how this went
              </a>{' '}
              <span className="text-sm text-muted-foreground">(opens a form in a new tab)</span>
            </p>
          )}
          {failedAt ? <RefreshFailed at={failedAt} from={run.asOf} refreshNow={refreshNow} /> : <p className="text-sm text-muted-foreground">Updated {seconds(run.asOf)}</p>}
        </section>
      )}

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="min-w-0 space-y-8">
          {run && r && (phase === 'sending' || phase === 'sent') && (
            <section aria-labelledby="cnt-h" className="space-y-3">
              <h2 id="cnt-h" className="font-sans text-lg leading-7 font-semibold">
                What happened to each email
              </h2>
              <div className="overflow-x-auto rounded-[calc(var(--radius)*1.4)] border border-border bg-card">
                <table className="w-full text-left">
                  <caption className="sr-only">What happened to each email, with the number of emails in each state</caption>
                  {/* Under 640 px each row is the status and its count on one line, the meaning under the
                      status (UX-36 M1); no sideways scroll. */}
                  <thead>
                    <tr className="border-b border-border">
                      <th scope="col" className="px-4 py-2">Status</th>
                      <th scope="col" className="px-4 py-2 max-sm:hidden">What it means</th>
                      <th scope="col" className="px-4 py-2 text-right">Emails</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.table.map(([label, means, count]) => (
                      <tr key={label} className={`border-b border-border ${count ? '' : 'text-muted-foreground'}`}>
                        <th scope="row" className="px-4 py-2 align-top font-semibold">
                          {label}
                          <span className="block text-sm font-normal text-muted-foreground sm:hidden">{means}</span>
                        </th>
                        <td className="px-4 py-2 max-sm:hidden">{means}</td>
                        <td className="px-4 py-2 text-right align-top tabular-nums">{n(count)}</td>
                      </tr>
                    ))}
                    <tr>
                      <th scope="row" className="px-4 py-2 font-semibold">Total</th>
                      <td className="max-sm:hidden" />
                      <td className="px-4 py-2 text-right font-semibold tabular-nums">{n(run.recipientCount)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}
          <section aria-labelledby="sum-h" className="space-y-3">
            <h2 id="sum-h" className="font-sans text-lg leading-7 font-semibold">
              What you sent
            </h2>
            <dl className="grid grid-cols-1 gap-y-2 rounded-[calc(var(--radius)*1.4)] border border-border bg-card p-6 sm:grid-cols-[8rem_1fr]">
              <dt className="font-semibold">To</dt>
              <dd>
                <ToLine total={run && run.status !== 'materialising' ? run.recipientCount : review?.counts.willReceive} nobody={phase === 'none'} />
              </dd>
              <dt className="font-semibold">From</dt>
              <dd>
                {message.fromName} {draft.sender.via} · replies to {message.replyTo || draft.officerEmail}
              </dd>
              <dt className="font-semibold">Subject</dt>
              <dd>{message.subject}</dd>
              {run && (
                <>
                  <dt className="font-semibold">Started</dt>
                  <dd>{dateTime(run.startedAt)} SGT</dd>
                </>
              )}
              <dt className="font-semibold">Last test</dt>
              <dd>
                {/* A test was recommended, not required (D-106, UX-38): say when there was none or it was out of date. */}
                {!draft.lastTest.sentAt || draft.lastTest.status === 'none' ? (
                  'None'
                ) : draft.lastTest.status === 'changed' ? (
                  `${clock(Date.parse(draft.lastTest.sentAt))} · before the last change`
                ) : (
                  <>
                    {clock(Date.parse(draft.lastTest.sentAt))} to {join(draft.lastTest.to)}
                    {draft.lastTest.rowNo !== null && `, using row ${draft.lastTest.rowNo.toLocaleString('en')}`}
                  </>
                )}
              </dd>
            </dl>
          </section>
        </div>
        <section aria-labelledby="preview-heading" className="space-y-3 lg:sticky lg:top-4">
          <h2 id="preview-heading" className="font-sans text-lg leading-7 font-semibold">
            Preview
          </h2>
          <Preview />
        </section>
      </div>
    </>
  );
}

/** "4,812 from flu-oct.csv · 390 left out when you reviewed it" (D-102 (5): no "fewer than" this sprint). */
function ToLine({ total, nobody }: { total: number | undefined; nobody: boolean }) {
  const { review } = useDraft().recipients;
  if (!review) return null;
  if (nobody) return <>{review.filename} · nobody left to send to</>; // 9f (UX-36 M3)
  const c = review.counts;
  const leftOut = c.invalid + (review.keepDuplicates ? 0 : c.duplicate) + c.unsubscribed + c.blacklisted;
  return (
    <>
      <span className="tabular-nums">{n(total ?? c.willReceive)}</span> from {review.filename}
      {leftOut > 0 && <span className="text-muted-foreground"> · {n(leftOut)} left out when you reviewed it</span>}
    </>
  );
}

/** A failed poll (9c): the numbers stay, with when they're from, and the poll keeps retrying. */
function RefreshFailed({ at, from, refreshNow }: { at: number; from?: string; refreshNow: () => void }) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-warning">
      <TriangleAlertIcon className="size-4" aria-hidden="true" />
      Couldn't refresh at {seconds(new Date(at).toISOString())}.{from && ` Showing numbers from ${seconds(from)}.`} Retrying…
      <Button type="button" variant="outline" size="sm" onClick={refreshNow}>
        Refresh now
      </Button>
    </p>
  );
}
