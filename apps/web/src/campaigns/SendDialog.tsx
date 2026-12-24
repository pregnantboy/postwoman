import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { attributeFallbackFix, imageHostFix, protectedFieldFix, protectedLinkFix, type CampaignScheduled, type SendBlocker, type SendBlockedBody, type SendStarted } from '@postwoman/contracts';
import { CalendarClockIcon, CircleAlertIcon, InfoIcon, LoaderCircleIcon, SendIcon, TriangleAlertIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertDialog, AlertDialogContent, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { api, ApiError, serverNow } from '../api.js';
import { useSiteLinks } from '../contact.js';
import { SECTIONS, type Section } from './blockers.js';
import sit from '../assets/postie/sit.svg?url';
import { Breakable } from './Breakable.js';
import { CampaignStamp } from './CampaignStamp.js';
import { useDraft } from './CampaignLayout.js';
import { Envelope, EnvelopeFrom, EnvelopeTo, FieldText, SHEET_BODY, Stamp } from './Envelope.js';
import { lastTestLine } from './RunStatus.js';
import { focusSection } from './sections.js';
import { dateBounds, inWords, nextMinute, scheduleIso, sgtClock, sgtDateTime, sgtInputs, stampDay, timeError, timeProblem, type TimeProblem } from './when.js';
import { fileFix } from '../editor/file-status.js';
import './campaign.css';

// The send confirmation (S-051, J5, D-009, D-100, D-101, D-102; envelope/confirm.html 8a-8m,
// components.md SendConfirmDialog, accessibility.md "Send and status"). Every answer of the send route
// shows in the dialog; nothing closes silently. Legacy's confirm swallowed errors (email/EmailSend.tsx:58-78).
// Schedule lives here too (S-054, confirm.html when-*): every Send-now check, then the time in SGT (SA-60 §4-§5).

const NO_REPLY_MS = 30_000;
const n = (x: number) => x.toLocaleString('en-SG');

type Failure =
  | { kind: 'busy' | 'noreply' | 'changed' | 'unsaved' }
  /** Not a draft any more: started from another tab, or already scheduled (the status says which). */
  | { kind: 'already'; status: string }
  | { kind: 'blocked'; blockers: SendBlocker[] }
  | { kind: 'allowlist'; count: number }
  /** The server says the test isn't current (D-106 backstop, 8m): the dialog asks for the acknowledgement. */
  | { kind: 'test'; code: 'test_needed' | 'test_changed' };

/** A server blocker in the section-flag wording (blockers.ts, one source of wording) and its section. */
export function blockerLine(b: SendBlocker, filename: string | undefined): [string, Section | null] {
  switch (b.code) {
    case 'sender_name_missing': return ['Add a sender name', 'from'];
    case 'sender_name_invalid': return ['Fix the sender name: use only letters, numbers, spaces, dashes and underscores', 'from'];
    case 'reply_to_invalid': return ["Fix the reply-to address: it isn't a valid email address", 'from'];
    case 'subject_missing': return ['Add a subject', 'message'];
    case 'body_missing': return ['Write your message', 'message'];
    case 'template_invalid': return ['Fix a field in your message: write each field with two curly brackets on both sides, like {{name}}', 'message'];
    case 'image_host_not_allowed': return [imageHostFix(b.host), 'message'];
    case 'protected_link_missing': return [protectedLinkFix, 'message'];
    case 'protected_field_not_allowed': return [protectedFieldFix(b.field ?? ''), 'message'];
    case 'fallback_in_attribute': return [attributeFallbackFix(b.fallback ?? '|', b.place ?? 'link', b.label), 'message'];
    // SA-67 §7: a file still checked, or one that can't be used (another officer's has no name here).
    case 'file_checking': return [fileFix('pending', b.name)!, 'message'];
    case 'file_unusable': return [fileFix(b.reason ?? 'not_found', b.name)!, 'message'];
    case 'recipients_needed': return ['Add recipients', 'to'];
    case 'recipients_checking': return ['Recipients are still being checked: wait for checking to finish', 'to'];
    case 'field_missing': return [`Message uses {{${b.field}}}, which isn't in your recipients`, 'to'];
    case 'no_receiving_rows': return [`Upload a different file: no one in ${filename ?? 'your file'} can receive this email`, 'to'];
    case 'test_needed': return ['Send a test email', 'test'];
    case 'test_changed': return ['You changed the message after your last test: send another test', 'test'];
    default: return ['Something on the campaign changed. Check it and try again.', null];
  }
}

/** What a send attempt's failure means for the officer (the route's answers, FE-48; mockup notes). */
export function failureOf(err: unknown): Failure {
  // The autosave flush before sending failed (withSavedVersion): nothing was sent (D-102 (11)).
  if (err instanceof Error && err.message === 'unsaved') return { kind: 'unsaved' };
  if (!(err instanceof ApiError)) return { kind: err === 'timeout' || err instanceof TypeError ? 'noreply' : 'busy' };
  if (err.body.code === 'already_sent') return { kind: 'already', status: String(err.body.status ?? 'sending') };
  if (err.body.code === 'version_conflict') return { kind: 'changed' };
  if (err.body.code === 'send_blocked') {
    const blockers = (err.body as unknown as SendBlockedBody).blockers ?? [];
    // Outside production, recipients off the allowlist come first and alone (D-102 (3)).
    const off = blockers.find((b) => b.code === 'not_allowlisted');
    if (off) return { kind: 'allowlist', count: off.count ?? 0 };
    // A test code alone is the D-106 backstop (8m); with other blockers, 8g lists only the others.
    const others = blockers.filter((b) => b.code !== 'test_needed' && b.code !== 'test_changed');
    if (!others.length && blockers.length) return { kind: 'test', code: blockers.some((b) => b.code === 'test_needed') ? 'test_needed' : 'test_changed' };
    return { kind: 'blocked', blockers: others };
  }
  return { kind: 'busy' };
}

export function SendDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { draft, message, recipients, withSavedVersion, reload } = useDraft();
  const { recipientAllowlist } = useSiteLinks();
  const navigate = useNavigate();
  const review = recipients.review;
  const willReceive = review?.counts.willReceive ?? 0;
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  // No current test (D-106, UX-38 8j-8m): a note and a box the officer ticks to send without one.
  const [serverTest, setServerTest] = useState<'test_needed' | 'test_changed' | null>(null);
  const [ack, setAck] = useState(false);
  const [ackError, setAckError] = useState(false);
  const noTest = serverTest ? serverTest === 'test_needed' : draft.lastTest.status === 'none';
  const needsAck = serverTest !== null || draft.lastTest.status !== 'current';
  const gated = needsAck && !ack;
  const ackBox = useRef<HTMLInputElement>(null);
  const noteRef = useRef<HTMLDivElement>(null);
  // When to send (S-054): Now, or a date and time read as SGT. The time starts at the next whole hour.
  const [later, setLater] = useState(false);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [timeErr, setTimeErr] = useState<string | null>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const now = serverNow();
  const bounds = dateBounds(now);
  const atMs = date && time ? Date.parse(scheduleIso(date, time)) : NaN;
  const timeOk = later && !timeErr && timeProblem(date, time, now) === null;
  // Unticked, and back to Now, on every open (UX-38).
  useEffect(() => {
    if (!open) return;
    setAck(false);
    setAckError(false);
    setServerTest(null);
    setLater(false);
    setTimeErr(null);
    const start = sgtInputs(Math.ceil(nextMinute(serverNow()) / 3_600_000) * 3_600_000);
    setDate(start.date);
    setTime(start.time);
  }, [open]);
  const goBack = useRef<HTMLButtonElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  // Where focus goes once the dialog has closed; null returns it to Send.
  const after = useRef<(() => void) | null>(null);

  const showFailure = (f: Failure) => {
    setFailure(f);
    requestAnimationFrame(() => alertRef.current?.focus()); // the focus move is the announcement
  };

  const showTimeError = (problem: TimeProblem, latest?: string) => {
    setTimeErr(timeError(problem, serverNow(), latest));
    requestAnimationFrame(() => dateRef.current?.focus());
  };

  const send = async () => {
    if (busy) return;
    if (later) {
      const problem = timeProblem(date, time, serverNow());
      if (problem) return showTimeError(problem);
      setTimeErr(null); // a server's earlier answer, now out of date
    }
    if (gated) {
      // 8l: no request; the reason sits above the box, which takes focus.
      setAckError(true);
      requestAnimationFrame(() => ackBox.current?.focus());
      return;
    }
    setBusy(true);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      // The flag only when the officer ticked the box; otherwise the server's test check stands (D-106 (3)).
      const flag = needsAck && { sendWithoutTest: true };
      const call = later
        ? withSavedVersion((version) => api<CampaignScheduled>('POST', `/api/campaigns/${draft.id}/schedule`, { version, scheduledAt: scheduleIso(date, time), ...flag }))
        : withSavedVersion((version) => api<SendStarted>('POST', `/api/campaigns/${draft.id}/send`, { version, ...flag }));
      // No answer in time is "we don't know" (8e); a late answer is ignored, and Try again is safe (one-shot).
      await Promise.race([call, new Promise((_, reject) => (timer = setTimeout(() => reject('timeout'), NO_REPLY_MS)))]);
      close(reloadThen(statusPage)); // the page becomes Starting, or Scheduled; focus to its heading
    } catch (err) {
      // The server's clock disagrees with the inputs: the same error on them as the browser's check (when-past).
      if (err instanceof ApiError && (err.body.code === 'schedule_in_past' || err.body.code === 'schedule_too_far')) {
        setFailure(null);
        return showTimeError(err.body.code === 'schedule_in_past' ? 'past' : 'far', err.body.latest);
      }
      const f = failureOf(err);
      if (f.kind === 'test') {
        // 8m: the message changed under the dialog. Ask, rather than show an error; focus reads the note.
        setFailure(null);
        setServerTest(f.code);
        setAck(false);
        // The page under the dialog still thinks the test is current: load the campaign, so Test shows Recommended.
        void reload().catch(() => undefined);
        requestAnimationFrame(() => noteRef.current?.focus());
      } else showFailure(f);
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  };

  /** Closes, loads the campaign again, then runs `focus` (the page under the dialog has changed). */
  function close(focus: (() => void) | null) {
    after.current = focus;
    setFailure(null);
    onClose();
  }
  const statusPage = () => navigate('.', { replace: true, state: { focusRun: true } });
  const reloadThen = (focus: () => void) => () => void reload().then(focus, focus);
  const firstFlagged = () => {
    const f = failure?.kind === 'blocked' ? failure.blockers.map((b) => blockerLine(b, review?.filename)[1]).find(Boolean) : null;
    focusSection(f ?? SECTIONS[0]);
  };

  // What the dialog's one button does when it has no Go back, and so what Escape does (accessibility.md).
  const only: Record<string, { label: string; run: () => void } | undefined> = {
    changed: { label: 'Load the latest version', run: () => close(reloadThen(() => document.querySelector<HTMLElement>('main h1')?.focus())) },
    blocked: { label: 'Go back to the campaign', run: () => close(reloadThen(() => requestAnimationFrame(firstFlagged))) },
    already: { label: failure?.kind === 'already' && failure.status === 'scheduled' ? 'See the schedule' : 'See sending status', run: () => close(reloadThen(statusPage)) },
  };
  const single = failure ? only[failure.kind] : undefined;
  // Go back returns focus to Send. After "no reply" it also loads the campaign: if it did start, the
  // officer lands on its status, with focus on the heading.
  const back = () => {
    if (failure?.kind === 'noreply') void reload().then((d) => d.status !== 'draft' && statusPage(), () => undefined);
    close(null);
  };

  let error: ReactNode = null;
  if (failure) {
    const box = (variant: 'danger' | 'warning' | 'info', title: string, body: ReactNode) => (
      <Alert variant={variant} ref={alertRef} tabIndex={-1}>
        {variant === 'info' ? <InfoIcon aria-hidden="true" /> : variant === 'warning' ? <TriangleAlertIcon aria-hidden="true" /> : <CircleAlertIcon aria-hidden="true" />}
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription className="space-y-1">{body}</AlertDescription>
      </Alert>
    );
    error = {
      unsaved: () => box('danger', "We couldn't save your latest changes, so nothing was sent.", <p>Check your connection, then try again.</p>),
      busy: () =>
        later
          ? box('danger', "We couldn't schedule this campaign. Nothing was scheduled.", <p>Try again in a minute.</p>)
          : box('danger', "We couldn't start sending. Nothing was sent.", <p>Try again in a minute.</p>),
      noreply: () =>
        box('warning', later ? "We didn't hear back, so we don't know if it was scheduled." : "We didn't hear back, so we don't know if sending started.", (
          <p>{later ? "Try again. It won't be scheduled twice." : 'Try again. Nobody gets the email twice.'}</p>
        )),
      changed: () => box('danger', 'This campaign was changed in another tab or window. Nothing was sent.', <p>Load the latest version and check it before you send.</p>),
      blocked: () =>
        box('danger', 'Something needs fixing before you can send. Nothing was sent.', (
          <>
            <ul className="mt-1 mb-2 list-disc pl-5">
              {failure.kind === 'blocked' && failure.blockers.map((b, i) => (
                  <li key={i}>
                    <Breakable text={blockerLine(b, review?.filename)[0]} />
                  </li>
                ))}
            </ul>
          </>
        )),
      allowlist: () => {
        const count = failure.kind === 'allowlist' ? failure.count : 0;
        return box('danger', `${n(count)} ${count === 1 ? "recipient isn't" : "recipients aren't"} on this test environment's allowlist. Nothing was sent.`, (
          <p>Upload a file with only test addresses, for example ones ending in @simulator.amazonses.com.</p>
        ));
      },
      test: () => null, // shown as the note, not an error (8m)
      already: () =>
        failure.kind === 'already' && failure.status === 'scheduled'
          ? box('info', 'This campaign is already scheduled.', <p>Nobody gets the email twice.</p>)
          : box('info', 'This campaign has already started sending.', <p>Nobody gets the email twice.</p>),
    }[failure.kind]();
  }

  const who = `${n(willReceive)} ${willReceive === 1 ? 'recipient' : 'recipients'}`;
  const label = later ? `Schedule for ${who}` : `Send to ${who}`;
  const list = review?.listId != null;
  const irrev = later ? 'You can change the time or cancel until it starts.' : "Emails already sent can't be taken back. You can stop the rest.";
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && !busy && (single ? single.run() : back())}>
      <AlertDialogContent
        // Not clipped: the postie sits on its top edge. `data-plain`: the shortest state, so he fits on a lower screen too.
        className="send flex max-h-[calc(100dvh-3rem)] flex-col gap-0 overflow-visible p-0 data-[size=default]:sm:max-w-[50rem]"
        data-plain={!needsAck && !failure && !later && !recipientAllowlist ? '' : undefined}
        // The summary, and the note when there's no current test, so it's heard on open (UX-38); never inside
        // AlertDialogDescription (Known issue 1).
        aria-describedby={needsAck ? 'send-summary send-note' : 'send-summary'}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          goBack.current?.focus(); // the safe choice first (J5)
        }}
        // While starting, nothing dismisses it (J5); otherwise Escape does what the one button does.
        onEscapeKeyDown={(e) => busy && e.preventDefault()}
        onCloseAutoFocus={(e) => {
          const next = after.current;
          after.current = null;
          if (!next) return; // back to Send
          e.preventDefault();
          next();
        }}
      >
        <img src={sit} alt="" className="send__postie" />
        <div className="send__top send__title relative rounded-t-[5px] pt-5 pb-3">
          <AlertDialogTitle className="text-sheet text-balance">Send this campaign?</AlertDialogTitle>
          <CampaignStamp id={draft.id} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto bg-background pb-5">
          <div className="send__top space-y-3 pt-1 pb-3 empty:hidden">
            {error}
            {recipientAllowlist && (
              <Alert variant="info">
                <InfoIcon aria-hidden="true" />
                <AlertDescription>
                  <p>Test environment: sending only starts if every recipient is on its allowlist.</p>
                </AlertDescription>
              </Alert>
            )}
          </div>
          <div id="send-summary">
            <Envelope
              campaignId={draft.id}
              stamp={
                !later ? (
                  <Stamp small="now">Starts</Stamp>
                ) : (
                  timeOk && (
                    <Stamp
                      small={
                        <>
                          {stampDay(atMs)}
                          <br />
                          {sgtClock(atMs)}
                        </>
                      }
                    >
                      Starts
                    </Stamp>
                  )
                )
              }
            >
              <EnvelopeFrom from={`${message.fromName} ${draft.sender.via}`} replyTo={message.replyTo?.trim() || draft.officerEmail} />
              <EnvelopeTo count={willReceive}>{review?.filename && (list ? `from the list ${review.filename}` : `from ${review.filename}`)}</EnvelopeTo>
            </Envelope>
            <div className={SHEET_BODY}>
              <WhenToSend
                later={later}
                setLater={(v) => {
                  if (busy) return;
                  setLater(v);
                  setTimeErr(null);
                }}
                date={date}
                time={time}
                onDate={(v) => (setDate(v), setTimeErr(null))}
                onTime={(v) => (setTime(v), setTimeErr(null))}
                bounds={bounds}
                error={timeErr}
                say={timeOk ? `Starts ${sgtDateTime(atMs)} SGT, ${inWords(atMs, now)}.` : null}
                list={list}
                locked={busy}
                dateRef={dateRef}
              />
              <dl className="m-0 grid grid-cols-[8rem_minmax(0,1fr)] max-sm:grid-cols-1 [&>dd]:m-0 [&>dd]:border-b [&>dd]:border-border [&>dd]:py-2 [&>dt]:border-b [&>dt]:border-border [&>dt]:py-2 [&>dt]:text-ink-soft max-sm:[&>dt]:border-0 max-sm:[&>dt]:pb-0">
                <dt>Campaign</dt>
                <dd className="break-words">{draft.name}</dd>
                <dt>Subject</dt>
                <dd className="break-words">
                  <FieldText text={message.subject ?? ''} />
                </dd>
                <dt>Last test</dt>
                <dd>{lastTestLine(draft.lastTest)}</dd>
              </dl>
            </div>
          </div>
          {needsAck && (
            <Alert variant="info" ref={noteRef} tabIndex={-1} className="mx-8 mt-4 w-auto max-sm:mx-4">
              <InfoIcon aria-hidden="true" />
              <AlertDescription className="flex flex-col gap-3">
                <p id="send-note" className={serverTest ? 'font-semibold' : undefined}>
                  {noTest ? 'No test sent yet.' : 'Message changed since your last test.'}
                  {serverTest && ' Nothing was sent.'}
                </p>
                {ackError && (
                  <p id="send-ack-error" className="flex items-start gap-1.5 text-sm font-semibold text-danger">
                    <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    Tick the box to continue.
                  </p>
                )}
                <div className="flex items-start gap-3">
                  <input
                    ref={ackBox}
                    id="send-ack"
                    type="checkbox"
                    className="mt-1 size-[18px] accent-primary"
                    checked={ack}
                    // Locked while starting (8c), still announced.
                    aria-disabled={busy || undefined}
                    aria-invalid={ackError || undefined}
                    aria-describedby={ackError ? 'send-ack-error' : undefined}
                    onChange={(e) => {
                      if (busy) return;
                      setAck(e.target.checked);
                      if (e.target.checked) setAckError(false);
                    }}
                  />
                  <label htmlFor="send-ack" className="font-semibold">
                    Send without a test
                  </label>
                </div>
              </AlertDescription>
            </Alert>
          )}
        </div>
        {/* Footer: Go back, the irreversibility line, Send. Under 640 px they stack full width: the line, Send,
            then Go back (D-117 (6)). */}
        <div className="flex items-center gap-x-8 gap-y-3 rounded-b-[5px] border-t border-border bg-card px-8 py-4 max-sm:flex-col max-sm:items-stretch max-sm:px-4">
          {single ? (
            <>
              <p className="ml-auto max-w-[24ch] text-right font-semibold max-sm:ml-0 max-sm:max-w-none max-sm:text-left">{irrev}</p>
              <Button type="button" size="lg" onClick={single.run}>
                {single.label}
              </Button>
            </>
          ) : (
            <>
              <Button ref={goBack} type="button" variant="outline" size="lg" className="max-sm:order-3" unavailable={busy} aria-disabled={busy || undefined} onClick={() => !busy && back()}>
                Go back
              </Button>
              {!(busy && later) && (
                <p className="ml-auto max-w-[24ch] text-right font-semibold max-sm:order-1 max-sm:ml-0 max-sm:max-w-none max-sm:text-left">{irrev}</p>
              )}
              {failure?.kind !== 'allowlist' && (
                <Button
                  type="button"
                  size="lg"
                  // Under 640 px a long label wraps inside the padding rather than running off the sheet (UX-65).
                  className="max-sm:order-2 max-sm:h-auto max-sm:min-h-11 max-sm:py-2 max-sm:whitespace-normal"
                  unavailable={busy || gated}
                  aria-disabled={busy || gated || undefined}
                  aria-describedby={gated ? 'send-gate' : undefined}
                  onClick={() => void send()}
                >
                  {busy ? <LoaderCircleIcon className="motion-safe:animate-spin" aria-hidden="true" /> : !later && <SendIcon aria-hidden="true" />}
                  {busy ? (later ? 'Scheduling…' : 'Starting…') : failure ? 'Try again' : label}
                </Button>
              )}
            </>
          )}
        </div>
        <span id="send-gate" className="sr-only">
          Tick the box to continue.
        </span>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** "When to send": Now, or at a date and time read as SGT (confirm.html when-later, when-past, when-empty, when-list; the list line only with a time, D-156 second addendum). */
function WhenToSend(p: {
  later: boolean;
  setLater: (later: boolean) => void;
  date: string;
  time: string;
  onDate: (v: string) => void;
  onTime: (v: string) => void;
  bounds: { min: string; max: string };
  error: string | null;
  say: string | null;
  list: boolean;
  locked: boolean;
  dateRef: React.RefObject<HTMLInputElement | null>;
}) {
  const invalid = p.error ? { 'aria-invalid': true, 'aria-describedby': 'when-err' } : {};
  const radio = (later: boolean, text: string) => (
    <label className="flex h-10 items-center gap-2 rounded-full border border-input px-4 font-semibold has-checked:border-primary has-checked:bg-accent has-checked:text-primary">
      <input type="radio" name="when" className="size-[18px] accent-primary" checked={p.later === later} aria-disabled={p.locked || undefined} onChange={() => p.setLater(later)} />
      {text}
    </label>
  );
  return (
    <fieldset className="mb-6 space-y-3 border-0 p-0">
      <legend className="mb-2 font-semibold">When to send</legend>
      <div className="flex flex-wrap gap-2">
        {radio(false, 'Now')}
        {radio(true, 'At a time I choose')}
      </div>
      {p.later && (
        <div className="space-y-2">
          {p.error && (
            <p id="when-err" className="flex items-start gap-1.5 text-sm font-semibold text-danger">
              <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {p.error}
            </p>
          )}
          <div className="flex flex-wrap gap-4">
            <div className="grid gap-1">
              <label htmlFor="when-date" className="text-sm font-semibold">
                Date
              </label>
              <input
                ref={p.dateRef}
                id="when-date"
                type="date"
                className="h-11 rounded-md border border-input bg-background px-3"
                min={p.bounds.min}
                max={p.bounds.max}
                value={p.date}
                readOnly={p.locked}
                onChange={(e) => p.onDate(e.target.value)}
                {...invalid}
              />
            </div>
            <div className="grid gap-1">
              <label htmlFor="when-time" className="text-sm font-semibold">
                Time (SGT)
              </label>
              <input
                id="when-time"
                type="time"
                step={60}
                className="h-11 rounded-md border border-input bg-background px-3"
                value={p.time}
                readOnly={p.locked}
                onChange={(e) => p.onTime(e.target.value)}
                {...invalid}
              />
            </div>
          </div>
          {p.say && (
            <p role="status" className="flex items-center gap-1.5">
              <CalendarClockIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
              {p.say}
            </p>
          )}
        </div>
      )}
      {p.later && p.list && <p className="text-sm text-muted-foreground">Sends to whoever is on the list when sending starts.</p>}
    </fieldset>
  );
}
