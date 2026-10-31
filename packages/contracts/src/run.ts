// Run status (S-051 minimal post-send status, D-098 (2), D-102; SA-30 P-9, E15). S-061 grows it into live progress.

/** `campaign_runs.status`: materialising shows Starting, running Sending, done Sent (UX-32). */
export type RunState = 'materialising' | 'running' | 'stopped' | 'halted' | 'done';

/** Current-status counts summed over the 16 stats shards (P-9). `queued` and `sending` aren't counted. */
export interface RunCounts {
  accepted: number;
  delivered: number;
  opened: number;
  bounced: number;
  complained: number;
  rejected: number;
  failed: number;
  unsent: number;
  skippedBlacklisted: number;
  skippedUnsubscribed: number;
  invalid: number;
  unconfirmed: number;
}

/** GET /api/campaigns/:campaignId/run: the campaign's latest run; 404 when it has none (a draft). */
export interface CampaignRunStatus {
  runId: number;
  status: RunState;
  /** Rows materialised: the Total (0 until materialise ends). */
  recipientCount: number;
  counts: RunCounts;
  /** "Sent with problems" (D-110 (3a), D-117 (1)): null until done; core runHasProblems(). */
  problems: boolean | null;
  /** recipientCount − every counted status: queued or being sent right now ("Not sent yet"). */
  notFinished: number;
  /** When the send was confirmed, ISO 8601. */
  startedAt: string;
  finishedAt: string | null;
  /** The server's clock when read, for "Updated hh:mm:ss" (UX-32). */
  asOf: string;
}
