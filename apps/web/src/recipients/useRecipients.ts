import { useCallback, useEffect, useState } from 'react';
import type { RecipientsReview, RecipientsState } from '@postwoman/contracts';
import { api } from '../api.js';

// The campaign's recipients for the layout: the stepper meta and the Review blockers (FE-32, J5,
// SA-23 P-14). The Recipients step pushes what it loads, so the layout needn't poll as well.

export interface Recipients {
  state: RecipientsState | null;
  review: RecipientsReview | null;
  setState: (s: RecipientsState) => void;
  setReview: (r: RecipientsReview | null) => void;
}

export function useRecipients(campaignId: number): Recipients {
  const [state, setStateRaw] = useState<RecipientsState | null>(null);
  const [review, setReview] = useState<RecipientsReview | null>(null);
  const setState = useCallback((s: RecipientsState) => {
    setStateRaw(s);
    if (!s.ready) setReview(null);
  }, []);
  useEffect(() => {
    api<RecipientsState>('GET', `/api/campaigns/${campaignId}/recipients`).then(async (s) => {
      setState(s);
      if (s.ready) setReview(await api<RecipientsReview>('GET', `/api/campaigns/${campaignId}/recipients/review`));
    }, () => undefined);
  }, [campaignId]);
  return { state, review, setState, setReview };
}

/** The line under "Recipients" in the stepper (mockups: "Not added", "Checking…", "Fix file", the count). */
export function recipientsMeta({ state, review }: Pick<Recipients, 'state' | 'review'>): string | null {
  if (!state) return null;
  if (state.pending?.status === 'processing') return 'Checking…';
  if (!state.ready) return state.pending?.status === 'failed' ? 'Fix file' : 'Not added';
  return review ? review.counts.willReceive.toLocaleString('en') : null;
}
