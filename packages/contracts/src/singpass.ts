// Who opened a Singpass-verified message (S-151, ADR 0006 §6a, UX-74). Never an NRIC, FIN, link id or message.

export const OPENS_FILTERS = ['everyone', 'opened', 'not_opened'] as const;
export type OpensFilter = (typeof OPENS_FILTERS)[number];

export interface OpensRow {
  /** The spreadsheet row, the list's order and paging key. */
  rowNo: number;
  email: string;
  /** The first successful open; null if not opened. */
  firstOpenedAt: string | null;
}

/** GET /api/campaigns/:campaignId/opens. */
export interface OpensPage {
  /** People who opened theirs, for the campaign's life. */
  opened: number;
  /** People the email was sent to (the run's sent count, which outlives the 30 days). */
  sent: number;
  /** When sending was stopped, and how many opened after (UX-74 `stopped`); null if it wasn't stopped. */
  stoppedAt: string | null;
  openedAfterStop: number | null;
  /** When the emails go (30 days after the last run, D-190); null once gone or before the run finishes. */
  emailsRemovedAt: string | null;
  /** The per-email list while the delivery data exists; null after (D-191). */
  list: {
    counts: { everyone: number; opened: number; notOpened: number };
    rows: OpensRow[];
    hasPrevious: boolean;
    hasNext: boolean;
  } | null;
}
