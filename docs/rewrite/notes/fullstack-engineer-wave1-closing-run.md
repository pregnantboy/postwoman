# P0 wave 1 closing run (D-146; rulings D-147..D-149)

fullstack-engineer, 2026-11-17. Closes FE-99 and FE-105.

**Tested SHA: `063a81d`** (wave 1 HEAD `752e0ed` plus the one fix below). Every gate passed at `063a81d`.
The stack images were rebuilt at `063a81d` before the stack run (`docker exec postwoman-api-1 grep -c "NO KEY UPDATE" /app/packages/core/dist/delivery/control.js` gave 3; the worker too).

Setup: `API_HOST_PORT=3002 POSTGRES_HOST_PORT=5433 REDIS_HOST_PORT=6381 pnpm run setup`; web from
`apps/web` with `API_PROXY_TARGET=http://localhost:3002 pnpm exec vite --port 3000 --strictPort`; stack
suite with `WEB_URL=http://localhost:3000`. All under `caffeinate -dims`.

## Gates at 063a81d

| Gate | Result |
|---|---|
| Lint (`pnpm run lint`) | pass, exit 0 |
| Typecheck (`pnpm run typecheck`) | pass, exit 0 |
| Unit (`pnpm run test`) | pass: 43 files, 736 tests |
| Integration (`pnpm run test:int`) | pass: 29 files, 295 passed, 5 skipped |
| Web e2e, mocked (`pnpm --filter @postwoman/web e2e`) | pass: 91 passed, 5 skipped |
| Web e2e, stack (`playwright test -c playwright.stack.config.ts --workers=1`) | pass: 59 passed, 2 skipped, 1 worker, 5.3 min |
| D-075 budgets | pass (below) |

Skips are all opt-in: integration `materialise.int.test.ts` "1M rows" (`MATERIALISE_1M`) and
`apps/worker/src/spike-limiter.int.test.ts` (`SPIKE`, 4 tests); mocked e2e `e2e/s132-shots.spec.ts` (5 tests,
`SCREENSHOTS`); stack `e2e-stack/screenshots.spec.ts` and `e2e-stack/s132-shots.spec.ts` (`SCREENSHOTS`).
The mocked run prints `[WebServer] ... ECONNREFUSED /api/auth/*` lines: its vite proxies to an API that
the mocked suite never starts; harmless.

No retries: neither Playwright config nor vitest sets any, and no test reported flaky. At `063a81d` every
gate passed on its first run; the only failures were in the mis-invoked stack run at `752e0ed` (below).
Unit, integration and mocked e2e also passed first time at `752e0ed`, with the same counts except
integration, which was 294 there (the new deadlock test makes 295).

Stop latencies printed by the stack run:

- `e2e-stack/stop.spec.ts:52` (20 Stops, ms): 182, 102, 32, 28, 17, 22, 16, 211, 34, 13, 20, 26, 25, 16, 199,
  13, 26, 12, 27, 217. p95 211 ms, max 217 ms (limit 5 s).
- `e2e-stack/stop.spec.ts:69` (SES slowed to 2 s a call): 1951 ms.

Not run: FE-96's 1M-row report export (not part of this sweep). `MATERIALISE_1M` was not set.

## D-075 budgets (Node zlib gzip, as the gates measure)

| Budget | Limit | Measured | Gate |
|---|---|---|---|
| Home page JS | 150 kB | 147.2 kB | `apps/web/e2e/editor.spec.ts` "editor route bundle size" |
| Home page CSS | 15 kB | 10.2 kB | same |
| Fonts (sign-in to send dialog, D-111 (2)) | 150 kB | 75.1 kB, 1 file | same, and `e2e-stack/send.spec.ts:409` |
| Editor chunk (D-133 (8)) | 150 kB | 142.5 kB (`RichTextEditor-*.js`) | same |

Home JS headroom is now 2.8 kB (was about 5 kB at FE-62). The whole editor route adds 153.9 kB, but the
budget is on the editor chunk alone.

## Failures and causes

The first stack run (at `752e0ed`) was mis-invoked: `pnpm --filter @postwoman/web e2e:stack -- --workers=1`
passes the `--` through to Playwright, which then ignored `--workers=1` and ran **7 workers** against one
stack and one dev server. It had 4 failures; it does not count as the gate. Use
`pnpm --filter @postwoman/web exec playwright test -c playwright.stack.config.ts --workers=1` (or run from
`apps/web`) and check for "using 1 worker".

1. **Real bug: Stop could deadlock with a sender and return 500.** `e2e-stack/stop.spec.ts:52` got
   `POST /api/campaigns/3139/stop` 500; the API logged `deadlock detected` and Postgres logged three
   deadlocks in that run. Cycle: Stop (`lockLatest`, `packages/core/src/delivery/control.ts`) held the
   campaign `FOR UPDATE` and waited for the run `FOR UPDATE`; the sender's `writeResults`
   (`packages/core/src/delivery/send.ts`) held the run `FOR SHARE` and its `campaign_stats_shards` insert
   waited for the campaign, because the foreign key check takes `KEY SHARE`, which `FOR UPDATE` blocks. The
   same applied to the ingest's counter writes. Not caused by the 7 workers; parallelism only made it
   likelier. Each deadlock also costs Postgres's 1 s `deadlock_timeout`, which eats into the 5 s Stop p95.
   **Fix `063a81d`:** the campaign lock in Stop/Resume (`lockLatest`), auto-halt (`haltIfOver`) and
   redaction (`packages/core/src/delivery/retention.ts`) is `FOR NO KEY UPDATE`. It still serialises those
   with each other and with send-start; it no longer blocks foreign key checks. New test
   `control.int.test.ts` "does not deadlock with a sender writing its counters" reproduces the cycle with
   two connections: it failed with `40P01` before the change and passes after. No deadlocks in the Postgres
   log during the rerun. Behaviour is unchanged apart from Stop no longer failing; no ruling needed.
   Send-start (`packages/core/src/campaigns/send.ts`) keeps `FOR UPDATE`: it runs on a draft, which has no
   counter writers.
2. `e2e-stack/send.spec.ts:40`: Send's description read "Save or cancel your changes to From first."
3. `e2e-stack/sheet.spec.ts:120`: a toolbar control moved 20 px when the editor woke.
4. `e2e-stack/test-send.spec.ts:53`: the preview frame's body was still empty after 5 s.

   Cause of 2-4: 7 parallel workers on a suite built for one (OTP and test-send limits, one dev server
   transforming on demand). All three passed at 1 worker on the
   rebuilt stack. The traces were overwritten by the rerun (Playwright clears `test-results-stack/`), so the
   exact mechanism of each was not confirmed from the traces; none of the three touches the code changed in
   `063a81d`.

## State left behind

- The stack is **running** (API :3002, Postgres :5433, Redis :6381, fake inbox :8005), and my vite on
  :3000 against it. Redis `rl:*` keys were cleared once before the stack rerun; nothing else in Redis was
  touched.
- A stray vite from my first start (PID 4765, `vite -- --port 3000`; it ignored the port and bound IPv6
  `localhost:5173` beside the compose web's IPv4 `127.0.0.1:5173`) is still running; stopping it was not
  permitted from my session. Anything that opens `http://localhost:5173` may reach it instead of the
  compose web. Stop it with `kill 4765` if it matters.
