// Recipients (S-040, S-041). Shapes shared by apps/api and apps/web.
import type { RecipientsTarget } from './lists.js';

/** Per-file cap for CSV uploads (D-022, arch §6.1), enforced in the presigned PUT signature. */
export const UPLOAD_MAX_BYTES = 200 * 1024 * 1024;
export const UPLOAD_FILENAME_MAX = 255;
/** Rows per file, header not counted (D-022). */
export const IMPORT_MAX_ROWS = 1_000_000;
/** Rows a Singpass-verified campaign's file may have (ADR 0006 Q-S6, D-182; was D-164's protected cap). */
export const SINGPASS_MAX_ROWS = 10_000;

/** POST /api/campaigns/:campaignId/upload. `size` is signed into the URL, so the PUT must send exactly that many bytes. */
export interface UploadUrlBody {
  filename: string;
  size: number;
}
/** PUT the file to `url` with no extra headers before `expiresAt`, then POST `key` to /imports. */
export interface UploadUrl {
  url: string;
  key: string;
  expiresAt: string;
}

/** POST /api/campaigns/:campaignId/imports, after the PUT succeeded. */
export interface StartImportBody {
  key: string;
  filename: string;
}
/** `applying` and `applied` are list uploads only (SA-59 §6). */
export type ImportStatus = 'processing' | 'ready' | 'failed' | 'superseded' | 'applying' | 'applied';
export interface StartedImport {
  id: number;
  filename: string;
  status: ImportStatus;
}

/** Why an import failed (`imports.error`); the web app maps each to the J3 copy. */
export const IMPORT_ERRORS = [
  'no_recipient_column',
  'no_rows',
  'too_many_rows',
  'file_too_large',
  'missing_file',
  'not_utf8',
  'malformed_csv', // csv-parse can't read it: an unclosed quote, or a row over 1 MB (D-087)
  'list_changed', // list uploads: the list changed after the diff was computed (SA-59 §6)
  'too_many_members', // list uploads: the result would pass the 1M cap
  'singpass_format', // a Singpass-verified campaign's file isn't the browser's recipient,nric,message (ADR 0006 §2, N2)
  'internal',
] as const;
export type ImportError = (typeof IMPORT_ERRORS)[number];
/** Why a row is invalid (`import_rows.reason`); `field_count` is a row with the wrong number of columns (D-084 (2)). */
// invalid_nric and message_too_large: Singpass-verified rows (ADR 0006 §2); the NRIC or FIN check is format only (D-192).
export const INVALID_REASONS = ['invalid_email', 'missing_recipient', 'field_count', 'invalid_nric', 'message_too_large'] as const;
export type InvalidReason = (typeof INVALID_REASONS)[number];

/** An import as the Recipients step shows it. `rowCount` is "N checked so far" while processing. */
export interface ImportSummary {
  id: number;
  filename: string;
  status: ImportStatus;
  rowCount: number;
  /** Set when failed. */
  error: ImportError | null;
  /** Normalised headers; on `no_recipient_column`, the columns found. */
  columns: string[];
  /** Rows (not invalid) with nothing in each column, so the field check can follow the message as it's edited. */
  emptyCounts: Record<string, number>;
  createdAt: string;
}
/**
 * GET /api/campaigns/:campaignId/recipients. `ready` is the import the campaign uses; `pending` is a newer
 * one still processing or failed. The ready one stays in use until a newer one is ready (SA-23 P-14).
 */
export interface RecipientsState {
  /** A CSV of its own, or a mailing list (S-043); `ready` and `pending` are the CSV's either way. */
  target: RecipientsTarget;
  ready: ImportSummary | null;
  pending: ImportSummary | null;
  /** Fields the saved message uses, `recipient` excluded: the columns the file needs besides `recipient`. */
  fields: string[];
}

// Review (S-041, D-008, D-083, SA-23 P-3). One status per row, precedence invalid > blacklisted >
// unsubscribed > duplicate > ok; blacklist and unsubscribes are checked live, so counts can drop at send.
export type RowStatus = 'ok' | 'invalid' | 'blacklisted' | 'unsubscribed' | 'duplicate';
export interface ReviewCounts {
  /** ok rows, plus duplicates when the officer keeps them. */
  willReceive: number;
  invalid: number;
  duplicate: number;
  unsubscribed: number;
  blacklisted: number;
}
/** A message field against the file: found or missing, and how many usable rows leave it empty. */
export interface FieldCheck {
  field: string;
  found: boolean;
  empty: number;
}
/** `rowNo` is the spreadsheet row (header = 1, D-083 (2)). */
export interface RecipientRow {
  rowNo: number;
  recipient: string;
  params: Record<string, string>;
  reason?: InvalidReason | null;
  status: RowStatus;
  /** Gets the email: status ok, or duplicate when the officer keeps repeated addresses. */
  receives: boolean;
}
/** GET /api/campaigns/:campaignId/recipients/review; 404 `no_recipients` until an import is ready. */
export interface RecipientsReview {
  /** 0 for a list campaign: it has no import until it starts (S-043). */
  importId: number;
  /** The list a list campaign sends to; `filename` is then its name and `rowCount` its members. */
  listId: number | null;
  filename: string;
  rowCount: number;
  keepDuplicates: boolean;
  counts: ReviewCounts;
  /** Fields the current message uses (`recipient` excluded), checked against the file's columns. */
  fields: FieldCheck[];
  /** Columns in the file that the message doesn't use. */
  otherColumns: string[];
  /** The first 20 invalid rows, by row number. */
  invalidRows: RecipientRow[];
  /** The first 5 rows that will receive the email. */
  firstRows: RecipientRow[];
}
/**
 * GET /api/campaigns/:campaignId/recipients/rows: rows that will receive the email, in row order (FE-32).
 * Query, one of: nothing (the first page), `after=<rowNo>` (next page), `before=<rowNo>` (previous page),
 * or `q=<exact address or row number>`. Pages hold only rows that get the email; `q` finds any row in the
 * file, with its status (D-088), so the test-send picker offers only results with `receives`. `limit` 1-50, default 20. 404 `no_recipients` until an import is ready.
 * A test send uses `rows?limit=1` for its default row and `after`/`before` with `limit=1` for Next/Previous.
 */
export interface RecipientRowsPage {
  importId: number;
  rows: RecipientRow[];
}
// `not_sent`: every row that won't get the email, with its reason, one file (Singpass-verified review, D-184 (1)).
export const DOWNLOAD_KINDS = ['invalid', 'duplicate', 'unsubscribed', 'blacklisted', 'empty', 'not_sent'] as const;
export type DownloadKind = (typeof DOWNLOAD_KINDS)[number];
/** PUT /api/campaigns/:campaignId/recipients/settings: an absolute value, never a toggle (SA-23 P-2). */
export interface RecipientSettings {
  keepDuplicates: boolean;
}
