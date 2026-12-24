import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Outlet, useBlocker, useOutletContext, useParams } from 'react-router';
import type { CampaignDraft, CampaignMessage, LastTest, RenamedCampaign } from '@postwoman/contracts';
import { CircleAlertIcon, CircleCheckIcon, CopyIcon, TriangleAlertIcon } from 'lucide-react';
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
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, ApiError, clock } from '../api.js';
import { useSignedIn } from '../auth/RequireSession.js';
import { Page } from '../shell.js';
import { cancelUpload, useUpload } from '../recipients/upload.js';
import { useRecipients, type Recipients } from '../recipients/useRecipients.js';
import { fileEntry, filesIn, setFilesOrigin, useFilesVersion } from '../editor/file-status.js';
import { blockersFor, textOf, type Blocker, type Section } from './blockers.js';
import { useTemplateCheck } from './templateCheck.js';
import { draftKey, storedEdits, useDraftSave, type SaveState } from './useDraftSave.js';

// A campaign draft (S-023, D-090): the campaign page and its full-width views (Message, To), sharing
// one draft, its autosave (D-067), the recipients and the version-conflict handling (D-064, J2).
// mockups/campaign-page.html; the stepper and Review page it replaces are gone (D-093).

/** Views with their own URL under the campaign page, for the tab title. */
const FIELD_LABEL: Record<Field, string> = { fromName: 'Sender name', subject: 'Subject', previewText: 'Preview text', bodyHtml: 'Message', replyTo: 'Replies go to' };

/** Location state a view sends back to the campaign page, to focus that section's heading. */
export interface ReturnState {
  focusSection?: Section;
  /** Open the From accordion (the Message view's "change on the campaign page"). */
  openFrom?: boolean;
}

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
  /** The campaign's recipients, loaded and polled while checking (FE-32). */
  recipients: Recipients;
  saveState: SaveState;
  retrySave: () => void;
  /** From's explicit Save (D-095): true when the fields reached the server. */
  saveNow: (fields: Partial<CampaignMessage>) => Promise<boolean>;
  /** Rename (D-096), under the same version as the saves; throws on failure. */
  rename: (name: string) => Promise<void>;
  /** Goes up whenever a save or rename lands, so the preview reloads. */
  revision: number;
  /** From has changes not yet saved or cancelled (D-095): Send's reason, and leaving asks. */
  fromDirty: boolean;
  setFromDirty: (dirty: boolean) => void;
  /** Speaks through the page's one status region. */
  announce: (text: string) => void;
  /** After a test is sent (FE-44), so the Test section and Send reason update. */
  setLastTest: (lastTest: LastTest) => void;
  /**
   * Runs a request that must see the saved draft (a test send, SA-23 D10): saves pending edits first,
   * then calls with the version. Rejects with 'unsaved' if the edits couldn't be saved.
   */
  withSavedVersion: <T>(call: (version: number) => Promise<T>) => Promise<T>;
  /** Loads the campaign again (after a send, or a send refused because it changed): a sent one becomes the status page. */
  reload: () => Promise<CampaignDraft>;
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
      <Page title="Campaign not found" before={<BackLink />} field="marigold" className={DESK}>
        <p className="mt-3">We can't find this campaign. Check the link, or go to your campaigns.</p>
        <Button asChild variant="outline" className="mt-4 mb-40">
          <Link to="/campaigns">Go to campaigns</Link>
        </Button>
      </Page>
    );
  }
  if (failed) {
    return (
      // campaign-v4.html#load-error: the danger note with Try again; the h1 is for screen readers only.
      <Page title="Campaign" heading={null} before={<BackLink />} field="marigold">
        <h1 className="sr-only">Campaign</h1>
        <Alert variant="danger" role="alert" className="w-fit max-w-full">
          <CircleAlertIcon aria-hidden="true" />
          <AlertDescription>
            <p>We couldn't load this campaign. Check your connection and try again.</p>
            <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      </Page>
    );
  }
  if (!draft) return <LoadingSheet slow={slow} />;
  return <Draft key={draft.id} initial={draft} />;
}

/** How far the compose sheet climbs onto the field. */
const DESK = '[--over:15rem]';

function Draft({ initial }: { initial: CampaignDraft }) {
  const { user } = useSignedIn();
  const [draft, setDraft] = useState(initial);
  setFilesOrigin(draft.filesOrigin); // before the body is drawn: uploaded images are allowed from here (S-138)
  const key = draftKey(user.id, draft.id);
  // Once sent, edits left from an earlier visit are moot: dropped, so nothing restores or asks to save them.
  if (initial.status !== 'draft') sessionStorage.removeItem(key);
  // Edits made before a reload or a sign-in come back on top of the server's draft (SA I7).
  const [message, setMessage] = useState<CampaignMessage>(() => ({ ...initial.message, ...storedEdits(key)?.edits }));
  const [stored, setStored] = useState(initial.message);
  const [revision, setRevision] = useState(0);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [editorKey, setEditorKey] = useState(0);
  const save = useDraftSave({
    campaignId: draft.id,
    version: draft.version,
    storageKey: key,
    onSaved: (s) => {
      setStored(s.message);
      setRevision((r) => r + 1);
      // An edit can make the last test out of date (D-022); the server says, from the stored hash.
      setDraft((d) => (d.lastTest.status === s.testStatus ? d : { ...d, lastTest: { ...d.lastTest, status: s.testStatus } }));
    },
  });
  const readOnly = save.state.kind === 'conflict';
  const recipients = useRecipients(draft.id);
  // Field syntax the server would refuse, checked in the browser (SA-29), for the Message flag.
  const { problem: templateProblem, fields: messageFields, attributeFallback, protectedProblems } = useTemplateCheck(message);
  // Uploaded files in the body and what's known of each, so Send waits for a check and flags a failed one (S-138, S-036).
  const filesVersion = useFilesVersion();
  const files = useMemo(() => filesIn(message.bodyHtml ?? '').map((f) => ({ label: f.label, ...fileEntry(f.id) })), [message.bodyHtml, filesVersion]);
  const [fromDirty, setFromDirty] = useState(false);
  // The page's one status region (accessibility.md, UX-26): the key re-reads the same words twice.
  const [said, setSaid] = useState({ text: '', n: 0 });
  const announce = useCallback((text: string) => setSaid((s) => ({ text, n: s.n + 1 })), []);

  const edit = (fields: Partial<CampaignMessage>) => {
    setMessage((m) => ({ ...m, ...fields }));
    save.change(fields);
  };
  const leave = (field: Field) => {
    setTouched((t) => ({ ...t, [field]: true }));
    void save.flush();
  };
  const saveNow = async (fields: Partial<CampaignMessage>) => {
    setMessage((m) => ({ ...m, ...fields }));
    return save.saveNow(fields);
  };
  const rename = async (name: string) => {
    const renamed = await save.versioned((version) => api<RenamedCampaign>('PUT', `/api/campaigns/${draft.id}/name`, { version, name }));
    setDraft((d) => ({ ...d, name: renamed.name, version: renamed.version, updatedAt: renamed.updatedAt }));
    setRevision((r) => r + 1);
  };

  // The conflict banner and the panel of unsaved changes outlive the read-only state, so the
  // officer can still copy text back after loading the latest version (J2).
  const [conflict, setConflict] = useState<{ updatedAt: string; unsaved: [Field, string | null][] } | null>(null);
  useEffect(() => {
    if (save.state.kind === 'conflict' && !conflict) setConflict({ updatedAt: save.state.updatedAt, unsaved: diff(save.unsaved(), stored) });
  }, [save.state]);

  // Leaving the page or changing view waits for a save in progress; if saving failed, or From has
  // changes not saved or cancelled (D-095), ask (J2).
  // One blocker for the whole campaign (a router holds only one): a file still uploading asks first,
  // since leaving stops the upload (FE-43, campaign-v4.html #upload-leave).
  const [asking, setAsking] = useState<false | 'save' | 'upload'>(false);
  const uploading = useUpload(draft.id)?.kind === 'uploading';
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      currentLocation.pathname !== nextLocation.pathname &&
      (uploading || ((fromDirty || Object.keys(save.unsaved()).length > 0) && save.state.kind !== 'conflict')),
  );
  // Closing or reloading the tab mid-upload gets the browser's own prompt.
  useEffect(() => {
    if (!uploading) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', ask);
    return () => removeEventListener('beforeunload', ask);
  }, [uploading]);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (uploading) return setAsking('upload');
    if (fromDirty || save.state.kind === 'failed') return setAsking('save');
    void save.flush().then(() => (Object.keys(save.unsaved()).length ? setAsking('save') : blocker.proceed?.()));
  }, [blocker.state]);

  const loaded = (latest: CampaignDraft) => {
    setDraft(latest);
    setMessage(latest.message);
    setStored(latest.message);
    save.restart(latest.version);
    setEditorKey((k) => k + 1);
    setRevision((r) => r + 1);
  };

  const context: DraftContext = {
    draft,
    message,
    edit,
    leave,
    readOnly,
    blockers: blockersFor({ message, recipients, lastTest: draft.lastTest, templateProblem, messageFields, attributeFallback, protectedProblems: draft.kind === 'singpass' ? protectedProblems : null, files }),
    touched,
    editorKey,
    recipients,
    saveState: save.state,
    retrySave: () => void save.flush(),
    saveNow,
    rename,
    revision,
    fromDirty,
    setFromDirty,
    announce,
    setLastTest: (lastTest) => setDraft((d) => ({ ...d, lastTest })),
    withSavedVersion: async (call) => {
      await save.flush();
      if (Object.keys(save.unsaved()).length) throw new Error('unsaved');
      let result: Awaited<ReturnType<typeof call>>;
      await save.versioned(async (version) => {
        result = await call(version);
        return { version };
      });
      return result!;
    },
    reload: async () => {
      const latest = await api<CampaignDraft>('GET', `/api/campaigns/${draft.id}`);
      loaded(latest);
      // A send refused as changed elsewhere had nothing unsaved (it saves first), so its banner has nothing to keep.
      setConflict(null);
      return latest;
    },
  };
  return (
    // The status pages draw their own field, in the run's colour (StatusField.tsx).
    <Page title={draft.name} heading={null} before={<BackLink />} field="marigold" className={DESK} bare={draft.status !== 'draft'}>
      <p className="sr-only" role="status">
        <span key={said.n}>{said.text}</span>
      </p>
      {/* Above the sheet and as wide as it (campaign-v4.html #conflict). */}
      {conflict && (
        <div className="mx-auto max-w-[60rem]">
          <Conflict updatedAt={conflict.updatedAt} unsaved={conflict.unsaved} onClose={() => setConflict(null)} onLoaded={loaded} />
        </div>
      )}
      <Outlet context={context} />
      {asking === 'upload' && (
        <LeaveDialog
          title="Leave and cancel the upload?"
          description="Your file hasn't finished uploading. If you leave now, the upload stops and you'll need to choose the file again."
          action="Leave and cancel the upload"
          stay={() => {
            setAsking(false);
            blocker.reset?.();
          }}
          leave={() => {
            setAsking(false);
            cancelUpload(draft.id);
            blocker.proceed?.();
          }}
        />
      )}
      {asking === 'save' && (
        <LeaveDialog
          stay={() => {
            setAsking(false);
            blocker.reset?.();
          }}
          leave={() => {
            setAsking(false);
            setFromDirty(false);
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

/** The save line before any save this visit: "Saved", or nothing for a draft never edited (UX-68, D-156 (5)). */
export const lastSaved = (draft: CampaignDraft) => (draft.version === 1 ? '' : 'Saved');

/** `idle`: what to show before this visit's first save (UX-31 L1): the last save, or when the draft was created. */
export function SaveIndicator({ state, retry, idle }: { state: SaveState; retry: () => void; idle?: string }) {
  // Routine saves aren't announced (D-067); a failure is an alert, and the first save after it
  // is polite, through a status element that stays mounted so its new text is heard (UX-18).
  const saved = state.kind === 'saved' ? 'Saved' : '';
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
        {/* The saved line turns into the failure (campaign-v4.html #autosave-failed). */}
        <p role="alert" className="inline-flex flex-wrap items-center gap-2 text-sm font-semibold text-danger">
          <CircleAlertIcon className="size-4" aria-hidden="true" />
          We couldn't save. Check your connection.
          <Button type="button" variant="outline" size="sm" onClick={retry}>
            Try again
          </Button>
        </p>
      </>
    );
  }
  if (idle) {
    return (
      <>
        {live}
        <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          <CircleCheckIcon className="size-4 text-success" aria-hidden="true" />
          {idle}
        </p>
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
      setStatus(`Loaded the version saved at ${clock(new Date(latest.updatedAt).getTime())} SGT.`);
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
              A newer version was saved at {clock(new Date(updatedAt).getTime())} SGT, in another tab, window or device. Your latest changes weren't saved, so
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
function LeaveDialog({
  stay,
  leave,
  title = 'Leave without saving?',
  description = "Your latest changes haven't been saved.",
  action = 'Leave anyway',
}: {
  stay: () => void;
  leave: () => void;
  title?: string;
  description?: string;
  action?: string;
}) {
  return (
    <AlertDialog open onOpenChange={(o) => !o && stay()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel size="lg" onClick={stay}>
            Stay on this page
          </AlertDialogCancel>
          <AlertDialogAction size="lg" onClick={leave}>
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Back to the list, above everything on the draft page (campaign-v4.html). */
function BackLink() {
  return (
    <Link to="/campaigns" className="mb-4 inline-block text-muted-foreground underline underline-offset-[0.16em] hover:text-primary">
      Back to campaigns
    </Link>
  );
}

/**
 * The draft while it loads (campaign-v4.html #loading): the shell, the back link and the sheet on
 * skeletons. Send isn't drawn at all, so it never shows live or unavailable before the blockers are known.
 */
function LoadingSheet({ slow }: { slow: boolean }) {
  const row = (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-4 border-b border-border px-10 py-4 max-sm:grid-cols-1 max-sm:px-4">
      <Skeleton className="h-4 w-16" />
      <Skeleton className="h-4 w-3/4" />
    </div>
  );
  return (
    <Page title="Campaign" heading={null} before={<BackLink />} field="marigold" className={DESK}>
      <p role="status" className="mx-auto mb-4 max-w-[60rem] text-muted-foreground empty:hidden">
        {slow ? 'Loading campaign…' : ''}
      </p>
      <div aria-hidden="true" className="relative mx-auto max-w-[60rem] rounded-[3px] border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-4 px-10 pt-6 pb-4 max-sm:px-4">
          <Skeleton className="h-9 w-80 max-w-full" />
          <div className="flex gap-2">
            <Skeleton className="h-10 w-36 rounded-full" />
            <Skeleton className="h-10 w-24 rounded-full" />
          </div>
        </div>
        <div className="border-t border-border">
          {row}
          {row}
          {row}
        </div>
        <div className="flex gap-2 border-b border-border bg-background px-10 py-3 max-sm:px-4">
          <Skeleton className="h-6 w-24" />
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="size-6" />
          ))}
          <Skeleton className="ml-auto h-6 w-28 rounded-full" />
        </div>
        <div className="grid gap-3 px-10 py-6 max-sm:px-4">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      </div>
    </Page>
  );
}
