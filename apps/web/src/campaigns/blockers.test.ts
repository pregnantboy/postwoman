// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { CampaignMessage, ImportSummary, LastTest, RecipientsReview, RecipientsState } from '@postwoman/contracts';
import { blockersFor, recipientBlockers, SECTION_NAMES, SECTIONS, sectionStatus, sendReason, type BlockerInput } from './blockers.js';

// Section flags and the Send reason (D-090, D-093, D-095, mockups/campaign-page.html; SA-29 S1).
const imp = (status: ImportSummary['status'], filename = 'flu-oct.csv'): ImportSummary => ({
  id: 1, filename, status, rowCount: 3, error: status === 'failed' ? 'no_rows' : null, columns: ['recipient', 'name'], emptyCounts: {}, createdAt: '2026-10-20T02:42:00Z',
});
const review = (willReceive: number, fields: RecipientsReview['fields'] = []): RecipientsReview => ({
  importId: 1, filename: 'flu-oct.csv', rowCount: 3, keepDuplicates: false,
  counts: { willReceive, invalid: 0, duplicate: 0, unsubscribed: 0, blacklisted: 0 },
  fields, otherColumns: [], invalidRows: [], firstRows: [],
});
const state = (ready: ImportSummary | null, pending: ImportSummary | null = null): RecipientsState => ({ ready, pending, fields: [] });
const test = (status: LastTest['status']): LastTest => ({ status, sentAt: status === 'none' ? null : '2026-10-20T02:42:00Z', to: [], rowNo: null });
const written: CampaignMessage = { fromName: 'Ministry of Health', subject: 'Flu jab', bodyHtml: '<p>Hi</p>', replyTo: null, previewText: null };
const blank: CampaignMessage = { fromName: null, subject: null, bodyHtml: null, replyTo: null, previewText: null };
const checked = { state: state(imp('ready')), review: review(3) };
const none = { state: state(null), review: null };

const flags = (input: BlockerInput) => {
  const b = blockersFor(input);
  return Object.fromEntries(SECTIONS.map((s) => [s, sectionStatus(b, s)]));
};
const reason = (input: BlockerInput, fromDirty = false) => sendReason(blockersFor(input), { fromDirty });

describe('recipient blockers', () => {
  const texts = (r: BlockerInput['recipients']) => recipientBlockers(r).map((b) => [b.kind, b.text]);
  it('nothing uploaded is To do, not red (D-093 (1))', () => {
    expect(texts(none)).toEqual([['todo', 'Add recipients']]);
  });
  it('still being checked, also while an older file is ready', () => {
    for (const ready of [null, imp('ready')]) {
      expect(texts({ state: state(ready, imp('processing', 'v2.csv')), review: null })).toEqual([['busy', 'Recipients are still being checked: wait for checking to finish']]);
    }
  });
  it('failed with nothing ready is red; a failed replacement keeps the ready file in use', () => {
    expect(texts({ state: state(null, imp('failed')), review: null })).toEqual([['fix', "Fix your recipients file: flu-oct.csv couldn't be used"]]);
    expect(texts({ state: state(imp('ready'), imp('failed', 'v2.csv')), review: review(3) })).toEqual([]);
  });
  it('no one can receive it, and each missing field, flag To (D-093 (5))', () => {
    const fields = [{ field: 'name', found: true, empty: 0 }, { field: 'clinic', found: false, empty: 0 }];
    expect(texts({ state: state(imp('ready')), review: review(0, fields) })).toEqual([
      ['fix', 'Upload a different file: no one in flu-oct.csv can receive this email'],
      ['fix', "Message uses {{clinic}}, which isn't in your recipients"],
    ]);
  });
});

describe('missing fields follow the message as edited (no review refetch)', () => {
  const staleReview = review(3, [{ field: 'clinic', found: false, empty: 0 }]); // fetched when the message used {{clinic}}
  const texts = (messageFields?: string[]) => recipientBlockers({ state: state(imp('ready')), review: staleReview }, messageFields).map((b) => b.text);
  it('a field removed from the message stops blocking at once', () => {
    expect(texts(['name'])).toEqual([]);
  });
  it('a field added to the message that the file lacks blocks at once', () => {
    expect(texts(['name', 'date'])).toEqual(["Message uses {{date}}, which isn't in your recipients"]);
  });
  it("until the parser loads, the server's list stands in", () => {
    expect(texts(undefined)).toEqual(["Message uses {{clinic}}, which isn't in your recipients"]);
  });
});

describe('section flags', () => {
  it('a new draft is all To do, nothing red', () => {
    expect(flags({ message: blank, recipients: none, lastTest: test('none') })).toEqual({ to: 'todo', from: 'todo', message: 'todo', test: 'todo' });
  });
  it('subject belongs to Message, sender name and reply-to to From (D-095)', () => {
    const b = blockersFor({ message: { ...written, subject: ' ', replyTo: 'flu-team@moh', fromName: 'MOH!' }, recipients: checked, lastTest: test('current') });
    expect(b.map((x) => [x.section, x.kind, x.field])).toEqual([
      ['from', 'fix', 'fromName'],
      ['from', 'fix', 'replyTo'],
      ['message', 'todo', 'subject'],
    ]);
  });
  it('worst wins: fix > busy > todo', () => {
    const b = [
      { text: 'a', section: 'to' as const, kind: 'todo' as const },
      { text: 'b', section: 'to' as const, kind: 'fix' as const },
      { text: 'c', section: 'to' as const, kind: 'busy' as const },
    ];
    expect(sectionStatus(b, 'to')).toBe('fix');
    expect(sectionStatus(b.slice(0, 1).concat(b[2]!), 'to')).toBe('busy');
    expect(sectionStatus(b, 'from')).toBe('done');
  });
  it('the server checks win: its email check for reply-to, its parser for fields (SA-29 parity)', () => {
    const texts = (input: BlockerInput) => blockersFor(input).map((b) => [b.section, b.kind, b.text]);
    expect(texts({ message: { ...written, replyTo: 'a..b@x.com' }, recipients: checked, lastTest: test('current') })).toEqual([
      ['from', 'fix', "Fix the reply-to address: it isn't a valid email address"],
    ]);
    expect(texts({ message: { ...written, replyTo: 'Flu.Team@moh.gov.sg' }, recipients: checked, lastTest: test('current') })).toEqual([]);
    expect(texts({ message: written, recipients: checked, lastTest: test('current'), templateProblem: 'subject' })).toEqual([
      ['message', 'fix', 'Fix a field in your message: write each field with two curly brackets on both sides, like {{name}} (in the subject)'],
    ]);
    expect(texts({ message: written, recipients: checked, lastTest: test('current'), templateProblem: 'unknown' })).toEqual([
      ['message', 'fix', 'Fix a field in your message: write each field with two curly brackets on both sides, like {{name}}'],
    ]);
    expect(blockersFor({ message: written, recipients: checked, lastTest: test('current'), templateProblem: 'bodyHtml' })[0]).toMatchObject({ field: 'bodyHtml' });
    expect(texts({ message: written, recipients: checked, lastTest: test('current'), templateProblem: null })).toEqual([]);
    // Until the parser has loaded, nothing is claimed either way.
    expect(texts({ message: written, recipients: checked, lastTest: test('current') })).toEqual([]);
  });

  it('test: none is To do, changed is red, current is done', () => {
    expect(flags({ message: written, recipients: checked, lastTest: test('none') }).test).toBe('todo');
    expect(flags({ message: written, recipients: checked, lastTest: test('changed') }).test).toBe('fix');
    expect(flags({ message: written, recipients: checked, lastTest: test('current') }).test).toBe('done');
  });
});

describe('Send reason (mockups/campaign-page.html states)', () => {
  it.each<[string, BlockerInput, boolean, string | null]>([
    ['new', { message: blank, recipients: none, lastTest: test('none') }, false, 'To send: add recipients, a sender name and a message, then send a test.'],
    ['half', { message: written, recipients: none, lastTest: test('none') }, false, 'To send: add recipients, then send a test.'],
    [
      'flagged',
      { message: { ...written, replyTo: 'flu-team@moh' }, recipients: { state: state(imp('ready')), review: review(3, [{ field: 'clinic', found: false, empty: 0 }]) }, lastTest: test('none') },
      false,
      'Fix the 2 flagged sections first: To, From. Then send a test.',
    ],
    ['from-edit', { message: written, recipients: checked, lastTest: test('current') }, true, 'Save or cancel your changes to From first.'],
    ['stale', { message: written, recipients: checked, lastTest: test('changed') }, false, 'Send another test first: you changed the message after your last test.'],
    ['checking', { message: written, recipients: { state: state(null, imp('processing')), review: null }, lastTest: test('none') }, false, 'Wait for your recipients to be checked, then send a test.'],
    // Everything left stays in one sentence (UX-31 M5).
    [
      'flagged with to-dos',
      { message: blank, recipients: { state: state(imp('ready')), review: review(0) }, lastTest: test('none') },
      false,
      'Fix the flagged section first: To. Then add a sender name and a message, and send a test.',
    ],
    [
      'checking with to-dos',
      { message: blank, recipients: { state: state(null, imp('processing')), review: null }, lastTest: test('none') },
      false,
      'Wait for your recipients to be checked, add a sender name and a message, then send a test.',
    ],
    [
      'flagged while checking',
      { message: { ...written, replyTo: 'x@y' }, recipients: { state: state(null, imp('processing')), review: null }, lastTest: test('none') },
      false,
      'Fix the flagged section first: From. Then wait for your recipients to be checked, and send a test.',
    ],
    ['flagged, test done', { message: { ...written, replyTo: 'x@y' }, recipients: checked, lastTest: test('current') }, false, 'Fix the flagged section first: From.'],
    ['test only', { message: written, recipients: checked, lastTest: test('none') }, false, 'To send: send a test.'],
    ['ready', { message: written, recipients: checked, lastTest: test('current') }, false, null],
  ])('%s', (_state, input, fromDirty, expected) => {
    expect(reason(input, fromDirty)).toBe(expected);
  });
});

describe('flags and the Send reason agree (SA-29 S1)', () => {
  // Every combination of message, recipients and test states the page can show.
  const messages = [blank, written, { ...written, subject: null }, { ...written, replyTo: 'x@y' }];
  const recipients: BlockerInput['recipients'][] = [
    none,
    checked,
    { state: state(null, imp('processing')), review: null },
    { state: state(null, imp('failed')), review: null },
    { state: state(imp('ready')), review: review(0) },
    { state: state(imp('ready')), review: review(3, [{ field: 'clinic', found: false, empty: 0 }]) },
  ];
  const tests = [test('none'), test('current'), test('changed')];
  const cases = messages.flatMap((message) =>
    recipients.flatMap((r) => tests.flatMap((lastTest) => ([null, 'bodyHtml'] as const).map((templateProblem) => ({ message, recipients: r, lastTest, templateProblem })))),
  );

  it.each(cases.map((c, i) => [i, c] as const))('case %i', (_i, input) => {
    const b = blockersFor(input);
    const status = Object.fromEntries(SECTIONS.map((s) => [s, sectionStatus(b, s)]));
    const why = sendReason(b);
    // Send is available exactly when every section is done.
    expect(why === null).toBe(SECTIONS.every((s) => status[s] === 'done'));
    // Every red section other than Test is named in the reason; a red Test alone gets its own reason.
    for (const s of SECTIONS.filter((x) => x !== 'test' && status[x] === 'fix')) expect(why).toContain(SECTION_NAMES[s]);
    if (status.test !== 'done') expect(why).toMatch(/test/);
    // Nothing left to do is dropped from the reason (UX-31 M5).
    if (status.to === 'todo') expect(why).toContain('recipients');
    if (status.from === 'todo') expect(why).toContain('a sender name');
    if (status.message === 'todo') expect(why).toContain('a message');
    if (status.to === 'busy') expect(why).toMatch(/wait for your recipients to be checked/i);
    // Unsaved From changes always win.
    expect(sendReason(b, { fromDirty: true })).toBe('Save or cancel your changes to From first.');
  });
});
