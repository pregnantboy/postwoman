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

The sweep itself did not run FE-96's 1M-row export or set `MATERIALISE_1M`. Both were run afterwards (next section).

## 1M-row runs (PM assignment after the sweep; code at `063a81d`, stack as above)

Run one at a time, one worker, under `caffeinate -dims`.

**Materialise, 1M import rows (`MATERIALISE_1M=1`, `packages/core/src/delivery/materialise.int.test.ts` "1M rows:
timed"): pass.** It ran 771,427 eligible rows (the fixture marks every tenth row invalid, every seventh a repeat, and
one address blocked) in **13.0 s**. The whole test took 16.1 s, against its 600 s timeout. The test has no time
threshold of its own. The earlier reference is 11.1 s locally (FE-51, infra.md §9.2), before wave 1 added the
suppression joins in a6495f9. The test passed the first time, but its timing line didn't make my `grep`, so I
reran it once with `--reporter=verbose` to read the number. It doesn't report memory.

**Report export, 1M rows (new `apps/web/e2e-stack/report-1m.spec.ts`, opt-in with `REPORT_1M=1`): pass.** It
signs in, seeds a finished 1M-row run by SQL (every tenth row bounced hard, every hundredth `skipped_blacklisted`,
1,000 unsubscribed from this campaign) and downloads `report.csv` through the real api. It checks:
- exactly 1,000,000 rows after the header;
- every row once, in spreadsheet order;
- 1,000 `Unsubscribed` = yes;
- first byte under 5 s;
- the api process's peak RSS grows by less than the file's size. A file built in memory as a JS string would
  take twice its bytes.

Results: **1,000,000 rows, 61.3 MB, 6.6 s; first byte after 18 ms; api RSS 239.4 MB before, 245.5 MB peak (+6.1 MB).**
That is inside SA-54 §6's estimate (80-100 MB, roughly a minute).

Earlier runs while I built the spec, each failure with its cause:
1. Failed on the unsubscribed count: 999, not 1,000. Cause: the fixture's `generate_series` bounds gave 999
   rows, my arithmetic, not the report. Rows, order and time were already right: 1M rows, 42.9 s.
2. Failed on memory. Cause: I first sampled the container's cgroup memory and allowed half the file. That limit
   was my own guess and the measure includes more than the api process (+47 MB on a 61 MB file). I switched to
   the api's own RSS and the limit above.
3. Peak `NaN`. Cause: the compose healthcheck runs a second, short-lived `node -e fetch(...)` in the api container,
   so the probe sometimes read two RSS values. Fixed by matching `node apps/api/dist/main.js` exactly. That run:
   1M rows in 7.9 s.
4. Pass, with the interim probe that took the first value: 1M rows in 35.6 s, RSS 238.0 to 240.4 MB.
5. Pass (the figures above).

Spread of 6.6-42.9 s across the runs (47.9 s in the D-152 rerun below): cause unknown. Not investigated for wave 1, per the PM.

With this spec, the stack suite's opt-in skips are 3 (`screenshots`, `s132-shots`, `report-1m`).

## D-152 batch: SA-58 gaps, lock order, test hardening

Commits (hashes from `git log`):

| Commit | What |
|---|---|
| `27f5499` | **Product fix.** `finishRun` (`packages/core/src/delivery/send.ts`) and materialise's last transaction (`materialise.ts`) lock the campaign `FOR NO KEY UPDATE` before the run, the order Stop and halt use |
| `362d0a4` | Test-only: G1-G4, and the Resume stand-in in `retention.int.test.ts` takes `FOR NO KEY UPDATE` |
| `d2359fc` | Test-only: `send.spec.ts` waits for From to close after Save; `sheet.spec.ts` waits for Send and fonts before measuring |

- **Lock order (27f5499).** I wrote two tests in `control.int.test.ts` first. Each pins Stop's locks on one
  connection (campaign, then run) against the real `finishRun` or `materialise`, a run with nobody to send to.
  Before the fix, both failed with `40P01 deadlock detected` on `UPDATE campaigns SET status = 'sent'`. After it,
  both pass: Stop gets the run, then the finish completes (a finishing run ends `done`, the campaign `sent`).
- **G1 (K3):** `auth.int.test.ts` (sign-in code) and `test-send.int.test.ts` (every test mail) assert that
  `buildEmail(...)` has no `Headers`. That means no List-Unsubscribe or List-Unsubscribe-Post.
- **G2 (K20):** `run.int.test.ts` sends a 20,001-row report with row numbers 2, 4, ... 40,002 (two full pages and
  one row). Every row comes once, in order. The 1M export above also counts.
- **G3 (K21):** in `retention.int.test.ts`, a suppression from the redacted campaign and an `email_blacklist` row
  are unchanged after redaction. The file's `beforeEach` now clears `suppressions` and `email_blacklist`. Its
  first run failed because those rows outlived their test: the suppression's foreign key blocked the next
  `DELETE FROM campaigns`.
- **G4 (K23):** `unsubscribe.int.test.ts` asserts the whole CSP with `toBe(...)`, against the string in
  infra.md §1.3.

Results (stack rebuilt at `27f5499` first; the containers' `send.js` and `materialise.js` checked for the new lock):

| Run | Result |
|---|---|
| Lint, typecheck | pass |
| Unit | 736 passed in 43 files |
| Integration, full | 298 passed, 5 skipped, 30 files (295 plus the 2 lock-order tests and G2) |
| Stack `send.spec.ts` + `sheet.spec.ts`, 1 worker | 14 passed |
| Stack `sheet.spec.ts`, 1 worker, `--repeat-each=10` | 60 passed |
| `MATERIALISE_1M` | pass: 771,427 rows in 13.9 s (13.0 s before 27f5499) |
| `REPORT_1M` | pass: 1,000,000 rows, 61.3 MB, 47.9 s, first byte 115 ms, api RSS 247.5 MB to 257.7 MB peak (+10.2 MB) |

**Cleanup.** I deleted the seeded "Report 1M" campaigns 3229-3233, plus 3308, which the `REPORT_1M` rerun above
made. I also deleted their deliveries (6,000,000), suppressions (5,999), runs, imports and email templates, in one
transaction. Nothing else was touched. Their `audit_log` rows stay, because that log is append-only.

## Final full stack run at d2359fc (D-144 (4), approved by the PM)

The api and worker images carry `27f5499`. HEAD was `37c3cde`, which is `d2359fc` plus this file. I cleared the
`rl:*` keys first and ran from `apps/web` with `WEB_URL=http://localhost:3000`, under `caffeinate -dims`. There
were no retries, and both suites passed on their first run.

| Suite | Result |
|---|---|
| Stack (`playwright test -c playwright.stack.config.ts --workers=1`) | **59 passed, 3 skipped** (`screenshots`, `s132-shots`, `report-1m`, all opt-in), 5.4 min |
| Mocked e2e (`pnpm --filter @postwoman/web e2e`) | **91 passed, 5 skipped** (`s132-shots`) |

- `stop.spec.ts:52` (20 Stops, ms): 167, 97, 18, 192, 28, 5, 41, 36, 52, 31, 18, 15, 7, 11, 25, 5, 209, 25, 32, 50.
  p95 192 ms, max 209 ms (limit 5 s).
- `stop.spec.ts:69` (SES slowed to 2 s a call): 1693 ms.
- Budgets are unchanged: home JS 147.2 kB, CSS 10.2 kB, fonts 75.1 kB (sign-in to send dialog too), editor chunk
  142.5 kB.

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

## S-070 fake-inbox check (PM, last wave 1 item)

New stack spec `apps/web/e2e-stack/unsubscribe.spec.ts`, run on the stack with `27f5499` in its images (HEAD
`49849e0`). It uses the real send route, worker and fake SES, and covers five steps:

1. A 2-recipient campaign is sent.
2. The leaver's email has `List-Unsubscribe: <…/unsubscribe?t=…>` and
   `List-Unsubscribe-Post: List-Unsubscribe=One-Click`, and the footer links to the same URL.
3. A mail client's one-click POST (`List-Unsubscribe=One-Click`, no cookie) returns 200.
4. GET on the footer link shows "You’re already unsubscribed", with no Unsubscribe button.
5. The same officer's next campaign to both skips the leaver: no mail, and the report says "Skipped: unsubscribed".
   The other recipient gets the email.

The link is `http://localhost:3000` on the local stack because compose leaves `APP_ORIGIN` at its default. The
spec accepts http or https. Production requires https: the `APP_ORIGIN` production check is at
`packages/core/src/config.ts:117`.

Result, with 1 worker: `unsubscribe.spec.ts` + `send.spec.ts`, **9 passed**, first run. The new spec also
passed on its own before that.
