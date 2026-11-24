// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { CampaignMessage, ImportSummary, LastTest, RecipientsReview, RecipientsState } from '@postwoman/contracts';
import { blockersFor, recipientBlockers, SECTION_NAMES, SECTIONS, sectionStatus, sendReason, type BlockerInput } from './blockers.js';

// Section flags and the Send reason (D-090, D-093, D-095, mockups/campaign-page.html; SA-29 S1).
const imp = (status: ImportSummary['status'], filename = 'flu-oct.csv'): ImportSummary => ({
  id: 1, filename, status, rowCount: 3, error: status === 'failed' ? 'no_rows' : null, columns: ['recipient', 'name'], emptyCounts: {}, createdAt: '2026-10-20T02:42:00Z',
});
const review = (willReceive: number, fields: RecipientsReview['fields'] = []): RecipientsReview => ({
  importId: 1, listId: null, filename: 'flu-oct.csv', rowCount: 3, keepDuplicates: false,
  counts: { willReceive, invalid: 0, duplicate: 0, unsubscribed: 0, blacklisted: 0 },
  fields, otherColumns: [], invalidRows: [], firstRows: [],
});
const state = (ready: ImportSummary | null, pending: ImportSummary | null = null): RecipientsState => ({ target: { type: 'import' }, ready, pending, fields: [] });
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
  it('a new draft is all To do, Test Recommended, nothing red', () => {
    expect(flags({ message: blank, recipients: none, lastTest: test('none') })).toEqual({ to: 'todo', from: 'todo', message: 'todo', test: 'rec' });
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

  it('an image the server would block flags Message, naming the host; Send says so (S-033, D-134 (1), (4))', () => {
    const texts = (bodyHtml: string) => blockersFor({ message: { ...written, bodyHtml }, recipients: checked, lastTest: test('current') }).map((b) => [b.section, b.kind, b.field, b.text]);
    const rule = 'Images can only come from file.go.gov.sg, file.for.sg, file.for.edu.sg, postman.gov.sg or api.postman.gov.sg, at an address starting with https://.';
    expect(texts('<p>Hi</p><img src="https://file.go.gov.sg/a.png"><img src="https://evil.example/a.png"><img src="/b.png">')).toEqual([
      ['message', 'fix', 'bodyHtml', `Replace the image from evil.example. ${rule}`],
    ]);
    expect(texts('<p>Hi</p><img src="https&#58;//evil.example/a.png">')[0]![3]).toBe(`Replace the image from evil.example. ${rule}`);
    expect(texts('<p>Hi</p><img src="data:image/png;base64,iVBO">')[0]![3]).toBe(`Replace an image that isn't a web address. ${rule}`);
    expect(texts('<p>Hi</p><img src="http://file.go.gov.sg/a.png">')[0]![3]).toBe('Enter the full image address, starting with https://.');
    for (const ok of ['https://file.for.sg/a.png', '{{photo}}', 'cid:logo', '']) expect(texts(`<p>Hi</p><img src="${ok}">`)).toEqual([]);
    expect(sendReason(blockersFor({ message: { ...written, bodyHtml: '<p>Hi</p><img src="https://evil.example/a.png">' }, recipients: checked, lastTest: test('current') }))).toBe(
      'Fix the flagged section first: Message.',
    );
  });

  it("a Singpass-verified message flags Message for a missing {{protectedlink}} and each other field, not also To (SA-66 §3.2, UX-73)", () => {
    const out = blockersFor({
      message: written,
      recipients: { state: state(imp('ready')), review: review(3) },
      lastTest: test('current'),
      messageFields: ['name'],
      protectedProblems: { linkMissing: true, notAllowed: ['name'] },
    }).map((b) => [b.section, b.text]);
    expect(out).toEqual([
      ['message', "Add {{protectedlink}} to the message. It's the link people open to log in with Singpass and see their message."],
      ['message', "{{name}} can't be used here, only {{recipient}} and {{protectedlink}}. Put {{name}} in the private message."],
    ]);
  });

  it("a fallback in a link or image source flags Message, as the server's fallback_in_attribute (D-160 (2))", () => {
    const at = (attributeFallback: BlockerInput['attributeFallback']) =>
      blockersFor({ message: written, recipients: checked, lastTest: test('current'), attributeFallback }).map((b) => [b.section, b.kind, b.field, b.text]);
    expect(at({ fallback: '|https://go.gov.sg/flu', place: 'link', label: 'Book your slot' })).toEqual([
      ['message', 'fix', 'bodyHtml', 'Fallbacks work in text only. Remove “|https://go.gov.sg/flu” from the link “Book your slot”.'],
    ]);
    expect(at({ fallback: '|x', place: 'image', label: 'Map' })[0]![3]).toBe('Fallbacks work in text only. Remove “|x” from the image “Map”.');
    expect(at({ fallback: '|x', place: 'image', label: '' })[0]![3]).toBe('Fallbacks work in text only. Remove “|x” from this image.');
    expect(at(null)).toEqual([]);
  });

  it('test: none and changed are Recommended (never red, D-106), current is done', () => {
    expect(flags({ message: written, recipients: checked, lastTest: test('none') }).test).toBe('rec');
    expect(flags({ message: written, recipients: checked, lastTest: test('changed') }).test).toBe('rec');
    expect(flags({ message: written, recipients: checked, lastTest: test('current') }).test).toBe('done');
  });
});

describe('Send reason (mockups/campaign-page.html states)', () => {
  it.each<[string, BlockerInput, boolean, string | null]>([
    ['new', { message: blank, recipients: none, lastTest: test('none') }, false, 'To send: add recipients, a sender name and a message.'],
    ['half', { message: written, recipients: none, lastTest: test('none') }, false, 'To send: add recipients.'],
    [
      'flagged',
      { message: { ...written, replyTo: 'flu-team@moh' }, recipients: { state: state(imp('ready')), review: review(3, [{ field: 'clinic', found: false, empty: 0 }]) }, lastTest: test('none') },
      false,
      'Fix the 2 flagged sections first: To, From.',
    ],
    ['from-edit', { message: written, recipients: checked, lastTest: test('current') }, true, 'Save or cancel your changes to From first.'],
    // D-106: a missing or old test never holds Send back.
    ['stale', { message: written, recipients: checked, lastTest: test('changed') }, false, null],
    ['checking', { message: written, recipients: { state: state(null, imp('processing')), review: null }, lastTest: test('none') }, false, 'Wait for your recipients to be checked.'],
    // Everything left stays in one sentence (UX-31 M5).
    [
      'flagged with to-dos',
      { message: blank, recipients: { state: state(imp('ready')), review: review(0) }, lastTest: test('none') },
      false,
      'Fix the flagged section first: To. Then add a sender name and a message.',
    ],
    [
      'checking with to-dos',
      { message: blank, recipients: { state: state(null, imp('processing')), review: null }, lastTest: test('none') },
      false,
      'Wait for your recipients to be checked, then add a sender name and a message.',
    ],
    [
      'flagged while checking',
      { message: { ...written, replyTo: 'x@y' }, recipients: { state: state(null, imp('processing')), review: null }, lastTest: test('none') },
      false,
      'Fix the flagged section first: From. Then wait for your recipients to be checked.',
    ],
    ['flagged, test done', { message: { ...written, replyTo: 'x@y' }, recipients: checked, lastTest: test('current') }, false, 'Fix the flagged section first: From.'],
    ['no test', { message: written, recipients: checked, lastTest: test('none') }, false, null],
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
    // Send is available exactly when To, From and Message are done; Test never blocks (D-106).
    expect(why === null).toBe((['to', 'from', 'message'] as const).every((s) => status[s] === 'done'));
    expect(status.test).not.toMatch(/fix|todo/);
    for (const s of SECTIONS.filter((x) => status[x] === 'fix')) expect(why).toContain(SECTION_NAMES[s]);
    expect(why ?? '').not.toMatch(/test/);
    // Nothing left to do is dropped from the reason (UX-31 M5).
    if (status.to === 'todo') expect(why).toContain('recipients');
    if (status.from === 'todo') expect(why).toContain('a sender name');
    if (status.message === 'todo') expect(why).toContain('a message');
    if (status.to === 'busy') expect(why).toMatch(/wait for your recipients to be checked/i);
    // Unsaved From changes always win.
    expect(sendReason(b, { fromDirty: true })).toBe('Save or cancel your changes to From first.');
  });
});

describe('a mailing list (S-043)', () => {
  const target = (over: Partial<{ deleted: boolean; columns: string[] }> = {}) => ({ type: 'list' as const, listId: 3, name: 'Flu', memberCount: 2, deleted: false, columns: ['recipient', 'name'], ...over });
  const listState = (over = {}): RecipientsState => ({ target: target(over), ready: null, pending: null, fields: [] });
  it('a deleted list, a field the list lacks, nobody on it who can receive', () => {
    expect(recipientBlockers({ state: listState({ deleted: true }), review: null }, ['name'])).toEqual([{ text: 'Choose recipients: the list Flu was deleted', section: 'to', kind: 'fix' }]);
    expect(recipientBlockers({ state: listState(), review: review(2) }, ['name', 'clinic']).map((b) => b.text)).toEqual(["Message uses {{clinic}}, which isn't in your recipients"]);
    expect(recipientBlockers({ state: listState(), review: review(0) }, []).map((b) => b.text)).toEqual(['Change recipients: no one on Flu can receive this email']);
    expect(recipientBlockers({ state: listState(), review: review(2) }, ['name'])).toEqual([]);
  });
});

