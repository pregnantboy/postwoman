import { describe, expect, it } from 'vitest';
import { normaliseNricFin } from './nric.js';

// Format only (D-192): these values are shapes, not real or checksum-valid identifiers.
describe('normaliseNricFin (ADR 0006 §4)', () => {
  it('accepts each prefix: S and T (NRIC), F, G and M (FIN)', () => {
    for (const p of ['S', 'T', 'F', 'G', 'M']) expect(normaliseNricFin(`${p}0000000A`)).toBe(`${p}0000000A`);
  });

  it('upper-cases and removes all white space, leading, trailing and inner', () => {
    expect(normaliseNricFin('  s0000000a ')).toBe('S0000000A');
    expect(normaliseNricFin('S 000 0000 A')).toBe('S0000000A');
    expect(normaliseNricFin('\tS0000000A\r\n')).toBe('S0000000A');
    expect(normaliseNricFin('S0000000A ')).toBe('S0000000A'); // no-break space, as spreadsheets paste it
  });

  it('applies NFKC first, so full-width characters from IMEs and PDFs fold to ASCII', () => {
    expect(normaliseNricFin('Ｓ０００００００Ａ')).toBe('S0000000A');
    expect(normaliseNricFin('S0000000A　')).toBe('S0000000A'); // ideographic space
  });

  it.each([
    ['empty', ''],
    ['another prefix', 'A0000000A'],
    ['a foreign ID (Singpass Foreign Account)', 'K1234567'],
    ['six digits', 'S000000A'],
    ['eight digits', 'S00000000A'],
    ['no check letter', 'S0000000'],
    ['a digit for a check letter', 'S00000000'],
    ['punctuation inside', 'S0000-000A'],
    ['a non-ASCII letter that NFKC keeps', 'S0000000É'],
    ['a non-ASCII digit that NFKC keeps', 'S000000٣A'],
  ])('refuses %s', (_, raw) => expect(normaliseNricFin(raw)).toBeNull());
});
