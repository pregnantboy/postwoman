import type { ListImport, StartedImport, UploadUrl } from '@postwoman/contracts';
import { api } from '../api.js';
import { putFile } from '../recipients/upload.js';

// A list upload (SA-59 §6): a file, or a paste turned into a one-column CSV here, so the server has one path
// and no list body ever reaches the api (the WAF's 8 KB body rule, infra.md §1.4 item 1).

/** The pasted addresses, one per line (a column copied from a spreadsheet), blanks dropped. */
export const pastedLines = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

/** A paste as a CSV file with the one column `recipient`; each address quoted, so a comma in one can't split it. */
export function pasteFile(lines: string[]): File {
  const csv = ['recipient', ...lines.map((l) => `"${l.replaceAll('"', '""')}"`)].join('\r\n') + '\r\n';
  return new File([csv], 'pasted-addresses.csv', { type: 'text/csv' });
}

/** Signs, PUTs and registers the file for the list's check; resolves with the new import. */
export async function uploadToList(listId: number, file: File, put = putFile): Promise<StartedImport> {
  const { url, key } = await api<UploadUrl>('POST', `/api/lists/${listId}/upload`, { filename: file.name, size: file.size });
  await put(url, file, () => undefined).done;
  return api<StartedImport>('POST', `/api/lists/${listId}/imports`, { key, filename: file.name });
}

const POLL_MS = 1_000;
/** Polls the upload until its check ends (ready or failed); `onProgress` gets "N checked so far". */
export async function waitForCheck(listId: number, importId: number, onProgress: (imp: ListImport) => void, signal: { stopped: boolean }): Promise<ListImport | null> {
  for (;;) {
    const imp = await api<ListImport>('GET', `/api/lists/${listId}/imports/${importId}`);
    if (signal.stopped) return null;
    if (imp.status !== 'processing') return imp;
    onProgress(imp);
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}
