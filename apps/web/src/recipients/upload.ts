import { UPLOAD_MAX_BYTES } from '@postwoman/contracts';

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
