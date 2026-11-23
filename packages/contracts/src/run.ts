// Run status (S-051 minimal post-send status, D-098 (2), D-102; SA-30 P-9, E15). S-061 grows it into live progress.

/**
 * `campaign_runs.status`: materialising shows Starting, running Sending, done Sent (UX-32). `stopping` is
 * derived, never stored: stopped, with the stop job still marking rows (SA-54 §2). A halted run reads
 * `halted` at once; its counts settle under it.
 */
export type RunState = 'materialising' | 'running' | 'stopping' | 'stopped' | 'halted' | 'done';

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

/** The status page's Failed row (D-102 (7)); core's problem rule and its SQL use the same list (D-117 (1)). */
export const FAILED_STATUSES = ['failed', 'rejected', 'unsent', 'skippedBlacklisted', 'skippedUnsubscribed', 'invalid'] as const satisfies readonly (keyof RunCounts)[];
export const failedCount = (c: RunCounts) => FAILED_STATUSES.reduce((sum, f) => sum + c[f], 0);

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
  /**
   * The file's invalid rows, which get no delivery row (S-061, SA-60 §7): "Not sent to" with the skipped counts.
   * Not `counts.invalid` (a shard column nothing writes), so nothing counts twice. 0 for a list campaign.
   */
  invalidAddresses: number;
  /** When the send was confirmed, ISO 8601. */
  startedAt: string;
  finishedAt: string | null;
  /** When Stop was confirmed or the run halted, ISO 8601 (S-055, S-057). */
  stoppedAt: string | null;
  /** Resume is open: stopped or halted, finished stopping, recipients not yet deleted, something failed or unsent (SA-54 §4, SA-68 §6). */
  canResume: boolean;
  /**
   * Retry is open (S-056, SA-68 §6): the run finished (Sent, Stopped or Halted), recipients not yet deleted, and
   * something is retryable. Not read from the Failed row: rejected rows are never retried.
   */
  canRetry: boolean;
  /** What a retry would send: failed and unsent rows, and unconfirmed ones only when the officer asks (D-022). */
  retryable: { failedOrUnsent: number; unconfirmed: number };
  /** A halted run's hard bounces and the emails SES accepted since it started: the rule's H and S (D-147 (5)). */
  halt: { hardBounces: number; sent: number } | null;
  /** The report (S-062): kept until 30 days after the latest run finished (null while sending); deletedAt once deleted. */
  report: { until: string | null; deletedAt: string | null };
  /** The server's clock when read, for "Updated hh:mm:ss" (UX-32). */
  asOf: string;
}

/**
 * The report's file name (S-062, UX-58): "flu-jab-reminder-oct-2026-report-30-oct-2026-1120.csv", the campaign name
 * and when it was taken, in SGT. The api sends it; the page names the same file while it downloads.
 */
export function reportFilename(name: string, at: Date): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'campaign';
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Singapore' })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  return `${slug}-report-${p.day}-${p.month!.toLowerCase()}-${p.year}-${p.hour}${p.minute}.csv`;
}
