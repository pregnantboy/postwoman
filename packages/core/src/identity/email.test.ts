import { describe, expect, it } from 'vitest';
import { isGovSg, normaliseEmail } from './email.js';

const allowed = (raw: string) => {
  const email = normaliseEmail(raw);
  return email !== null && isGovSg(email);
};

describe('login email rule (D-052, SA F4)', () => {
  it.each(['X@MOH.GOV.SG', ' a@gov.sg ', 'first.last+tag@a.b.gov.sg'])('allows %s', (raw) => {
    expect(allowed(raw)).toBe(true);
  });

  it.each(['a@evilgov.sg', 'a@gov.sg.example.com', 'x@gov.sg.', 'a@b@x.gov.sg', 'a@mоh.gov.sg', 'a@xn--gov-sg', '@gov.sg', 'a@', 'a b@gov.sg', 'a@.gov.sg', 'a@gov..sg'])(
    'refuses %s',
    (raw) => {
      expect(allowed(raw)).toBe(false);
    },
  );

  it('one normal form, so A@x.gov.sg and a@x.gov.sg share limits', () => {
    expect(normaliseEmail('  A@X.Gov.SG ')).toBe('a@x.gov.sg');
  });
});
