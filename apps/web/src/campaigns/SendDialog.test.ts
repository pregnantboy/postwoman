import { describe, expect, it } from 'vitest';
import { ApiError } from '../api.js';
import { blockerLine, failureOf } from './SendDialog.js';

const api = (status: number, body: Record<string, unknown>) => new ApiError(status, { message: '', ...body } as never);

describe('failureOf: every send route answer has a dialog state (mockup notes 8d-8i)', () => {
  it.each([
    ['already_sent → 8h', api(409, { code: 'already_sent', status: 'sending' }), { kind: 'already', status: 'sending' }],
    ['already_sent while scheduled → already scheduled (S-054)', api(409, { code: 'already_sent', status: 'scheduled' }), { kind: 'already', status: 'scheduled' }],
    ['version_conflict → 8f', api(409, { code: 'version_conflict' }), { kind: 'changed' }],
    ['send_blocked → 8g', api(409, { code: 'send_blocked', blockers: [{ code: 'subject_missing' }] }), { kind: 'blocked', blockers: [{ code: 'subject_missing' }] }],
    // D-106 backstop: a test code alone asks for the acknowledgement (8m); with others, 8g lists only the others.
    ['test_changed alone → 8m', api(409, { code: 'send_blocked', blockers: [{ code: 'test_changed' }] }), { kind: 'test', code: 'test_changed' }],
    ['test_needed alone → 8m', api(409, { code: 'send_blocked', blockers: [{ code: 'test_needed' }] }), { kind: 'test', code: 'test_needed' }],
    ['test code with others → 8g without it', api(409, { code: 'send_blocked', blockers: [{ code: 'test_needed' }, { code: 'recipients_checking' }] }), { kind: 'blocked', blockers: [{ code: 'recipients_checking' }] }],
    // D-102 (3): the allowlist refusal shows alone even with other blockers.
    ['not_allowlisted with others → 8i alone', api(409, { code: 'send_blocked', blockers: [{ code: 'test_changed' }, { code: 'not_allowlisted', count: 312 }] }), { kind: 'allowlist', count: 312 }],
    ['503 → 8d', api(503, { code: 'ses_busy' }), { kind: 'busy' }],
    ['500 → 8d', api(500, { code: 'internal_server' }), { kind: 'busy' }],
    ['no response → 8e', new TypeError('Failed to fetch'), { kind: 'noreply' }],
    ['timeout → 8e', 'timeout', { kind: 'noreply' }],
    ['the save before sending failed → its own 8d text (D-102 (11))', new Error('unsaved'), { kind: 'unsaved' }],
    ['anything else → 8d', new Error('boom'), { kind: 'busy' }],
  ])('%s', (_, err, state) => expect(failureOf(err)).toEqual(state));
});

describe('blockerLine', () => {
  it('uses the section-flag wording and section, and says something for an unknown code', () => {
    expect(blockerLine({ code: 'field_missing', field: 'clinic' }, 'f.csv')).toEqual(["Message uses {{clinic}}, which isn't in your recipients", 'to']);
    expect(blockerLine({ code: 'no_receiving_rows' }, 'flu-oct.csv')).toEqual(['Upload a different file: no one in flu-oct.csv can receive this email', 'to']);
    expect(blockerLine({ code: 'test_needed' }, undefined)).toEqual(['Send a test email', 'test']);
    const rule = 'Images can only come from file.go.gov.sg, file.for.sg, file.for.edu.sg, postman.gov.sg or api.postman.gov.sg, at an address starting with https://.';
    expect(blockerLine({ code: 'image_host_not_allowed', host: 'evil.example' }, undefined)).toEqual([`Replace the image from evil.example. ${rule}`, 'message']);
    expect(blockerLine({ code: 'image_host_not_allowed' }, undefined)).toEqual([`Replace an image that isn't a web address. ${rule}`, 'message']);
    expect(blockerLine({ code: 'fallback_in_attribute', fallback: '|x', place: 'link', label: 'Form' }, undefined)).toEqual(['Fallbacks work in text only. Remove “|x” from the link “Form”.', 'message']);
    expect(blockerLine({ code: 'protected_link_missing' }, undefined)).toEqual(["Add {{protectedlink}} to the message. It's the link people open to log in with Singpass and see their message.", 'message']);
    expect(blockerLine({ code: 'protected_field_not_allowed', field: 'nric' }, undefined)[0]).toBe("{{nric}} can't be used here, only {{recipient}} and {{protectedlink}}. Put {{nric}} in the private message.");
    expect(blockerLine({ code: 'brand_new' as never }, undefined)).toEqual(['Something on the campaign changed. Check it and try again.', null]);
  });
});
