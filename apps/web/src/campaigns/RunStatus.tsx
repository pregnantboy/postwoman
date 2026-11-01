import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { failedCount, type CampaignRunStatus, type EmailPreview, type LastTest } from '@postwoman/contracts';
import { ArrowLeftIcon, CircleCheckIcon, SendIcon, TriangleAlertIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api, clock } from '../api.js';
import { useSignedIn } from '../auth/RequireSession.js';
import { useSiteLinks } from '../contact.js';
import { PageHeading } from '../shell.js';
import { useDraft } from './CampaignLayout.js';
import { Envelope, EnvelopeFrom, EnvelopeTo, FieldText, Postmark } from './Envelope.js';
import { Letter } from './Preview.js';
import { leftOutCount } from '../recipients/Review.js';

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
    problems: { bounced: c.bounced, failed, unconfirmed: c.unconfirmed, complained: c.complained },
  };
}

const join = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
/**
 * "12 bounced, 3 failed, 2 are unconfirmed and 1 was reported as spam.", naming only the non-zero ones (D-110
 * (3a): the headline names complaints); '' when none.
 */
export function problemSentence({ bounced, failed, unconfirmed, complained = 0 }: { bounced: number; failed: number; unconfirmed: number; complained?: number }) {
  const parts = [
    bounced && `${n(bounced)} bounced`,
    failed && `${n(failed)} failed`,
    unconfirmed && `${n(unconfirmed)} ${unconfirmed === 1 ? 'is' : 'are'} unconfirmed`,
    complained && `${n(complained)} ${complained === 1 ? 'was' : 'were'} reported as spam`,
  ].filter((p): p is string => !!p);
  return parts.length ? `${join(parts)}.` : '';
}

/** The Last test fact (confirm.html, status.html): when, to whom and which row; "before the last change"; or None (D-106). */
export function lastTestLine(t: LastTest): string {
  if (!t.sentAt || t.status === 'none') return 'None';
  const at = `${clock(Date.parse(t.sentAt))} SGT`;
  if (t.status === 'changed') return `${at}, before the last change`;
  return `${at} to ${join(t.to)}${t.rowNo !== null ? `, using row ${n(t.rowNo)}` : ''}`;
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

const day = (iso: string) => new Intl.DateTimeFormat('en-SG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Singapore' }).format(new Date(iso));
const sameDay = (a: string, b: string) => day(a) === day(b);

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
  const ended = run?.finishedAt ?? run?.asOf;

  return (
    <>
      <Link to="/campaigns" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-3">
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        Back to campaigns
      </Link>
      <div className="mt-3 mb-6">
        <PageHeading>{draft.name}</PageHeading>
      </div>

      {!run && (failedAt ? <RefreshFailed at={failedAt} refreshNow={refreshNow} /> : <p className="mb-8 text-muted-foreground">Loading sending status…</p>)}
      {/* status.html: the postmarked envelope, the result, the counts and what was sent; the details on the right. */}
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-8">
          <section aria-label="What you sent">
            <Envelope className="lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] lg:items-center">
              <EnvelopeFrom from={`${message.fromName} ${draft.sender.via}`} replyTo={message.replyTo || draft.officerEmail} />
              {phase === 'none' ? (
                <dl className="m-0 min-w-0">
                  <dt className="text-sm text-ink-soft">To</dt>
                  <dd className="m-0">
                    <strong className="block text-5xl leading-none font-bold tracking-tight max-sm:text-4xl">Nobody</strong>{' '}
                    <span className="mt-2 block border-t border-brand-kraft-rule pt-2 text-ink-soft">{review?.filename}, nobody left to send to</span>
                  </dd>
                </dl>
              ) : (
                <EnvelopeTo size="page" count={run && run.status !== 'materialising' ? run.recipientCount : (review?.counts.willReceive ?? 0)}>
                  <ToLines />
                </EnvelopeTo>
              )}
              {run && look && (
                <Postmark tone={look.variant === 'warning' ? 'warn' : look.variant === 'success' ? 'ok' : 'live'} title={look.word}>
                  {/* When: the start while Starting or Sending ("from" while Sending), the finish once done. */}
                  <span>
                    {day(phase === 'sent' || phase === 'none' ? ended! : run.startedAt)}
                    <br />
                    {phase === 'sending' ? 'from ' : ''}
                    {clock(Date.parse(phase === 'sent' || phase === 'none' ? ended! : run.startedAt))} SGT
                  </span>
                </Postmark>
              )}
            </Envelope>
          </section>

          {run && r && (
            <section aria-labelledby="run-h" className="space-y-2">
              <h2 id="run-h" tabIndex={-1} className="text-[1.75rem] leading-tight">
                {heading(run)}
              </h2>
              {phase === 'starting' &&
                (Date.parse(run.asOf) - Date.parse(run.startedAt) > SLOW_START_MS ? (
                  <p>
                    <strong>This is taking longer than usual.</strong> You don't need to do anything, and nobody gets the email twice. If it's still starting at{' '}
                    {clock(Date.parse(run.startedAt) + 15 * 60_000)} SGT, {contactUrl ? <a href={contactUrl}>contact us</a> : 'contact us'}.
                  </p>
                ) : (
                  <>
                    <p>Postman has your campaign and is getting {review ? `${n(review.counts.willReceive)} emails` : 'the emails'} ready. Sending begins in a few seconds.</p>
                    <p>You can leave this page. Sending carries on.</p>
                  </>
                ))}
              {phase === 'sending' && (
                <>
                  <progress
                    className="h-2 w-full appearance-none overflow-hidden rounded-full bg-border [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary"
                    value={r.done}
                    max={Math.max(run.recipientCount, 1)}
                    aria-label="Sending progress"
                  >
                    {n(r.done)} of {n(run.recipientCount)} done
                  </progress>
                  <p>Started at {clock(Date.parse(run.startedAt))} SGT. You can leave this page. Sending carries on.</p>
                </>
              )}
              {phase === 'sent' && (
                <>
                  {problemSentence(r.problems) && <p>{problemSentence(r.problems)} What each means is below.</p>}
                  <p>
                    Finished at {clock(Date.parse(ended!))} SGT. Results from email providers can keep arriving for a few hours, so{' '}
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
                  <p>Finished at {clock(Date.parse(ended!))} SGT. To send this message to other people, create a new campaign.</p>
                </>
              )}
              {failedAt && <RefreshFailed at={failedAt} from={run.asOf} refreshNow={refreshNow} />}
            </section>
          )}

          {run && r && (phase === 'sending' || phase === 'sent') && (
            <div className="overflow-hidden rounded-lg border border-border bg-card">
              <table className="w-full text-left">
                <caption className="sr-only">What happened to each email, with the number of emails in each state</caption>
                {/* Under 640 px each row is the status and its count on one line, the meaning under the status
                    (UX-36 M1); no sideways scroll. */}
                <thead>
                  <tr className="border-b border-border bg-muted text-sm text-ink-soft">
                    <th scope="col" className="px-4 py-2 font-normal">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-2 font-normal max-sm:hidden">
                      What it means
                    </th>
                    <th scope="col" className="px-4 py-2 text-right font-normal">
                      Emails
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {r.table.map(([label, means, count]) => {
                    // Problem rows warn when non-zero (DESIGN.md Tables); zero rows stay, muted.
                    const problem = count > 0 && PROBLEM_ROWS.has(label);
                    return (
                      <tr key={label} className={`border-b border-border ${problem ? 'bg-warning-muted' : count ? '' : 'text-muted-foreground'}`}>
                        <th scope="row" className="px-4 py-2 align-top font-semibold">
                          <span className="inline-flex items-center gap-1.5">
                            {problem && <TriangleAlertIcon className="size-4 text-warning" aria-hidden="true" />}
                            {label}
                          </span>
                          <span className="block text-sm font-normal text-muted-foreground sm:hidden">{means}</span>
                        </th>
                        <td className="px-4 py-2 max-sm:hidden">{means}</td>
                        <td className="px-4 py-2 text-right align-top font-semibold tabular-nums">{n(count)}</td>
                      </tr>
                    );
                  })}
                  <tr>
                    <th scope="row" className="px-4 py-2 font-semibold">
                      Total
                    </th>
                    <td className="max-sm:hidden" />
                    <td className="px-4 py-2 text-right font-semibold tabular-nums">{n(run.recipientCount)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          <SentLetter />
        </div>

        <aside aria-label="Details" className="space-y-4 lg:sticky lg:top-4">
          <dl className="m-0 grid grid-cols-[6rem_minmax(0,1fr)] [&>dd]:m-0 [&>dd]:border-b [&>dd]:border-border [&>dd]:py-2 [&>dt]:border-b [&>dt]:border-border [&>dt]:py-2 [&>dt]:text-ink-soft">
            <dt>Subject</dt>
            <dd className="break-words">
              <FieldText text={message.subject ?? ''} />
            </dd>
            <dt>Last test</dt>
            <dd>{lastTestLine(draft.lastTest)}</dd>
            {run && (
              <>
                <dt>Started</dt>
                <dd>{dateTime(run.startedAt)} SGT</dd>
              </>
            )}
            {run && (phase === 'sent' || phase === 'none') && (
              <>
                <dt>Finished</dt>
                {/* With its date only when it isn't the start's day (D-117 (7)). */}
                <dd>{sameDay(run.startedAt, ended!) ? `${clock(Date.parse(ended!))} SGT` : `${dateTime(ended!)} SGT`}</dd>
              </>
            )}
            {run && (
              <>
                <dt>Updated</dt>
                <dd>{seconds(run.asOf)} SGT</dd>
              </>
            )}
          </dl>
          {(phase === 'sent' || phase === 'none') && feedbackUrl && (
            // A small secondary button (DESIGN.md Buttons "Small"; ledger: feedback link low weight).
            <Button asChild variant="outline" size="sm">
              <a href={`${feedbackUrl}${encodeURIComponent(user.email)}`} target="_blank" rel="noopener">
                Tell us how this went<span className="sr-only"> (opens a form in a new tab)</span>
              </a>
            </Button>
          )}
        </aside>
      </div>
    </>
  );
}

const PROBLEM_ROWS = new Set(['Bounced', 'Reported as spam', 'Failed', 'Unconfirmed']);

/** "from flu-oct.csv" and "390 left out when you reviewed it" (D-102 (5): no "fewer than" this sprint). */
function ToLines() {
  const { review } = useDraft().recipients;
  if (!review) return null;
  const leftOut = leftOutCount(review.counts, review.keepDuplicates);
  return (
    <>
      <span className="block">from {review.filename}</span>
      {leftOut > 0 && <span className="block">{n(leftOut)} left out when you reviewed it</span>}
    </>
  );
}

/** "What you sent": the email as the first recipient got it, drawn as the letter (D-117 (7)). */
function SentLetter() {
  const { draft, message, revision } = useDraft();
  const [preview, setPreview] = useState<EmailPreview | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setFailed(false);
    api<EmailPreview>('GET', `/api/campaigns/${draft.id}/preview`).then(
      (p) => live && setPreview(p),
      () => live && setFailed(true), // shown, never an empty box for good (D-009)
    );
    return () => {
      live = false;
    };
  }, [draft.id, revision, attempt]);
  return (
    <section aria-labelledby="wys-h" className="space-y-3">
      <div>
        <h2 id="wys-h" className="font-sans text-lg leading-7 font-semibold">
          What you sent
        </h2>
        {preview?.row && (
          <p className="text-sm text-ink-soft">
            As row {n(preview.row.rowNo)} saw it, {preview.row.recipient}
          </p>
        )}
      </div>
      {failed && !preview ? (
        <p className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-background p-4">
          We couldn't load the preview.
          <Button type="button" variant="outline" size="sm" onClick={() => setAttempt((a) => a + 1)}>
            Try again
          </Button>
        </p>
      ) : preview ? (
        <Letter
          fromName={message.fromName?.trim() ? `${message.fromName.trim()} ${draft.sender.via}` : null}
          preview={preview}
          src={`/api/campaigns/${draft.id}/preview.html?${preview.row ? `rowNo=${preview.row.rowNo}&` : ''}v=${revision}`}
        />
      ) : (
        <div aria-hidden="true" className="h-[24rem] rounded-lg border border-border bg-background" />
      )}
    </section>
  );
}

/** A failed poll (9c): the numbers stay, with when they're from, and the poll keeps retrying. */
function RefreshFailed({ at, from, refreshNow }: { at: number; from?: string; refreshNow: () => void }) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-warning">
      <TriangleAlertIcon className="size-4" aria-hidden="true" />
      Couldn't refresh at {seconds(new Date(at).toISOString())} SGT.{from && ` Showing numbers from ${seconds(from)} SGT.`} Retrying…
      <Button type="button" variant="outline" size="sm" onClick={refreshNow}>
        Refresh now
      </Button>
    </p>
  );
}
