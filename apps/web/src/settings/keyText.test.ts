import { describe, expect, it } from 'vitest';
import { expiringSoon, expiry, lastUsed, lastUsedSentence, parseContacts } from './keyText.js';

// api-keys.html (UX-64, trimmed in UX-68): badges, Last used and the Contacts box.
const NOW = Date.parse('2026-11-19T10:00:00+08:00');
const at = (s: string) => new Date(s).toISOString();

describe('expiry badge', () => {
  it('expired, within 30 days, and later', () => {
    expect(expiry(at('2026-10-03T12:00:00+08:00'), NOW)).toStrictEqual({ tone: 'bad', text: 'Expired 3 Oct 2026' });
    expect(expiry(at('2026-12-01T09:00:00+08:00'), NOW)).toStrictEqual({ tone: 'warn', text: 'Expires in 12 days' });
    expect(expiry(at('2026-11-19T12:00:00+08:00'), NOW)).toStrictEqual({ tone: 'warn', text: 'Expires in 1 day' });
    expect(expiry(at('2027-04-14T12:00:00+08:00'), NOW)).toStrictEqual({ tone: 'plain', text: 'Expires 14 Apr 2027' });
  });

  it('expiringSoon names only keys not yet expired, soonest first', () => {
    const keys = [{ validUntil: at('2026-12-10T00:00:00+08:00') }, { validUntil: at('2026-10-01T00:00:00+08:00') }, { validUntil: at('2026-12-01T00:00:00+08:00') }, { validUntil: at('2027-05-01T00:00:00+08:00') }];
    expect(expiringSoon(keys, NOW)).toStrictEqual([keys[2], keys[0]]);
  });
});

describe('last used', () => {
  it('never, minutes, today, yesterday, older; never seconds', () => {
    expect(lastUsed(null, NOW)).toBe('Never');
    expect(lastUsed(at('2026-11-19T09:59:40+08:00'), NOW)).toBe('1 minute ago');
    expect(lastUsed(at('2026-11-19T09:58:00+08:00'), NOW)).toBe('2 minutes ago');
    expect(lastUsed(at('2026-11-19T07:05:00+08:00'), NOW)).toBe('Today, 7:05 am SGT');
    expect(lastUsed(at('2026-11-18T16:12:00+08:00'), NOW)).toBe('Yesterday, 4:12 pm SGT');
    expect(lastUsed(at('2026-10-02T23:58:00+08:00'), NOW)).toBe('Fri 2 Oct 2026, 11:58 pm SGT');
  });

  it('the delete confirm sentence', () => {
    expect(lastUsedSentence(null, NOW)).toBe('It has never been used.');
    expect(lastUsedSentence(at('2026-11-19T09:58:00+08:00'), NOW)).toBe('It was last used 2 minutes ago.');
    expect(lastUsedSentence(at('2026-11-18T16:12:00+08:00'), NOW)).toBe('It was last used yesterday, 4:12 pm SGT.');
    expect(lastUsedSentence(at('2026-10-02T23:58:00+08:00'), NOW)).toBe('It was last used on Fri 2 Oct 2026, 11:58 pm SGT.');
  });
});

describe('parseContacts', () => {
  it('one per line, normalised and de-duplicated', () => {
    expect(parseContacts(' IT-ops@example.gov.sg\n\nvendor@example.com\nit-ops@example.gov.sg ')).toStrictEqual({ contacts: ['it-ops@example.gov.sg', 'vendor@example.com'] });
  });

  it('names the address to fix, and the limits', () => {
    expect(parseContacts('it-ops@example.gov.sg\nvendor-support@example')).toStrictEqual({ error: 'Fix “vendor-support@example”: use the format name@example.com.' });
    expect(parseContacts('  \n')).toStrictEqual({ error: 'Enter at least one email address.' });
    expect(parseContacts(Array.from({ length: 11 }, (_, i) => `c${i}@x.com`).join('\n'))).toStrictEqual({ error: 'Enter up to 10 email addresses.' });
  });
});
