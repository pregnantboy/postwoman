// S-036 attachments and S-138 images (SA-67 §4, D-164 Q-U1, Q-U2): the limits the editor checks before an upload
// and the api checks again at presign, so the two can't disagree.

export type FileKind = 'image' | 'attachment';

/** Image types by the type the browser declares; the key's extension comes from here, never the filename. No SVG, no WebP. */
export const IMAGE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif' } as const;
export type ImageType = keyof typeof IMAGE_TYPES;
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const ATTACHMENT_MAX_BYTES = 50 * 1024 * 1024; // legacy COMMON_ATTACHMENT_MAX_SIZE (legacy/backend/src/core/config.ts:745-751)

/** Legacy's list (legacy/backend/src/core/services/file-extensions.service.ts:3-37) without dgn, dwf and ent (D-164 Q-U2). */
export const ATTACHMENT_EXTENSIONS = [
  'asc', 'avi', 'bmp', 'csv', 'docx', 'dwg', 'dxf', 'gif', 'jpeg', 'jpg', 'mpeg', 'mpg', 'mpp', 'odb', 'odf', 'odg', 'ods',
  'pdf', 'png', 'pptx', 'rtf', 'sxc', 'sxd', 'sxi', 'sxw', 'tif', 'tiff', 'txt', 'wmv', 'xlsx',
] as const;

/** The lower-cased extension after the last dot, or '' if there is none. */
export const extensionOf = (filename: string) => {
  const dot = filename.lastIndexOf('.');
  return dot > 0 ? filename.slice(dot + 1).toLowerCase() : '';
};

export type FileStatus = 'pending' | 'ready' | 'infected' | 'unsupported' | 'scan_failed' | 'wrong_type' | 'abandoned' | 'removed';
/** Why a referenced file blocks a test or send; `not_found` is an unknown id or another officer's file (SA-67 §7). */
export type FileUnusableReason = Exclude<FileStatus, 'pending' | 'ready'> | 'not_found';

/** POST /api/campaigns/:id/files: the browser PUTs the file to `url` with exactly `headers`. */
export interface FileUpload {
  fileId: string;
  url: string;
  headers: Record<string, string>;
  expiresAt: string;
  /** Where the file will be once it is ready: the image's public URL, or the attachment's download link. */
  publicUrl: string;
}

/** GET /api/files/:id, polled while `pending`. */
export interface FileState {
  id: string;
  kind: FileKind;
  name: string;
  size: number;
  status: FileStatus;
  publicUrl: string;
}
