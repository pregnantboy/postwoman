// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { Blocker } from './blockers.js';
import { forgetTestAddresses, rememberAddresses, sendLabel, testBlockers, testStatusLine } from './TestDialog.js';

const b = (text: string, section: Blocker['section'], kind: Blocker['kind']): Blocker => ({ text, section, kind });
const addRecipients = b('Add recipients', 'to', 'todo');
const checking = b('Recipients are still being checked: wait for checking to finish', 'to', 'busy');
const missing = b("Message uses {{clinic}}, which isn't in your recipients", 'to', 'fix');
const subject = b('Add a subject', 'message', 'todo');
const test = b('Send a test', 'test', 'rec');

describe('testBlockers, as the server draftBlockers("test") (D-084 (3), D-106)', () => {
  it('a test is only recommended, so it never blocks a test', () => {
    expect(testBlockers([test], false)).toEqual([]);
  });
  it('no file blocks only a message with fields', () => {
    expect(testBlockers([addRecipients, test], false)).toEqual([]);
    expect(testBlockers([addRecipients, test], true)).toEqual([addRecipients]);
  });
  it('a file still being checked always blocks; message problems always block', () => {
    expect(testBlockers([checking, subject], false)).toEqual([checking, subject]);
  });
  it('a missing column blocks', () => {
    expect(testBlockers([missing], true)).toEqual([missing]);
  });
});

describe('testStatusLine (D-123 R1, times in SGT)', () => {
  const at = '2026-10-31T02:53:00Z'; // 10:53 am SGT
  it('three forms', () => {
    expect(testStatusLine({ status: 'none', sentAt: null, to: [], rowNo: null })).toBe('No test sent yet. Recommended.');
    expect(testStatusLine({ status: 'current', sentAt: at, to: ['a@b.sg'], rowNo: 2 })).toBe('Tested 10:53 am SGT, row 2');
    expect(testStatusLine({ status: 'current', sentAt: at, to: ['a@b.sg'], rowNo: null })).toBe('Tested 10:53 am SGT');
    expect(testStatusLine({ status: 'changed', sentAt: at, to: ['a@b.sg'], rowNo: 2 })).toBe('Changed since your last test (10:53 am SGT)');
  });
});

describe('sendLabel (preview-test.html)', () => {
  it('names the row, and the addresses when more than one', () => {
    expect(sendLabel(2, 1)).toBe('Send test of row 2');
    expect(sendLabel(2940, 3)).toBe('Send test of row 2,940 to 3 addresses');
    expect(sendLabel(null, 1)).toBe('Send test'); // no fields, no file
  });
});

describe('forgetTestAddresses (D-122 (9))', () => {
  it("clears every officer's remembered addresses and nothing else", () => {
    localStorage.setItem('pw:test-to:1', '["a@b.sg"]');
    localStorage.setItem('pw:test-to:2', '["c@d.sg"]');
    localStorage.setItem('other', 'keep');
    forgetTestAddresses();
    expect(localStorage.getItem('pw:test-to:1')).toBeNull();
    expect(localStorage.getItem('pw:test-to:2')).toBeNull();
    expect(localStorage.getItem('other')).toBe('keep');
  });
});

describe('rememberAddresses (D-128 (6))', () => {
  it('saves the addresses that got the test', () => {
    expect(rememberAddresses(7, ['a@b.sg'])).toBe(true);
    expect(localStorage.getItem('pw:test-to:7')).toBe('["a@b.sg"]');
  });
  it('is best effort: full or blocked storage never throws, so a sent test stays sent', () => {
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    expect(() => rememberAddresses(7, ['c@d.sg'])).not.toThrow();
    expect(rememberAddresses(7, ['c@d.sg'])).toBe(false);
    set.mockRestore();
  });
});
