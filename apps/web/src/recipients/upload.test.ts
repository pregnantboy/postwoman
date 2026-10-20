import { describe, expect, it } from 'vitest';
import { checkFile, fileSize, headerCells, sampleCsv } from './upload.js';

const file = (name: string, content = 'recipient\na@b.sg\n') => new File([content], name);

describe('checks before upload (D-083 (5))', () => {
  it.each<[string, File, unknown]>([
    ['an Excel file', file('flu.xlsx'), { kind: 'excel' }],
    ['an old Excel file', file('flu.XLS'), { kind: 'excel' }],
    ['not a CSV', file('report.pdf'), { kind: 'type' }],
    ['an empty file', file('flu.csv', ''), { kind: 'empty' }],
    ['no recipient column', file('flu.csv', 'Email,Name\na@b.sg,A\n'), { kind: 'column', columns: ['Email', 'Name'] }],
    ['a good file', file('flu.csv'), null],
    ['BOM, zero-width space and capitals, as the server reads headers', file('Flu.CSV', '﻿Re​cipient,name\r\n'), null],
    ['a quoted header with a comma', file('flu.csv', '"name, full",recipient\n'), null],
  ])('%s', async (_what, f, expected) => {
    expect(await checkFile(f)).toEqual(expected);
  });

  it('a file over 200 MB, without reading it', async () => {
    const big = { name: 'flu.csv', size: 240 * 1048576 } as File;
    expect(await checkFile(big)).toEqual({ kind: 'size', mb: 240 });
  });

  it('reads only the first line, quotes honoured', () => {
    expect(headerCells('a,"b ""x"", c",d\r\n1,2,3')).toEqual(['a', 'b "x", c', 'd']);
  });
});

describe('file size (UX-31 L6)', () => {
  it('KB under 1 MB, never 0', () => {
    expect([fileSize(10), fileSize(12 * 1024), fileSize(1048575), fileSize(2.1 * 1048576)]).toEqual(['1 KB', '12 KB', '1024 KB', '2.1 MB']);
  });
});

describe('sample file (legacy SampleCsv.tsx)', () => {
  it("has recipient, the message's fields and the officer's address", () => {
    expect(sampleCsv(['name', 'clinic'], 'ian@open.gov.sg')).toBe('recipient,name,clinic\r\nian@open.gov.sg,abc,abc\r\n');
    expect(sampleCsv([], 'ian@open.gov.sg')).toBe('recipient\r\nian@open.gov.sg\r\n');
  });
});
