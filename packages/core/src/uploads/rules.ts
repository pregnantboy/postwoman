import { randomUUID } from 'node:crypto';
import {
  ATTACHMENT_EXTENSIONS,
  ATTACHMENT_MAX_BYTES,
  extensionOf,
  IMAGE_MAX_BYTES,
  IMAGE_TYPES,
  type FileKind,
  type ImageType,
} from '@postwoman/contracts';

// Size, type and name rules for S-036 attachments and S-138 images (SA-67 §4, D-164 Q-U1, Q-U2). Legacy checked
// none of this for embedded attachments (legacy/backend/src/core/middlewares/file-attachment.middleware.ts).

export interface FileRequest {
  kind: FileKind;
  filename: string;
  size: number;
  contentType: string;
}

/** What the api stores and signs for an accepted request. */
export interface AcceptedFile {
  kind: FileKind;
  name: string;
  size: number;
  /** The type signed into the PUT and stored: the image type, or application/octet-stream for attachments. */
  contentType: string;
  /** From ids only, never the filename (CloudTrail keeps keys; infra.md §1.5 item 2). */
  key: string;
}

/**
 * The officer's name for the file: NUL and control characters removed, path separators made `_`, trimmed (SA-67 §4).
 * Only Postgres keeps it; it never reaches a key, a URL or a metric (M20).
 */
// eslint-disable-next-line no-control-regex
export const cleanFilename = (name: string) => name.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').replace(/[/\\]/g, '_').trim();

const mib = (n: number) => `${n / 1024 / 1024} MB`;

/** Checks a presign request; the field errors are worded for the officer. */
export function acceptFile(req: FileRequest, id: string = randomUUID()): { ok: true; file: AcceptedFile } | { ok: false; fields: { path: string; message: string }[] } {
  const name = cleanFilename(req.filename);
  const fields: { path: string; message: string }[] = [];
  if (!name || name.length > 255) fields.push({ path: 'filename', message: 'File names can be 1 to 255 characters' });
  const max = req.kind === 'image' ? IMAGE_MAX_BYTES : ATTACHMENT_MAX_BYTES;
  if (!Number.isInteger(req.size) || req.size < 1 || req.size > max) fields.push({ path: 'size', message: `Files can be up to ${mib(max)}` });
  let key = '';
  let contentType = 'application/octet-stream';
  if (req.kind === 'image') {
    const ext = Object.hasOwn(IMAGE_TYPES, req.contentType) ? IMAGE_TYPES[req.contentType as ImageType] : undefined;
    if (!ext) fields.push({ path: 'contentType', message: 'Images can be PNG, JPEG or GIF' });
    else {
      contentType = req.contentType;
      key = `images/${id}.${ext}`;
    }
  } else {
    if (!(ATTACHMENT_EXTENSIONS as readonly string[]).includes(extensionOf(name))) fields.push({ path: 'filename', message: 'This type of file can’t be attached' });
    key = `files/${id}`;
  }
  return fields.length ? { ok: false, fields } : { ok: true, file: { kind: req.kind, name, size: req.size, contentType, key } };
}

// Signatures on the first bytes (SA-67 §4 table). No new dependency: the list is short.
const bytes = (...b: number[]) => (head: Buffer, at = 0) => b.every((x, i) => head[at + i] === x);
const ascii = (s: string, at = 0) => (head: Buffer) => head.subarray(at, at + s.length).toString('latin1') === s;
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const JPEG = bytes(0xff, 0xd8, 0xff);
const GIF = (h: Buffer) => ascii('GIF87a')(h) || ascii('GIF89a')(h);
const ZIP = bytes(0x50, 0x4b, 0x03, 0x04);
const OLE = bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1);
const TIFF = (h: Buffer) => bytes(0x49, 0x49, 0x2a, 0x00)(h) || bytes(0x4d, 0x4d, 0x00, 0x2a)(h);
const AVI = (h: Buffer) => ascii('RIFF')(h) && ascii('AVI ', 8)(h);
const ASF = bytes(0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11);
const MPEG = (h: Buffer) => bytes(0x00, 0x00, 0x01, 0xba)(h) || bytes(0x00, 0x00, 0x01, 0xb3)(h);
/** Text: valid UTF-8 with no NUL. The read may end mid-character, so up to 3 trailing bytes may be cut off. */
const TEXT = (h: Buffer) => {
  if (h.includes(0)) return false;
  for (let cut = 0; cut <= Math.min(3, h.length); cut++) {
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(h.subarray(0, h.length - cut));
      return true;
    } catch {
      // try without the last byte
    }
  }
  return false;
};

const BY_EXTENSION: Record<(typeof ATTACHMENT_EXTENSIONS)[number], (head: Buffer) => boolean> = {
  pdf: ascii('%PDF-'),
  docx: ZIP, xlsx: ZIP, pptx: ZIP, odb: ZIP, odf: ZIP, odg: ZIP, ods: ZIP, sxc: ZIP, sxd: ZIP, sxi: ZIP, sxw: ZIP,
  mpp: OLE,
  png: PNG, jpg: JPEG, jpeg: JPEG, gif: GIF, bmp: ascii('BM'), tif: TIFF, tiff: TIFF,
  rtf: ascii('{\\rtf'),
  dwg: ascii('AC10'),
  avi: AVI, wmv: ASF, mpeg: MPEG, mpg: MPEG,
  csv: TEXT, txt: TEXT, asc: TEXT, dxf: TEXT,
};
const BY_IMAGE_TYPE: Record<ImageType, (head: Buffer) => boolean> = { 'image/png': PNG, 'image/jpeg': JPEG, 'image/gif': GIF };

/**
 * Whether the first bytes (up to 4 KiB) match what was declared: the image type, or the attachment's extension
 * (SA-67 §4). Run after a clean scan; a mismatch is `wrong_type`.
 */
export function matchesSignature(file: { kind: FileKind; contentType: string; name: string }, head: Buffer): boolean {
  const check = file.kind === 'image' ? BY_IMAGE_TYPE[file.contentType as ImageType] : BY_EXTENSION[extensionOf(file.name) as keyof typeof BY_EXTENSION];
  return !!check && head.length > 0 && check(head);
}
