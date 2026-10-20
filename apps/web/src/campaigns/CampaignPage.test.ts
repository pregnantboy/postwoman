// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { Blocker } from './blockers.js';
import { testReason } from './CampaignPage.js';

// When "Send a test" is available, and the reason next to it when not (mockups/campaign-page.html,
// D-086): the server's test-send blockers, worded for the page.
const b = (section: Blocker['section'], kind: Blocker['kind']): Blocker => ({ text: `${section} ${kind}`, section, kind });

describe('testReason', () => {
  it('a new draft needs a subject and message first', () => {
    expect(testReason([b('to', 'todo'), b('from', 'todo'), b('message', 'todo'), b('test', 'todo')], false)).toBe('Write a subject and message first.');
  });
  it('flagged sections come first, named', () => {
    expect(testReason([b('to', 'fix'), b('from', 'fix'), b('message', 'todo')], true)).toBe('Fix the To and From sections first.');
    expect(testReason([b('message', 'fix')], false)).toBe('Fix the Message section first.');
  });
  it('no file: a message without fields can be tested; with fields it needs recipients (D-086)', () => {
    expect(testReason([b('to', 'todo'), b('test', 'todo')], false)).toBeNull();
    expect(testReason([b('to', 'todo'), b('test', 'todo')], true)).toBe('Add recipients first. Your message uses fields, so the test fills them from a recipient.');
  });
  it('a sender name, then a file still being checked', () => {
    expect(testReason([b('from', 'todo')], false)).toBe('Add a sender name first.');
    expect(testReason([b('to', 'busy')], true)).toBe('Wait for your recipients to be checked first.');
  });
  it('only test blockers left: the test can be sent', () => {
    expect(testReason([b('test', 'fix')], true)).toBeNull();
  });
});
