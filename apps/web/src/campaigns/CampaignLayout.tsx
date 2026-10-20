import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useBlocker, useLocation, useNavigate, useOutletContext, useParams } from 'react-router';
import type { CampaignDraft, CampaignMessage } from '@postwoman/contracts';
import {
  ArrowLeftIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  ClockIcon,
  CopyIcon,
  PencilIcon,
  SendIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { api, ApiError, clock } from '../api.js';
import { useSignedIn } from '../auth/RequireSession.js';
import { Page } from '../shell.js';
import { recipientsMeta, useRecipients, type Recipients } from '../recipients/useRecipients.js';
import { blockersFor, textOf, type Blocker } from './blockers.js';
import { draftKey, storedEdits, useDraftSave, type SaveState } from './useDraftSave.js';

// A campaign draft and its steps (S-023, S-030; J1, J2, J5, wireframe 01). Every step can be
// opened at any time; the draft saves itself (D-067) and Review lists what blocks sending.

const STEPS = [
  { path: 'message', label: 'Message' },
  { path: 'recipients', label: 'Recipients' },
  { path: 'test', label: 'Test' },
  { path: 'review', label: 'Review and send' },
] as const;
const FIELD_LABEL: Record<Field, string> = { fromName: 'Sender name', subject: 'Subject', previewText: 'Preview text', bodyHtml: 'Message', replyTo: 'Replies go to' };

export type Field = keyof CampaignMessage;
export interface DraftContext {
  draft: CampaignDraft;
  message: CampaignMessage;
  edit: (fields: Partial<CampaignMessage>) => void;
  leave: (field: Field) => void;
  readOnly: boolean;
  blockers: Blocker[];
  touched: Partial<Record<Field, boolean>>;
  editorKey: number;
  /** The campaign's recipients; the Recipients step pushes what it loads (FE-32). */
  recipients: Recipients;
}
export const useDraft = () => useOutletContext<DraftContext>();

export function CampaignLayout() {
  const id = Number(useParams().campaignId);
  const [draft, setDraft] = useState<CampaignDraft | null>(null);
  const [failed, setFailed] = useState<'missing' | 'error' | null>(null);
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setFailed(null);
    setSlow(false);
    // "Loading campaign…" only after a second, as the list (wireframe 04).
    const t = setTimeout(() => setSlow(true), 1000);
    api<CampaignDraft>('GET', `/api/campaigns/${id}`)
      .then(setDraft, (err: unknown) => setFailed(err instanceof ApiError && err.status === 404 ? 'missing' : 'error'))
      .finally(() => clearTimeout(t));
    return () => clearTimeout(t);
  }, [id, attempt]);
  if (failed === 'missing') {
    // Same words for another officer's, a deleted or a wrong id (S-013): nothing hints it exists.
    return (
      <Page title="Campaign not found">
        <p>
          We can't find this campaign. Check the link, or go to your campaigns. <Link to="/campaigns">Go to campaigns</Link>
        </p>
      </Page>
    );
  }
  if (failed) {
    return (
      <Page title="Campaign">
        <div role="alert">
          <p>We couldn't load this campaign. Check your connection and try again.</p>
          <button type="button" onClick={() => setAttempt((a) => a + 1)}>
            Try again
          </button>
        </div>
      </Page>
    );
  }
  if (!draft) return <p role="status">{slow ? 'Loading campaign…' : ''}</p>;
  return <Draft key={draft.id} initial={draft} />;
}

function Draft({ initial }: { initial: CampaignDraft }) {
  const { user } = useSignedIn();
  const { pathname } = useLocation();
  const step = STEPS.find((s) => pathname.endsWith(`/${s.path}`)) ?? STEPS[0];
  const [draft, setDraft] = useState(initial);
  const key = draftKey(user.id, draft.id);
  // Edits made before a reload or a sign-in come back on top of the server's draft (SA I7).
  const [message, setMessage] = useState<CampaignMessage>(() => ({ ...initial.message, ...storedEdits(key)?.edits }));
  const [stored, setStored] = useState(initial.message);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [editorKey, setEditorKey] = useState(0);
  const save = useDraftSave({ campaignId: draft.id, version: draft.version, storageKey: key, onSaved: (s) => setStored(s.message) });
  const readOnly = save.state.kind === 'conflict';
  const recipients = useRecipients(draft.id);
  const meta: Partial<Record<(typeof STEPS)[number]['path'], string | null>> = { recipients: recipientsMeta(recipients) };

  const edit = (fields: Partial<CampaignMessage>) => {
    setMessage((m) => ({ ...m, ...fields }));
    save.change(fields);
  };
  const leave = (field: Field) => {
    setTouched((t) => ({ ...t, [field]: true }));
    void save.flush();
  };

  // The conflict banner and the panel of unsaved changes outlive the read-only state, so the
  // officer can still copy text back after loading the latest version (J2).
  const [conflict, setConflict] = useState<{ updatedAt: string; unsaved: [Field, string | null][] } | null>(null);
  useEffect(() => {
    if (save.state.kind === 'conflict' && !conflict) setConflict({ updatedAt: save.state.updatedAt, unsaved: diff(save.unsaved(), stored) });
  }, [save.state]);

  // Changing step or leaving waits for a save in progress; if saving failed, ask (J2).
  const [asking, setAsking] = useState(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname && Object.keys(save.unsaved()).length > 0 && save.state.kind !== 'conflict');
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (save.state.kind === 'failed') return setAsking(true);
    void save.flush().then(() => (Object.keys(save.unsaved()).length ? setAsking(true) : blocker.proceed?.()));
  }, [blocker.state]);

  return (
    <Page
      title={`${step.label} · ${draft.name}`}
      heading={step.label}
      aside={
        // CampaignStepper (visual-design §7): numbered circles; the current step is filled navy.
        <nav aria-label="Campaign steps">
          <ol className="grid gap-1">
            {STEPS.map((s, i) => (
              <li key={s.path}>
                <Link
                  to={s.path}
                  state={{ focusH1: true }}
                  aria-current={s === step ? 'step' : undefined}
                  className="group grid grid-cols-[1.75rem_1fr] items-center gap-3 rounded-lg px-3 py-2.5 text-foreground no-underline hover:bg-muted aria-[current=step]:bg-card aria-[current=step]:font-semibold aria-[current=step]:shadow-[inset_0_0_0_1px_var(--border)]"
                >
                  <span className="grid size-7 place-items-center rounded-full border-[1.5px] border-input bg-card text-[0.8125rem] font-semibold text-muted-foreground group-aria-[current=step]:border-primary group-aria-[current=step]:bg-primary group-aria-[current=step]:text-primary-foreground">
                    {i + 1}
                  </span>
                  <span>
                    {s.label}
                    {meta[s.path] && <span className="block text-sm font-normal text-muted-foreground tabular-nums">{meta[s.path]}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </nav>
      }
      before={
        <>
          <Link to="/campaigns" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-3">
            <ArrowLeftIcon className="size-4" aria-hidden="true" />
            Back to campaigns
          </Link>
          <div className="mt-3 mb-8 flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="font-display text-[1.875rem] leading-tight font-semibold sm:text-[2.25rem]">{draft.name}</p>
            <Badge variant="neutral">
              <PencilIcon aria-hidden="true" />
              Draft
            </Badge>
            <div className="ml-auto">
              <SaveIndicator state={save.state} retry={() => void save.flush()} />
            </div>
          </div>
        </>
      }
    >
      {conflict && (
        <Conflict
          updatedAt={conflict.updatedAt}
          unsaved={conflict.unsaved}
          onClose={() => setConflict(null)}
          onLoaded={(latest) => {
            setDraft(latest);
            setMessage(latest.message);
            setStored(latest.message);
            save.restart(latest.version);
            setEditorKey((k) => k + 1);
          }}
        />
      )}
      <Outlet context={{ draft, message, edit, leave, readOnly, blockers: blockersFor({ message, recipients, lastTest: draft.lastTest }), touched, editorKey, recipients } satisfies DraftContext} />
      {asking && (
        <LeaveDialog
          stay={() => {
            setAsking(false);
            blocker.reset?.();
          }}
          leave={() => {
            setAsking(false);
            blocker.proceed?.();
          }}
        />
      )}
    </Page>
  );
}

/** Fields whose unsaved value differs from the last successful save. */
function diff(unsaved: Partial<CampaignMessage>, stored: CampaignMessage) {
  return (Object.entries(unsaved) as [Field, string | null][]).filter(([k, v]) => v !== stored[k]);
}

function SaveIndicator({ state, retry }: { state: SaveState; retry: () => void }) {
  // Routine saves aren't announced (D-067); a failure is an alert, and the first save after it
  // is polite, through a status element that stays mounted so its new text is heard (UX-18).
  const saved = state.kind === 'saved' ? `Saved at ${clock(new Date(state.at).getTime())}` : '';
  const live = (
    <p className="sr-only" role="status">
      {state.kind === 'saved' && state.afterFailure ? saved : ''}
    </p>
  );
  if (state.kind === 'saving') return <>{live}<p className="text-sm text-muted-foreground">Saving…</p></>;
  if (state.kind === 'saved') {
    return (
      <>
        {live}
        <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          <CircleCheckIcon className="size-4 text-success" aria-hidden="true" />
          {saved}
        </p>
      </>
    );
  }
  if (state.kind === 'failed') {
    return (
      <>
        {live}
        <Alert variant="danger" role="alert" className="py-2">
          <CircleAlertIcon aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center gap-2">
            We couldn't save your changes. Check your connection.
            <Button type="button" variant="outline" size="sm" onClick={retry}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      </>
    );
  }
  return live;
}

/** Version conflict (D-064, J2): nothing is overwritten; the officer copies what they need, then loads the latest. */
function Conflict({
  updatedAt,
  unsaved,
  onLoaded,
  onClose,
}: {
  updatedAt: string;
  unsaved: [Field, string | null][];
  onLoaded: (d: CampaignDraft) => void;
  onClose: () => void;
}) {
  const id = Number(useParams().campaignId);
  const banner = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [status, setStatus] = useState('');
  useEffect(() => banner.current?.focus(), []);

  const load = async () => {
    try {
      const latest = await api<CampaignDraft>('GET', `/api/campaigns/${id}`);
      setLoadFailed(false);
      setLoaded(latest.updatedAt);
      onLoaded(latest);
      setStatus(`Loaded the version saved at ${clock(new Date(latest.updatedAt).getTime())}.`);
      document.querySelector<HTMLElement>('main h1')?.focus();
    } catch {
      setLoadFailed(true);
    }
  };
  const copy = async (field: Field, value: string) => {
    if (field === 'bodyHtml') {
      await navigator.clipboard.write([
        new ClipboardItem({ 'text/html': new Blob([value], { type: 'text/html' }), 'text/plain': new Blob([textOf(value)], { type: 'text/plain' }) }),
      ]);
    } else await navigator.clipboard.writeText(value);
    setStatus('Copied.');
  };

  return (
    <>
      <p className="sr-only" role="status">
        {status}
      </p>
      {!loaded && (
        // `notice` marks the banner for the e2e; the look is the warning alert (§7).
        <Alert variant="warning" className="notice mb-6" ref={banner} tabIndex={-1} aria-labelledby="conflict-title">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription className="space-y-3">
            <h2 id="conflict-title" className="font-sans text-xl leading-7">
              This draft was changed somewhere else
            </h2>
            <p>
              A newer version was saved at {clock(new Date(updatedAt).getTime())}, in another tab, window or device. Your latest changes weren't saved, so
              nothing was overwritten. Copy anything you want to keep, then load the latest version.
            </p>
            {loadFailed && (
              <p role="alert" className="font-semibold text-danger">
                We couldn't load the latest version. Check your connection and try again.
              </p>
            )}
            <Button type="button" onClick={() => void load()}>
              Load the latest version
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {unsaved.length > 0 && (
        <Card role="region" aria-labelledby="unsaved-title" className="mb-6 space-y-4 p-6">
          <h2 id="unsaved-title" className="font-sans text-xl leading-7">
            {loaded ? 'Your earlier changes (not saved)' : 'Your unsaved changes'}
          </h2>
          {unsaved.map(([field, value]) => (
            <div key={field} className="space-y-2">
              <h3 className="font-semibold">{FIELD_LABEL[field]}</h3>
              {field === 'bodyHtml' ? <SafeHtml html={value ?? ''} /> : <p className="rounded-lg bg-muted px-3 py-2">{value}</p>}
              <Button type="button" variant="outline" size="sm" onClick={() => void copy(field, value ?? '')}>
                <CopyIcon aria-hidden="true" />
                Copy {FIELD_LABEL[field] === 'Replies go to' ? 'reply-to address' : FIELD_LABEL[field].toLowerCase()}
              </Button>
            </div>
          ))}
          {loaded && (
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
          )}
        </Card>
      )}
    </>
  );
}

/** The officer's unsaved body, through the same sanitiser as the save path; loaded only on a conflict, to keep it out of the main bundle. */
function SafeHtml({ html }: { html: string }) {
  const [clean, setClean] = useState<string | null>(null);
  useEffect(() => {
    void import('@postwoman/templating').then(({ emailTemplateClient }) => setClean(emailTemplateClient.filterXSS(html)));
  }, [html]);
  return clean === null ? null : <div className="rounded-lg border border-dashed border-input bg-card p-3" dangerouslySetInnerHTML={{ __html: clean }} />;
}

/** A confirmation, so alert-dialog (§7, P-5): the safe "Stay on this page" first, focused; Escape stays. */
function LeaveDialog({ stay, leave }: { stay: () => void; leave: () => void }) {
  return (
    <AlertDialog open onOpenChange={(o) => !o && stay()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
          <AlertDialogDescription>Your latest changes haven't been saved.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel size="lg" onClick={stay}>
            Stay on this page
          </AlertDialogCancel>
          <AlertDialogAction size="lg" onClick={leave}>
            Leave anyway
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// --- Steps ---------------------------------------------------------------------------------

export function PlaceholderStep({ step }: { step: 'recipients' | 'test' }) {
  return (
    <Card className="p-6 text-muted-foreground">
      {step === 'recipients' ? 'Choosing recipients arrives in a later release.' : 'Test sending arrives in a later release.'}
    </Card>
  );
}

/** What the campaign will send to, as Review shows it (mockups/test-send.html #r-*). */
function RecipientsSummary({ recipients: { state, review } }: { recipients: Recipients }) {
  const n = (x: number) => x.toLocaleString('en');
  let rows: [string, string][];
  if (state?.pending?.status === 'processing') rows = [['File', `${state.pending.filename}, still being checked`]];
  else if (!state?.ready) rows = state?.pending?.status === 'failed' ? [['File', `${state.pending.filename} couldn't be used`]] : [['Recipients', 'Not added']];
  else if (!review) rows = [['File', state.ready.filename]];
  else {
    const c = review.counts;
    const left = [
      c.invalid && `${n(c.invalid)} invalid`,
      !review.keepDuplicates && c.duplicate && `${n(c.duplicate)} repeated`,
      c.unsubscribed && `${n(c.unsubscribed)} unsubscribed`,
      c.blacklisted && `${n(c.blacklisted)} bounced or reported as spam`,
    ].filter(Boolean);
    rows = [
      ['File', review.filename],
      ['Will receive', n(c.willReceive)],
      ...(left.length ? [['Left out', left.join(', ')] as [string, string]] : []),
    ];
  }
  return (
    <Card role="region" aria-labelledby="review-recipients" className="mb-8 p-6">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 id="review-recipients" className="font-sans text-xl leading-7">
          Recipients
        </h2>
        <Link to="../recipients" state={{ focusH1: true }} className="text-sm font-semibold text-primary underline underline-offset-3">
          Edit recipients
        </Link>
      </div>
      <dl className="grid gap-x-6 gap-y-2 rounded-lg bg-muted p-4 sm:grid-cols-[10rem_1fr]">
        {rows.map(([dt, dd]) => (
          <div key={dt} className="contents">
            <dt className="font-semibold">{dt}</dt>
            <dd className="tabular-nums">{dd}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

/** Wizard step for each campaign-page section, until FE-42 replaces the wizard. */
const STEP_OF = { to: 'recipients', from: 'message', message: 'message', test: 'test' } as const;

export function ReviewStep() {
  const { draft, message, blockers, recipients } = useDraft();
  const navigate = useNavigate();
  const summary = useRef<HTMLDivElement>(null);
  useEffect(() => summary.current?.focus(), []);
  const n = blockers.length;
  return (
    <>
      {n > 0 && (
        // Error summary: the danger alert look; `error-summary` marks it for the e2e.
        <Alert variant="danger" className="error-summary mb-8" ref={summary} tabIndex={-1} aria-labelledby="blockers-title">
          <CircleAlertIcon aria-hidden="true" />
          <AlertDescription>
            <h2 id="blockers-title" className="mb-2 font-sans text-xl leading-7">
              {n} {n === 1 ? 'thing' : 'things'} to fix before you can send
            </h2>
            <ul className="list-disc space-y-1 pl-5">
              {blockers.map((b) => (
                <li key={b.text}>
                  <a
                    href={STEP_OF[b.section]}
                    className="font-semibold text-danger underline underline-offset-3"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`../${STEP_OF[b.section]}`, { state: { focus: b.field } });
                    }}
                  >
                    {b.text}
                  </a>
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      <Card role="region" aria-labelledby="review-message" className="mb-8 p-6">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 id="review-message" className="font-sans text-xl leading-7">
            Message
          </h2>
          <Link to="../message" state={{ focusH1: true }} className="text-sm font-semibold text-primary underline underline-offset-3">
            Edit message
          </Link>
        </div>
        <dl className="grid gap-x-6 gap-y-2 rounded-lg bg-muted p-4 sm:grid-cols-[10rem_1fr]">
          <dt className="font-semibold">Sender name</dt>
          <dd>{message.fromName?.trim() ? `${message.fromName.trim()} ${draft.sender.via}` : 'Not set'}</dd>
          <dt className="font-semibold">Subject</dt>
          <dd>{message.subject?.trim() || 'Not set'}</dd>
        </dl>
      </Card>
      <RecipientsSummary recipients={recipients} />
      <div className="flex flex-wrap gap-3">
        <Button type="button" size="lg" unavailable aria-disabled="true" aria-describedby="send-blocked">
          <SendIcon aria-hidden="true" />
          Send now
        </Button>
        <Button type="button" variant="outline" size="lg" unavailable aria-disabled="true" aria-describedby="send-blocked">
          <ClockIcon aria-hidden="true" />
          Schedule
        </Button>
      </div>
      <p id="send-blocked" className="mt-2 text-sm text-muted-foreground">
        Fix the {n} {n === 1 ? 'item' : 'items'} above first.
      </p>
    </>
  );
}
