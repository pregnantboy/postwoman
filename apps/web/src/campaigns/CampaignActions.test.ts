import { describe, expect, it } from 'vitest';
import { CAMPAIGN_NAME_MAX } from '@postwoman/contracts';
import { copyName, deleteBlocked } from './CampaignActions.js';

describe('campaign actions (S-022)', () => {
  it('holds Delete for sending, scheduled and a stop still finishing, and offers it otherwise (SA-68 §3, D-167)', () => {
    expect(deleteBlocked({ status: 'sending', stopping: false })).toBe('Stop sending first.');
    expect(deleteBlocked({ status: 'scheduled', stopping: false })).toBe('Cancel the schedule first.');
    expect(deleteBlocked({ status: 'stopped', stopping: true })).toBe('Stopping. Try again in a moment.');
    for (const status of ['draft', 'sent', 'stopped', 'halted'] as const) expect(deleteBlocked({ status, stopping: false })).toBeNull();
  });
  it('names the copy "Copy of …", cut to the name limit (SA-68 §4)', () => {
    expect(copyName('Flu jab')).toBe('Copy of Flu jab');
    expect(copyName('x'.repeat(CAMPAIGN_NAME_MAX))).toHaveLength(CAMPAIGN_NAME_MAX);
  });
});
