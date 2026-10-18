import { useCallback, useEffect, useRef, useState } from 'react';
import type { CampaignMessage, SavedMessage } from '@postwoman/contracts';
import { api, ApiError } from '../api.js';

// Draft autosave (S-023, J2, D-064, D-067). Edits are merged into one pending change and sent
// 1 s after typing stops or when a field loses focus. One save is in flight at a time and the
// next one sends the version the last one returned (SA I5). A failed save retries by itself.
const DEBOUNCE_MS = 1000;
const RETRY_MS = 5000;

export type SaveState =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved'; at: string; afterFailure: boolean }
  | { kind: 'failed' }
  | { kind: 'conflict'; updatedAt: string };

export function useDraftSave(campaignId: number, initialVersion: number, onSaved?: (saved: SavedMessage) => void) {
  const [state, setState] = useState<SaveState>({ kind: 'idle' });
  const version = useRef(initialVersion);
  const pending = useRef<Partial<CampaignMessage>>({});
  const inFlight = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const failed = useRef(false);
  const stopped = useRef(false);
  const savedCb = useRef(onSaved);
  savedCb.current = onSaved;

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
        setState({ kind: 'saved', at: saved.updatedAt, afterFailure: failed.current });
        failed.current = false;
        savedCb.current?.(saved);
      } catch (err) {
        if (err instanceof ApiError && err.body.code === 'version_conflict') {
          // Nothing is overwritten; the page stops editing and offers the latest version (D-064).
          stopped.current = true;
          setState({ kind: 'conflict', updatedAt: (err.body as { updatedAt?: string }).updatedAt ?? '' });
          return;
        }
        // Keep the edits (newer ones win) and try again.
        pending.current = { ...changes, ...pending.current };
        failed.current = true;
        setState({ kind: 'failed' });
        timer.current = setTimeout(() => void flush(), RETRY_MS);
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
      pending.current = { ...pending.current, ...fields };
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), DEBOUNCE_MS);
    },
    [flush],
  );

  // The browser's own warning if the tab closes with unsaved changes (J2).
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (Object.keys(pending.current).length || inFlight.current) e.preventDefault();
    };
    addEventListener('beforeunload', warn);
    return () => {
      removeEventListener('beforeunload', warn);
      clearTimeout(timer.current);
    };
  }, []);

  return { state, change, flush, hasPending: () => Object.keys(pending.current).length > 0 || !!inFlight.current };
}
