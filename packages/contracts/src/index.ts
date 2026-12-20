import type { LastTest, TestStatus } from './test-send.js';

/** Error body for every API response, officer `/api` and public `/v1` alike. */
export interface ApiErrorBody {
  code: string;
  message: string;
  /** Officer `/api` validation errors only. */
  fields?: { path: string; message: string }[];
  /** Officer `/api` only (login, J13). */
  triesLeft?: number;
  retryAfterSeconds?: number;
  expiresAt?: number;
}

// Campaigns (S-020, S-021). Shapes shared by apps/api and apps/web.
export const CAMPAIGN_STATUSES = ['draft', 'scheduled', 'sending', 'stopped', 'halted', 'sent'] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
/** `singpass`: Singpass-verified email (ADR 0006), not yet creatable (S-144). */
export type CampaignKind = 'standard' | 'singpass';
export const CAMPAIGN_NAME_MAX = 100; // D-065 (legacy allowed 255, campaign.routes.ts:31)
export const CAMPAIGN_PAGE_SIZE = 10; // legacy ITEMS_PER_PAGE, Campaigns.tsx:65
export const CAMPAIGN_SORTS = ['created_desc', 'created_asc', 'sent_desc', 'sent_asc'] as const;
export type CampaignSort = (typeof CAMPAIGN_SORTS)[number];
/** A status, or "attention": sent with problems, halted or stopped (wireframe 04, D-117 (2)). */
export type CampaignStatusFilter = CampaignStatus | 'attention';

export interface CreateCampaignBody {
  name: string;
  kind: CampaignKind;
  /** Singpass-verified only (ADR 0006 §7): how long each message can be opened, from when sending starts. */
  singpassRetentionDays?: SingpassRetentionDays;
}
/** D-186: 30 days, 90 days, 1 year (the default) or 2 years. */
export const SINGPASS_RETENTION_DAYS = [30, 90, 365, 730] as const;
export type SingpassRetentionDays = (typeof SINGPASS_RETENTION_DAYS)[number];
export const SINGPASS_RETENTION_DEFAULT: SingpassRetentionDays = 365;
/** PUT /api/campaigns/:campaignId/singpass-retention: changeable until sending starts (ADR 0006 §7). */
export interface SingpassRetentionBody {
  retentionDays: SingpassRetentionDays;
}
/** PUT /api/campaigns/:campaignId/name (D-096): a draft write under the version check, like the message. */
export interface RenameBody {
  version: number;
  name: string;
}
export interface RenamedCampaign {
  version: number;
  updatedAt: string;
  name: string;
}
export interface CreatedCampaign {
  id: number;
  name: string;
  kind: CampaignKind;
  version: number;
}
export interface CampaignListItem {
  id: number;
  name: string;
  kind: CampaignKind;
  status: CampaignStatus;
  createdAt: string;
  /** When sending started. */
  sentAt: string | null;
  scheduledAt: string | null;
  /** When the latest run finished: the Sent column once Sent (D-102). */
  finishedAt: string | null;
  /** The latest run is done with problems: the "Sent with problems" badge (D-117 (1)); null until done. */
  problems: boolean | null;
  /** Stopped or halted, and the latest run's stop job hasn't finished: Delete waits (S-022, D-167). */
  stopping: boolean;
}
export interface CampaignListPage {
  items: CampaignListItem[];
  total: number;
  page: number;
  pageSize: number;
}

// Message step (S-030) and draft saving (S-023, D-064, D-067).
export interface CampaignMessage {
  fromName: string | null;
  subject: string | null;
  /** The inbox preview line (P-16, D-091): plain text, may use fields; null means taken from the body. */
  previewText: string | null;
  bodyHtml: string | null;
  replyTo: string | null;
}
export interface CampaignDraft {
  id: number;
  name: string;
  kind: CampaignKind;
  status: CampaignStatus;
  version: number;
  updatedAt: string;
  /** Set while scheduled and kept once it starts (S-054, D-155 (2)); null if never scheduled or cancelled. */
  scheduledAt: string | null;
  /** BCC me (S-035): one copy of the first recipient's email to the officer when sending starts (D-164 Q-A1). */
  bccMe: boolean;
  message: CampaignMessage;
  /** The one sender address (MAIL_FROM, D-052; Q-027 open) and the suffix added to every sender name (D-066). */
  sender: { address: string; via: string };
  /** FILES_PUBLIC_ORIGIN, so the editor applies the same S-033 rule to uploaded images as the server (SA-67 §6.1). */
  filesOrigin: string;
  officerEmail: string;
  lastTest: LastTest;
  /**
   * Singpass-verified campaigns (ADR 0006 §7): the retention, and once sending has started the last full day (SGT,
   * `YYYY-MM-DD`) each message can be opened; null for a standard campaign.
   */
  singpass: { retentionDays: SingpassRetentionDays; openUntil: string | null } | null;
}
/** Any subset of the message, with the version it was based on. */
export type SaveMessageBody = Partial<CampaignMessage> & { version: number };
export interface SavedMessage {
  version: number;
  updatedAt: string;
  /** What the server stored, after sanitising (may differ from what was sent). */
  message: CampaignMessage;
  /** Whether the last test still matches the message (D-022), so the page can flag it at once. */
  testStatus: TestStatus;
}
/** 409 bodies on a draft write. */
export type DraftConflict =
  | { code: 'version_conflict'; message: string; currentVersion: number; updatedAt: string }
  | { code: 'not_editable'; message: string };
/** Preview text, as typed (P-16). */
export const PREVIEW_TEXT_MAX = 200;
export const MESSAGE_BODY_MAX = 1_000_000; // characters; legacy capped transactional bodies at 1 MiB (config.ts:511-517)
/** Legacy display-name rule (legacy/frontend/src/components/dashboard/settings/update-custom-from-address-modal/UpdateCustomFromAddressModal.tsx:77). */
export const SENDER_NAME_PATTERN = /^[\w\d\s-_]*$/;
export * from './recipients.js';
export * from './lists.js';
export * from './api-keys.js';
export * from './test-send.js';
export * from './email.js';
export * from './send.js';
export * from './run.js';
export * from './images.js';
export * from './files.js';
export * from './nric.js';
export * from './singpass.js';
export * from './demo.js';
