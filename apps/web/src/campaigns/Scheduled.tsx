import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import type { CampaignScheduled, ScheduleCancelled } from '@postwoman/contracts';
import { ArrowLeftIcon, CalendarClockIcon, CircleAlertIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api, ApiError, serverNow } from '../api.js';
import { PageHeading } from '../shell.js';
import { useDraft } from './CampaignLayout.js';
import { Envelope, EnvelopeFrom, EnvelopeTo, Postmark } from './Envelope.js';
import { ControlSheet, Failed, Primary } from './RunControl.js';
import { SentLetter } from './RunStatus.js';
import { dateBounds, inWords, runAt, scheduleIso, sgtClock, sgtDateTime, sgtDay, sgtInputs, timeError, timeProblem } from './when.js';

// A scheduled campaign's page (S-054; status.html scheduled, scheduled-list, reschedule, reschedule-past, cancel-confirm,
// cancel-failed; SA-60 §4, §6). It reads the campaign, not the run: no run exists until the start (L16). Once the time
// has passed it shows Starting and loads the campaign every 5 s until the worker starts it, then the run status takes
// over (CampaignPage). A late answer from the server lands on the right page (cancel-too-late, reschedule-too-late).

const POLL_MS = 5_000;
const NO_REPLY_MS = 30_000;

/** Where the page goes after a schedule action, and what it says there (RunStatus reads `late`). */
export type LateNote = 'cancel' | 'reschedule';

export function ScheduledPage() {
  const { draft, message, recipients, reload } = useDraft();
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const review = recipients.review;
  const list = review?.listId != null;
  const at = Date.parse(draft.scheduledAt!);
  const [due, setDue] = useState(() => serverNow() >= at);
  const [dialog, setDialog] = useState<'reschedule' | 'cancel' | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const actions = useScheduleActions();
  // Arriving from the send sheet: focus the heading (accessibility.md "Send and status").
  const { state } = useLocation() as { state: { focusRun?: boolean } | null };
  useEffect(() => {
    if (state?.focusRun) headingRef.current?.focus();
  }, [state]);

  // Starting by itself at the time (SA-60 §6); the timer re-arms past the browser's 24.8-day limit.
  useEffect(() => {
    setDue(serverNow() >= at);
    return runAt(at, () => setDue(true), serverNow);
  }, [at]);
  // Then the campaign every 5 s, paused while the tab is hidden, until the worker has started it.
  useEffect(() => {
    if (!due) return;
    let timer: ReturnType<typeof setTimeout>;
    const poll = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      timer = setTimeout(() => void reloadRef.current().finally(poll), POLL_MS);
    };
    const shown = () => !document.hidden && poll();
    document.addEventListener('visibilitychange', shown);
    poll();
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', shown);
    };
  }, [due]);

  return (
    <>
      <Link to="/campaigns" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-3">
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        Back to campaigns
      </Link>
      <div className="mt-3 mb-6">
        <PageHeading>{draft.name}</PageHeading>
      </div>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-8">
          <section aria-label="What you're sending">
            <Envelope className="lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] lg:items-center">
              <EnvelopeFrom from={`${message.fromName} ${draft.sender.via}`} replyTo={message.replyTo || draft.officerEmail} />
              <EnvelopeTo size="page" count={review?.counts.willReceive ?? 0} unit={list ? 'now' : undefined}>
                {list ? `from the list ${review?.filename}, counted again at the start` : `from ${review?.filename}`}
              </EnvelopeTo>
              <Postmark tone="live" title={due ? 'Starting' : 'Scheduled'}>
                <span>
                  {sgtDay(at)}
                  <br />
                  {sgtClock(at)} SGT
                </span>
              </Postmark>
            </Envelope>
          </section>

          <section aria-labelledby="run-h" className="space-y-3">
            <h2 id="run-h" ref={headingRef} tabIndex={-1} className="text-sheet">
              {due ? 'Starting…' : `Scheduled for ${sgtDateTime(at)} SGT`}
            </h2>
            {due ? (
              <p>Sending begins in a few seconds. You can leave this page.</p>
            ) : (
              <>
                <p>To edit the email, cancel the schedule first.</p>
                <div className="flex flex-wrap gap-3">
                  <Button type="button" variant="outline" onClick={() => setDialog('reschedule')}>
                    <CalendarClockIcon aria-hidden="true" />
                    Change time
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setDialog('cancel')}>
                    <XIcon aria-hidden="true" />
                    Cancel schedule
                  </Button>
                </div>
              </>
            )}
          </section>

          <SentLetter deleted={false} title="What you're sending" />
        </div>

        <aside aria-label="Details" className="space-y-4 lg:sticky lg:top-4">
          <dl className="m-0 grid grid-cols-[6rem_minmax(0,1fr)] [&>dd]:m-0 [&>dd]:border-b [&>dd]:border-border [&>dd]:py-2 [&>dt]:border-b [&>dt]:border-border [&>dt]:py-2 [&>dt]:text-ink-soft">
            <dt>Starts</dt>
            <dd>{sgtDateTime(at)} SGT</dd>
          </dl>
        </aside>
      </div>
      <RescheduleDialog open={dialog === 'reschedule'} at={at} onClose={() => setDialog(null)} actions={actions} />
      <CancelDialog open={dialog === 'cancel'} at={at} onClose={() => setDialog(null)} actions={actions} />
    </>
  );
}

type Answer = 'done' | 'failed' | 'noreply' | 'late' | 'cancelled' | 'past' | 'far';

/** One schedule request; the server's 409s become where the page goes (status.html review round notes). */
function useScheduleActions() {
  const { draft, reload, announce } = useDraft();
  const navigate = useNavigate();
  const request = async <T,>(method: 'PUT' | 'DELETE', body?: object): Promise<{ answer: Answer; latest?: string }> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const call = api<T>(method, `/api/campaigns/${draft.id}/schedule`, body);
      await Promise.race([call, new Promise((_, reject) => (timer = setTimeout(() => reject('timeout'), NO_REPLY_MS)))]);
      return { answer: 'done' };
    } catch (err) {
      if (!(err instanceof ApiError)) return { answer: 'noreply' };
      if (err.body.code === 'already_started') return { answer: 'late' };
      if (err.body.code === 'not_scheduled') return { answer: 'cancelled' };
      if (err.body.code === 'schedule_in_past') return { answer: 'past' };
      if (err.body.code === 'schedule_too_far') return { answer: 'far', latest: err.body.latest };
      return { answer: 'failed' };
    } finally {
      clearTimeout(timer);
    }
  };
  /** Back to draft: the compose window, its title focused, the region saying why (UX-63 choices). */
  const toDraft = (said: string) =>
    void reload().then(() => {
      announce(said);
      requestAnimationFrame(() => document.querySelector<HTMLElement>('main h1')?.focus());
    });
  /** Started before the officer's change reached the server: the run status, with a note that has focus. */
  const toStarted = (late: LateNote) => void reload().then(() => navigate('.', { replace: true, state: { late } }));
  return {
    reschedule: (scheduledAt: string) => request<CampaignScheduled>('PUT', { scheduledAt }),
    cancel: () => request<ScheduleCancelled>('DELETE'),
    toDraft,
    toStarted,
    reload,
  };
}
type Actions = ReturnType<typeof useScheduleActions>;

/** "Change the send time" (reschedule, reschedule-past). */
function RescheduleDialog({ open, at, onClose, actions }: { open: boolean; at: number; onClose: () => void; actions: Actions }) {
  const { draft } = useDraft();
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const alertRef = useRef<HTMLDivElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const focusAfter = useRef<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const now = sgtInputs(at);
    setDate(now.date);
    setTime(now.time);
    setError(null);
    setFailed(false);
  }, [open, at]);
  const now = serverNow();
  const newAt = date && time ? Date.parse(scheduleIso(date, time)) : NaN;
  const ok = !error && timeProblem(date, time, now) === null;
  const fail = (msg: string) => {
    setError(msg);
    requestAnimationFrame(() => dateRef.current?.focus());
  };
  const save = async () => {
    if (busy) return;
    const problem = timeProblem(date, time, serverNow());
    if (problem) return fail(timeError(problem, serverNow()));
    setBusy(true);
    const { answer, latest } = await actions.reschedule(scheduleIso(date, time));
    setBusy(false);
    if (answer === 'past' || answer === 'far') return fail(timeError(answer, serverNow(), latest));
    if (answer === 'failed') {
      setFailed(true);
      return requestAnimationFrame(() => alertRef.current?.focus());
    }
    if (answer === 'late') return (onClose(), actions.toStarted('reschedule'));
    // No answer: we don't know, so close and load the campaign; the page shows what happened (D-100 (1)).
    if (answer === 'noreply') return (onClose(), void actions.reload());
    if (answer === 'cancelled') return (onClose(), actions.toDraft('This schedule was already cancelled, so the campaign is a draft again.'));
    focusAfter.current = 'run-h';
    onClose();
    void actions.reload();
  };
  const invalid = error ? { 'aria-invalid': true, 'aria-describedby': 'rs-err' } : {};
  const bounds = dateBounds(now);
  return (
    <ControlSheet
      open={open}
      title="Change the send time"
      describedBy="rs-d"
      busy={busy}
      safe="Go back"
      onClose={onClose}
      focusAfter={() => {
        const id = focusAfter.current;
        focusAfter.current = null;
        return id;
      }}
      error={
        failed && (
          <Failed alertRef={alertRef} title={`We couldn't change the time. It still sends on ${sgtDateTime(at)} SGT.`}>
            <p>Check your connection, then try again.</p>
          </Failed>
        )
      }
      primary={
        <Primary busy={busy} onClick={() => void save()} icon={<CalendarClockIcon aria-hidden="true" />}>
          {failed ? 'Try again' : 'Save new time'}
        </Primary>
      }
    >
      <p id="rs-d">
        {draft.name}. Now {sgtDateTime(at)} SGT.
      </p>
      <p className="text-sm text-muted-foreground">Singapore time (SGT).</p>
      {error && (
        <p id="rs-err" className="flex items-start gap-1.5 text-sm font-semibold text-danger">
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-4">
        <div className="grid gap-1">
          <label htmlFor="rs-date" className="text-sm font-semibold">
            Date
          </label>
          <input
            ref={dateRef}
            id="rs-date"
            type="date"
            className="h-11 rounded-md border border-input bg-background px-3"
            min={bounds.min}
            max={bounds.max}
            value={date}
            readOnly={busy}
            onChange={(e) => (setDate(e.target.value), setError(null))}
            {...invalid}
          />
        </div>
        <div className="grid gap-1">
          <label htmlFor="rs-time" className="text-sm font-semibold">
            Time (SGT)
          </label>
          <input
            id="rs-time"
            type="time"
            step={60}
            className="h-11 rounded-md border border-input bg-background px-3"
            value={time}
            readOnly={busy}
            onChange={(e) => (setTime(e.target.value), setError(null))}
            {...invalid}
          />
        </div>
      </div>
      {ok && (
        <p role="status" className="flex items-center gap-1.5">
          <CalendarClockIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
          Starts {sgtDateTime(newAt)} SGT, {inWords(newAt, now)}.
        </p>
      )}
    </ControlSheet>
  );
}

/** "Cancel the schedule?" (cancel-confirm, cancel-failed). Back to draft, version kept (SA-60 §4). */
function CancelDialog({ open, at, onClose, actions }: { open: boolean; at: number; onClose: () => void; actions: Actions }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const alertRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) setFailed(false);
  }, [open]);
  const cancel = async () => {
    if (busy) return;
    setBusy(true);
    const { answer } = await actions.cancel();
    setBusy(false);
    if (answer === 'failed') {
      setFailed(true);
      return requestAnimationFrame(() => alertRef.current?.focus());
    }
    onClose();
    if (answer === 'late') return actions.toStarted('cancel');
    if (answer === 'noreply') return void actions.reload();
    actions.toDraft(answer === 'cancelled' ? 'This schedule was already cancelled, so the campaign is a draft again.' : 'Schedule cancelled. This campaign is a draft again.');
  };
  return (
    <ControlSheet
      open={open}
      title="Cancel the schedule?"
      describedBy="cs-d"
      busy={busy}
      safe="Keep the schedule"
      onClose={onClose}
      focusAfter={() => null}
      error={
        failed && (
          <Failed alertRef={alertRef} title={`We couldn't cancel the schedule. It still sends on ${sgtDateTime(at)} SGT.`}>
            <p>Check your connection, then try again.</p>
          </Failed>
        )
      }
      primary={
        <Primary busy={busy} onClick={() => void cancel()} icon={<XIcon aria-hidden="true" />}>
          {failed ? 'Try again' : 'Cancel schedule'}
        </Primary>
      }
    >
      <p id="cs-d">It won't send on {sgtDateTime(at)} SGT. It goes back to draft.</p>
    </ControlSheet>
  );
}
