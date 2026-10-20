import { useDraft } from '../campaigns/CampaignLayout.js';
import type { SectionStatus } from '../campaigns/blockers.js';

// The To section's summary on the campaign page (D-090, mockups/campaign-page.html section "to"). The
// shell draws the row: flag, heading, the red fix links and the button; this is the summary line and
// detail, from the page's one copy of recipients state (SA-29 S1).

const n = (x: number) => x.toLocaleString('en');

/** The To section's button: Add recipients, View while checking, Edit otherwise. */
export const toButtonLabel = (status: SectionStatus) => (status === 'todo' ? 'Add recipients' : status === 'busy' ? 'View' : 'Edit');

export function ToSectionSummary() {
  const { state, review } = useDraft().recipients;
  if (!state) return null;
  const checking = state.pending?.status === 'processing' ? state.pending : null;
  if (checking) {
    return (
      <>
        <p>{checking.filename}</p>
        <p className="text-sm text-muted-foreground tabular-nums">Checking rows… {n(checking.rowCount)} checked so far. You can keep working.</p>
      </>
    );
  }
  if (!state.ready) {
    if (state.pending?.status === 'failed') return <p>{state.pending.filename}</p>; // the red link says what's wrong
    return (
      <>
        <p>Not added</p>
        <p className="text-sm text-muted-foreground">Upload a CSV file with the people who should get this email.</p>
      </>
    );
  }
  if (!review) return <p>{state.ready.filename}</p>;
  const c = review.counts;
  const left = [
    c.invalid && `${n(c.invalid)} invalid`,
    !review.keepDuplicates && c.duplicate && `${n(c.duplicate)} repeated`,
    c.unsubscribed && `${n(c.unsubscribed)} unsubscribed`,
    c.blacklisted && `${n(c.blacklisted)} bounced or reported as spam`,
  ].filter(Boolean);
  const leftOut = c.invalid + (review.keepDuplicates ? 0 : c.duplicate) + c.unsubscribed + c.blacklisted;
  return (
    <>
      <p>
        {review.filename} · <strong className="tabular-nums">{n(c.willReceive)}</strong> will receive
      </p>
      {leftOut > 0 && (
        <p className="text-sm text-muted-foreground tabular-nums">
          {n(leftOut)} left out: {left.join(', ')}.
        </p>
      )}
    </>
  );
}
