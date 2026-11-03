import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { imageHostFix, type SendBlocker, type SendBlockedBody, type SendStarted } from '@postwoman/contracts';
import { CircleAlertIcon, InfoIcon, LoaderCircleIcon, SendIcon, TriangleAlertIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertDialog, AlertDialogContent, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '../api.js';
import { useSiteLinks } from '../contact.js';
import { SECTIONS, type Section } from './blockers.js';
import { Breakable } from './Breakable.js';
import { useDraft } from './CampaignLayout.js';
import { Envelope, EnvelopeFrom, EnvelopeTo, FieldText, Stamp } from './Envelope.js';
import { lastTestLine } from './RunStatus.js';
import { focusSection } from './sections.js';

// The send confirmation (S-051, J5, D-009, D-100, D-101, D-102; mockups/campaign-page.html 8a-8i,
// components.md SendConfirmDialog, accessibility.md "Send and status"). Every answer of the send route
// shows in the dialog; nothing closes silently. Legacy's confirm swallowed errors (email/EmailSend.tsx:58-78).

const NO_REPLY_MS = 30_000;
const n = (x: number) => x.toLocaleString('en-SG');

type Failure =
  | { kind: 'busy' | 'noreply' | 'changed' | 'already' | 'unsaved' }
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
  if (err.body.code === 'already_sent') return { kind: 'already' };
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
  const { contactUrl, recipientAllowlist } = useSiteLinks();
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
  // Unticked on every open (UX-38).
  useEffect(() => {
    if (!open) return;
    setAck(false);
    setAckError(false);
    setServerTest(null);
  }, [open]);
  const goBack = useRef<HTMLButtonElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  // Where focus goes once the dialog has closed; null returns it to Send.
  const after = useRef<(() => void) | null>(null);

  const showFailure = (f: Failure) => {
    setFailure(f);
    requestAnimationFrame(() => alertRef.current?.focus()); // the focus move is the announcement
  };

  const send = async () => {
    if (busy) return;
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
      const call = withSavedVersion((version) => api<SendStarted>('POST', `/api/campaigns/${draft.id}/send`, { version, ...(needsAck && { sendWithoutTest: true }) }));
      // No answer in time is "we don't know" (8e); a late answer is ignored, and Try again is safe (one-shot).
      await Promise.race([call, new Promise((_, reject) => (timer = setTimeout(() => reject('timeout'), NO_REPLY_MS)))]);
      close(reloadThen(statusPage)); // the page becomes Starting; focus to its heading
    } catch (err) {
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
    already: { label: 'See sending status', run: () => close(reloadThen(statusPage)) },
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
    const contact = contactUrl ? <a href={contactUrl}>contact us</a> : 'contact us';
    const box = (variant: 'danger' | 'warning' | 'info', title: string, body: ReactNode) => (
      <Alert variant={variant} ref={alertRef} tabIndex={-1}>
        {variant === 'info' ? <InfoIcon aria-hidden="true" /> : variant === 'warning' ? <TriangleAlertIcon aria-hidden="true" /> : <CircleAlertIcon aria-hidden="true" />}
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription className="space-y-1">{body}</AlertDescription>
      </Alert>
    );
    error = {
      unsaved: () => box('danger', "We couldn't save your latest changes, so nothing was sent.", <p>Check your connection, then try again.</p>),
      busy: () => box('danger', "We couldn't start sending. Nothing was sent.", <p>Postman is busy or had a problem. Try again in a minute. If it keeps happening, {contact}.</p>),
      noreply: () =>
        box('warning', "We didn't hear back, so we don't know if sending started.", (
          <p>Check your internet connection, then try again. If sending already started, we'll show you its status instead. Nobody gets the email twice.</p>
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
            <p>This changed after you opened this summary, for example in another tab.</p>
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
        box('info', 'This campaign has already started sending.', <p>It was started from another tab or window, or your earlier click went through. Nobody gets the email twice.</p>),
    }[failure.kind]();
  }

  const label = `Send to ${n(willReceive)} ${willReceive === 1 ? 'recipient' : 'recipients'}`;
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && !busy && (single ? single.run() : back())}>
      <AlertDialogContent
        className="flex max-h-[calc(100dvh-3rem)] flex-col gap-0 overflow-hidden p-0 data-[size=default]:sm:max-w-[50rem]"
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
        <AlertDialogTitle className="px-8 pt-6 pb-4 text-sheet text-balance max-sm:px-4">Send this campaign now?</AlertDialogTitle>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-8 pb-6 max-sm:px-4">
          {error}
          {recipientAllowlist && (
            <Alert variant="info">
              <InfoIcon aria-hidden="true" />
              <AlertTitle>Test environment</AlertTitle>
              <AlertDescription>
                <p>Postman only sends to addresses on this environment's allowlist. If any recipient isn't on it, sending won't start.</p>
              </AlertDescription>
            </Alert>
          )}
          <div id="send-summary" className="space-y-4">
            <Envelope>
              <EnvelopeFrom from={`${message.fromName} ${draft.sender.via}`} replyTo={message.replyTo?.trim() || draft.officerEmail} />
              <EnvelopeTo count={willReceive}>from {review?.filename}</EnvelopeTo>
              <Stamp small="now">Starts</Stamp>
            </Envelope>
            <dl className="m-0 grid grid-cols-[8rem_minmax(0,1fr)] max-sm:grid-cols-1 [&>dd]:m-0 [&>dd]:border-b [&>dd]:border-border [&>dd]:py-2 [&>dt]:border-b [&>dt]:border-border [&>dt]:py-2 [&>dt]:text-ink-soft max-sm:[&>dt]:border-0 max-sm:[&>dt]:pb-0">
              <dt>Campaign</dt>
              <dd className="break-words">{draft.name}</dd>
              <dt>Subject</dt>
              <dd className="break-words">
                <FieldText text={message.subject ?? ''} />
              </dd>
              <dt>Last test</dt>
              <dd>{lastTestLine(draft.lastTest)}</dd>
              <dt>Starts</dt>
              <dd>Now</dd>
            </dl>
          </div>
          {needsAck && (
            <Alert variant="info" ref={noteRef} tabIndex={-1}>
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
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-border bg-card px-8 py-4 max-sm:flex-col max-sm:items-stretch max-sm:px-4">
          {single ? (
            <>
              <p className="ml-auto max-w-[24ch] text-right font-semibold max-sm:ml-0 max-sm:max-w-none max-sm:text-left">Emails already sent can't be taken back. You can stop the rest.</p>
              <Button type="button" size="lg" onClick={single.run}>
                {single.label}
              </Button>
            </>
          ) : (
            <>
              <Button ref={goBack} type="button" variant="outline" size="lg" className="max-sm:order-3" unavailable={busy} aria-disabled={busy || undefined} onClick={() => !busy && back()}>
                Go back
              </Button>
              <p className="ml-auto max-w-[24ch] text-right font-semibold max-sm:order-1 max-sm:ml-0 max-sm:max-w-none max-sm:text-left">Emails already sent can't be taken back. You can stop the rest.</p>
              {failure?.kind !== 'allowlist' && (
                <Button
                  type="button"
                  size="lg"
                  className="max-sm:order-2"
                  unavailable={busy || gated}
                  aria-disabled={busy || gated || undefined}
                  aria-describedby={gated ? 'send-gate' : undefined}
                  onClick={() => void send()}
                >
                  {busy ? <LoaderCircleIcon className="motion-safe:animate-spin" aria-hidden="true" /> : <SendIcon aria-hidden="true" />}
                  {busy ? 'Starting…' : failure ? 'Try again' : label}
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
