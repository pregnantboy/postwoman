// Test send (S-050, J4, D-022, D-083, D-084, D-086; SA-23 P-7..P-9, P-13, D10-D16).
import type { FileUnusableReason } from './files.js';

/** Test emails per officer per rolling hour; each address counts as one, all or nothing (D-084). */
export const TEST_SEND_LIMIT = 20;
/** Addresses in one test (J4). */
export const TEST_SEND_MAX_ADDRESSES = 5;

/**
 * POST /api/campaigns/:campaignId/test-send. `version` is the draft the officer saw (409
 * `version_conflict` otherwise, so what was tested is what they saw). `rowNo` is the spreadsheet row
 * whose fields fill the test (D-083); omitted, the first row that will receive the email.
 */
export interface TestSendBody {
  version: number;
  to: string[];
  rowNo?: number;
}

/** What stops a test, checked on the server too (J5 wording on the client). */
export type TestBlockerCode =
  | 'sender_name_missing'
  | 'sender_name_invalid'
  | 'subject_missing'
  | 'body_missing'
  | 'reply_to_invalid'
  | 'template_invalid'
  | 'image_host_not_allowed' // an <img> not on IMAGE_HOSTS over https (S-033, D-134 (1))
  | 'fallback_in_attribute' // a {{field|fallback}} in a link address or image source: text only (D-160 (2))
  | 'file_checking' // an uploaded image or attachment is still being checked for viruses (SA-67 §7)
  | 'file_unusable' // an uploaded file failed its checks, or isn't the officer's (SA-67 §7)
  | 'recipients_needed' // the message has fields and there is no checked file (D-086)
  | 'recipients_checking' // a newer file is still being checked (SA-23 P-14)
  | 'field_missing' // a message field isn't a column in the file (D-083)
  | 'no_receiving_rows' // the message has fields and no row can receive the email
  | 'list_missing' // the campaign's mailing list was deleted (SA-59 §8)
  | 'protected_link_missing' // a Singpass-verified campaign's body has no {{protectedlink}} (SA-66 §3.2, ADR 0006 §1)
  | 'protected_field_not_allowed'; // a Singpass-verified campaign's message uses a field other than recipient or protectedlink (SA-66 §3.2)
export interface TestBlocker {
  code: TestBlockerCode;
  /** For field_missing and protected_field_not_allowed. */
  field?: string;
  /** For image_host_not_allowed: the first foreign image's host; absent if it isn't a web address. */
  host?: string;
  /** For fallback_in_attribute: the first one, as written ("|x"), where, and the link text or alt text. */
  fallback?: string;
  place?: 'link' | 'image';
  label?: string;
  /** For file_checking and file_unusable: the file's id (as in the body), the officer's name for it (absent for not_found), and why. */
  fileId?: string;
  name?: string;
  reason?: FileUnusableReason;
}
/** fallback_in_attribute's fix in saved content, for the page's blocker lists (D-160 (2), UX-72 README (c)). */
export const attributeFallbackFix = (fallback: string, place: 'link' | 'image', label = '') =>
  `Fallbacks work in text only. Remove “${fallback}” from ${label ? `the ${place} “${label}”` : `this ${place}`}.`;
/** A Singpass-verified campaign's Message A fixes, for the page's blocker lists (UX-73 a-missing, a-field). */
export const protectedLinkFix = "Add {{protectedlink}} to the message. It's the link people open to log in with Singpass and see their message.";
export const protectedFieldFix = (field: string) =>
  `{{${field}}} can't be used here, only {{recipient}} and {{protectedlink}}. Put {{${field}}} in the private message.`;
/** 409 when the test is blocked. */
export interface TestBlockedBody {
  code: 'test_blocked';
  message: string;
  blockers: TestBlocker[];
}
/** 429 when the test would go over the limit; nothing was sent (D-084). */
export interface TestRateLimitedBody {
  code: 'rate_limited';
  message: string;
  retryAfterSeconds: number;
  /** When this whole test fits in the hour again, epoch ms (the copy shows it as a time). */
  retryAt: number;
  /** Test emails already sent in the last hour. */
  used: number;
  limit: number;
}

export interface TestSendResult {
  /** Addresses SES accepted, normalised. */
  sent: string[];
  /** Addresses SES refused or that couldn't be sent, with a code (e.g. `ses_busy`). */
  failed: { to: string; code: string }[];
  /** The row that filled the fields and its address; null when the message has no fields and no file. */
  row: { rowNo: number; recipient: string } | null;
  sentAt: string;
}

/**
 * GET /api/campaigns/:campaignId/preview?rowNo=: the email as a recipient gets it (P-17), rendered by the
 * server with the real theme for one row (default the first that gets the email). `html` is a whole
 * document, for an iframe with `sandbox` and no `allow-scripts` or `allow-same-origin` (S4).
 */
export interface EmailPreview {
  /** Plain text, as the inbox shows it. */
  subject: string;
  /** The inbox preview line after the subject, plain text. */
  preheader: string;
  html: string;
  /** The row that filled the fields; null with no recipients file. */
  row: { rowNo: number; recipient: string } | null;
}

/** The last test against the message now (D-022): none sent, sent for this message, or sent before a change. */
export type TestStatus = 'none' | 'current' | 'changed';
/** On the draft (GET /api/campaigns/:campaignId): the last test, for Review and the stepper (SA-23 P-15). */
export interface LastTest {
  status: TestStatus;
  /** Null when none was sent. */
  sentAt: string | null;
  to: string[];
  /** Null when none was sent, or the message had no fields. */
  rowNo: number | null;
}
