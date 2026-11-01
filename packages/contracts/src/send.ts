// Send (S-052a, S-051, J5, D-009, D-098; arch §6.1 step 3, §7.2).
import type { CampaignStatus } from './index.js';
import type { TestBlockerCode } from './test-send.js';

/**
 * POST /api/campaigns/:campaignId/send. `version` is the draft the officer confirmed (409
 * `version_conflict` otherwise, a DraftConflict body, so what is sent is what they saw).
 * 202 with a SendStarted: the run exists and the campaign is `sending`; deliveries are written by a job.
 */
export interface SendBody {
  version: number;
  /**
   * The officer chose to send without a current test (D-106: a test is recommended, not required).
   * Absent, `test_needed` and `test_changed` still block, so an old tab can't skip the test silently.
   */
  sendWithoutTest?: boolean;
}

/** What stops a send, checked on the server (J5 wording on the client, apps/web/src/campaigns/blockers.ts). */
export type SendBlockerCode =
  | TestBlockerCode
  | 'test_needed' // no test sent for this message (D-022); only without sendWithoutTest (D-106)
  | 'test_changed' // the message changed after the last test (D-022); only without sendWithoutTest (D-106)
  | 'not_allowlisted'; // outside production, recipients outside the allowlist (arch §8.2; rule pending PM)
export interface SendBlocker {
  code: SendBlockerCode;
  /** For field_missing. */
  field?: string;
  /** For image_host_not_allowed: the first foreign image's host; absent if it isn't a web address. */
  host?: string;
  /** For not_allowlisted: how many recipients are outside the allowlist. */
  count?: number;
}
/** 409 when a blocker appeared since the page loaded. */
export interface SendBlockedBody {
  code: 'send_blocked';
  message: string;
  blockers: SendBlocker[];
}
/** 409 when the campaign is no longer a draft (a second click, or another tab sent it): one-shot (§7.2). */
export interface AlreadySentBody {
  code: 'already_sent';
  message: string;
  status: CampaignStatus;
}

export interface SendStarted {
  runId: number;
  status: 'sending';
  /** When the send was confirmed, ISO 8601. */
  startedAt: string;
}
