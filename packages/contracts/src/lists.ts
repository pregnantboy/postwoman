// Mailing lists (S-042, S-043; SA-59, D-155). Shapes shared by apps/api and apps/web.
import type { ImportError, ImportStatus } from './recipients.js';

export const LIST_NAME_MAX = 100;
/** Members per list (D-022 cap), the same as rows per file. */
export const LIST_MAX_MEMBERS = 1_000_000;
export const LIST_PAGE_SIZE = 50;

/** A campaign using the list: scheduled or sending ones block delete, drafts don't (SA-59 §8, §9). */
export interface ListUse {
  id: number;
  name: string;
  status: 'draft' | 'scheduled' | 'sending';
  scheduledAt: string | null;
}

/** GET /api/lists: the officer's lists, newest first. */
export interface ListSummary {
  id: number;
  name: string;
  memberCount: number;
  /** Members with an active unsubscribe from this list. */
  unsubscribedCount: number;
  updatedAt: string;
  /** Members' columns, so the recipients picker can flag a list missing a message field. */
  columns: string[];
  usedBy: ListUse[];
}

/** GET /api/lists/:listId. */
export interface ListDetail extends ListSummary {
  createdAt: string;
  /** The last 5 campaigns sent to the list. */
  recentCampaigns: { id: number; name: string; sentAt: string; recipientCount: number }[];
  /** An upload being applied: the page waits for it, then reads the import (SA-59 §5). */
  applying: { importId: number; mode: ListApplyMode } | null;
}

/** POST /api/lists, PUT /api/lists/:listId/name. */
export interface ListNameBody {
  name: string;
}

/** One member, as the Recipients tab shows it. */
export interface ListMember {
  recipient: string;
  params: Record<string, string>;
  addedAt: string;
  unsubscribed: boolean;
  blacklisted: boolean;
}
/**
 * GET /api/lists/:listId/members?after=|before=|q=: newest first, Previous/Next (D-155). `q` is an exact
 * address. `next`/`prev` are opaque cursors, null at either end.
 */
export interface ListMembersPage {
  members: ListMember[];
  next: string | null;
  prev: string | null;
}

/** GET /api/lists/:listId/unsubscribed?after=: active unsubscribes from the list, newest first. */
export interface ListUnsubscribe {
  id: number;
  recipient: string;
  at: string;
  campaign: { id: number; name: string } | null;
  reason: string | null;
  reasonDetail: string | null;
}
export interface ListUnsubscribesPage {
  items: ListUnsubscribe[];
  /** The `after` for the next page, or null. */
  next: number | null;
}

export type ListApplyMode = 'add' | 'replace' | 'remove';

/** What an upload would change, computed when its check finishes (SA-59 §6.3). Counts are addresses. */
export interface ListDiff {
  /** Valid addresses in the file, each once. */
  inFile: number;
  invalid: number;
  duplicate: number;
  /** Not on the list yet. */
  new: number;
  /** On the list, and adding the file would change their fields. */
  changed: number;
  unchanged: number;
  /** On the list and not in the file: a replace removes them. */
  notInFile: number;
  /** In the file and on the blacklist, or unsubscribed from this list: added anyway, skipped at send. */
  blacklisted: number;
  unsubscribed: number;
  resultAdd: number;
  resultReplace: number;
  resultRemove: number;
  /** File columns the list lacks, and list columns the file lacks (`recipient` excluded). */
  newColumns: string[];
  droppedColumns: string[];
}

/** GET /api/lists/:listId/imports/:importId, polled while checking and while applying. */
export interface ListImport {
  id: number;
  filename: string;
  status: ImportStatus;
  /** "N checked so far" while processing. */
  rowCount: number;
  error: ImportError | null;
  columns: string[];
  /** Set once ready: the list version it was computed against, to send back with apply. */
  version: number | null;
  diff: ListDiff | null;
  mode: ListApplyMode | null;
}

/** POST /api/lists/:listId/imports/:importId/apply. 409 `list_changed` or `too_many_members`. */
export interface ListApplyBody {
  mode: ListApplyMode;
  version: number;
}

/** 409 on DELETE /api/lists/:listId while a scheduled or sending campaign uses it. */
export interface ListInUseBody {
  code: 'list_in_use';
  message: string;
  campaigns: ListUse[];
}

/** What a campaign sends to (S-043): its own CSV, or a mailing list. */
export type RecipientsTarget = { type: 'import' } | { type: 'list'; listId: number; name: string; memberCount: number; deleted: boolean; columns: string[] };
/** PUT /api/campaigns/:campaignId/recipients/target. Drafts only; a Singpass-verified campaign can't use a list (D-024, ADR 0006 §9). */
export type TargetBody = { type: 'import' } | { type: 'list'; listId: number };
