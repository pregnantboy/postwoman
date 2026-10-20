import { describe, expect, it } from 'vitest';
import type { ImportSummary, RecipientsReview } from '@postwoman/contracts';
import { recipientBlockers } from './blockers.js';

// Recipients blockers on Review (FE-32, mockups/test-send.html #r-*, SA-23 P-14).
const imp = (status: ImportSummary['status'], filename = 'flu-oct.csv'): ImportSummary => ({
  id: 1, filename, status, rowCount: 3, error: status === 'failed' ? 'no_rows' : null, columns: [], createdAt: '2026-10-20T02:42:00Z',
});
const review = (willReceive: number, fields: RecipientsReview['fields'] = []): RecipientsReview => ({
  importId: 1, filename: 'flu-oct.csv', rowCount: 3, keepDuplicates: false,
  counts: { willReceive, invalid: 0, duplicate: 0, unsubscribed: 0, blacklisted: 0 },
  fields, otherColumns: [], invalidRows: [], firstRows: [],
});
const texts = (...args: Parameters<typeof recipientBlockers>) => recipientBlockers(...args).map((b) => b.text);

describe('recipient blockers', () => {
  it('nothing uploaded', () => {
    expect(texts({ state: { ready: null, pending: null, fields: [] }, review: null })).toEqual(['Add recipients']);
  });
  it('still being checked, also while an older file is ready', () => {
    for (const ready of [null, imp('ready')]) {
      expect(texts({ state: { ready, pending: imp('processing', 'v2.csv'), fields: [] }, review: null })).toEqual([
        'Recipients are still being checked: wait for checking to finish',
      ]);
    }
  });
  it('failed with nothing ready; a failed replacement keeps the ready file in use', () => {
    expect(texts({ state: { ready: null, pending: imp('failed'), fields: [] }, review: null })).toEqual(["Fix your recipients file: flu-oct.csv couldn't be used"]);
    expect(texts({ state: { ready: imp('ready'), pending: imp('failed', 'v2.csv'), fields: [] }, review: review(3) })).toEqual([]);
  });
  it('no one can receive it, and each missing field', () => {
    const fields = [{ field: 'name', found: true, empty: 0 }, { field: 'clinic', found: false, empty: 0 }];
    expect(texts({ state: { ready: imp('ready'), pending: null, fields: [] }, review: review(0, fields) })).toEqual([
      'Upload a different file: no one in flu-oct.csv can receive this email',
      "Message uses {{clinic}}, which isn't in your recipients",
    ]);
  });
});
