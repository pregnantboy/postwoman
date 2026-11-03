import { describe, expect, it } from 'vitest';
import { reasonOf, reportCells, type ReportRow } from './report.js';

// The report's words (S-062, PM copy rulings on FE-95/96).
const row = (over: Partial<ReportRow>): ReportRow => ({
  row_no: 2, recipient: 'a@example.com', status: 'delivered', error_class: null, error_code: null, error_detail: null, at: '2026-11-03 10:00:00', unsub_reason: null, unsub_detail: null, unsubscribed: false, ...over,
});

describe('reasonOf: plain words first, SES type in brackets', () => {
  it.each([
    [{ status: 'bounced', error_code: 'hard_bounce', error_detail: 'Permanent/General' }, "Address can't receive email (General)"],
    [{ status: 'bounced', error_code: 'soft_bounce', error_detail: 'Transient/MailboxFull' }, 'Mailbox full, may work later (MailboxFull)'],
    [{ status: 'bounced', error_code: 'soft_bounce', error_detail: 'Transient/MessageTooLarge' }, 'Temporary problem, may work later (MessageTooLarge)'],
    [{ status: 'complained', error_code: 'complaint', error_detail: 'abuse' }, 'Reported as spam (abuse)'],
    [{ status: 'complained', error_code: 'complaint' }, 'Reported as spam'],
    [{ status: 'rejected', error_detail: 'Bad content: a@example.com' }, 'The email service rejected it'], // never SES's free text
    [{ status: 'failed', error_class: 'rejected_permanent' }, 'The email service refused it'],
    [{ status: 'failed', error_class: 'not_sent_transient' }, "Couldn't reach the email service"],
    [{ status: 'unconfirmed' }, 'No answer from the email service'],
    [{ status: 'unsent' }, 'Sending was stopped'],
    [{ status: 'delivered' }, ''],
  ])('%o → %s', (r, words) => expect(reasonOf(row(r))).toBe(words));
});

describe('reportCells', () => {
  it('status words, and the unsubscribe reason with the citizen text', () => {
    expect(reportCells(row({ status: 'queued' }))[2]).toBe('Waiting to send');
    expect(reportCells(row({ status: 'skipped_blacklisted' }))[2]).toBe('Skipped: bounced or reported as spam before');
    expect(reportCells(row({ status: 'skipped_unsubscribed' }))[2]).toBe('Skipped: unsubscribed');
    expect(reportCells(row({ unsubscribed: true, unsub_reason: 'other', unsub_detail: 'Moved away' })).slice(5)).toEqual(['yes', 'Another reason: Moved away']);
  });
});
