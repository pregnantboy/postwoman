// Recipients (S-040, S-041). Shapes shared by apps/api and apps/web.

/** Per-file cap for CSV uploads (D-022, arch §6.1), enforced in the presigned PUT signature. */
export const UPLOAD_MAX_BYTES = 200 * 1024 * 1024;
export const UPLOAD_FILENAME_MAX = 255;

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
