import { useCallback, useEffect, useRef, useState } from 'react';
import type { CampaignDraft, CampaignMessage, SavedMessage } from '@postwoman/contracts';
import { api, ApiError } from '../api.js';

// Draft autosave (S-023, J2, D-064, D-067). Edits are merged into one pending change and sent
// 1 s after typing stops or when a field loses focus. One save is in flight at a time and the
// next one sends the version the last one returned (SA I5). A failed save retries by itself.
// Unsaved edits also sit in sessionStorage (never localStorage: bodies may be sensitive on a
// shared PC), keyed by officer and campaign, so a reload or a sign-in after a 401 keeps them
// (SA I7, I8); they are cleared once saved and on sign-out.
const DEBOUNCE_MS = 1000;
const RETRY_MS = 5000;
const PREFIX = 'pw:draft:';

export const draftKey = (userId: number, campaignId: number) => `${PREFIX}${userId}:${campaignId}`;
/** On sign-out: no draft text stays behind in this tab. */
export function clearStoredDrafts() {
  for (const key of Object.keys(sessionStorage)) if (key.startsWith(PREFIX)) sessionStorage.removeItem(key);
}
/**
 * Unsaved edits with the version they were based on, so a restored save still gets the version
 * check: if another tab saved meanwhile, it gets a 409 and the conflict panel (D-064, SA I7).
 */
export interface StoredEdits {
  version: number;
  edits: Partial<CampaignMessage>;
}
export function storedEdits(key: string): StoredEdits | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(key) ?? 'null') as StoredEdits | null;
    return v && typeof v.version === 'number' && v.edits ? v : null;
  } catch {
    return null;
  }
}

// What the server would store for a sent value. The editor already emits sanitised HTML (SA J3
// ruling), so the body compares as is; reply-to and sender name get the server's normalising.
// ponytail: a subject typed with HTML tags would differ after sanitising and show a conflict;
// the sanitiser isn't loaded here to keep it out of the main bundle (D-069 (4)).
function asStored(field: keyof CampaignMessage, v: string | null): string | null {
  if (v === null) return null;
  const s = v.replaceAll('\u0000', '');
  if (field === 'subject') return s.replace(/(\n|\r\n)/g, '<br />');
  if (field === 'replyTo') return s.trim().toLowerCase() || null;
  if (field === 'fromName') return s.replace(/[\r\n]/g, ' ');
  if (field === 'previewText') return s.replace(/\s+/g, ' ').trim() || null;
  return s;
}
const sameAsStored = (field: keyof CampaignMessage, sent: unknown, stored: CampaignMessage) =>
  asStored(field, (sent as string | null) ?? null) === stored[field];

export type SaveState =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved'; at: string; afterFailure: boolean }
  | { kind: 'failed' }
  | { kind: 'conflict'; updatedAt: string };

export function useDraftSave(opts: { campaignId: number; version: number; storageKey: string; onSaved?: (saved: SavedMessage) => void }) {
  const { campaignId, storageKey } = opts;
  const [state, setState] = useState<SaveState>({ kind: 'idle' });
  const restored = storedEdits(storageKey);
  const version = useRef(restored?.version ?? opts.version);
  const pending = useRef<Partial<CampaignMessage>>({});
  const inFlight = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const failed = useRef(false);
  const stopped = useRef(false);
  const savedCb = useRef(opts.onSaved);
  savedCb.current = opts.onSaved;

  // Edits not on the server yet: queued, in flight, or failed.
  const unsaved = useRef<Partial<CampaignMessage>>(restored?.edits ?? {});
  const keep = () => {
    if (Object.keys(unsaved.current).length) {
      sessionStorage.setItem(storageKey, JSON.stringify({ version: version.current, edits: unsaved.current } satisfies StoredEdits));
    } else sessionStorage.removeItem(storageKey);
  };

  const flush = useCallback(async (): Promise<void> => {
    clearTimeout(timer.current);
    if (stopped.current) return;
    if (inFlight.current) {
      await inFlight.current;
      return flush();
    }
    const changes = pending.current;
    if (!Object.keys(changes).length) return;
    pending.current = {};
    setState({ kind: 'saving' });
    inFlight.current = (async () => {
      try {
        const saved = await api<SavedMessage>('PUT', `/api/campaigns/${campaignId}/message`, { version: version.current, ...changes });
        version.current = saved.version;
        // Forget what this save covered, unless it was edited again meanwhile.
        for (const [k, v] of Object.entries(changes)) {
          if (unsaved.current[k as keyof CampaignMessage] === v) delete unsaved.current[k as keyof CampaignMessage];
        }
        keep();
        setState({ kind: 'saved', at: saved.updatedAt, afterFailure: failed.current });
        failed.current = false;
        savedCb.current?.(saved);
      } catch (err) {
        if (err instanceof ApiError && err.body.code === 'version_conflict') {
          // A retry of a save that already landed (or restored edits already saved): if the
          // server's draft already holds these changes, carry on quietly (SA I3).
          const latest = await api<CampaignDraft>('GET', `/api/campaigns/${campaignId}`).catch(() => null);
          if (latest && Object.entries(changes).every(([k, v]) => sameAsStored(k as keyof CampaignMessage, v, latest.message))) {
            version.current = latest.version;
            for (const k of Object.keys(changes)) delete unsaved.current[k as keyof CampaignMessage];
            keep();
            setState({ kind: 'saved', at: latest.updatedAt, afterFailure: failed.current });
            failed.current = false;
            return;
          }
          // Nothing is overwritten; the page stops editing and offers the latest version (D-064).
          stopped.current = true;
          setState({ kind: 'conflict', updatedAt: (err.body as { updatedAt?: string }).updatedAt ?? '' });
          return;
        }
        // A 401 is already on its way to sign-in; the edits are in sessionStorage. Network errors,
        // 5xx and 429 retry by themselves; any other 4xx won't get better, so it waits for "Try again".
        pending.current = { ...changes, ...pending.current };
        failed.current = true;
        setState({ kind: 'failed' });
        const retryable = !(err instanceof ApiError) || err.status >= 500 || err.status === 429;
        if (retryable) timer.current = setTimeout(() => void flush(), RETRY_MS);
      } finally {
        inFlight.current = null;
      }
    })();
    await inFlight.current;
    if (Object.keys(pending.current).length && !failed.current) return flush();
  }, [campaignId]);

  /** Record an edit; it saves after a pause in typing. */
  const change = useCallback(
    (fields: Partial<CampaignMessage>) => {
      if (stopped.current) return;
      pending.current = { ...pending.current, ...fields };
      unsaved.current = { ...unsaved.current, ...fields };
      keep();
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), DEBOUNCE_MS);
    },
    [flush],
  );

  /**
   * Saves these fields now and says whether they reached the server: From's explicit Save (D-095, SA-29
   * S8), through the same queue and version as autosave. A conflict shows as usual.
   */
  const saveNow = useCallback(
    async (fields: Partial<CampaignMessage>): Promise<boolean> => {
      change(fields);
      await flush();
      return !stopped.current && !Object.keys(fields).some((k) => k in unsaved.current);
    },
    [change, flush],
  );

  /**
   * Another versioned draft write (rename, D-096), queued with the saves so neither sees a stale
   * version: it waits for a save in flight, runs with the current version and adopts the new one.
   * A version conflict stops editing, as a save's does.
   */
  const versioned = useCallback(async <T extends { version: number }>(write: (version: number) => Promise<T>): Promise<T> => {
    while (inFlight.current) await inFlight.current;
    const run = write(version.current);
    inFlight.current = run.then(
      () => undefined,
      () => undefined,
    );
    try {
      const result = await run;
      version.current = result.version;
      keep();
      return result;
    } catch (err) {
      if (err instanceof ApiError && err.body.code === 'version_conflict') {
        stopped.current = true;
        setState({ kind: 'conflict', updatedAt: (err.body as { updatedAt?: string }).updatedAt ?? '' });
      }
      throw err;
    } finally {
      inFlight.current = null;
    }
  }, []);

  /** After loading the server's latest version (conflict resolved): start again from it. */
  const restart = useCallback((newVersion: number) => {
    version.current = newVersion;
    pending.current = {};
    unsaved.current = {};
    keep();
    stopped.current = false;
    failed.current = false;
    setState({ kind: 'idle' });
  }, []);

  // Edits restored from sessionStorage go to the server straight away.
  useEffect(() => {
    if (Object.keys(unsaved.current).length) {
      pending.current = { ...unsaved.current };
      void flush();
    }
  }, [flush]);

  // The browser's own warning if the tab closes with unsaved changes (J2).
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (Object.keys(unsaved.current).length) e.preventDefault();
    };
    addEventListener('beforeunload', warn);
    return () => {
      removeEventListener('beforeunload', warn);
      clearTimeout(timer.current);
    };
  }, []);

  return {
    state,
    change,
    flush,
    restart,
    saveNow,
    versioned,
    /** What hasn't reached the server, for the conflict panel and the leave check. */
    unsaved: () => ({ ...unsaved.current }),
  };
}
