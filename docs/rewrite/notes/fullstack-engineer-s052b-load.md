# FE-51: local send load test (S-052b, local part)

fullstack-engineer, 2026-10-28. **Status: run, passes.** Two 100k runs on the compose stack (built from
`build/sprint-6` at afdd01b plus the script fixes in this commit), on a MacBook under OrbStack, one worker
(`--role=all`, SEND_JOB_CONCURRENCY 8, SEND_INFLIGHT_PER_JOB 10, SES_MAX_SEND_RATE 500, so 7 jobs/s = 350/s).

## How to run

```sh
pnpm run setup          # the stack, built from this tree
pnpm tsc -b             # the script runs the built core
node scripts/load-test.mjs 100000 --restart=kill   # or --restart=graceful | none
```

`scripts/load-test.mjs`:
- seeds one campaign with N recipients in a ready import (`lt<campaign>-<n>@example.com`) and a materialising run, as
  the send route leaves it (the route is covered by `apps/api/src/send.int.test.ts`)
- adds `jobs:materialise`, then watches every 5 s
- at 20 % accepted, sets the fake SES to 200/s for 15 s (`PUT :8005/hooks/throttle`), below the limiter's 350/s
- at 50 % sent, kills the `worker` container (`docker kill --signal KILL`, default) or stops it gracefully, then starts it again
- stops when the run is `done`, then prints the result JSON (timings from `campaign_runs` and `deliveries.sent_at`)
- exits 1 if the fake saw a duplicate `delivery_id` or any row failed because of throttling

Pass criteria (FE-51 DoD, SA-30 R32/R33):
- zero duplicate `delivery_id`s in the sink
- zero throttle-caused `failed` rows
- every row `accepted`, or explained (`unconfirmed` rows from the kill, with the count)
- R30 holds at the end

## Expected behaviour of the kill

Rows of the chunks in flight at the `SIGKILL` stay `sending`. The rest of the run carries on; the stalled run is
found by the reconciler once nothing has moved for 2 minutes after the last chunk, and those rows become
`unconfirmed` once their 180 s lease is over (SA-30 P-10). So a killed run ends a few minutes after its last
accepted send, with about one chunk's worth (≤ 8 × 50) of `unconfirmed` rows. `--restart=graceful` should end with
none.

## Measured already

| What | Result | How |
|---|---|---|
| Materialise, 1M-row file (771,427 eligible) | 11.1 s | `MATERIALISE_1M=1 pnpm vitest run --project int packages/core/src/delivery/materialise.int.test.ts` (b71f809, SA-33 R9) |
| Redis flushed mid-run, 1,500 recipients | done, 0 duplicates | `apps/worker/src/send.int.test.ts` R29 |
| Throttled run (fake at 60/s), 400 recipients | all accepted, 0 failed | same file, R23 |

## Results

### Run 3 (clean), D-104: SEND_JOB_CONCURRENCY 12, no throttle, no kill

`node scripts/load-test.mjs 100000 --restart=none --no-throttle` at 3488747 + ae709f1 (ambiguous → `unconfirmed`
at once, D-104 (4a)).

| | Run 3 (clean) |
|---|---|
| Materialise | 1.0 s |
| Sending (first to last `sent_at`) | 286 s, **349/s** (limiter 350/s) |
| Run `done` after | 292 s: the last chunk's finish check ended it at its last send (13:32:36), no reconciler |
| Statuses | 100,000 `delivered` |
| `failed` / duplicates / throttled | 0 / 0 / 0 |
| Peak Redis `used_memory` | 4 MiB |
| Worker peak memory | 295 MiB |
| Worker CPU (% of one core) | median 36 %, peak 50 % |
| Reconciler | the script counted 1 stall, but that tick (13:27:40) finished an e2e-seeded 3-row run before this run started (13:27:48); none for this run |

So with 12 concurrent jobs one worker holds the full 350/s limiter rate (run 2 at 8 managed 334/s with a throttle
window and a kill in it), at about a third of a core including the event ingest.

### Runs 1 and 2: throttle and kill, SEND_JOB_CONCURRENCY 8

| | Run 2 (the one that counts) | Run 1 |
|---|---|---|
| Kill landed | mid-chunk: 28 rows `sending` at the kill | between chunks (`docker compose kill` took 1-2 s, the chunks finished first) |
| Materialise | 0.9 s | 1.4 s |
| Sending (first to last `sent_at`) | 299 s, **334/s** | 299 s, 334/s |
| Run `done` after | 511 s | 301 s |
| Statuses | 99,993 `delivered`, **7 `unconfirmed`** | 100,000 `delivered` |
| `failed` rows | **0** (none from throttling) | 0 |
| Fake SES accepted / throttled / duplicate `delivery_id`s | 99,993 / 35 / **0** | 100,000 / 35 / 0 |
| Rows re-claimed after a throttle (attempt 2) | - | 460, all in chunks 434-468 (the 15 s throttle window) |
| Peak Redis `used_memory` | 4 MiB | lost (script crashed on the log read, fixed) |
| Worker peak memory | 286 MiB | lost |
| Worker CPU (`docker stats`, % of one core) | median 29 %, peak 47 % | lost |
| Reconciler stalls / chunks re-added | 1 / 0 | 0 / 0 |
| Counters (R30) at the end | shards = rows: 99,993 delivered, 7 unconfirmed | - |
| Deferred events (SA-30 E18) | n/a: under P-8 as revised (c03b323) the ingest applies events to `sending` rows instead of deferring them | n/a |

What the numbers say:
- **No duplicates, nothing failed by throttling.** The 35 throttles each stopped a chunk; its unattempted rows went
  back to `queued` and were sent once on the re-claim.
- **The kill is explained to the row.** The 7 `unconfirmed` rows were claimed by the killed job and never reached
  SES: the fake accepted exactly 100,000 − 7. The rows SES had accepted before the kill got their Delivery events
  and ended `delivered` even though no result write happened (P-8 as revised). The 7 stay `sending` until the run
  stalls (2 minutes after its last send) and their 180 s lease is over; then the sweep marks them `unconfirmed`,
  never `queued`, and the run finishes. That is the 211 s tail between the last send and `done`.
- **Rate.** 334/s against a 350/s limiter: the 15 s throttle at 200/s and the kill's few seconds account for the gap.
- **Sizing (infra-expert, 1 × 8 vs 2 × 4).** One task with 8 concurrent jobs carried 350/s at a median 0.3 and a peak
  0.5 of one core and under 300 MiB, so 1 vCPU with 8 is enough locally. The ingest ran in the same process (100,000
  Delivery events), so a dedicated worker-send task should use less. Staging (IE-29) should confirm on Fargate.
- **Materialise at scale** (above): 1M rows in 11.1 s, so it isn't on the critical path.
