import { useSyncExternalStore } from 'react';
import { IMPORT_MAX_ROWS, UPLOAD_MAX_BYTES, type ImportError, type StartedImport, type UploadUrl } from '@postwoman/contracts';
import { api, ApiError } from '../api.js';

// Checks the browser makes before uploading (D-083 (5), legacy legacy/frontend/src/services/upload.service.ts:170-198).
// The server checks everything again (jobs:import).

export type FileProblem =
  | { kind: 'excel' | 'type' | 'empty' }
  | { kind: 'size'; mb: number }
  | { kind: 'column'; columns: string[] };

/** Headers as the server reads them: lower-cased, BOM and zero-width spaces removed (parse-csv.service.ts:40-46). */
const normalise = (h: string) => h.toLowerCase().replace(/[\u200B-\u200D\uFEFF]/g, '');

/** The header cells of a CSV's first line (quotes honoured, enough for a header). */
export function headerCells(text: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      cells.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') break;
    else cell += c;
  }
  cells.push(cell);
  return cells;
}

/** Name, size and the first line; null when the file can be uploaded. */
export async function checkFile(file: File): Promise<FileProblem | null> {
  const name = file.name.toLowerCase();
  if (/\.xlsx?$/.test(name)) return { kind: 'excel' };
  if (!name.endsWith('.csv')) return { kind: 'type' };
  if (file.size > UPLOAD_MAX_BYTES) return { kind: 'size', mb: Math.ceil(file.size / 1048576) };
  if (file.size === 0) return { kind: 'empty' };
  const columns = headerCells(await file.slice(0, 64 * 1024).text());
  return columns.map(normalise).includes('recipient') ? null : { kind: 'column', columns };
}

/** The sample file: `recipient` plus the message's fields, one example row (legacy SampleCsv.tsx). */
export function sampleCsv(fields: string[], email: string): string {
  const quote = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
  return [['recipient', ...fields], [email, ...fields.map(() => 'abc')]].map((r) => r.map(quote).join(',')).join('\r\n') + '\r\n';
}

/**
 * PUTs the file to the presigned URL with progress (fetch can't report upload progress). Content-Type
 * is always text/csv, not file.type: Windows reports .csv as application/vnd.ms-excel (infra.md §1.1).
 */
export function putFile(url: string, file: File, onProgress: (pct: number) => void): { done: Promise<void>; cancel: () => void } {
  const xhr = new XMLHttpRequest();
  const done = new Promise<void>((resolve, reject) => {
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.floor((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`upload ${xhr.status}`)));
    xhr.onerror = () => reject(new Error('network'));
    xhr.onabort = () => reject(new DOMException('cancelled', 'AbortError'));
  });
  xhr.open('PUT', url);
  xhr.setRequestHeader('content-type', 'text/csv');
  xhr.send(file);
  return { done, cancel: () => xhr.abort() };
}

/** "2.1 MB", or "12 KB" under 1 MB, so a small file never reads "0.0 MB" (UX-31 L6). */
export const fileSize = (bytes: number) => (bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`);

// The upload in this browser, per campaign (D-118 (3)): it outlives the upload dialog, which closes as
// soon as a file is chosen, so the To row shows its progress and any error found after the choice.
// Server-side checking and its errors come from the recipients state instead (useRecipients).

export type Upload =
  | { kind: 'uploading'; file: File; pct: number }
  /** In S3 and being registered (POST /imports): too late to cancel, so no Cancel and no leave prompt (D-128 (5)). */
  | { kind: 'registering'; file: File }
  /** Stopped after the file was chosen: the network, our side, or (from the server) no rows. */
  | { kind: 'stopped'; file: File; why: 'network' | 'server' | 'empty' };

const uploads = new Map<number, Upload>();
/** The import each campaign's last upload registered, until the To row has said it's checked. */
const imported = new Map<number, number>();
/** True once for the import this browser registered for the campaign. */
export function takeImported(campaignId: number, importId: number): boolean {
  if (imported.get(campaignId) !== importId) return false;
  imported.delete(campaignId);
  return true;
}
const cancels = new Map<number, () => void>();
/** Which upload owns each campaign's store entry: a replaced one must not write over its successor. */
const owners = new Map<number, object>();
const listeners = new Set<() => void>();
const set = (campaignId: number, u: Upload | null) => {
  if (u) uploads.set(campaignId, u);
  else uploads.delete(campaignId);
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

/** This campaign's upload, or null when none is running or stopped. */
export const useUpload = (campaignId: number) => useSyncExternalStore(subscribe, () => uploads.get(campaignId) ?? null);
export const uploadOf = (campaignId: number) => uploads.get(campaignId) ?? null;
/** Stops a running upload (Cancel upload, or leaving the page after the prompt). */
export const cancelUpload = (campaignId: number) => cancels.get(campaignId)?.();
/** Forgets a stopped upload's error, e.g. when the officer opens the dialog to choose again. */
export const clearUpload = (campaignId: number) => uploadOf(campaignId)?.kind === 'stopped' && set(campaignId, null);

/**
 * Signs, PUTs and registers a file that passed checkFile(). Resolves 'imported' once the server has
 * it, 'cancelled', or 'stopped' with the reason in the store. `onImported` (the recipients reload) runs
 * before the upload leaves the store, so the To row goes from uploading to checking with no "Nobody
 * yet." in between (SA-44).
 */
export async function startUpload(
  campaignId: number,
  file: File,
  put = putFile,
  onImported?: () => Promise<unknown>,
): Promise<'imported' | 'cancelled' | 'stopped'> {
  cancelUpload(campaignId); // one upload per campaign: a new choice replaces a running one
  let cancelled = false;
  let running: ReturnType<typeof putFile> | undefined;
  const cancel = () => {
    cancelled = true;
    running?.cancel();
  };
  const token = {};
  cancels.set(campaignId, cancel);
  owners.set(campaignId, token);
  // A replaced upload settles after its successor started: it must not write over it.
  const mine = (u: Upload | null) => owners.get(campaignId) === token && set(campaignId, u);
  mine({ kind: 'uploading', file, pct: 0 });
  try {
    const { url, key } = await api<UploadUrl>('POST', `/api/campaigns/${campaignId}/upload`, { filename: file.name, size: file.size });
    if (cancelled) throw new DOMException('cancelled', 'AbortError'); // cancelled while the URL was being signed
    running = put(url, file, (pct) => !cancelled && mine({ kind: 'uploading', file, pct }));
    await running.done;
    if (cancelled) throw new DOMException('cancelled', 'AbortError'); // cancelled after the PUT: don't register it
    // Registering can't be undone from here (no server cancel), so cancelling ends now (D-128 (5)).
    if (cancels.get(campaignId) === cancel) cancels.delete(campaignId);
    mine({ kind: 'registering', file });
    const started = await api<StartedImport>('POST', `/api/campaigns/${campaignId}/imports`, { key, filename: file.name });
    imported.set(campaignId, started.id);
    await onImported?.().catch(() => undefined); // registered either way; the row's poll catches up
    mine(null);
    return 'imported';
  } catch (err) {
    if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) {
      mine(null);
      return 'cancelled';
    }
    const why = err instanceof ApiError ? (err.body.code === 'empty_file' ? 'empty' : 'server') : 'network';
    mine({ kind: 'stopped', file, why });
    return 'stopped';
  } finally {
    if (cancels.get(campaignId) === cancel) cancels.delete(campaignId);
  }
}

const rows = IMPORT_MAX_ROWS.toLocaleString('en');
const SAVE_AS_UTF8 = 'In Excel, choose File > Save As, pick “CSV UTF-8 (Comma delimited) (.csv)”, then upload the new file.';
const NO_ROWS = 'has no recipients. We found the column names but no rows under them. Check that you saved and picked the right file.';

/**
 * The To row's error after a file was chosen, as one sentence (campaign-v4.html to-error-*): a stopped
 * upload in this browser, or the server's import error. `contact` asks for the "contact us" link after it.
 */
export function rowError(name: string, why: (Upload & { kind: 'stopped' })['why'] | ImportError, columns: string[] = []): { text: string; contact?: true } {
  switch (why) {
    case 'network':
      return { text: `The upload of ${name} stopped. Check your connection, then upload it again.` };
    case 'empty':
    case 'no_rows':
      return { text: `${name} ${NO_ROWS}` };
    case 'too_many_rows':
      return { text: `${name} has more than ${rows} rows. That's the limit for one file. Split it into files of up to ${rows} rows each, and create a campaign for each file.` };
    case 'file_too_large':
      return { text: `${name} is over 200 MB. Delete columns your message doesn't use, or split the rows into 2 files and create a campaign for each.` };
    case 'not_utf8':
      return { text: `${name} isn't saved as CSV UTF-8. ${SAVE_AS_UTF8}` };
    case 'malformed_csv':
      return { text: `We couldn't read ${name}. It may have a missing closing quote mark or a very long row. Open it in Excel, choose File > Save As > CSV UTF-8, then upload the new file.` };
    case 'no_recipient_column':
      return { text: `We couldn't find a recipient column in ${name}. Your columns are: ${columns.join(', ')}. Rename the column with email addresses to recipient, save the file, and upload it again.` };
    default: // server, missing_file, internal
      return { text: `We couldn't check ${name}. Something went wrong on our side, not in your file. Upload it again. If it keeps happening,`, contact: true };
  }
}

/**
 * The late-error focus rule (DESIGN.md "Upload dialog", FE-61 part 3): an error that arrives on the To
 * row takes focus only if focus is still in the To row, so it never pulls the officer out of the message.
 */
export function focusIfInTo(el: HTMLElement | null) {
  const to = document.getElementById('sec-to');
  if (el && to && (document.activeElement === to || to.contains(document.activeElement))) el.focus();
}
