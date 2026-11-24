import { normaliseEmail, normaliseNricFin, SINGPASS_MAX_ROWS, UPLOAD_MAX_BYTES } from '@postwoman/contracts';
import { csvLine, type CsvRecord } from './csv.js';

// The private message's file, built in the officer's browser (ADR 0006 §1, §2; UX-73 b-write to b-size). The officer's
// CSV and every filled message stay in this tab; only the built recipient,nric,message file is uploaded, and the server
// checks every row again. Problems are named by row number, email and reason, never the NRIC or FIN (D-180).

export const MESSAGE_MAX_BYTES = 256 * 1024;
/** b-errors shows the first ten (SA-66 §4.1). */
export const PROBLEMS_SHOWN = 10;

export interface Person {
  rowNo: number;
  recipient: string;
  nric: string;
  /** Every column but the NRIC or FIN, recipient included, by lower-cased header: what the private message fills from. */
  params: Record<string, string>;
}
export interface RowProblem {
  rowNo: number;
  email: string;
  why: string;
}
export type Checked =
  | { kind: 'no-recipient' | 'no-nric'; columns: string[] }
  | { kind: 'too-many'; rows: number }
  | { kind: 'missing-fields'; fields: string[] }
  | { kind: 'problems'; problems: RowProblem[]; total: number }
  | { kind: 'ready'; people: Person[]; columns: string[]; shared: number };

const header = (h: string) => h.toLowerCase().replace(/[\u200B-\u200D\uFEFF]/g, '').trim();

/** The officer's file against the private message's fields (`fields`, without recipient). */
export function checkRecords(records: CsvRecord[], fields: string[]): Checked {
  const columns = (records[0]?.cells ?? []).map(header);
  const at = { recipient: columns.indexOf('recipient'), nric: columns.findIndex((c) => c === 'nric' || c === 'fin') };
  if (at.recipient < 0) return { kind: 'no-recipient', columns };
  if (at.nric < 0) return { kind: 'no-nric', columns };
  const rows = records.slice(1);
  if (rows.length > SINGPASS_MAX_ROWS) return { kind: 'too-many', rows: rows.length };
  const missing = fields.filter((f) => !columns.includes(f));
  if (missing.length) return { kind: 'missing-fields', fields: missing };
  const people: Person[] = [];
  const problems: RowProblem[] = [];
  for (const { rowNo, cells } of rows) {
    const email = cells[at.recipient] ?? '';
    const raw = cells[at.nric] ?? '';
    const nric = normaliseNricFin(raw);
    const why =
      cells.length !== columns.length ? 'this row has a different number of columns from the first row'
      : !normaliseEmail(email) ? 'this isn’t an email address'
      : raw.trim() === '' ? 'the NRIC or FIN is empty'
      : !nric ? 'the NRIC or FIN isn’t in the right format. Check it for a typo'
      : null;
    if (why) {
      problems.push({ rowNo, email, why });
      continue;
    }
    const params: Record<string, string> = Object.create(null);
    columns.forEach((c, i) => i !== at.nric && (params[c] = cells[i] ?? ''));
    people.push({ rowNo, recipient: email, nric: nric!, params });
  }
  if (problems.length) return { kind: 'problems', problems: problems.slice(0, PROBLEMS_SHOWN), total: problems.length };
  if (!people.length) return { kind: 'problems', problems: [], total: 0 };
  // A shared inbox (Q-S5): one address on rows with different people. Each gets their own message.
  const byEmail = new Map<string, Set<string>>();
  for (const p of people) {
    const key = normaliseEmail(p.recipient)!;
    byEmail.set(key, (byEmail.get(key) ?? new Set()).add(p.nric));
  }
  return { kind: 'ready', people, columns: columns.filter((_, i) => i !== at.nric), shared: [...byEmail.values()].filter((s) => s.size > 1).length };
}

export type Fill = (params: Record<string, string>) => string;

export type Built = { kind: 'file'; file: File } | { kind: 'too-large'; problems: RowProblem[]; total: number } | { kind: 'too-big'; mb: number } | { kind: 'stopped' };

/**
 * Fills every person's message and writes the upload file, yielding to the page every `slice` rows so the tab stays
 * responsive (b-preparing). A message over 256 KiB once filled is a problem row; the whole file over the upload cap is
 * b-size (D-185). The filled messages exist only in the returned file.
 */
export async function buildFile(people: Person[], fill: Fill, filename: string, onProgress: (done: number) => void, stopped: () => boolean, slice = 250): Promise<Built> {
  const encoder = new TextEncoder();
  const parts: string[] = [csvLine(['recipient', 'nric', 'message'])];
  const tooLarge: RowProblem[] = [];
  let total = 0;
  for (let i = 0; i < people.length; i++) {
    if (i % slice === 0) {
      onProgress(i);
      await new Promise((r) => setTimeout(r, 0));
      if (stopped()) return { kind: 'stopped' };
    }
    const p = people[i]!;
    const html = fill(p.params);
    if (encoder.encode(html).length > MESSAGE_MAX_BYTES) {
      total++;
      if (tooLarge.length < PROBLEMS_SHOWN) tooLarge.push({ rowNo: p.rowNo, email: p.recipient, why: 'the message is over 256 KB once filled in' });
      continue;
    }
    parts.push(csvLine([p.recipient, p.nric, html]));
  }
  onProgress(people.length);
  if (total) return { kind: 'too-large', problems: tooLarge, total };
  const file = new File(parts, filename, { type: 'text/csv' });
  if (file.size > UPLOAD_MAX_BYTES) return { kind: 'too-big', mb: Math.ceil(file.size / 1048576) };
  return { kind: 'file', file };
}
