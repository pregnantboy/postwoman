import { describe, expect, it } from 'vitest';
import { messageHash, testStatus } from './test-send.js';

// SA-23 P-7 / D14: what counts as "changed after the last test" (D-022).
const officer = 'a@moh.gov.sg';
const message = { subject: 'Hello {{name}}', previewText: null, fromName: 'Ministry of Health', replyTo: null, bodyHtml: '<p>Hi</p>' };

describe('messageHash', () => {
  it.each([
    ['subject', { subject: 'Hello' }],
    ['preview text', { previewText: 'Your jab is ready' }],
    ['sender name', { fromName: 'MOH' }],
    ['reply-to', { replyTo: 'other@moh.gov.sg' }],
    ['body', { bodyHtml: '<p>Hi!</p>' }],
  ])('changing the %s changes it', (_, change) => {
    expect(messageHash({ ...message, ...change }, officer)).not.toBe(messageHash(message, officer));
  });

  it('blank and no preview text are the same message (P-16)', () => {
    expect(messageHash({ ...message, previewText: '' }, officer)).toBe(messageHash(message, officer));
  });

  it("filling a blank reply-to with the officer's own address isn't a change", () => {
    expect(messageHash({ ...message, replyTo: officer }, officer)).toBe(messageHash(message, officer));
  });

  it('attachments count, in any order', () => {
    expect(messageHash(message, officer, ['b', 'a'])).toBe(messageHash(message, officer, ['a', 'b']));
    expect(messageHash(message, officer, ['a'])).not.toBe(messageHash(message, officer));
  });

  it('testStatus: none, current, changed', () => {
    const hash = messageHash(message, officer);
    expect(testStatus(null, message, officer)).toBe('none');
    expect(testStatus(hash, message, officer)).toBe('current');
    expect(testStatus(hash, { ...message, subject: 'Hello there' }, officer)).toBe('changed');
  });
});
