# FE-47: BullMQ Pro global limiter with groups (FE-2 A6)

fullstack-engineer, 2026-10-28. `@taskforcesh/bullmq-pro` 7.49.0 (on `bullmq` 5.81.5), Redis 7.2 `noeviction` in a
testcontainer. Code: `apps/worker/src/spike-limiter.int.test.ts` (skipped unless `SPIKE=1`). Rerun:

```sh
SPIKE=1 pnpm vitest run --project int --silent=false apps/worker/src/spike-limiter.int.test.ts
```

Context7 was not available in this session, so the API was checked against the installed type definitions and source
(`bullmq-pro/dist/esm/classes/worker-pro.d.ts`, `queue-pro.d.ts`, `bullmq/dist/esm/classes/worker.js`) and then measured.

## Answers

| Question | Answer | Evidence |
|---|---|---|
| Does the `limiter` cap jobs across many groups at once? | **Yes.** It is queue-wide (one Redis key per queue) and counts grouped jobs. | A |
| ...across several worker processes? | **Yes**, the counter is shared in Redis. Each worker passes its own `max`, so every worker-send task must get the same value from config. | A |
| Does `worker.rateLimit(ms)` + `throw WorkerPro.RateLimitError()` work inside a group? | **Yes.** The job goes back to its group, `attemptsMade` stays 0 (a job with `attempts: 1` is not failed), and **every** group on **every** worker waits `ms`. | B1 |
| Is there a per-group variant? | `worker.rateLimitGroup(job, ms)` + `RateLimitError`: only that group waits `ms`; other groups go on. | B2 |
| Does `pauseGroup` stop a group mid-run? | **Yes.** The job in flight finishes; nothing else in the group starts, including jobs added while paused; other groups carry on; `resumeGroup` runs the rest. | C |

## Measurements (third run; earlier runs matched within a few ms)

**A. 7 jobs/s, 50 groups × 2 jobs, two workers (each `concurrency: 50`, `limiter: { max: 7, duration: 1000 }`).**
100 jobs in 14.03 s = 7.13 jobs/s; all 50 groups served. Starts came in bursts of exactly
`7,7,7,7,7,7,7,7,7,7,7,7,7,7,2`, burst gaps 997-1006 ms. So with 14 workers' worth of free slots, the
pair never started more than 7 in a window.

**B1. `worker.rateLimit(1500)` + `RateLimitError` on job `x-0` (group x), group y job added during it, two workers.**
`x-0` retried at +1507 ms with `attemptsMade: 0`; `y-0` started at +1506 ms. Job state was never `failed`.

**B2. `worker.rateLimitGroup(job, 1500)` + `RateLimitError` on `x-0`; x has 2 jobs, y has 5; one worker, concurrency 1.**
y-0..y-4 at +1002..1005 ms; x-0 and x-1 at +1514 ms. y waited about 1 s because after any `RateLimitError` the
worker that threw idles until the queue limiter key expires (`bullmq/dist/esm/classes/worker.js` `handleFailed`:
`limitUntil = moveLimitedBackToWait(...)` TTL), i.e. at most one limiter window. Other workers aren't affected.

**C. `pauseGroup('p')` after 5 of 20 p jobs (worker concurrency 2, group concurrency 1, 100 ms jobs).**
Completed p at pause: 5; after the other group's 20 finished plus 500 ms: 6 (the one in flight). One p job added
while paused stayed waiting (`getGroupJobsCount('p')` = 15). After `resumeGroup`, all 21 completed.

## What this means for arch §6.2

1. **The limiter design holds.** `limiter: { max: floor(0.8 × 0.9 × quota / C), duration: 1000 }` on every worker
   of the `send` queue caps chunk starts across all runs. Set it from one config value (D-028), never per task.
2. **The limiter is a fixed 1 s window, not a smooth rate.** All 7 jobs start at the window edge. Messages per
   second stay at 7 × 50 = 350 only if each job spreads its 50 sends across about a second (§6.2 step 3 already
   says "spread across the second"). If a job sends its 50 as fast as it can, SES sees 350 in a few hundred ms.
   Window edges jitter by a few ms (gaps 997-1006 ms), so two bursts can fall inside one sliding second; with each
   job paced over about a second the overlap is a few messages, without pacing it could be up to 2 × 350. So the
   processor should pace its sends over about 1 s per chunk; the throttle path (step 5) covers the rest.
3. **Throttle (§6.2 step 5) should use `worker.rateLimit` (global), as written.** SES throttling is account-wide, so
   every run should back off, which is what B1 shows. `rateLimitGroup` is the wrong tool for SES throttles; it may
   suit a per-run concern later.
4. **Stop (G-03) via `pauseGroup(runId)` works** as §6.2 describes: the in-flight chunk must still stop itself at its
   next run-status check (it isn't interrupted), and new jobs added to that group stay parked.
5. Not measured here: limiter behaviour across a Redis failover, or with `maxSize` on groups. Neither is in §6.2.
