import { describe, expect, it } from 'vitest';
import { buildFile, checkRecords, MESSAGE_MAX_BYTES } from './build.js';
import { parseCsv } from './csv.js';

// Shapes only: these values are not real or checksum-valid identifiers (D-192).
const people = (csv: string, fields: string[] = []) => checkRecords(parseCsv(csv), fields);

describe('checkRecords (UX-73 b-write, b-errors, b-nocol, b-ready)', () => {
  it('needs recipient and nric or fin columns, and every field the private message uses', () => {
    expect(people('email,nric\na@x.sg,S0000000A').kind).toBe('no-recipient');
    expect(people('recipient,id\na@x.sg,S0000000A').kind).toBe('no-nric');
    expect(people('Recipient,FIN\na@x.sg,F0000000A').kind).toBe('ready');
    expect(people('recipient,nric\na@x.sg,S0000000A', ['name', 'pay'])).toEqual({ kind: 'missing-fields', fields: ['name', 'pay'] });
  });

  it('names problems by row number, email and reason, never the NRIC or FIN', () => {
    const r = people('recipient,nric,name\na@x.sg,S0000000A,Ann\nnot-email,S0000001B,B\n\nc@x.sg,,C\nd@x.sg,A123,D\ne@x.sg,S0000004E');
    expect(r).toEqual({
      kind: 'problems',
      total: 4,
      problems: [
        { rowNo: 3, email: 'not-email', why: 'this isn’t an email address' },
        { rowNo: 5, email: 'c@x.sg', why: 'the NRIC or FIN is empty' },
        { rowNo: 6, email: 'd@x.sg', why: 'the NRIC or FIN isn’t in the right format. Check it for a typo' },
        { rowNo: 7, email: 'e@x.sg', why: 'this row has a different number of columns from the first row' },
      ],
    });
    expect(JSON.stringify(r)).not.toMatch(/S000000|A123/);
  });

  it('ready: normalised NRICs, params without the NRIC, and shared inboxes counted', () => {
    const r = people('recipient,nric,name\nhome@x.sg,s 0000000 a,Ann\nhome@x.sg,S0000001B,Bob\nHome@x.sg,S0000000A,Ann again\nc@x.sg,S0000002C,Cat');
    expect(r).toMatchObject({ kind: 'ready', shared: 1, columns: ['recipient', 'name'] });
    if (r.kind !== 'ready') throw new Error();
    expect(r.people[0]).toEqual({ rowNo: 2, recipient: 'home@x.sg', nric: 'S0000000A', params: { recipient: 'home@x.sg', name: 'Ann' } });
  });
});

describe('buildFile (b-preparing, b-errors, b-size)', () => {
  const ready = people('recipient,nric,name\na@x.sg,S0000000A,"Ann, Lee"\nb@x.sg,S0000001B,Bob');
  if (ready.kind !== 'ready') throw new Error();

  it('writes recipient,nric,message with each message filled, reporting progress', async () => {
    const seen: number[] = [];
    const built = await buildFile(ready.people, (p) => `<p>Dear ${p.name}</p>`, 'pay.csv', (n) => seen.push(n), () => false, 1);
    if (built.kind !== 'file') throw new Error(built.kind);
    expect(built.file.name).toBe('pay.csv');
    expect(await built.file.text()).toBe('recipient,nric,message\r\na@x.sg,S0000000A,"<p>Dear Ann, Lee</p>"\r\nb@x.sg,S0000001B,<p>Dear Bob</p>\r\n');
    expect(seen).toEqual([0, 1, 2]);
  });

  it('a message over 256 KiB once filled is a problem row; Stop stops', async () => {
    const big = await buildFile(ready.people, (p) => (p.name === 'Bob' ? 'x'.repeat(MESSAGE_MAX_BYTES + 1) : 'ok'), 'pay.csv', () => undefined, () => false);
    expect(big).toEqual({ kind: 'too-large', total: 1, problems: [{ rowNo: 3, email: 'b@x.sg', why: 'the message is over 256 KB once filled in' }] });
    expect((await buildFile(ready.people, () => 'ok', 'pay.csv', () => undefined, () => true)).kind).toBe('stopped');
  });
});
