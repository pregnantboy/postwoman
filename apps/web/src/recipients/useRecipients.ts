import { useCallback, useEffect, useRef, useState } from 'react';
import type { RecipientsReview, RecipientsState } from '@postwoman/contracts';
import { api } from '../api.js';

// The campaign's recipients, held once for the whole campaign page (SA-29 S1: no section keeps its own
// copy): the To section's flag and summary, the Send reason and the To view all read this. While a file
// is being checked it polls, so the page notices when checking ends wherever the officer is.

const POLL_MS = 2_000;

export interface Recipients {
  state: RecipientsState | null;
  review: RecipientsReview | null;
  /** The last load failed; with no state yet there's nothing to show. */
  failed: boolean;
  /** Reloads the state, and the review if a file is ready. */
  refresh: () => Promise<RecipientsState | null>;
  /** Reloads the review only (after Keep repeated addresses changes). */
  refreshReview: () => Promise<RecipientsReview | null>;
}

export function useRecipients(campaignId: number): Recipients {
  const [state, setState] = useState<RecipientsState | null>(null);
  const [review, setReview] = useState<RecipientsReview | null>(null);
  const [failed, setFailed] = useState(false);
  const reviewOf = useRef<number | null>(null); // the import the review was loaded for

  const refreshReview = useCallback(async () => {
    const r = await api<RecipientsReview>('GET', `/api/campaigns/${campaignId}/recipients/review`).catch(() => null);
    if (r) {
      reviewOf.current = r.importId;
      setReview(r);
    }
    return r;
  }, [campaignId]);

  const refresh = useCallback(async () => {
    const s = await api<RecipientsState>('GET', `/api/campaigns/${campaignId}/recipients`).catch(() => null);
    if (!s) {
      setFailed(true);
      return null;
    }
    setFailed(false);
    setState(s);
    // A list campaign's review is its members, live (S-043): read it on every refresh.
    if (s.target.type === 'list') {
      reviewOf.current = null;
      if (s.target.deleted) setReview(null);
      else await refreshReview();
    } else if (!s.ready) {
      reviewOf.current = null;
      setReview(null);
    } else if (reviewOf.current !== s.ready.id) await refreshReview();
    return s;
  }, [campaignId, refreshReview]);

  useEffect(() => void refresh(), [refresh]);

  const checking = state?.pending?.status === 'processing' ? state.pending.id : null;
  useEffect(() => {
    if (checking === null) return;
    const t = setInterval(() => void refresh(), POLL_MS);
    return () => clearInterval(t);
  }, [checking, refresh]);

  return { state, review, failed, refresh, refreshReview };
}

