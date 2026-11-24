import { describe, expect, it } from 'vitest';
import { csvLine, parseCsv } from './csv.js';

describe('parseCsv', () => {
  it('reads quotes, doubled quotes, commas and line breaks in cells; numbers rows as the server does', () => {
    const text = '\uFEFFrecipient,nric,note\r\na@x.sg,S0000000A,"one, two"\r\n\r\nb@x.sg,S0000001B,"line\nbreak and ""quote"""\nc@x.sg,S0000002C,last';
    expect(parseCsv(text)).toEqual([
      { rowNo: 1, cells: ['recipient', 'nric', 'note'] },
      { rowNo: 2, cells: ['a@x.sg', 'S0000000A', 'one, two'] },
      { rowNo: 4, cells: ['b@x.sg', 'S0000001B', 'line\nbreak and "quote"'] },
      { rowNo: 5, cells: ['c@x.sg', 'S0000002C', 'last'] },
    ]);
  });

  it('round-trips through csvLine', () => {
    const cells = ['a@x.sg', 'S0000000A', '<p class="x">Hi, there\r\nnext</p>'];
    expect(parseCsv('h1,h2,h3\r\n' + csvLine(cells))[1]!.cells).toEqual(cells);
  });
});
