import { describe, expect, it } from 'vitest';
import { answerFor, sgtTime } from './copy.js';

describe('unlock page copy (UX-71)', () => {
  it('the lock ends in SGT, whatever the device zone', () => {
    expect(sgtTime(Date.UTC(2026, 10, 23, 8, 27))).toBe('4:27 pm SGT');
    expect(sgtTime(Date.UTC(2026, 10, 23, 0, 5))).toBe('8:05 am SGT');
  });
  it('maps each refusal', () => {
    expect(answerFor(403, { code: 'wrong_password', triesLeft: 1 })).toEqual({ state: 'wrong', error: 'That password didn’t work. You have 1 more try.' });
    expect(answerFor(429, { code: 'locked', retryAt: Date.UTC(2026, 10, 23, 8, 27) })).toMatchObject({ state: 'locked', error: 'Too many wrong tries. Try again after 4:27 pm SGT.' });
    expect(answerFor(429, { code: 'rate_limited' }).state).toBe('rate');
    expect(answerFor(404, {})).toEqual({ state: 'notfound' });
    expect(answerFor(0, {}).state).toBe('wrong');
  });
});
