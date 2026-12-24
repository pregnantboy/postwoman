import type { CampaignRunStatus, RunCounts } from '@postwoman/contracts';
import { describe, expect, it } from 'vitest';
import { changeSaid, fieldOf, lastTestLine, lookOf, phaseOf, rows } from './RunStatus.js';

const zero: RunCounts = { accepted: 0, delivered: 0, opened: 0, bounced: 0, complained: 0, rejected: 0, failed: 0, unsent: 0, skippedBlacklisted: 0, skippedUnsubscribed: 0, invalid: 0, unconfirmed: 0 };
const run = (status: CampaignRunStatus['status'], recipientCount: number, counts: Partial<RunCounts>): CampaignRunStatus => {
  const c = { ...zero, ...counts };
  const counted = Object.values(c).reduce((a, b) => a + b, 0);
  return { runId: 1, status, recipientCount, counts: c, problems: null, notFinished: recipientCount - counted, invalidAddresses: 0, startedAt: '', finishedAt: null, stoppedAt: null, canResume: false, canRetry: false, retryable: { failedOrUnsent: 0, unconfirmed: 0 }, halt: null, report: { until: null, deletedAt: null }, asOf: '' };
};

describe('status rows (D-102 (7) as amended by D-155 (3))', () => {
  it('fold opened into Delivered; Failed is failed + rejected; skipped rows are out of the table and the Total, which the rows add up to', () => {
    const r = rows(run('running', 100, { accepted: 10, delivered: 20, opened: 5, bounced: 3, complained: 1, rejected: 2, failed: 1, skippedBlacklisted: 4, skippedUnsubscribed: 6, unconfirmed: 2 }));
    const byLabel = Object.fromEntries(r.table.map(([label, count]) => [label, count]));
    expect(byLabel).toEqual({ Delivered: 25, 'Waiting for a result': 10, 'Waiting to send': 46, Bounced: 3, 'Reported as spam': 1, Failed: 3, Unconfirmed: 2 });
    expect(r).toMatchObject({ total: 90, skipped: 10 });
    expect(r.table.reduce((sum, [, count]) => sum + count, 0)).toBe(90);
    expect(r.done).toBe(44); // Sending: 44 of 90 done
    expect(r.sentTo).toBe(36); // accepted + delivered + opened + complained
  });

  it('a done run where everyone was skipped is Nobody left (9f), not Sent to 0', () => {
    expect(phaseOf(run('done', 3, { skippedUnsubscribed: 2, skippedBlacklisted: 1 }))).toBe('none');
    expect(phaseOf(run('done', 3, { skippedUnsubscribed: 2, delivered: 1 }))).toBe('sent');
  });

  it('drop "Waiting to send" once Sent', () => {
    expect(rows(run('done', 2, { delivered: 2 })).table.map(([label]) => label)).not.toContain('Waiting to send');
  });
});

it('fieldOf: green once sent, marigold with problems, nobody left or before the first answer, else coral (S-169)', () => {
  const done = run('done', 2, { delivered: 2 });
  expect(fieldOf(null)).toBe('marigold');
  expect(fieldOf(done)).toBe('green');
  expect(fieldOf({ ...done, problems: true })).toBe('marigold');
  expect(fieldOf(run('done', 2, { skippedUnsubscribed: 2 }))).toBe('marigold');
  for (const s of ['running', 'stopping', 'stopped', 'halted'] as const) expect(fieldOf(run(s, 2, {}))).toBe('coral');
});

describe('changeSaid: the status region speaks on state changes only (UX-34)', () => {
  it('announces Starting → Sending and Sending → Sent, and nothing for a poll in the same state', () => {
    expect(changeSaid('starting', run('running', 10, { accepted: 1 }))).toBe('Sending started.');
    expect(changeSaid('sending', run('running', 10, { accepted: 5 }))).toBeNull(); // counts moved, no announcement
    expect(changeSaid('sending', run('done', 10, { delivered: 9, bounced: 1 }))).toBe('Sending finished. Sent to 9 of 10.');
    expect(changeSaid('sending', run('done', 12, { delivered: 9, bounced: 1, skippedUnsubscribed: 2 }))).toBe('Sending finished. Sent to 9 of 10.');
    expect(changeSaid('sent', run('done', 10, { delivered: 8, bounced: 2 }))).toBeNull(); // late bounces after Sent
    expect(changeSaid('starting', run('done', 0, {}))).toBe('Finished. Nobody was left to send to, so no emails were sent.');
  });
});

describe('the outcome word (D-117 (1), D-124 (8))', () => {
  it("reads the server's problems flag, the one the list chip reads", () => {
    expect(lookOf({ ...run('done', 3, { delivered: 2, bounced: 1 }), problems: true })).toMatchObject({ word: 'Sent with problems', variant: 'warning' });
    expect(lookOf({ ...run('done', 3, { delivered: 2, bounced: 1 }), problems: false })).toMatchObject({ word: 'Sent', variant: 'success' });
    expect(lookOf({ ...run('done', 0, {}), problems: false })).toMatchObject({ word: 'Sent' }); // nobody left (9f)
  });

  it('Starting and Sending whatever the flag', () => {
    expect(lookOf(run('materialising', 0, {})).word).toBe('Starting');
    expect(lookOf(run('running', 3, { accepted: 1 })).word).toBe('Sending');
  });
});

describe('never Sent before the first update (S-061)', () => {
  it('Starting while materialising, even with skipped rows already counted; Sending with nothing done yet', () => {
    expect(lookOf(run('materialising', 10_000, { skippedBlacklisted: 3 })).word).toBe('Starting');
    const first = run('running', 3, {});
    expect(lookOf(first).word).toBe('Sending');
    expect(rows(first)).toMatchObject({ done: 0, sentTo: 0 });
  });
});

describe('lastTestLine (confirm.html UX-68; SGT)', () => {
  const at = '2026-10-31T02:42:00Z'; // 10:42 am SGT
  it('None, before the last change, or the time', () => {
    expect(lastTestLine({ status: 'none', sentAt: null, to: [], rowNo: null })).toBe('None');
    expect(lastTestLine({ status: 'changed', sentAt: at, to: ['a@b.sg'], rowNo: 2 })).toBe('10:42 am SGT, before the last change');
    expect(lastTestLine({ status: 'current', sentAt: at, to: ['a@b.sg', 'c@d.sg'], rowNo: 2 })).toBe('10:42 am SGT');
  });
});

// Stop, halt and resume (S-055, S-057; UX-58, D-148 (4)).
describe('held runs', () => {
  const held = (status: CampaignRunStatus['status'], counts: Partial<RunCounts>, over: Partial<CampaignRunStatus> = {}) => ({ ...run(status, 100, counts), ...over });
  it('phases: Stopping, Stopped, Halting until the stop job finishes, then Halted', () => {
    expect(phaseOf(held('stopping', {}))).toBe('stopping');
    expect(phaseOf(held('stopped', {}, { finishedAt: '2026-11-03T02:00:00Z' }))).toBe('stopped');
    expect(phaseOf(held('halted', {}))).toBe('halting');
    expect(phaseOf(held('halted', {}, { finishedAt: '2026-11-03T02:00:00Z' }))).toBe('halted');
    expect(lookOf(held('stopping', {})).word).toBe('Stopping');
    expect(lookOf(held('stopped', {})).word).toBe('Stopped');
    expect(lookOf(held('halted', {}))).toMatchObject({ word: 'Halted', variant: 'warning' });
  });

  it('a Not sent row of its own, out of Failed; skipped rows out of the Total; rows still add up to it', () => {
    const r = rows(held('stopped', { delivered: 40, unsent: 50, failed: 3, skippedBlacklisted: 2, unconfirmed: 5 }, { finishedAt: 'x' }));
    const byLabel = Object.fromEntries(r.table.map(([label, count]) => [label, count]));
    expect(byLabel).toEqual({ Delivered: 40, 'Waiting for a result': 0, 'Not sent': 50, Bounced: 0, 'Reported as spam': 0, Failed: 3, Unconfirmed: 5 });
    expect(r.total).toBe(98);
    expect(r.table.reduce((sum, [, count]) => sum + count, 0)).toBe(98);
    expect(r.toResume).toBe(53); // unsent and failed, not skipped (D-147 (6))
    // While sending there's no Not sent row.
    expect(rows(run('running', 10, { accepted: 2 })).table.map(([label]) => label)).not.toContain('Not sent');
  });

  it('announces Stopping, Stopped, the halt, and when Resume opens', () => {
    expect(changeSaid('sending', held('stopping', {}))).toBe('Stopping.');
    expect(changeSaid('stopping', held('stopped', { delivered: 40, unsent: 60 }, { finishedAt: 'x' }))).toBe('Sending stopped. Sent to 40 of 100.');
    expect(changeSaid('sending', held('halted', {}))).toBe('Sending halted: too many emails bounced.');
    expect(changeSaid('halting', held('halted', {}, { finishedAt: 'x', canResume: true }))).toBe('You can resume sending now.');
    expect(changeSaid('halted', held('halted', {}, { finishedAt: 'x', canResume: true }))).toBeNull();
  });
});
