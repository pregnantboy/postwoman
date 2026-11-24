// A CSV reader for the Singpass private-message file, which never leaves the browser until it's built (ADR 0006 §2).
// RFC 4180 quoting, CRLF or LF. Each record carries its spreadsheet row number as the server counts it: the header is
// row 1, blank lines count, a quoted multi-line cell is one row (P-13), so problem rows match the server's.

export interface CsvRecord {
  rowNo: number;
  cells: string[];
}

export function parseCsv(text: string): CsvRecord[] {
  const out: CsvRecord[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let rowNo = 1;
  const end = () => {
    cells.push(cell);
    if (!(cells.length === 1 && cells[0]!.trim() === '')) out.push({ rowNo, cells });
    rowNo++;
    cells = [];
    cell = '';
  };
  const body = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!;
    if (quoted) {
      if (c === '"' && body[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      cells.push(cell);
      cell = '';
    } else if (c === '\r' || c === '\n') {
      if (c === '\r' && body[i + 1] === '\n') i++;
      end();
    } else cell += c;
  }
  if (cell !== '' || cells.length) end();
  return out;
}

/** One CSV line, quoting any cell with a comma, quote or line break. */
export const csvLine = (cells: string[]) => cells.map((v) => (/[",\r\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v)).join(',') + '\r\n';
