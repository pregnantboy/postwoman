import { describe, expect, it, vi } from 'vitest';
import { dateBounds, inWords, nextMinute, runAt, scheduleIso, sgtDateTime, sgtInputs, timeError, timeProblem } from './when.js';

// Schedule times in SGT whatever the browser's zone (S-054, SA-60 §5, D-155 (2)).
const now = Date.parse('2026-11-19T02:52:30Z'); // Thu 19 Nov 2026, 10:52:30 am SGT

describe('SGT inputs and the ISO the API takes', () => {
  it('reads the inputs as SGT, crossing midnight UTC correctly', () => {
    expect(sgtInputs(Date.parse('2026-11-19T17:30:00Z'))).toEqual({ date: '2026-11-20', time: '01:30' });
    expect(scheduleIso('2026-11-20', '09:00')).toBe('2026-11-20T09:00:00+08:00');
    expect(Date.parse(scheduleIso('2026-11-20', '09:00'))).toBe(Date.parse('2026-11-20T01:00:00Z'));
  });

  it('bounds the date from today to a year ahead, and the earliest time is the next whole minute', () => {
    expect(dateBounds(now)).toEqual({ min: '2026-11-19', max: '2027-11-19' });
    expect(new Date(nextMinute(now)).toISOString()).toBe('2026-11-19T02:53:00.000Z');
    expect(nextMinute(Date.parse('2026-11-19T02:53:00Z'))).toBe(Date.parse('2026-11-19T02:54:00Z'));
  });
});

describe('timeProblem and its words (when-past, when-empty, Q-S3)', () => {
  it('empty, past, more than a year ahead, or fine', () => {
    expect(timeProblem('', '09:00', now)).toBe('empty');
    expect(timeProblem('2026-11-19', '', now)).toBe('empty');
    expect(timeProblem('2026-11-19', '10:52', now)).toBe('past');
    expect(timeProblem('2026-11-19', '10:53', now)).toBeNull();
    expect(timeProblem('2027-11-19', '10:52', now)).toBeNull();
    expect(timeProblem('2027-11-19', '10:53', now)).toBe('far');
  });

  it('says what to do', () => {
    expect(timeError('empty', now)).toBe('Enter a date and a time.');
    expect(timeError('past', now)).toBe('Choose a time after 10:52 am SGT today.');
    expect(timeError('far', now)).toBe('Choose a date before 19 Nov 2027.');
    expect(timeError('far', now, '2027-11-18T20:00:00Z')).toBe('Choose a date before 19 Nov 2027.'); // the server's latest, in SGT
  });

  it('formats the line under the inputs', () => {
    expect(`Starts ${sgtDateTime(Date.parse('2026-11-20T01:00:00Z'))} SGT, ${inWords(Date.parse('2026-11-20T01:00:00Z'), now)}.`).toBe('Starts Fri 20 Nov 2026, 9:00 am SGT, in 22 hours.');
    expect(inWords(now + 90_000, now)).toBe('in 1 minute');
    expect(inWords(now + 3 * 86_400_000, now)).toBe('in 3 days');
  });
});

describe('runAt', () => {
  it('re-arms past the browser timer limit, so a schedule a year ahead never fires early', () => {
    vi.useFakeTimers({ now });
    try {
      const fn = vi.fn();
      runAt(now + 300 * 86_400_000, fn);
      vi.advanceTimersByTime(2 ** 31 - 1);
      expect(fn).not.toHaveBeenCalled();
      vi.advanceTimersByTime(300 * 86_400_000 - (2 ** 31 - 1));
      expect(fn).toHaveBeenCalledOnce();
      const past = vi.fn();
      runAt(now - 1, past);
      expect(past).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
});
