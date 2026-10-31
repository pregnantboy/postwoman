import { describe, expect, it } from 'vitest';
import { messageHash, previewParams, testStatus, themedFor } from './test-send.js';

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

// D-122 (2): a column the file lacks is a chip in the preview, and blank in a test or a send.
describe('missing fields', () => {
  const clinic = { ...message, subject: 'Jab at {{clinic}}', bodyHtml: '<p>Dear {{name}}, see you at {{clinic}}.</p>' };
  const row = { recipient: 'tan@example.com', params: { name: 'Tan Ah Kow' } };

  it('the preview chips only the missing column, and fills the rest from the row', () => {
    const { html, subject } = themedFor(clinic, previewParams(['name', 'clinic'], row), 'https://postman.gov.sg');
    expect(html).toContain('Tan Ah Kow');
    expect(html).toContain('{{clinic}}</span>');
    expect(html).not.toContain('{{name}}');
    expect(subject).toBe('Jab at {{clinic}}');
  });

  it('a column that is there but empty stays empty in the preview', () => {
    expect(previewParams(['name'], { recipient: 'a@b.sg', params: { name: '' } })).toEqual({ name: '', recipient: 'a@b.sg' });
  });

  it('a field named like an Object key (constructor) that the file lacks is still a chip', () => {
    expect(previewParams(['constructor'], row).constructor).toContain('{{constructor}}');
  });

  it('a test or a send (the row as is) never has a chip', () => {
    const { html, subject } = themedFor(clinic, { ...row.params, recipient: row.recipient }, 'https://postman.gov.sg');
    expect(html).not.toContain('{{');
    expect(html).not.toContain('#e8edf7');
    expect(subject).toBe('Jab at');
  });
});
