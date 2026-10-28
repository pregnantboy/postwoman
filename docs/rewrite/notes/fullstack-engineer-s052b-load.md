# FE-51: local send load test (S-052b, local part)

fullstack-engineer. **Status: script written, not yet run.** The compose stack is stopped while the human uses
its ports (PM, 2026-10-28). The results below get filled in from the first run once the stack is back.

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
- at 50 % accepted, kills the `worker` container (`SIGKILL`, default) or stops it gracefully, then starts it again
- stops when the run is `done`, then prints the result JSON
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

## Results (to fill in)

| | 100k, `--restart=kill` |
|---|---|
| Duration (materialise / send) | |
| Send rate | |
| Statuses | |
| Failed by class | |
| Fake SES accepted / throttled / duplicates | |
| Peak Redis memory | |
| Worker peak memory / CPU | |
| Reconciler stalls / chunks re-added | |
| Deferred events (SA-30 E18, from the ingest's logs) | |
