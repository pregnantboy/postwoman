import { ATTACHMENT_EXTENSIONS, ATTACHMENT_MAX_BYTES, extensionOf, IMAGE_MAX_BYTES, IMAGE_TYPES, type FileKind, type FileUpload } from '@postwoman/contracts';
import { api, ApiError } from '../api.js';
import { fileSize, putFile } from '../recipients/upload.js';
import { forgetFile, setFile } from './file-status.js';

// Upload an image or an attachment from the editor (S-138, S-036; SA-67 §3-§5, §10; UX-72). Loaded by the editor on
// first use, so the editor chunk keeps only the buttons (SA-67 §10, IE-60). The browser checks size and type first,
// as the api does again at presign; then the presign makes the `pending` row and the browser PUTs straight to the
// bucket with exactly the signed headers. The scan result comes back through file-status.ts's poll.
// Legacy: one file, ≤ 50 MB, sent through the api with no type check or scan
// (legacy/frontend/src/components/common/rich-text-editor/controls/InlineAttachmentControl.tsx).

/** Why the browser won't upload `file` (UX-72 image-big, image-type, attach-big, attach-type), or null. */
export function refusal(kind: FileKind, file: File): string | null {
  if (kind === 'image') {
    if (!(file.type in IMAGE_TYPES)) return `${file.name} isn’t a PNG, JPEG or GIF.`;
    if (file.size > IMAGE_MAX_BYTES) return `${file.name} is ${fileSize(file.size)}. Images can be up to 5 MB.`;
  } else {
    if (!(ATTACHMENT_EXTENSIONS as readonly string[]).includes(extensionOf(file.name))) return `${file.name} can’t be attached. Attach a PDF, Office, image, CSV or text file.`;
    if (file.size > ATTACHMENT_MAX_BYTES) return `${file.name} is ${fileSize(file.size)}. Attachments can be up to 50 MB.`;
  }
  if (file.size === 0) return `${file.name} is empty.`;
  return null;
}

const LIMIT: Record<FileKind, string> = {
  image: 'You’ve uploaded 100 images today, the most for one day. Try again tomorrow, or use an image address.',
  attachment: 'You’ve reached today’s limit of 20 attachments or 1 GB. Try again tomorrow.',
};

export type Started = { ok: true; fileId: string; publicUrl: string; done: Promise<boolean> } | { ok: false; error: string };

/**
 * Presigns, then starts the PUT. Answers once the presign is back, with the URL to put in the message (SA-67 §6 lets the
 * editor insert it at once); `done` is false if the PUT fails, and the caller then takes the URL out again, since a
 * file that never arrives would block test and send until it was marked abandoned an hour later.
 */
export async function startUpload(campaignId: number, kind: FileKind, file: File): Promise<Started> {
  const refused = refusal(kind, file);
  if (refused) return { ok: false, error: refused };
  let presigned: FileUpload;
  try {
    presigned = await api<FileUpload>('POST', `/api/campaigns/${campaignId}/files`, {
      kind,
      filename: file.name,
      size: file.size,
      contentType: kind === 'image' ? file.type : 'application/octet-stream',
    });
  } catch (err) {
    if (err instanceof ApiError && err.body.code === 'rate_limited') return { ok: false, error: LIMIT[kind] };
    if (err instanceof ApiError && err.status === 400) return { ok: false, error: refusal(kind, file) ?? `${file.name} can’t be uploaded.` };
    return { ok: false, error: `We couldn’t upload ${file.name}. Check your connection and try again.` };
  }
  const { fileId, publicUrl } = presigned;
  const entry = { name: file.name, size: file.size };
  setFile(fileId, { status: 'uploading', pct: 0, ...entry });
  const done = putFile(presigned.url, file, (pct) => setFile(fileId, { status: 'uploading', pct, ...entry }), presigned.headers).done.then(
    () => (setFile(fileId, { status: 'pending', ...entry }), true),
    () => (forgetFile(fileId), false),
  );
  return { ok: true, fileId, publicUrl, done };
}
