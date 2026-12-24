import { Fragment, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { reportFilename, type CampaignRunStatus, type EmailPreview, type LastTest } from '@postwoman/contracts';
import { CircleCheckIcon, InfoIcon, OctagonPauseIcon, RefreshCwIcon, SendIcon, SquareIcon, TriangleAlertIcon } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { api, clock } from '../api.js';
import { useSignedIn } from '../auth/RequireSession.js';
import { useSiteLinks } from '../contact.js';
import hold from '../assets/postie/hold.svg?url';
import lean from '../assets/postie/lean.svg?url';
import { COLUMN, type Field } from '../shell.js';
import { useDraft } from './CampaignLayout.js';
import { EnvelopeFrom, EnvelopeTo, Postmark } from './Envelope.js';
import { Parked, Progress, Ride } from './Ride.js';
import { RETENTION_WORDS } from './retention.js';
import { dayWords } from './Singpass.js';
import { Opened } from './Opened.js';
import { Letter } from './Preview.js';
import { Retry } from './Retry.js';
import { ResumeDialog, StopDialog, type ControlOutcome } from './RunControl.js';
import type { LateNote } from './Scheduled.js';
import { StatusField } from './StatusField.js';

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
    case 'done': return totalOf(r) === 0 ? 'none' : 'sent';
    case 'stopping': return 'stopping';
    case 'stopped': return 'stopped';
    case 'halted': return r.finishedAt ? 'halted' : 'halting';
    default: return 'sending';
  }
};
const HELD = new Set<Phase>(['stopping', 'stopped', 'halting', 'halted']);

/** How often to poll: 5 s until finished (Sent, or Stopped or Halted with the stop job done), then 60 s for 24 h, then never. */
const paceOf = (r: CampaignRunStatus): number | null => {
  if (!r.finishedAt || (r.status !== 'done' && r.status !== 'stopped' && r.status !== 'halted')) return SENDING_POLL_MS;
  return Date.parse(r.asOf) - Date.parse(r.finishedAt) > SENT_POLL_FOR_MS ? null : SENT_POLL_MS;
};

/** Recipients skipped when sending started: unsubscribed or blacklisted since Review ("Not sent to", D-155 (3)). */
const skippedOf = (r: CampaignRunStatus) => r.counts.skippedBlacklisted + r.counts.skippedUnsubscribed;
/** The Total and the "of M" (D-155 (3)): every row of the run but the skipped ones. */
export const totalOf = (r: CampaignRunStatus) => r.recipientCount - skippedOf(r);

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
 * The field's colour (flourish/BUILD.md): coral until the run finishes, then green, or marigold with problems, since
 * green would read as success (D-110 (3a)). Marigold too when nobody was left, as nothing was sent, and before the first
 * answer, as the page loads on it.
 */
export function fieldOf(r: CampaignRunStatus | null): Field {
  if (!r || (r.status === 'done' && (r.problems || phaseOf(r) === 'none'))) return 'marigold';
  return r.status === 'done' ? 'green' : 'coral';
}

/**
 * The status rows (D-102 (7) as amended by D-155 (3)): opened folds into Delivered; Failed is only emails Postman
 * tried to send (failed, rejected). Skipped rows are not in the table or the Total: they're "Not sent to". Held rows
 * (`unsent`) get their own Not sent row once a run has stopped or halted, or has any (D-148 (4)). "Waiting to send"
 * shows while anything is still being sent. The rows add up to the Total. Display only: the list's problem rule
 * (core PROBLEM_STATUSES, from contracts FAILED_STATUSES) still counts unsent rows.
 */
export function rows(r: CampaignRunStatus) {
  const c = r.counts;
  const phase = phaseOf(r);
  const total = totalOf(r);
  const delivered = c.delivered + c.opened;
  const notSent = HELD.has(phase) || c.unsent > 0;
  return {
    total,
    skipped: skippedOf(r),
    sentTo: c.accepted + delivered + c.complained,
    done: total - r.notFinished,
    /** What Resume sends to (D-147 (6)): everyone not sent yet, and emails that failed. */
    toResume: c.unsent + c.failed,
    table: [
      ['Delivered', delivered],
      ['Waiting for a result', c.accepted],
      ...(phase === 'sending' || phase === 'starting' || r.notFinished > 0 ? [['Waiting to send', r.notFinished] as const] : []),
      ...(notSent ? [['Not sent', c.unsent] as const] : []),
      ['Bounced', c.bounced],
      ['Reported as spam', c.complained],
      ['Failed', c.failed + c.rejected],
      ['Unconfirmed', c.unconfirmed],
    ] as const,
  };
}

/** "What each status means" (status.html, D-156 rule 3: on demand). */
const MEANS = [
  ['Delivered', "The recipient's email provider accepted it."],
  ['Waiting for a result', "Handed over for delivery. The recipient's email provider hasn't replied yet."],
  ['Waiting to send', 'Waiting its turn.'],
  ['Not sent', 'Held when sending stopped. Resume sends these.'],
  ['Bounced', "The address doesn't exist or the mailbox refused it. Postman won't email this address again."],
  ['Reported as spam', "Delivered, then the recipient marked it as spam. Postman won't email them again."],
  ['Failed', "Postman couldn't send it, or the email service refused it. It didn't reach the recipient. Resume tries these again."],
  ['Unconfirmed', "Handed over, but no result came back, so it may have arrived. Postman doesn't send these again, so nobody gets it twice."],
  ['Not sent to', "Decided when sending started: addresses that aren't valid, and people who unsubscribed or whose earlier email bounced or was reported as spam."],
] as const;


/** The send sheet's Last test fact (confirm.html, UX-68): the time; "before the last change"; or None (D-106). */
export function lastTestLine(t: LastTest): string {
  if (!t.sentAt || t.status === 'none') return 'None';
  const at = `${clock(Date.parse(t.sentAt))} SGT`;
  return t.status === 'changed' ? `${at}, before the last change` : at;
}

const heading = (r: CampaignRunStatus) => {
  const { sentTo, done, total } = rows(r);
  const halted = 'Halted: too many emails bounced';
  return {
    starting: 'Starting…',
    sending: `Sending: ${n(done)} of ${n(total)} done`,
    sent: `Sent to ${n(sentTo)} of ${n(total)}`,
    none: 'Nobody was left to send to',
    stopping: 'Stopping…',
    stopped: `Stopped: sent to ${n(sentTo)} of ${n(total)}`,
    halting: halted,
    halted,
  }[phaseOf(r)];
};

/** What the page's status region says when the state changes (UX-34, UX-58): never counts as they tick. */
export function changeSaid(from: Phase, r: CampaignRunStatus): string | null {
  const to = phaseOf(r);
  if (from === to) return null;
  if (to === 'sending') return 'Sending started.';
  if (to === 'sent') return `Sending finished. Sent to ${n(rows(r).sentTo)} of ${n(totalOf(r))}.`;
  if (to === 'none') return 'Finished. Nobody was left to send to, so no emails were sent.';
  if (to === 'stopping') return 'Stopping.';
  if (to === 'stopped') return `Sending stopped. Sent to ${n(rows(r).sentTo)} of ${n(totalOf(r))}.`;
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
  const [refreshing, setRefreshing] = useState(false); // a Refresh the officer pressed, until its poll answers (S-065)
  const last = useRef<CampaignRunStatus | null>(null);
  const failing = useRef(false);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    const pace = () => (last.current ? paceOf(last.current) : SENDING_POLL_MS);
    const poll = async () => {
      clearTimeout(timer);
      if (busy || document.hidden || (last.current && pace() === null)) return setRefreshing(false);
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
        if (live) setRefreshing(false);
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
  return {
    run,
    failedAt,
    refreshing,
    refreshNow: (byHand = false) => (setRefreshing(byHand), setRefresh((x) => x + 1)),
  };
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
  const { run, failedAt, refreshing, refreshNow } = useRun(draft.id, announce);
  const review = recipients.review;
  const phase = run ? phaseOf(run) : null;
  const look = run && lookOf(run);
  const r = run && rows(run);
  // Arriving from the send dialog: focus the status heading once it's there (accessibility.md "Send and status").
  // Arriving from a schedule change that was too late (cancel-too-late, reschedule-too-late): focus the note.
  const { state } = useLocation() as { state: { focusRun?: boolean; late?: LateNote } | null };
  const late = state?.late ?? null;
  const focused = useRef(false);
  useEffect(() => {
    if (!run || focused.current || !(state?.focusRun || late)) return;
    focused.current = true;
    document.getElementById(late ? 'run-late' : 'run-h')?.focus();
    if (late) announce(late === 'cancel' ? 'Sending started before your cancel reached us.' : 'Sending started before your new time reached us.');
  }, [run, state, late, announce]);
  const held = phase !== null && HELD.has(phase);
  const finished = phase === 'sent' || phase === 'none';
  const deleted = run?.report.deletedAt ?? null;
  const reportOk = !deleted && (phase === 'sent' || phase === 'stopped' || phase === 'halting' || phase === 'halted');
  const list = review?.listId != null;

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
      <StatusField field={fieldOf(run)} held={finished}>
        {!run && !failedAt && <p className="mt-6 text-muted-foreground">Loading sending status…</p>}
        {(run || failedAt) && (
          <section aria-label="What you sent" className="run__sent">
            {/* Finished: a letter the postie holds up. He laughs only when all is well; else he leans on it (BUILD.md). */}
            {finished && (phase === 'sent' && !run?.problems ? <img src={hold} alt="" className="run__postie" /> : <img src={lean} alt="" className="run__postie run__postie--lean" />)}
            <div className={finished ? 'run__facts paper' : 'run__facts'}>
              {phase === 'none' ? (
                <dl className="m-0 min-w-0">
                  <dt className="text-sm text-ink-soft">To</dt>
                  <dd className="m-0">
                    <strong className="run__count block font-bold">Nobody</strong>{' '}
                    <span className="mt-1 block text-ink-soft">{review?.filename ? `${review.filename}, nobody left to send to` : 'Nobody left to send to'}</span>
                  </dd>
                </dl>
              ) : (
                <EnvelopeTo size="page" count={r && run.status !== 'materialising' ? r.total : (review?.counts.willReceive ?? 0)}>
                  {/* No file name (the review didn't load): no "from" line rather than a placeholder. */}
                  {review?.filename && (list ? `from the list ${review.filename}` : `from ${review.filename}`)}
                </EnvelopeTo>
              )}
              <EnvelopeFrom from={`${message.fromName} ${draft.sender.via}`} replyTo={message.replyTo || draft.officerEmail} />
              {run && look && (
                <Postmark tone={look.variant === 'warning' ? 'warn' : look.variant === 'success' ? 'ok' : 'live'} title={look.word} campaignId={draft.id} cancelled={finished}>
                  {/* When: the start while Starting or Sending ("from" while Sending), the Stop or halt, or the finish once done. */}
                  <span>
                    {day(postmarkAt(run, phase!))}
                    <br />
                    {phase === 'sending' ? 'from ' : ''}
                    {clock(Date.parse(postmarkAt(run, phase!)))} SGT
                  </span>
                </Postmark>
              )}
              {draft.singpass?.openUntil && (
                // UX-73 `sent`: the last full day (D-184 (3)); the nightly job expires them the night after (ADR 0006 §7).
                <p className="run__until m-0 text-sm">
                  <strong>Can be opened until the end of {dayWords(draft.singpass.openUntil)}</strong>, {RETENTION_WORDS[draft.singpass.retentionDays]} after sending started. Then each message is deleted.
                </p>
              )}
            </div>
          </section>
        )}

        {run && r && (
          <section aria-labelledby="run-h" className={held ? 'run__status run__status--parked' : 'run__status'}>
            {late && (
              <Alert variant="info" id="run-late" tabIndex={-1}>
                <InfoIcon aria-hidden="true" />
                <AlertDescription>
                  <p>
                    {late === 'cancel'
                      ? "Sending started before your cancel reached us, so the schedule wasn't cancelled. You can stop sending once it's under way."
                      : "Sending started before your new time reached us, so it's sending now. You can stop sending once it's under way."}
                  </p>
                </AlertDescription>
              </Alert>
            )}
            <h2 id="run-h" tabIndex={-1} className={finished ? 'text-hero' : 'text-sheet'}>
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
            {phase === 'starting' && (
              <>
                <p>Sending begins in a few seconds. You can leave this page.</p>
                {Date.parse(run.asOf) - Date.parse(run.startedAt) > SLOW_START_MS && (
                  <p>
                    This is taking longer than usual. You don't need to do anything, and nobody gets the email twice. If it's still starting at{' '}
                    {clock(Date.parse(run.startedAt) + 15 * 60_000)} SGT, {contactUrl ? <a href={contactUrl}>contact us</a> : 'contact us'}.
                  </p>
                )}
              </>
            )}
            {phase === 'starting' && <Ride value={0} max={r.total} />}
            {/* S-064: the postie rides the bar only while it's true: sending, the last refresh worked, no dialog over it. */}
            {phase === 'sending' && <Ride value={r.done} max={r.total} moving={!failedAt && dialog === null} label={`${n(r.done)} of ${n(r.total)} done`} />}
            {phase === 'stopping' && <p>No new emails go out. Emails already handed over finish in a few seconds.</p>}
            {(phase === 'halting' || phase === 'halted') && run.halt && (
              <>
                <p>
                  {n(run.halt.hardBounces)} of the first {n(run.halt.sent)} emails bounced. That usually means old or mistyped addresses.
                </p>
                {!deleted && (
                  <Alert variant="warning">
                    <TriangleAlertIcon aria-hidden="true" />
                    <AlertDescription>
                      <p className="font-semibold">What to do next</p>
                      <ol className="mt-1 list-decimal space-y-1 pl-5">
                        <li>Download the report and filter Status for Bounced.</li>
                        <li>If the rest of your file is right, resume. Bounced addresses are skipped. If not, leave this campaign stopped and send a new campaign with a corrected file.</li>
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
                  {phase === 'sent' && <Retry run={run} onDone={settled} focusAfter={takeFocus} />}
                  {(phase === 'halting' || phase === 'halted') && resumeButton('outline')}
                </div>
                {run.report.until && <p className="text-sm text-muted-foreground">Available until {day(run.report.until)}</p>}
                {downloading && (
                  <p className="flex items-start gap-2 text-sm">
                    <CircleCheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-words">Downloading {downloading}. A large file can take a minute.</span>
                  </p>
                )}
              </>
            )}
            {deleted && (
              <p className="text-sm text-muted-foreground">The report and recipient details were deleted on {day(deleted)}, 30 days after sending. The counts below stay.</p>
            )}
            {phase === 'none' && <p>Everyone unsubscribed or bounced before sending started, so nothing was sent.</p>}
            {held && <Parked />}
          </section>
        )}
        {/* UX-75 9d: everyone sent, so the bar is full. The postie is off his bicycle and holds the letter. */}
        {phase === 'sent' && r?.sentTo === r?.total && <Progress value={r!.total} max={r!.total} label={`${n(r!.total)} of ${n(r!.total)} done`} />}
      </StatusField>

      {/* On the paper under the field: what goes with the bar, the counts and what was sent; the details on the right. */}
      <div className={`${COLUMN} grid items-start gap-8 pt-5 pb-16 lg:grid-cols-[minmax(0,1fr)_300px]`}>
        <div className="min-w-0 space-y-8">
          <div className="mb-4 space-y-2 empty:hidden">
            {phase === 'sending' && (
              <>
                <p>You can leave this page. Sending carries on.</p>
                <Button type="button" variant="outline" onClick={() => open('stop')}>
                  <SquareIcon aria-hidden="true" />
                  Stop sending
                </Button>
              </>
            )}
            <SyncLine run={run} phase={phase} failedAt={failedAt} refreshing={refreshing} refresh={() => refreshNow(true)} />
          </div>

          {run && r && (phase === 'sending' || phase === 'sent' || held) && (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-lg border border-border bg-card">
                <table className="w-full text-left">
                  <caption className="sr-only">What happened to each email, with the number of emails in each state</caption>
                  <thead>
                    <tr className="border-b border-border bg-muted text-sm text-ink-soft">
                      <th scope="col" className="px-4 py-2 font-normal">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-2 text-right font-normal">
                        Emails
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.table.map(([label, count]) => {
                      // Problem rows warn when non-zero (DESIGN.md Tables); zero rows stay, muted.
                      const problem = count > 0 && PROBLEM_ROWS.has(label);
                      return (
                        <tr key={label} className={`border-b border-border ${problem ? 'bg-warning-muted' : count ? '' : 'text-muted-foreground'}`}>
                          <th scope="row" className="px-4 py-2 font-semibold">
                            <span className="inline-flex items-center gap-1.5">
                              {problem && <TriangleAlertIcon className="size-4 text-warning" aria-hidden="true" />}
                              {label}
                            </span>
                          </th>
                          <td className="px-4 py-2 text-right font-semibold tabular-nums">{n(count)}</td>
                        </tr>
                      );
                    })}
                    <tr>
                      <th scope="row" className="px-4 py-2 font-semibold">
                        Total
                      </th>
                      <td className="px-4 py-2 text-right font-semibold tabular-nums">{n(r.total)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              {/* S-061 (SA-60 §7, D-155 (3)): decided when sending started, so not in the Total. Hidden with nothing in it (UX-66). */}
              {(r.skipped > 0 || (!list && run.invalidAddresses > 0)) && (
              <div className="overflow-hidden rounded-lg border border-border bg-card">
                <table className="w-full text-left">
                  <caption className="border-b border-border bg-muted px-4 py-2 text-left text-sm text-ink-soft">Not sent to</caption>
                  <tbody>
                    {!list && (
                      <tr className={`border-b border-border ${run.invalidAddresses ? '' : 'text-muted-foreground'}`}>
                        <th scope="row" className="px-4 py-2 font-semibold">
                          Invalid address
                        </th>
                        <td className="px-4 py-2 text-right font-semibold tabular-nums">{n(run.invalidAddresses)}</td>
                      </tr>
                    )}
                    <tr className={r.skipped ? '' : 'text-muted-foreground'}>
                      <th scope="row" className="px-4 py-2 font-semibold">
                        Unsubscribed or bounced before
                      </th>
                      <td className="px-4 py-2 text-right font-semibold tabular-nums">{n(r.skipped)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              )}
              <details className="group">
                <summary className="cursor-pointer font-medium text-primary underline underline-offset-3">What each status means</summary>
                <dl className="mt-3 grid gap-x-4 gap-y-2 sm:grid-cols-[12rem_minmax(0,1fr)] [&>dd]:m-0 [&>dd]:text-ink-soft max-sm:[&>dd]:mb-2 [&>dt]:font-semibold">
                  {MEANS.map(([term, means]) => (
                    <Fragment key={term}>
                      <dt>{term}</dt>
                      <dd>{means}</dd>
                    </Fragment>
                  ))}
                </dl>
              </details>
            </div>
          )}

          {draft.kind === 'singpass' && run && phase !== 'starting' && <Opened sending={phase === 'sending'} />}
          <SentLetter deleted={!!deleted} />
        </div>

        <aside aria-label="Details" className="grid justify-items-start gap-4 lg:sticky lg:top-4">
          {run && (
            <dl className="m-0 grid w-full grid-cols-[6rem_minmax(0,1fr)] [&>dd]:m-0 [&>dd]:border-b [&>dd]:border-border [&>dd]:py-2 [&>dt]:border-b [&>dt]:border-border [&>dt]:py-2 [&>dt]:text-ink-soft">
              <dt>Started</dt>
              <dd>{dateTime(run.startedAt)} SGT</dd>
              {held && (
                <>
                  <dt>{phase === 'halting' || phase === 'halted' ? 'Halted' : 'Stopped'}</dt>
                  <dd>{sameDay(run.startedAt, run.stoppedAt!) ? `${clock(Date.parse(run.stoppedAt!))} SGT` : `${dateTime(run.stoppedAt!)} SGT`}</dd>
                </>
              )}
            </dl>
          )}
          {(phase === 'sent' || phase === 'none' || phase === 'stopped' || phase === 'halted') && feedbackUrl && (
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
          <StopDialog open={dialog === 'stop'} sentSoFar={r.done} total={r.total} onClose={() => setDialog(null)} onDone={settled} focusAfter={takeFocus} />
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
 * "What you sent": the email as the first recipient got it, drawn as the letter (D-117 (7)), under "Row N" (a list
 * campaign: the address); no row once deleted. The scheduled page shows it as "What you're sending".
 */
export function SentLetter({ deleted, title = 'What you sent' }: { deleted: boolean; title?: string }) {
  const { draft, message, revision, recipients } = useDraft();
  const list = recipients.review?.listId != null;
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
          {title}
        </h2>
        {!deleted && preview?.row && <p className="text-sm text-ink-soft">{list ? preview.row.recipient : `Row ${n(preview.row.rowNo)}`}</p>}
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

/**
 * S-065 (UX-70): one line under the run says how often the page updates and when it last did, with Refresh. A failed
 * poll (9c, firstfail) takes the same slot and keeps the numbers. Not a live region: the status paragraph announces state
 * changes only (D-102), and a failed poll's "Couldn't refresh. Retrying." is announced by the poller. Gone for Nobody
 * (9f), after the 24 h of late results, and once the report is deleted. The button stays one element in every state, so
 * focus stays on it while it reads "Refreshing…".
 */
function SyncLine({ run, phase, failedAt, refreshing, refresh }: { run: CampaignRunStatus | null; phase: Phase | null; failedAt: number | null; refreshing: boolean; refresh: () => void }) {
  const pace = run && paceOf(run);
  if (failedAt === null && (!run || phase === 'none' || pace === null || run.report.deletedAt)) return null;
  const text =
    failedAt !== null
      ? `Couldn't refresh at ${seconds(new Date(failedAt).toISOString())} SGT.${run ? ` Showing numbers from ${seconds(run.asOf)} SGT.` : ''} Retrying…`
      : `${phase === 'sent' ? 'Results can take a few hours to arrive. ' : ''}Updates every ${pace === SENT_POLL_MS ? 'minute' : '5 seconds'}. Updated ${seconds(run!.asOf)} SGT`;
  return (
    <p className={`grid grid-cols-[auto_auto_auto] items-center justify-start gap-x-3 gap-y-2 text-sm max-sm:grid-cols-[auto_minmax(0,1fr)] ${
        // 9c, firstfail: the error note box (status.html .note--error), so the numbers read as maybe stale.
        failedAt !== null ? 'rounded-md border border-danger-border bg-danger-muted px-3 py-2 text-foreground' : 'py-1 text-muted-foreground'
      }`}>
      {failedAt !== null ? <TriangleAlertIcon className="size-4 text-danger" aria-hidden="true" /> : <RefreshCwIcon className="size-4" aria-hidden="true" />}
      <span>{text}</span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="justify-self-start max-sm:col-start-2 aria-disabled:cursor-progress"
        aria-disabled={refreshing || undefined}
        onClick={() => !refreshing && refresh()}
      >
        {refreshing && <Spinner />}
        {refreshing ? 'Refreshing…' : 'Refresh'}
      </Button>
    </p>
  );
}
