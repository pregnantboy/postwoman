import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { failedCount, reportFilename, type CampaignRunStatus, type EmailPreview, type LastTest } from '@postwoman/contracts';
import { ArrowLeftIcon, CircleCheckIcon, InfoIcon, OctagonPauseIcon, SendIcon, SquareIcon, TriangleAlertIcon } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { api, clock } from '../api.js';
import { useSignedIn } from '../auth/RequireSession.js';
import { useSiteLinks } from '../contact.js';
import { PageHeading } from '../shell.js';
import { useDraft } from './CampaignLayout.js';
import { Envelope, EnvelopeFrom, EnvelopeTo, FieldText, Postmark } from './Envelope.js';
import { Letter } from './Preview.js';
import { leftOutCount } from '../recipients/Review.js';
import { ResumeDialog, StopDialog, type ControlOutcome } from './RunControl.js';

// The read-only page after Send (S-051 minimal status, D-098 (2), D-102; mockups/campaign-page.html 9a-9f,
// components.md RunStatus, accessibility.md "Send and status"). Counts are the run status API's
// current-status counters (SA-30 P-9); S-061 grows this into live progress. Stop, Resume, the halt and
// the report (S-055, S-057, S-062; status.html UX-58 states, D-148).

const n = (x: number) => x.toLocaleString('en-SG');
const SENDING_POLL_MS = 5_000;
const SENT_POLL_MS = 60_000;
const SENT_POLL_FOR_MS = 24 * 60 * 60_000; // bounces and complaints arrive after Sent
const SLOW_START_MS = 2 * 60_000;

type Phase = 'starting' | 'sending' | 'sent' | 'none' | 'stopping' | 'stopped' | 'halting' | 'halted';
/** Halting is a halted run the stop job hasn't finished: counts still settling, Resume not yet open (SA-54 §2). */
export const phaseOf = (r: CampaignRunStatus): Phase => {
  switch (r.status) {
    case 'materialising': return 'starting';
    case 'done': return r.recipientCount === 0 ? 'none' : 'sent';
    case 'stopping': return 'stopping';
    case 'stopped': return 'stopped';
    case 'halted': return r.finishedAt ? 'halted' : 'halting';
    default: return 'sending';
  }
};
const HELD = new Set<Phase>(['stopping', 'stopped', 'halting', 'halted']);

/**
 * The page's outcome word and tone. "Sent with problems" is the server's flag (D-117 (1), D-124 (8)), the
 * same one the list's StatusBadge reads, so the two always say the same.
 */
export function lookOf(r: CampaignRunStatus) {
  const phase = phaseOf(r);
  if (phase === 'starting' || phase === 'sending') return { variant: 'progress' as const, Icon: SendIcon, word: phase === 'starting' ? 'Starting' : 'Sending' };
  if (phase === 'stopping') return { variant: 'progress' as const, Icon: SquareIcon, word: 'Stopping' };
  if (phase === 'stopped') return { variant: 'warning' as const, Icon: SquareIcon, word: 'Stopped' };
  if (phase === 'halting' || phase === 'halted') return { variant: 'warning' as const, Icon: OctagonPauseIcon, word: 'Halted' };
  return r.problems ? { variant: 'warning' as const, Icon: TriangleAlertIcon, word: 'Sent with problems' } : { variant: 'success' as const, Icon: CircleCheckIcon, word: 'Sent' };
}

/**
 * The mockup's rows (D-102 (7), (8)): opened folds into Delivered, every other not-sent status into Failed. Held
 * rows (`unsent`) get their own Not sent row once a run has stopped or halted, or has any (D-148 (4): display only;
 * the list's problem rule still counts them as failed). "Waiting to send" shows while anything is still being sent.
 */
export function rows(r: CampaignRunStatus) {
  const c = r.counts;
  const phase = phaseOf(r);
  const delivered = c.delivered + c.opened;
  const notSent = HELD.has(phase) || c.unsent > 0;
  const failed = failedCount(c) - (notSent ? c.unsent : 0);
  const resumable = phase === 'stopped' || phase === 'halted' || phase === 'halting';
  return {
    sentTo: c.accepted + delivered + c.complained,
    done: r.recipientCount - r.notFinished,
    /** What Resume sends to (D-147 (6)): everyone not sent yet, and emails that failed. */
    toResume: c.unsent + c.failed,
    table: [
      ['Delivered', "The recipient's email provider accepted it.", delivered],
      ['Waiting for a result', "Handed over for delivery. The recipient's email provider hasn't replied yet.", c.accepted],
      ...(phase === 'sending' || phase === 'starting' || r.notFinished > 0 ? [['Waiting to send', 'Waiting its turn.', r.notFinished] as const] : []),
      ...(notSent ? [['Not sent', 'Held when sending stopped. Resume sends these.', c.unsent] as const] : []),
      ['Bounced', "The address doesn't exist or the mailbox refused it. Postman won't email this address again.", c.bounced],
      ['Reported as spam', "Delivered, then the recipient marked it as spam. Postman won't email them again.", c.complained],
      ['Failed', `Postman couldn't send it, or the email service refused it. It didn't reach the recipient.${resumable ? ' Resume tries these again.' : ''}`, failed],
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
  const halted = 'Halted: too many emails bounced';
  return {
    starting: 'Starting…',
    sending: `Sending: ${n(done)} of ${n(r.recipientCount)} done`,
    sent: `Sent to ${n(sentTo)} of ${n(r.recipientCount)}`,
    none: 'Nobody was left to send to',
    stopping: 'Stopping…',
    stopped: `Stopped: sent to ${n(sentTo)} of ${n(r.recipientCount)}`,
    halting: halted,
    halted,
  }[phaseOf(r)];
};

/** What the page's status region says when the state changes (UX-34, UX-58): never counts as they tick. */
export function changeSaid(from: Phase, r: CampaignRunStatus): string | null {
  const to = phaseOf(r);
  if (from === to) return null;
  if (to === 'sending') return 'Sending started.';
  if (to === 'sent') return `Sending finished. Sent to ${n(rows(r).sentTo)} of ${n(r.recipientCount)}.`;
  if (to === 'none') return 'Finished. Nobody was left to send to, so no emails were sent.';
  if (to === 'stopping') return 'Stopping.';
  if (to === 'stopped') return `Sending stopped. Sent to ${n(rows(r).sentTo)} of ${n(r.recipientCount)}.`;
  if (to === 'halting' || (to === 'halted' && from !== 'halting')) return 'Sending halted: too many emails bounced.';
  if (to === 'halted') return r.canResume ? 'You can resume sending now.' : null;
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
    // Finished (Sent, or Stopped or Halted with the stop job done): the slow pace for 24 h, for late results.
    const pace = () => {
      const r = last.current;
      if (!r || !r.finishedAt || (r.status !== 'done' && r.status !== 'stopped' && r.status !== 'halted')) return SENDING_POLL_MS;
      return Date.parse(r.asOf) - Date.parse(r.finishedAt) > SENT_POLL_FOR_MS ? null : SENT_POLL_MS;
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

/** The postmark's time: the start while Starting or Sending, the Stop or halt, or the finish once done. */
const postmarkAt = (r: CampaignRunStatus, phase: Phase) =>
  HELD.has(phase) ? r.stoppedAt! : phase === 'sent' || phase === 'none' ? (r.finishedAt ?? r.asOf) : r.startedAt;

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
  const held = phase !== null && HELD.has(phase);
  const deleted = run?.report.deletedAt ?? null;
  const reportOk = !deleted && (phase === 'sent' || phase === 'stopped' || phase === 'halting' || phase === 'halted');

  // Stop and Resume (S-055). After either, the page refreshes and focus goes to the heading; with no reply,
  // a note says so under it instead (FE-97 (b)); a 409 race just refreshes (D-148 (4)).
  const [dialog, setDialog] = useState<'stop' | 'resume' | null>(null);
  const [noReply, setNoReply] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const focusAfter = useRef<string | null>(null);
  const takeFocus = () => {
    const id = focusAfter.current;
    focusAfter.current = null;
    return id;
  };
  const settled = (o: ControlOutcome) => {
    focusAfter.current = o === 'noreply' ? 'run-noreply' : 'run-h';
    setNoReply(o === 'noreply');
    setDialog(null);
    refreshNow();
  };
  const open = (d: 'stop' | 'resume') => {
    setNoReply(false);
    setDialog(d);
  };
  const resumeButton = (variant: 'default' | 'outline') =>
    phase === 'halting' ? (
      <>
        <Button type="button" variant="outline" unavailable aria-disabled="true" aria-describedby="resume-why">
          Resume sending
        </Button>
        <p id="resume-why" className="text-sm text-muted-foreground">
          You can resume in a few seconds, once the last emails finish.
        </p>
      </>
    ) : (
      run?.canResume && (
        <Button type="button" variant={variant} onClick={() => open('resume')}>
          Resume sending
        </Button>
      )
    );
  const download = run && (
    <Button asChild variant={phase === 'halting' || phase === 'halted' ? 'default' : 'outline'}>
      <a
        href={`/api/campaigns/${draft.id}/report.csv`}
        download
        onClick={() => {
          setDownloading(reportFilename(draft.name, new Date()));
          announce('Downloading the report.');
        }}
      >
        Download report
      </a>
    </Button>
  );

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
                  <ToLines deleted={!!deleted} />
                </EnvelopeTo>
              )}
              {run && look && (
                <Postmark tone={look.variant === 'warning' ? 'warn' : look.variant === 'success' ? 'ok' : 'live'} title={look.word}>
                  {/* When: the start while Starting or Sending ("from" while Sending), the Stop or halt, or the finish once done. */}
                  <span>
                    {day(postmarkAt(run, phase!))}
                    <br />
                    {phase === 'sending' ? 'from ' : ''}
                    {clock(Date.parse(postmarkAt(run, phase!)))} SGT
                  </span>
                </Postmark>
              )}
            </Envelope>
          </section>

          {run && r && (
            <section aria-labelledby="run-h" className="space-y-2">
              <h2 id="run-h" tabIndex={-1} className="text-sheet">
                {heading(run)}
              </h2>
              {noReply && (
                <Alert variant="info" id="run-noreply" tabIndex={-1}>
                  <InfoIcon aria-hidden="true" />
                  <AlertDescription>
                    <p>We didn't hear back. Check the status below before trying again.</p>
                  </AlertDescription>
                </Alert>
              )}
              {phase === 'starting' &&
                (Date.parse(run.asOf) - Date.parse(run.startedAt) > SLOW_START_MS ? (
                  <p>
                    <strong>This is taking longer than usual.</strong> You don't need to do anything, and nobody gets the email twice. If it's still starting at{' '}
                    {clock(Date.parse(run.startedAt) + 15 * 60_000)} SGT, {contactUrl ? <a href={contactUrl}>contact us</a> : 'contact us'}.
                  </p>
                ) : (
                  <>
                    {/* After a Resume some already went, so no count from the review. */}
                    <p>Postman has your campaign and is getting {review && r.done === 0 ? `${n(review.counts.willReceive)} emails` : 'the emails'} ready. Sending begins in a few seconds.</p>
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
                  <div className="mt-1 flex flex-wrap items-center gap-3">
                    <Button type="button" variant="outline" onClick={() => open('stop')}>
                      <SquareIcon aria-hidden="true" />
                      Stop sending
                    </Button>
                  </div>
                </>
              )}
              {phase === 'stopping' && (
                <p>You stopped sending at {clock(Date.parse(run.stoppedAt!))} SGT. No new emails go out. Emails already handed over are finishing, which takes a few seconds.</p>
              )}
              {phase === 'stopped' && (
                <p>
                  You stopped sending at {clock(Date.parse(run.stoppedAt!))} SGT.
                  {run.counts.unsent > 0 && ` ${n(run.counts.unsent)} ${run.counts.unsent === 1 ? "email wasn't" : "emails weren't"} sent.`}
                  {run.canResume && ' Resume sending to send them.'}
                </p>
              )}
              {(phase === 'halting' || phase === 'halted') && run.halt && (
                <>
                  <p>
                    Postman stopped sending at {clock(Date.parse(run.stoppedAt!))} SGT because {n(run.halt.hardBounces)} of the {n(run.halt.sent)} emails sent so far bounced. More
                    than 1 in 20 bouncing usually means the addresses in your file are old or mistyped.
                  </p>
                  {!deleted && (
                    <Alert variant="warning">
                      <TriangleAlertIcon aria-hidden="true" />
                      <AlertDescription>
                        <p className="font-semibold">What to do next</p>
                        <ol className="mt-1 list-decimal space-y-1 pl-5">
                          <li>Download the report and filter the Status column for Bounced, to see which addresses bounced.</li>
                          <li>
                            If the rest of your file is right, resume sending to the other {n(r.toResume)} recipients. Postman won't email the bounced addresses again, so they're
                            skipped. If not, leave this campaign stopped and send a new campaign with a corrected file.
                          </li>
                        </ol>
                      </AlertDescription>
                    </Alert>
                  )}
                </>
              )}
              {reportOk && (
                <>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
                    {phase === 'stopped' && resumeButton('default')}
                    {download}
                    {(phase === 'halting' || phase === 'halted') && resumeButton('outline')}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    The report is a CSV file of every recipient and what happened to their email.{run.report.until && ` Available until ${day(run.report.until)}.`}
                  </p>
                  {downloading && (
                    <p className="flex items-start gap-2 text-sm">
                      <CircleCheckIcon className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                      <span>Downloading {downloading}. A large file can take a minute.</span>
                    </p>
                  )}
                </>
              )}
              {deleted && (
                <p className="text-sm text-muted-foreground">
                  The report and every recipient's details were deleted on {day(deleted)}, 30 days after sending. The counts below stay.
                </p>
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

          {run && r && (phase === 'sending' || phase === 'sent' || held) && (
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

          <SentLetter deleted={!!deleted} />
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
            {run && held && (
              <>
                <dt>{phase === 'halting' || phase === 'halted' ? 'Halted' : 'Stopped'}</dt>
                <dd>{sameDay(run.startedAt, run.stoppedAt!) ? `${clock(Date.parse(run.stoppedAt!))} SGT` : `${dateTime(run.stoppedAt!)} SGT`}</dd>
              </>
            )}
            {run && (reportOk || deleted) && (
              <>
                <dt>Report</dt>
                <dd>{deleted ? `Deleted ${day(deleted)}` : run.report.until ? `Until ${day(run.report.until)}` : 'Available'}</dd>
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
      {run && r && (
        <>
          <StopDialog open={dialog === 'stop'} sentSoFar={r.done} total={run.recipientCount} onClose={() => setDialog(null)} onDone={settled} focusAfter={takeFocus} />
          <ResumeDialog
            open={dialog === 'resume'}
            count={r.toResume}
            sent={r.sentTo}
            unconfirmed={run.counts.unconfirmed}
            onClose={() => setDialog(null)}
            onDone={settled}
            focusAfter={takeFocus}
          />
        </>
      )}
    </>
  );
}

const PROBLEM_ROWS = new Set(['Bounced', 'Reported as spam', 'Failed', 'Unconfirmed']);

/**
 * "from flu-oct.csv" and "390 left out when you reviewed it" (D-102 (5): no "fewer than" this sprint). Once the
 * recipients are deleted the review counts are gone, so the left-out line goes too (D-148 (4)).
 */
function ToLines({ deleted }: { deleted: boolean }) {
  const { review } = useDraft().recipients;
  if (!review) return null;
  const leftOut = leftOutCount(review.counts, review.keepDuplicates);
  return (
    <>
      <span className="block">from {review.filename}</span>
      {leftOut > 0 && !deleted && <span className="block">{n(leftOut)} left out when you reviewed it</span>}
    </>
  );
}

/** "What you sent": the email as the first recipient got it, drawn as the letter (D-117 (7)); no row once deleted. */
function SentLetter({ deleted }: { deleted: boolean }) {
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
        <h2 id="wys-h" className="text-section font-semibold">
          What you sent
        </h2>
        {deleted ? (
          <p className="text-sm text-ink-soft">Recipient details were deleted 30 days after sending.</p>
        ) : (
          preview?.row && (
            <p className="text-sm text-ink-soft">
              As row {n(preview.row.rowNo)} saw it, {preview.row.recipient}
            </p>
          )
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
