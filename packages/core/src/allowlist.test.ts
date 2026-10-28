import { describe, expect, it } from 'vitest';
import { allows, parseAllowlist, validAllowlist } from './allowlist.js';

describe('recipient allowlist (D-101, P-12)', () => {
  it('unset or * is everyone', () => {
    expect(parseAllowlist(undefined)).toBeNull();
    expect(parseAllowlist(' * ')).toBeNull();
    expect(allows(null, 'anyone@example.com')).toBe(true);
  });

  it('exact addresses and *@domain, case-insensitive, that domain only', () => {
    const list = parseAllowlist('Tester@MOH.gov.sg, *@simulator.amazonses.com,*@open.gov.sg');
    expect(list).toEqual({ exact: ['tester@moh.gov.sg'], domains: ['simulator.amazonses.com', 'open.gov.sg'] });
    expect(allows(list, 'tester@moh.gov.sg')).toBe(true);
    expect(allows(list, 'TESTER@moh.gov.sg')).toBe(true);
    expect(allows(list, 'bounce+1@simulator.amazonses.com')).toBe(true);
    expect(allows(list, 'ian@open.gov.sg')).toBe(true);
    expect(allows(list, 'other@moh.gov.sg')).toBe(false);
    expect(allows(list, 'a@sub.open.gov.sg')).toBe(false);
    expect(allows(list, 'a@open.gov.sg.evil.com')).toBe(false);
  });

  it.each(['*', 'a@b.sg', '*@b.sg', 'a@b.sg, *@c.sg'])('valid: %s', (v) => expect(validAllowlist(v)).toBe(true));
  it.each(['', 'a@b.sg,', 'b.sg', '*.b.sg', '*@*.b.sg', 'a@b.sg *', '*,a@b.sg', '@b.sg'])('invalid: %j', (v) => expect(validAllowlist(v)).toBe(false));
});
