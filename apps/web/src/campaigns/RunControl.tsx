import { useRef, useState, type ReactNode, type Ref } from 'react';
import type { CampaignRunStatus } from '@postwoman/contracts';
import { CircleAlertIcon, LoaderCircleIcon, SendIcon, SquareIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertDialog, AlertDialogContent, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '../api.js';
import { useSiteLinks } from '../contact.js';
import { useDraft } from './CampaignLayout.js';
import { CampaignStamp } from './CampaignStamp.js';
import { Envelope, EnvelopeFrom, EnvelopeTo, SHEET_BODY, Stamp } from './Envelope.js';

// The Stop and Resume sheets (S-055; the schedule's Change time and Cancel use the same sheet, Scheduled.tsx; status.html stop-confirm, stop-failed, resume-confirm, resume-failed; UX-58,
// D-148). Like the send sheet: an alertdialog, the safe choice focused first, every answer shown. An error answer
// means nothing changed (each action is one transaction, SA-54), so the sheet says so and offers Try again. No reply
// means we don't know (D-100 (1), FE-97 (b)): the sheet closes and the page refreshes to show what happened. A 409
// race (the run finished, or another tab acted first) does the same, with no error.

const NO_REPLY_MS = 30_000;
const n = (x: number) => x.toLocaleString('en-SG');
export type ControlOutcome = 'done' | 'noreply' | 'changed';

/** Stop or Resume's request: done, an error answer to show (`failed`), or close and refresh (`noreply`, `changed`). */
async function control(campaignId: number, action: 'stop' | 'resume'): Promise<ControlOutcome | 'failed'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const call = api<CampaignRunStatus>('POST', `/api/campaigns/${campaignId}/${action}`);
    await Promise.race([call, new Promise((_, reject) => (timer = setTimeout(() => reject('timeout'), NO_REPLY_MS)))]);
    return 'done';
  } catch (err) {
    if (!(err instanceof ApiError)) return 'noreply';
    return err.status === 409 ? 'changed' : 'failed';
  } finally {
    clearTimeout(timer);
  }
}

export function ControlSheet({
  open,
  title,
  wide,
  describedBy,
  error,
  busy,
  safe,
  primary,
  irrev,
  onClose,
  focusAfter,
  children,
}: {
  focusAfter: () => string | null;
  open: boolean;
  title: string;
  wide?: boolean;
  describedBy: string;
  error: ReactNode;
  busy: boolean;
  safe: string;
  primary: ReactNode;
  irrev?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const safeRef = useRef<HTMLButtonElement>(null);
  const { draft } = useDraft();
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <AlertDialogContent
        className={`send flex max-h-[calc(100dvh-3rem)] flex-col gap-0 overflow-hidden p-0 ${wide ? 'data-[size=default]:sm:max-w-[50rem]' : 'data-[size=default]:sm:max-w-[34rem]'}`}
        aria-describedby={describedBy}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          safeRef.current?.focus(); // the safe choice first (J5)
        }}
        onEscapeKeyDown={(e) => busy && e.preventDefault()}
        // Keep or Go back: focus returns to the button that opened it. After an answer, to what the page names.
        onCloseAutoFocus={(e) => {
          const id = focusAfter();
          if (!id) return;
          e.preventDefault();
          requestAnimationFrame(() => document.getElementById(id)?.focus());
        }}
      >
        <div className="send__top send__title relative pt-5 pb-3">
          <AlertDialogTitle className="text-sheet text-balance">{title}</AlertDialogTitle>
          <CampaignStamp id={draft.id} />
        </div>
        {/* 2.1.1: when it scrolls it takes focus, as it may hold nothing else that does. ponytail: measured on render, not on a
            resize; a ResizeObserver if that matters. */}
        <div ref={(el) => void (el && (el.scrollHeight > el.clientHeight ? el.setAttribute('tabindex', '0') : el.removeAttribute('tabindex')))} className="min-h-0 flex-1 overflow-y-auto bg-background pb-6 focus-visible:-outline-offset-4">
          <div className="send__top pt-1 pb-3 empty:hidden">{error}</div>
          {/* `wide`: the children bring their own envelope. Otherwise the coral ends under the title. */}
          {wide ? (
            children
          ) : (
            <>
              <div className="send__top send__env" />
              <div className={SHEET_BODY}>{children}</div>
            </>
          )}
        </div>
        {/* As the send sheet: under 640 px stacked full width, the line, the primary, then the safe choice. */}
        <div className="flex items-center gap-x-8 gap-y-3 border-t border-border bg-card px-8 py-4 max-sm:flex-col max-sm:items-stretch max-sm:px-4">
          <Button ref={safeRef} type="button" variant="outline" size="lg" className="max-sm:order-3" unavailable={busy} aria-disabled={busy || undefined} onClick={() => !busy && onClose()}>
            {safe}
          </Button>
          {irrev && <p className="ml-auto max-w-[24ch] text-right font-semibold max-sm:order-1 max-sm:ml-0 max-sm:max-w-none max-sm:text-left">{irrev}</p>}
          <div className={`max-sm:order-2 max-sm:flex max-sm:flex-col ${irrev ? '' : 'ml-auto max-sm:ml-0'}`}>{primary}</div>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function useControl(action: 'stop' | 'resume', onDone: (o: ControlOutcome) => void) {
  const { draft } = useDraft();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const alertRef = useRef<HTMLDivElement>(null);
  const run = async () => {
    if (busy) return;
    setBusy(true);
    const outcome = await control(draft.id, action);
    setBusy(false);
    if (outcome === 'failed') {
      setFailed(true);
      requestAnimationFrame(() => alertRef.current?.focus()); // the focus move is the announcement
      return;
    }
    setFailed(false);
    onDone(outcome);
  };
  const close = () => setFailed(false);
  return { busy, failed, alertRef, run, close };
}

export const Primary = ({ busy, onClick, icon, children }: { busy: boolean; onClick: () => void; icon: ReactNode; children: ReactNode }) => (
  <Button type="button" size="lg" unavailable={busy} aria-disabled={busy || undefined} onClick={onClick}>
    {busy ? <LoaderCircleIcon className="motion-safe:animate-spin" aria-hidden="true" /> : icon}
    {children}
  </Button>
);

export const Failed = ({ alertRef, title, children }: { alertRef: Ref<HTMLDivElement>; title: string; children: ReactNode }) => (
  <Alert variant="danger" ref={alertRef} tabIndex={-1} role="alert">
    <CircleAlertIcon aria-hidden="true" />
    <AlertTitle>{title}</AlertTitle>
    <AlertDescription>{children}</AlertDescription>
  </Alert>
);

export const facts = 'grid grid-cols-[8rem_minmax(0,1fr)] max-sm:grid-cols-1 [&>dd]:m-0 [&>dd]:border-b [&>dd]:border-border [&>dd]:py-2 [&>dt]:border-b [&>dt]:border-border [&>dt]:py-2 [&>dt]:text-ink-soft max-sm:[&>dt]:border-0 max-sm:[&>dt]:pb-0';

/** "Stop sending?" (stop-confirm, stop-failed). */
export function StopDialog({
  open,
  sentSoFar,
  total,
  onClose,
  onDone,
  focusAfter,
}: {
  open: boolean;
  sentSoFar: number;
  total: number;
  onClose: () => void;
  onDone: (o: ControlOutcome) => void;
  focusAfter: () => string | null;
}) {
  const { draft } = useDraft();
  const c = useControl('stop', onDone);
  return (
    <ControlSheet
      open={open}
      title="Stop sending?"
      focusAfter={focusAfter}
      describedBy="stop-d"
      busy={c.busy}
      safe="Keep sending"
      onClose={() => (c.close(), onClose())}
      error={
        c.failed && (
          <Failed alertRef={c.alertRef} title="We couldn't stop sending. Sending carries on.">
            <p>Check your connection, then try again.</p>
          </Failed>
        )
      }
      primary={
        <Primary busy={c.busy} onClick={() => void c.run()} icon={<SquareIcon aria-hidden="true" />}>
          {c.failed ? 'Try again' : 'Stop sending'}
        </Primary>
      }
    >
      <dl className={facts}>
        <dt>Campaign</dt>
        <dd className="break-words">{draft.name}</dd>
        <dt>Sent so far</dt>
        <dd>
          {n(sentSoFar)} of {n(total)}
        </dd>
      </dl>
      <p id="stop-d">
        Emails already sent can't be taken back. The rest are held until you resume.
      </p>
    </ControlSheet>
  );
}

/** "Resume sending?" (resume-confirm, resume-failed): the send sheet's envelope, To = unsent + failed (D-147 (6)). */
export function ResumeDialog({
  open,
  count,
  sent,
  unconfirmed,
  onClose,
  onDone,
  focusAfter,
}: {
  focusAfter: () => string | null;
  open: boolean;
  count: number;
  sent: number;
  unconfirmed: number;
  onClose: () => void;
  onDone: (o: ControlOutcome) => void;
}) {
  const { draft, message } = useDraft();
  const { contactUrl } = useSiteLinks();
  const c = useControl('resume', onDone);
  return (
    <ControlSheet
      open={open}
      title="Resume sending?"
      focusAfter={focusAfter}
      wide
      describedBy="resume-sum"
      busy={c.busy}
      safe="Go back"
      irrev="Emails already sent can't be taken back. You can stop again."
      onClose={() => (c.close(), onClose())}
      error={
        c.failed && (
          <Failed alertRef={c.alertRef} title="We couldn't resume sending. Nothing was sent.">
            <p>Try again in a minute. If it keeps happening, {contactUrl ? <a href={contactUrl}>contact us</a> : 'contact us'}.</p>
          </Failed>
        )
      }
      primary={
        <Primary busy={c.busy} onClick={() => void c.run()} icon={<SendIcon aria-hidden="true" />}>
          {c.busy ? 'Starting…' : c.failed ? 'Try again' : `Send to ${n(count)} ${count === 1 ? 'recipient' : 'recipients'}`}
        </Primary>
      }
    >
      <div id="resume-sum">
        <Envelope campaignId={draft.id} stamp={<Stamp small="now">Starts</Stamp>}>
          <EnvelopeFrom from={`${message.fromName} ${draft.sender.via}`} replyTo={message.replyTo?.trim() || draft.officerEmail} />
          <EnvelopeTo count={count}>Everyone not sent yet, and emails that failed</EnvelopeTo>
        </Envelope>
        <dl className={`${facts} mx-8 mt-9 max-sm:mx-4`}>
          <dt>Campaign</dt>
          <dd className="break-words">{draft.name}</dd>
          <dt>Left out</dt>
          <dd>
            {n(sent)} already sent{unconfirmed > 0 && `, and ${n(unconfirmed)} unconfirmed (they may have arrived)`}
          </dd>
          <dt>Skipped</dt>
          <dd>Anyone who unsubscribed, bounced or reported spam since sending started</dd>
          <dt>Starts</dt>
          <dd>Now</dd>
        </dl>
      </div>
    </ControlSheet>
  );
}
