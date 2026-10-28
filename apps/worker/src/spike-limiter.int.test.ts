import { QueuePro, WorkerPro, type JobPro } from '@taskforcesh/bullmq-pro';
import { createRedis } from '@postwoman/core';
import { startRedis } from '@postwoman/testkit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// FE-47 spike (throwaway; docs/rewrite/notes/fullstack-engineer-s052-spike.md). Run with
// `SPIKE=1 pnpm vitest run --project int apps/worker/src/spike-limiter.int.test.ts`.
let container: Awaited<ReturnType<typeof startRedis>>['container'];
let url: string;
const open: { close(): Promise<void> }[] = [];

beforeAll(async () => {
  if (process.env.SPIKE) ({ container, url } = await startRedis());
});
afterAll(async () => {
  await Promise.all(open.map((o) => o.close()));
  await container?.stop();
});

const conn = () => createRedis(url, { blocking: true });
const queue = (name: string) => {
  const q = new QueuePro(name, { connection: conn() });
  open.push(q);
  return q;
};
const worker = (name: string, fn: (job: JobPro, w: WorkerPro) => Promise<unknown>, opts: object = {}) => {
  const w: WorkerPro = new WorkerPro(name, (job) => fn(job, w), { connection: conn(), concurrency: 50, ...opts });
  open.push(w);
  return w;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (cond: () => boolean, ms = 60_000) => {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error('timeout');
    await sleep(20);
  }
};
/** Most job starts in any sliding 1 s window. */
const peakPerSecond = (ts: number[]) => {
  const s = [...ts].sort((a, b) => a - b);
  let best = 0;
  for (let i = 0, j = 0; i < s.length; i++) {
    while (s[i]! - s[j]! >= 1000) j++;
    best = Math.max(best, i - j + 1);
  }
  return best;
};

describe.skipIf(!process.env.SPIKE)('FE-47: BullMQ Pro limiter with groups', () => {
  it('A: the worker limiter caps jobs across 50 groups and 2 workers (7 jobs/s)', async () => {
    const q = queue('a');
    const starts: number[] = [];
    const groupsSeen = new Set<string>();
    const fn = async (job: JobPro) => {
      starts.push(Date.now());
      groupsSeen.add(job.opts.group!.id as string);
      await sleep(50);
    };
    // Two workers stand in for two worker-send tasks; each has the same limiter option.
    worker('a', fn, { limiter: { max: 7, duration: 1000 } });
    worker('a', fn, { limiter: { max: 7, duration: 1000 } });
    const groups = 50;
    const perGroup = 2;
    await q.addBulk(
      Array.from({ length: groups * perGroup }, (_, i) => ({
        name: 'send',
        data: {},
        opts: { jobId: `send-g${i % groups}-${i}`, group: { id: `g${i % groups}` }, removeOnComplete: true },
      })),
    );
    const t0 = Date.now();
    await until(() => starts.length === groups * perGroup);
    const secs = (Date.now() - t0) / 1000;
    const sorted = [...starts].sort((a, b) => a - b);
    const bursts = sorted.reduce<number[][]>((acc, t) => {
      const last = acc.at(-1);
      if (last && t - last[0]! < 200) last.push(t);
      else acc.push([t]);
      return acc;
    }, []);
    const result = {
      jobs: starts.length, secs, rate: starts.length / secs, peak1s: peakPerSecond(starts), groups: groupsSeen.size,
      burstSizes: bursts.map((b) => b.length).join(','),
      burstGapsMs: bursts.slice(1).map((b, i) => b[0]! - bursts[i]![0]!).join(','),
    };
    console.log('A', result);
    expect(Math.max(...bursts.map((b) => b.length))).toBeLessThanOrEqual(7);
    expect(result.rate).toBeGreaterThan(6);
  });

  it('B1: worker.rateLimit + RateLimitError inside a group: retried, not counted as an attempt, all groups wait', async () => {
    const q = queue('b1');
    const log: { id: string; t: number; attemptsMade: number }[] = [];
    let throttled = false;
    const fn = async (job: JobPro, w: WorkerPro) => {
      log.push({ id: job.id!, t: Date.now(), attemptsMade: job.attemptsMade });
      if (job.id === 'x-0' && !throttled) {
        throttled = true;
        await w.rateLimit(1500);
        throw WorkerPro.RateLimitError();
      }
    };
    // A second, idle worker shows the pause is shared through Redis, not local to the worker that threw.
    worker('b1', fn, { limiter: { max: 100, duration: 1000 } });
    worker('b1', fn, { limiter: { max: 100, duration: 1000 } });
    await q.add('send', {}, { jobId: 'x-0', group: { id: 'x' }, attempts: 1 });
    await until(() => log.length === 1);
    await q.add('send', {}, { jobId: 'y-0', group: { id: 'y' }, attempts: 1 });
    await until(() => log.length === 3);
    const t0 = log[0]!.t;
    const rows = log.map((l) => ({ ...l, dt: l.t - t0 }));
    console.log('B1', rows);
    const retry = rows.find((r, i) => i > 0 && r.id === 'x-0')!;
    const other = rows.find((r) => r.id === 'y-0')!;
    expect(retry.dt).toBeGreaterThanOrEqual(1400);
    expect(retry.attemptsMade).toBe(0);
    expect(other.dt).toBeGreaterThanOrEqual(1400); // global: the other group waited too
    expect(await q.getJobState('x-0')).not.toBe('failed');
  });

  it('B2: rateLimitGroup + RateLimitError delays only that group', async () => {
    const q = queue('b2');
    const log: { id: string; t: number; attemptsMade: number }[] = [];
    let throttled = false;
    worker('b2', async (job, w) => {
      log.push({ id: job.id!, t: Date.now(), attemptsMade: job.attemptsMade });
      if (job.id === 'x-0' && !throttled) {
        throttled = true;
        await w.rateLimitGroup(job, 1500);
        throw WorkerPro.RateLimitError();
      }
    }, { concurrency: 1, limiter: { max: 100, duration: 1000 } });
    await q.addBulk([
      { name: 'send', data: {}, opts: { jobId: 'x-0', group: { id: 'x' }, attempts: 1 } },
      { name: 'send', data: {}, opts: { jobId: 'x-1', group: { id: 'x' }, attempts: 1 } },
      ...Array.from({ length: 5 }, (_, i) => ({ name: 'send', data: {}, opts: { jobId: `y-${i}`, group: { id: 'y' }, attempts: 1 } })),
    ]);
    await until(() => log.length === 8);
    const t0 = log[0]!.t;
    const rows = log.map((l) => ({ ...l, dt: l.t - t0 }));
    console.log('B2', rows);
    const retry = rows.find((r, i) => i > 0 && r.id === 'x-0')!;
    // Group y waits only for the rest of the global window (the throwing worker idles for the limiter key's TTL,
    // bullmq worker.js handleFailed), then runs before group x's 1.5 s group limit ends.
    expect(Math.max(...rows.filter((r) => r.id.startsWith('y-')).map((r) => r.dt))).toBeLessThan(retry.dt);
    expect(retry.dt).toBeGreaterThanOrEqual(1400);
    expect(retry.attemptsMade).toBe(0);
  });

  it('C: pauseGroup mid-run lets the active job finish, holds the rest, other groups go on', async () => {
    const q = queue('c');
    const done: string[] = [];
    worker('c', async (job) => {
      await sleep(100);
      done.push(job.id!);
    }, { concurrency: 2, group: { concurrency: 1 } });
    await q.addBulk([
      ...Array.from({ length: 20 }, (_, i) => ({ name: 'send', data: {}, opts: { jobId: `p-${i}`, group: { id: 'p' } } })),
      ...Array.from({ length: 20 }, (_, i) => ({ name: 'send', data: {}, opts: { jobId: `o-${i}`, group: { id: 'o' } } })),
    ]);
    await until(() => done.filter((d) => d.startsWith('p-')).length >= 5);
    await q.pauseGroup('p');
    const atPause = done.filter((d) => d.startsWith('p-')).length;
    await q.add('send', {}, { jobId: 'p-late', group: { id: 'p' } }); // added while paused
    await until(() => done.filter((d) => d.startsWith('o-')).length === 20);
    await sleep(500);
    const pAfter = done.filter((d) => d.startsWith('p-')).length;
    console.log('C', { atPause, pAfter, others: 20, waitingInP: await q.getGroupJobsCount('p') });
    expect(pAfter - atPause).toBeLessThanOrEqual(1); // at most the one in flight
    await q.resumeGroup('p');
    await until(() => done.filter((d) => d.startsWith('p-')).length === 21);
  });
});
