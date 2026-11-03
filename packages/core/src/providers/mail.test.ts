import { describe, expect, it } from 'vitest';
import { buildEmail, encodeDisplayName } from './mail.js';

// D-066, D-052: one sender address, "<name> via Postman" as the display name, RFC 5322/2047 safe.
const MAIL_FROM = 'Postwoman <donotreply@postwoman.localhost>';

/** Decodes what encodeDisplayName produced, as a mail client would. */
function decode(phrase: string): string {
  if (phrase.startsWith('"')) return phrase.slice(1, -1).replace(/\\(.)/g, '$1');
  return phrase
    .split(' ')
    .map((w) => Buffer.from(/^=\?UTF-8\?B\?(.*)\?=$/.exec(w)![1]!, 'base64').toString('utf8'))
    .join('');
}

describe('encodeDisplayName', () => {
  it.each([
    ['Ministry of Health via Postman', '"Ministry of Health via Postman"'],
    ['MOH <admin@evil.com>', '"MOH <admin@evil.com>"'],
    ['Say "hi"', '"Say \\"hi\\""'],
    ['back\\slash', '"back\\\\slash"'],
  ])('ASCII %j goes in a quoted-string', (name, out) => {
    expect(encodeDisplayName(name)).toBe(out);
    expect(decode(out)).toBe(name);
  });

  it('CR/LF and other controls become spaces, so no header can be added', () => {
    const out = encodeDisplayName('MOH\r\nBcc: victim@example.com\t');
    expect(out).toBe('"MOH  Bcc: victim@example.com"');
    expect(out).not.toMatch(/[\r\n]/);
  });

  it.each(['Agence de santé', '卫生部 via Postman', 'MOH 🏥 "quoted" <x>'])('non-ASCII %j becomes UTF-8 encoded-words', (name) => {
    const out = encodeDisplayName(name);
    expect(out).toMatch(/^(=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=)( =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=)*$/);
    expect(decode(out)).toBe(name);
  });

  it('a long non-ASCII name splits into words of at most 75 characters, never inside a character', () => {
    const name = 'Ministère de la Santé publique et des Services sociaux 卫生部 via Postman';
    const words = encodeDisplayName(name).split(' ');
    expect(words.length).toBeGreaterThan(1);
    for (const w of words) expect(w.length).toBeLessThanOrEqual(75);
    expect(decode(encodeDisplayName(name))).toBe(name);
  });
});

describe('buildEmail', () => {
  const mail = { to: 'tan@example.com', subject: 'Héllo {{x}}', html: '<p>Hi</p>', text: 'Hi' };

  it('From is the one sender address with "<name> via Postman"; reply-to, HTML and text in UTF-8', () => {
    expect(buildEmail(MAIL_FROM, { ...mail, fromName: 'Ministry of Health', replyTo: 'officer@moh.gov.sg', tags: { kind: 'test' } })).toEqual({
      FromEmailAddress: '"Ministry of Health via Postman" <donotreply@postwoman.localhost>',
      Destination: { ToAddresses: ['tan@example.com'] },
      ReplyToAddresses: ['officer@moh.gov.sg'],
      Content: {
        Simple: {
          Subject: { Data: 'Héllo {{x}}', Charset: 'UTF-8' },
          Body: { Html: { Data: '<p>Hi</p>', Charset: 'UTF-8' }, Text: { Data: 'Hi', Charset: 'UTF-8' } },
        },
      },
      EmailTags: [{ Name: 'kind', Value: 'test' }],
    });
  });

  it("a sender name can't change the address", () => {
    const { FromEmailAddress } = buildEmail(MAIL_FROM, { ...mail, fromName: 'X <admin@evil.com>, "y" <z@evil.com>' });
    expect(FromEmailAddress).toBe('"X <admin@evil.com>, \\"y\\" <z@evil.com> via Postman" <donotreply@postwoman.localhost>');
    expect(FromEmailAddress!.endsWith(' <donotreply@postwoman.localhost>')).toBe(true);
  });

  it('system mail with a fixed display name, e.g. sign-in codes: "Postman", no " via Postman" (D-089)', () => {
    expect(buildEmail('donotreply@postman.gov.sg', { to: 'a@moh.gov.sg', subject: 's', html: 'h', displayName: 'Postman' }).FromEmailAddress).toBe(
      '"Postman" <donotreply@postman.gov.sg>',
    );
  });

  it('no sender name (system mail such as OTP): MAIL_FROM as configured, no reply-to, no text part', () => {
    const built = buildEmail(MAIL_FROM, { to: 'a@moh.gov.sg', subject: 's', html: 'h', fromName: '  ' });
    expect(built.FromEmailAddress).toBe('"Postwoman" <donotreply@postwoman.localhost>');
    expect(built.ReplyToAddresses).toBeUndefined();
    expect(built.Content!.Simple!.Body).toEqual({ Html: { Data: 'h', Charset: 'UTF-8' } });
    expect(buildEmail('donotreply@mail.example.sg', { to: 'a@moh.gov.sg', subject: 's', html: 'h' }).FromEmailAddress).toBe('donotreply@mail.example.sg');
  });

  it('headers go in Content.Simple.Headers, only when given (S-070 List-Unsubscribe)', () => {
    const headers = { 'List-Unsubscribe': '<https://pw.example.gov.sg/unsubscribe?t=abc>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
    expect(buildEmail(MAIL_FROM, { ...mail, headers }).Content!.Simple!.Headers).toEqual([
      { Name: 'List-Unsubscribe', Value: '<https://pw.example.gov.sg/unsubscribe?t=abc>' },
      { Name: 'List-Unsubscribe-Post', Value: 'List-Unsubscribe=One-Click' },
    ]);
    expect(buildEmail(MAIL_FROM, mail).Content!.Simple!).not.toHaveProperty('Headers');
  });
});
