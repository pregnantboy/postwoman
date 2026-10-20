// Recipients (S-040, S-041). Shapes shared by apps/api and apps/web.

/** Per-file cap for CSV uploads (D-022, arch §6.1), enforced in the presigned PUT signature. */
export const UPLOAD_MAX_BYTES = 200 * 1024 * 1024;
export const UPLOAD_FILENAME_MAX = 255;
/** Rows per file, header not counted (D-022). */
export const IMPORT_MAX_ROWS = 1_000_000;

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
export type ImportStatus = 'processing' | 'ready' | 'failed' | 'superseded';
export interface StartedImport {
  id: number;
  filename: string;
  status: ImportStatus;
}

/** Why an import failed (`imports.error`); the web app maps each to the J3 copy. */
export const IMPORT_ERRORS = ['no_recipient_column', 'no_rows', 'too_many_rows', 'file_too_large', 'missing_file', 'not_utf8', 'internal'] as const;
export type ImportError = (typeof IMPORT_ERRORS)[number];
/** Why a row is invalid (`import_rows.reason`); `field_count` is a row with the wrong number of columns (D-084 (2)). */
export const INVALID_REASONS = ['invalid_email', 'missing_recipient', 'field_count'] as const;
export type InvalidReason = (typeof INVALID_REASONS)[number];
