import { describe, expect, it } from 'vitest';
import { statusDeltas } from './stats.js';

describe('statusDeltas (SA-30 P-9)', () => {
  it('+1 new, −1 old for counted statuses; queued and sending are not counted', () => {
    expect(
      statusDeltas([
        { old: 'sending', new: 'accepted' },
        { old: 'sending', new: 'accepted' },
        { old: 'accepted', new: 'delivered' },
        { old: 'sending', new: 'queued' },
        { old: 'sending', new: 'unconfirmed' },
        { old: 'unconfirmed', new: 'bounced' },
      ]),
    ).toEqual({ accepted: 1, delivered: 1, bounced: 1 });
  });

  it('no change for a row whose status stayed, and nothing for an empty statement', () => {
    expect(statusDeltas([{ old: 'delivered', new: 'delivered' }])).toEqual({});
    expect(statusDeltas([])).toEqual({});
  });

  it('a new row (no old status) only adds', () => {
    expect(statusDeltas([{ old: null, new: 'failed' }, { old: null, new: 'queued' }])).toEqual({ failed: 1 });
  });
});
