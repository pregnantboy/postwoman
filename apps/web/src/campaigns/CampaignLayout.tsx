import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useBlocker, useLocation, useNavigate, useOutletContext, useParams } from 'react-router';
import type { CampaignDraft, CampaignMessage } from '@postwoman/contracts';
import { api, ApiError, clock } from '../api.js';
import { useSignedIn } from '../auth/RequireSession.js';
import { Page } from '../routes.js';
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
const FIELD_LABEL: Record<Field, string> = { fromName: 'Sender name', subject: 'Subject', bodyHtml: 'Message', replyTo: 'Replies go to' };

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
      before={
        <>
          <div className="campaign-name">
            <p>
              <strong>{draft.name}</strong> <span className="badge">Draft</span>
            </p>
            <SaveIndicator state={save.state} retry={() => void save.flush()} />
            <Link to="/campaigns">Back to campaigns</Link>
          </div>
          <nav aria-label="Campaign steps">
            <ol className="steps">
              {STEPS.map((s) => (
                <li key={s.path}>
                  <Link to={s.path} state={{ focusH1: true }} aria-current={s === step ? 'step' : undefined}>
                    {s.label}
                  </Link>
                </li>
              ))}
            </ol>
          </nav>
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
        </>
      }
    >
      <Outlet context={{ draft, message, edit, leave, readOnly, blockers: blockersFor(message, stored), touched, editorKey } satisfies DraftContext} />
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
    <p className="visually-hidden" role="status">
      {state.kind === 'saved' && state.afterFailure ? saved : ''}
    </p>
  );
  if (state.kind === 'saving') return <>{live}<p className="save-state">Saving…</p></>;
  if (state.kind === 'saved') return <>{live}<p className="save-state">{saved}</p></>;
  if (state.kind === 'failed') {
    return (
      <div className="save-state" role="alert">
        We couldn't save your changes. Check your connection.{' '}
        <button type="button" onClick={retry}>
          Try again
        </button>
      </div>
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
      <p className="visually-hidden" role="status">
        {status}
      </p>
      {!loaded && (
        <div className="notice" ref={banner} tabIndex={-1} aria-labelledby="conflict-title">
          <h2 id="conflict-title">This draft was changed somewhere else</h2>
          <p>
            A newer version was saved at {clock(new Date(updatedAt).getTime())}, in another tab, window or device. Your latest changes weren't saved, so
            nothing was overwritten. Copy anything you want to keep, then load the latest version.
          </p>
          {loadFailed && <p role="alert">We couldn't load the latest version. Check your connection and try again.</p>}
          <button type="button" className="primary" onClick={() => void load()}>
            Load the latest version
          </button>
        </div>
      )}
      {unsaved.length > 0 && (
        <section aria-labelledby="unsaved-title" className="unsaved">
          <h2 id="unsaved-title">{loaded ? 'Your earlier changes (not saved)' : 'Your unsaved changes'}</h2>
          {unsaved.map(([field, value]) => (
            <div key={field}>
              <h3>{FIELD_LABEL[field]}</h3>
              {field === 'bodyHtml' ? <SafeHtml html={value ?? ''} /> : <p>{value}</p>}
              <button type="button" onClick={() => void copy(field, value ?? '')}>
                Copy {FIELD_LABEL[field] === 'Replies go to' ? 'reply-to address' : FIELD_LABEL[field].toLowerCase()}
              </button>
            </div>
          ))}
          {loaded && (
            <button type="button" onClick={onClose}>
              Close
            </button>
          )}
        </section>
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
  return clean === null ? null : <div className="readonly-body" dangerouslySetInnerHTML={{ __html: clean }} />;
}

function LeaveDialog({ stay, leave }: { stay: () => void; leave: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} aria-labelledby="leave-title" aria-describedby="leave-text" onCancel={(e) => (e.preventDefault(), stay())}>
      <h2 id="leave-title">Leave without saving?</h2>
      <p id="leave-text">Your latest changes haven't been saved.</p>
      <button type="button" onClick={stay}>
        Stay on this page
      </button>{' '}
      <button type="button" onClick={leave}>
        Leave anyway
      </button>
    </dialog>
  );
}

// --- Steps ---------------------------------------------------------------------------------

export function PlaceholderStep({ step }: { step: 'recipients' | 'test' }) {
  return <p>{step === 'recipients' ? 'Choosing recipients arrives in a later release.' : 'Test sending arrives in a later release.'}</p>;
}

export function ReviewStep() {
  const { draft, message, blockers } = useDraft();
  const navigate = useNavigate();
  const summary = useRef<HTMLDivElement>(null);
  useEffect(() => summary.current?.focus(), []);
  const n = blockers.length;
  return (
    <>
      {n > 0 && (
        <div className="error-summary" ref={summary} tabIndex={-1} aria-labelledby="blockers-title">
          <h2 id="blockers-title">
            {n} {n === 1 ? 'thing' : 'things'} to fix before you can send
          </h2>
          <ul>
            {blockers.map((b) => (
              <li key={b.text}>
                <a
                  href={b.step}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`../${b.step}`, { state: { focus: b.field } });
                  }}
                >
                  {b.text}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      <section aria-labelledby="review-message">
        <h2 id="review-message">Message</h2>
        <dl>
          <dt>Sender name</dt>
          <dd>{message.fromName?.trim() ? `${message.fromName.trim()} ${draft.sender.via}` : 'Not set'}</dd>
          <dt>Subject</dt>
          <dd>{message.subject?.trim() || 'Not set'}</dd>
        </dl>
        <Link to="../message" state={{ focusH1: true }}>
          Edit message
        </Link>
      </section>
      <p>
        <button type="button" aria-disabled="true" aria-describedby="send-blocked">
          Send now
        </button>{' '}
        <button type="button" aria-disabled="true" aria-describedby="send-blocked">
          Schedule
        </button>
      </p>
      <p id="send-blocked">
        Fix the {n} {n === 1 ? 'item' : 'items'} above first.
      </p>
    </>
  );
}
