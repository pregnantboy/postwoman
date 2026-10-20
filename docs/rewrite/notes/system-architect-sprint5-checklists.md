# Sprint 5 review checklists (SA-23)

Owner: system-architect. Date: 2026-10-20. Branch `build/sprint-5`, baseline `9cfc2e8`. Stories S-014, S-040,
S-041, S-034, S-050 (D-079). Same protocol as before (D-038, D-078): engineers send commit ranges, I reply pass/fail
per item with file:line, to the engineer and team-lead, and log it below.

Inputs: arch §4.1, §4.2, §5.1, §5.4, §6.1, §6.2, §8.3; ADR-0001, ADR-0003; `infra.md` §1.1 as amended (`e7d2459`,
D-082); backlog S-014, S-034, S-040, S-041, S-050; `ux/journeys.md` J3, J4, J5.

Items marked **(P-n)** depend on a decision proposed in "Decisions proposed" below. Items marked **(PM)** wait on
a product answer listed under "Questions for the PM"; until answered, I review against the recommendation.

## Decisions proposed

**P-1. Schema change: one new migration `0002_recipients.sql`.** The schema is `0000_init.sql` plus
`0001_campaign_version.sql` (Sprint 3 added columns that way: edit the Drizzle `schema.ts`, generate with
drizzle-kit, commit the SQL and `meta/` snapshot). Sprint 5 adds, in one generated migration:
- `campaigns.keep_duplicates boolean NOT NULL DEFAULT false` ("keep duplicates" lives on the campaign, as FE-31
  says; a list campaign later uses the same column).
- `import_rows.reason text NULL` with a check on a closed set: `invalid_email`, `missing_recipient`,
  `field_count` (wrong number of columns, D-084 (2)). `NULL` unless `problem = 'invalid'`.
  S-041 needs "invalid (reasons)" and the download needs a reason column; today `import_rows` has none.
- `imports.columns text[] NOT NULL DEFAULT '{}'` (normalised headers, for the field check and the "Your columns
  are: …" error) and `imports.empty_counts jsonb NOT NULL DEFAULT '{}'` (`{ header: rows with an empty value }`,
  counted over non-invalid rows while streaming). Storing them makes the field check a lookup, and it stays right
  when the officer edits the message after uploading (FE-1 2.6, `legacy/backend/src/email/services/email-template.service.ts:96-163`).
- `imports.s3_key` unique (IE-20 as amended: one upload can't start two imports).
- Drop `imports.blacklisted_count` and `imports.unsubscribed_count` (see P-3: those two are live, so a stored
  snapshot would be a second, disagreeing number).
- `import_rows.problem` keeps its check, but the import job writes only `invalid` and `duplicate` (P-3).

**P-2. The "keep duplicates" write.** `PUT /api/campaigns/:campaignId/recipients/settings` with
`{ keepDuplicates: boolean }`, an absolute value (never "toggle"), drafts only (409 `not_editable`), owner
condition in the `WHERE`. It **does not** take or bump `campaigns.version`: the version guards the message, and a
bump would give the officer's other tab a false 409 on its next autosave; setting a boolean to an absolute value
loses nothing under last-write-wins. It bumps `updated_at`. No audit row (like autosave, arch §8.3); the value is
captured in `campaign.sent` details at send (S-052a).

**P-3. One classification, used by review and by send.** Blacklist and unsubscribes change after upload
(`notes/fullstack-engineer-reviews.md:229` made the same point), so they are joined live, not stored. The
recipients module exports one query (e.g. `classifyRows(db, campaignId)`) over the campaign's current `ready`
import:

```
status = CASE WHEN r.problem = 'invalid'                         THEN 'invalid'
              WHEN b.recipient_normalised IS NOT NULL             THEN 'blacklisted'   -- email_blacklist
              WHEN s.id IS NOT NULL                               THEN 'unsubscribed'  -- suppressions, enforced scope
              WHEN r.problem = 'duplicate'                        THEN 'duplicate'
              ELSE 'ok' END
```

Scope comes from `suppression_policy` for `import` (`officer`, enforced; scope_id = campaign owner,
`lifted_at IS NULL`), ADR-0003. Precedence invalid > blacklisted > unsubscribed > duplicate, so a duplicate of a
blacklisted address is counted as blacklisted and never sent even with keep-duplicates on. The review tiles are
`count(*) GROUP BY status`; the downloads and "View" lists filter it; and `eligible_recipients(campaign, at)` in
S-052a is `status = 'ok' OR (status = 'duplicate' AND keep_duplicates)` from the same query. Tiles always add up
to the row count. The "Will receive" number on Review is that count at the moment of reading (D-009's confirm
count will be the same query at send). **Precedence confirmed for D-083 (4)**, reasons: an invalid row has no
address to match, so it goes first; the global blacklist (hard bounce, complaint) is permanent and wider than an
officer-scope unsubscribe, which can be lifted, so a row in both shows under the stronger reason; both come
before duplicate so keep-duplicates can never send to a suppressed address and "Duplicates removed" counts only
repeats that would otherwise have been sent.

**P-4. Import job identity and the flip.** `jobId = import-<importId>` (no `:`, not all digits), data
`{ importId }` only. Not `import-campaign-<campaignId>`: BullMQ ignores an `add` whose `jobId` exists, so a
second upload made while the first is still checking would be silently dropped (legacy had this collapse,
FE-1 2.5, `legacy/backend/src/core/services/upload.service.ts`). This changes FE-29's DoD wording; sent to the PM.
Serialisation is the flip: one transaction with
`pg_advisory_xact_lock(<namespace const>, campaign_id)` (two-int form, namespace constant in one place), then:
if this import is no longer `processing`, stop; if a newer import of the campaign (higher id) is `processing`,
`ready` or `failed`, mark this one `superseded`; else mark older `ready`/`failed` imports `superseded` and this
one `ready` with its counts. So an older import that finishes after a newer one never wins. Rows of superseded and
failed imports are deleted after the flip in batches (not inside it), so drafts don't keep 1M dead rows each.

**P-5. Import restart is idempotent.** IE-20 covers a redelivered job that finds the import not `processing`
(complete without reading S3). The other half: a job that finds it still `processing` (stalled worker, deploy)
first deletes that import's `import_rows` in batches, then streams from row 1. Progress lives in
`imports.row_count`, updated in each chunk's transaction, so polling reads Postgres, never BullMQ.

**P-6. Duplicates are found in SQL, not in a JS `Set`.** After the last chunk commits, one statement marks the
second and later occurrences of each address among non-invalid rows:
`UPDATE import_rows … SET problem = 'duplicate' FROM (SELECT row_no, row_number() OVER (PARTITION BY
recipient_normalised ORDER BY row_no) n FROM import_rows WHERE import_id = $1 AND problem IS NULL) d WHERE … d.n > 1`.
A few seconds on 1M rows, well inside worker-jobs' 5 min statement timeout, and the rows are invisible until the
flip. Node memory is then bounded by one chunk, not by the file or the row count.

**P-7. Test-send hash.** One function in the campaigns module, `messageHash(template, attachments)`, used by the
test-send write and by the Review/send gate; the client never sends or computes it.
`sha256hex(JSON.stringify(['v1', subject ?? '', fromName ?? '', replyTo, bodyHtml ?? '', attachmentShas]))` where:
values are the stored (sanitised) template fields, **not** the rendered message (rows differ); `replyTo` is the
resolved value the mail builder uses (blank = the officer's address, arch §5.1), so filling in the default isn't a
change; `attachmentShas` is the sorted `common_attachments.sha256` list, `[]` this sprint. The `'v1'` tag lets the
form change later without false matches.

**P-8. Test-send audit.** `campaign.test_sent` (already in `AUDIT_ACTIONS`, `packages/core/src/admin/index.ts`),
`resourceType 'campaign'`, actor user and IP, written in the same transaction as the `last_test_sent_hash` update.
`details` keys, closed: `hash`, `version` (the draft version tested), `to` (normalised addresses SES accepted),
`failed` (`[{ to, code }]`, may be empty), `rowNo` (the row that filled the fields), `importId` (null if none).
Never: subject, body, from name, params, rendered output, SES message bodies. Written only if SES accepted at least
one address; if none were accepted, no hash update and no audit row (the response carries the per-address errors).

**P-9. Per-officer test-send limit: 20 test emails per officer per rolling hour** (D-084 (1)), counted per address
(four 5-address sends, or twenty to oneself). Rolling, not fixed: a sorted set `rl:test:user:<userId>`, one member
per address sent (score = Redis `TIME` in ms, member unique per address and send). One Lua script:
`ZREMRANGEBYSCORE` entries older than 1 h; if `ZCARD + n > 20`, return 429 `rate_limited` with `Retry-After` =
(oldest score + 1 h − now), which is the "try again at" time the copy shows, and send nothing; else `ZADD` the `n`
members and `PEXPIRE` 1 h in the same script, so the key never exists without a TTL (IE-21). At most 20 members per officer, so memory is trivial under `noeviction`. It sits beside
`packages/core/src/identity/limits.ts` (whose `hit()` is fixed-window and counts by 1) and logs a `test_send`
limiter label (`limiterOf` knows only ip/email/global). Legacy had no limit on its test route (no rate limiting under
`legacy/backend/src/email/`; `legacy/backend/src/email/routes/email-campaign.routes.ts:54-62,127-132`). Reason for
20: any `.gov.sg` mailbox can sign in (D-052), so without a cap test send is an unthrottled way to mail arbitrary
people; 20/hour still allows normal iteration. Confirmed by the PM (D-084 (1)).

**P-13. Row numbers are spreadsheet rows, stored as such (D-083 (2)).** `import_rows.row_no` is the number Excel
shows: the header is row 1, the first recipient row 2. Storing it that way means FE-29, FE-31, FE-32 and FE-38 never
add an offset; the rows API, downloads, search, the test-send picker (default row 2, the first recipient) and the
`rowNo` in audit details all use the stored value. Rules so it stays equal to Excel's row: a quoted field with line
breaks is still one row (count records, not lines); blank lines are not stored but **do** advance the number
(legacy's `skipEmptyLines` dropped them silently, `parse-csv.service.ts:39`, which would shift every later row).
Fixture: header, blank line, a quoted two-line cell, then a bad address; the bad row's `row_no` equals its row in
Excel.

**P-14. Which import the campaign uses.** The campaign keeps its current `ready` import until a newer one flips to
`ready` (P-4); a `failed` newer import leaves the older `ready` one in use. While any import newer than the `ready`
one is `processing`, Review shows "Recipients are still being checked" and test send (if the message has fields)
and send are blocked, so nothing goes out on a list the officer is replacing.

**P-10. `rl:ses:other` is a token bucket, not a fixed window.** A 1 s fixed window allows up to 2 × 90 in about one
second at a window edge; with campaigns at 360/s that is 540/s against 450/s usable at a 500/s quota (infra.md §9).
- One Redis hash, key `rl:ses:other`, fields `tokens`, `ts`. Lua: read Redis `TIME` (no app clock skew across
  tasks), refill at `SES_OTHER_RATE_PER_S` (new config key, default 90, arch §6.2), capacity = one second of rate,
  take 1 token or return the wait in ms. `PEXPIRE` 10 s on every call, so the key never lives without a TTL
  (`noeviction`).
- `acquire()` is per message (a 5-address test send takes 5). The caller waits the returned ms and retries, up to
  2 s total, then fails with 503 `ses_busy` and `Retry-After: 1`. 503, not 429: it isn't the officer's fault.
- Every non-campaign `SendEmail` goes through it: OTP and test sends now (D-079), transactional, digests and
  completion mail later. OTP acquires **after** its own limiters and **before** storing the code, so a busy SES
  leaves no unsendable OTP behind.
- Lives in `packages/core/src/providers/`; the SES client gets **`maxAttempts: 1`** (arch §6.2, FE-2 A4); today
  `createSesMailer` builds `new SESv2Client({})` (`packages/core/src/providers/index.ts`), which retries a
  non-idempotent send up to 3 times.

**P-11. Theme location.** `packages/templating/src/theme/`, exported as a subpath `@postwoman/templating/theme`;
`template()` (with cheerio `1.0.0-rc.10`) as `@postwoman/templating/template` or another subpath, not from `.`.
The web already imports `.` (sanitiser, `parseTemplate`); subpaths keep cheerio and the theme out of the home
bundle without relying on tree-shaking. No new package: the theme has one caller chain (mail builder) and no
dependency of its own. Masthead rule: legacy shows it when the sender's email ends with `.gov.sg`
(`legacy/backend/src/email/services/email.service.ts:95-96`, `legacy/backend/src/core/config.ts:706-710`); under
D-052 every officer is `.gov.sg`, so the masthead is always on (no flag). Placeholder unsubscribe href:
`${APP_ORIGIN}/unsubscribe/test`, as legacy's `${UNSUBSCRIBE_URL}/test`
(`legacy/backend/src/core/services/unsubscriber.service.ts:71-73`). `APP_ORIGIN` is a new config key (https in
production, required for `api` and later `worker`; default `http://localhost:3000`); S-070 reuses it.

**P-12. SPA fallback order in `apps/api/src/app.ts`.** helmet (with IE-20's `connect-src`) → logging → body
parsers → routers → JSON 404 for `/api` and `/v1` (and `/health` stays JSON) → `express.static(dist, { index: false })`
→ GET/HEAD fallback to `index.html` → JSON 404 → error handler. Every new `app.use()` is wrapped in
`middleware()`, or the route-registration test fails (arch §4.2). Only mounted when the built SPA directory is
configured (the image); locally Vite serves the SPA.

**P-15. Last-test details on the campaign (FE-38 question, 2026-10-20).** Migration `0004_test_send.sql`
(drizzle-kit, meta snapshot): `campaigns.last_test_sent_at timestamptz NULL`, `last_test_to text[] NULL` (the
addresses SES accepted, same as audit `to`), `last_test_row_no int NULL` (NULL = message had no fields). Written in
the same transaction as `last_test_sent_hash` and the P-8 audit row, read with the draft on the writer. Not an
`audit_log` index: the audit table stays insert-and-export, never an app read path (arch §8.3). These columns are
display only; the send gate is still the hash (P-7).

**P-16. Optional preview text (D-090, FE-45; fields allowed per D-091).** `email_templates.preview_text text NULL`
(the message fields live there), next free migration (`0006_preview_text.sql`, drizzle-kit + snapshot). It is
handled **exactly like the subject**:
- Save: one more partial field on `PUT /api/campaigns/:id/message`, same version check, drafts take any value
  (D-064, D-067); NUL stripped, sanitised with `replaceNewLinesAndSanitize` as the subject is (arch §5.1), blank
  stored as NULL; hard cap 200 characters on the stored template (the automatic preheader's length, legacy
  `shared/src/theme/index.ts:33-43`), over it a 400 like the other caps.
- Fields: `email_templates.params` is derived on the server from subject + preview text + body (arch §5.1), so the
  field check, `field_missing` and the D-083/D-086 blockers cover it with no extra code; a template syntax error
  in it is `template_invalid` (the server `parses()` check includes it).
- Render, per recipient: `emailRenderer.template(previewText, params)`, then the theme reduces it to plain text
  as it does the subject, cuts at 200 characters on a word boundary (the D-087/UX-27 rule) and escapes once. If the
  rendered text is blank (no preview text, or only empty fields), the automatic preheader is used (D-087 (3)).
- Hash: P-7's form becomes `['v2', subject, previewText ?? '', fromName, replyTo, bodyHtml, attachmentShas]`, over
  the stored template (not the rendered text); the tag moves to `v2` because the array changed (every earlier test
  reads "changed" once; no production data). No blocker for leaving it blank: the field is optional.

**P-17. Campaign page structure (D-090, SA-29).** One source per fact: the draft (GET campaign, incl. `lastTest`)
and the recipients state come from their existing server reads; every section flag, every summary and the
Send/Schedule "unavailable because …" reason derive from one `blockers.ts` computation over those, never from a
section's own copy. The live preview is rendered by the server with the real theme (`renderEmail`), not a second
theme in the web app, and shown in a sandboxed iframe (no scripts, no same-origin), because the body is officer
HTML and row params are citizen data.

**Q-7 (PM), answered D-091:** preview text may use fields, like the subject (a literal `{{name}}` would reach
citizens otherwise). P-16 updated.

## Recipients track (fullstack-engineer: FE-28..FE-33; reviews SA-25, SA-26)

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| R1 | Presign and import routes are owner-only through `ownCampaign` (S-013), drafts only (409 `not_editable`), sizes `1..UPLOAD_MAX_BYTES` from one constant in `packages/contracts`; the key is built by the server from the campaign id + random uuid, never the filename; the import route accepts only a key under that campaign's prefix; another officer's campaign gets 404 (int test) | IE-20 §1.1; arch §8.1 | | |
| R2 | `imports` row created `processing` at completion, in the same transaction as the `campaign.recipients_imported` audit (details `importId`, `filename`, `bytes`; no row data); the job is added **after** commit; if `add` throws, the import is marked `failed` and the route returns 503 (no `processing` row without a job) | arch §6.5 "enqueue after commit"; §8.3 | | |
| R3 | `jobId = import-<importId>`, data `{ importId }` only; queue `jobs`; `removeOnComplete: true` (arch §6.2: the reconciler pattern re-adds by `jobId`, which a kept completed job would block) and `removeOnFail: { age: 7 days }` (or `{ count: 1000 }`, infra.md §9); no rows, headers or file names in job data or failure reasons (IE-21); int test: two uploads in a row both run (the second isn't dropped) **(P-4)** | arch §6.1, §6.2; ADR-0001 | | |
| R4 | Flip under `pg_advisory_xact_lock(<ns>, campaign_id)` in one short transaction; older import finishing after a newer one ends `superseded`, never `ready`; int test with two imports finished out of order; exactly one `ready` import per campaign afterwards **(P-4)** | arch §6.1; FE-1 2.5 | | |
| R5 | Restart: a job for an import not `processing` completes without touching S3 or rows; a job for a `processing` import with partial rows deletes them (batched) and restarts; int test kills a job mid-import and re-runs it: same rows, same counts. **Blocking (IE-21, now in FE-29's DoD):** the whole job holds `pg_try_advisory_lock(<import ns>, importId)`, a session lock on one dedicated pool client released in `finally` (and by Postgres if the connection drops); not granted = throw, the job retries with backoff; a lost lock connection aborts the run. Each chunk's COPY is awaited before reading more (backpressure keeps the event loop free to renew the BullMQ lock). Int test: two concurrent runs of one import, exactly one does the work, rows and counts right **(P-5)** | IE-20 §1.1 deletion; ADR-0001 at-least-once | | |
| R6 | Streamed: S3 `GetObject` body → CSV parser stream → batches; the file is never read whole; `ContentLength > cap` or missing object fails the import (IE-20 step 3); CSV deleted from S3 after the `ready`/`failed` commit | IE-20 §1.1; arch §6.1 | | |
| R7 | Chunked `COPY` (or one multi-row insert per chunk) into `import_rows`, each chunk its own transaction, chunk size a named constant of 10,000 rows (agreed IE-21); superseded/failed rows deleted in the same 10k batches, each its own transaction, `imports.row_count` updated in the same transaction (the "N checked so far" number) | arch §5.2 "no long transactions"; IE-4 #6 | | |
| R8 | Duplicates marked in SQL after the last chunk, over non-invalid rows, first occurrence kept by `row_no` **(P-6)**; the job writes only `invalid` (with `reason`) and `duplicate` in `problem` **(P-3)** | D-008; FE-1 2.4 | | |
| R9 | Memory: the review message states peak RSS of the worker importing the 1M-row fixture, and it is under 300 MB and roughly the same for a 100k-row file (nothing in Node grows with rows); also the wall time; both at import concurrency 1 and 2 per task (IE-21, for worker-jobs sizing at IE-24) | FE-29 DoD; FE-1 2.3 | | |
| R10 | Headers as legacy: lower-cased, `​-‍﻿` stripped (so a UTF-8 BOM and zero-width spaces go) (`legacy/backend/src/core/services/parse-csv.service.ts:40-46`); `recipient` column required, else `failed` with the J3 copy listing the columns found; no other column is required (a message field missing from the file is a Review blocker, not an import failure, D-083 (1)); empty lines not stored but counted in `row_no` (P-13); zero data rows fails (`NoRowsFound`, `parse-csv.service.ts:116-121`); fixtures: BOM, zero-width space, `Recipient`, missing recipient | FE-1 2.1, 2.3 | | |
| R11 | One email validator in one place, used by import and test send (and later the transactional API); normalisation `trim().toLowerCase()` as legacy (`legacy/backend/src/email/services/email.service.ts:327`); the shared edge-address fixture runs through it; `recipient_normalised` is what blacklist and suppression joins compare (legacy's exact-string blacklist join, FE-1 3.1) | FE-1 3.1, 2.4 | | |
| R12 | 1,000,000-row cap: reading stops at row 1,000,001, the import fails with code `too_many_rows` and its rows are deleted; the file isn't read further | D-022; J3 errors | | |
| R13 | `imports.error` holds a code from a closed set (`no_recipient_column`, `no_rows`, `too_many_rows`, `file_too_large`, `missing_file`, `not_utf8` (invalid UTF-8 or a UTF-16 BOM, D-084 (4)), `malformed_csv` (unclosed quote, row over 1 MB; D-087 (4)), `internal`), mapped to J3 copy by the web app; no stack or file content stored | J3 errors; arch §4.2 envelope | | |
| R14 | Malformed rows (wrong column count) are invalid rows with reason `field_count` (D-084 (2)), shown and downloadable like other invalid rows (first 20 in the UI, all in the download); the import still succeeds; legacy failed the file at the first one (`parse-csv.service.ts:67-81`) | S-040 AC; J3 | | |
| R15 | Migration `0002` generated by drizzle-kit, with `meta/` snapshot, and only the P-1 changes; `migrate.int.test.ts` passes from empty; `server_user` grants unchanged **(P-1)** | arch §5; `0001_campaign_version.sql` pattern | | |
| R16 | Review tiles, "View" lists and downloads all come from one classification query in the recipients module with the P-3 precedence; blacklist and officer-scope unsubscribes joined live; int test: right after the flip, will-receive equals `eligible` count with keep-duplicates off and on; adding a blacklist row after import moves a row from will-receive to blacklisted without re-import **(P-3)** | ADR-0003; D-008; arch §6.1 step 3 | | |
| R17 | Review reads (status poll, counts, rows, downloads) on the writer, since the officer arrives seconds after the flip | arch §5.4 | | |
| R18 | "Keep duplicates" saved per P-2: absolute boolean, drafts only, no version bump; int test: saving it doesn't make a concurrent message autosave 409 **(P-2)** | FE-31 DoD; D-008 | | |
| R19 | Field check is recomputed on every read from the **current** `email_templates.params` (server-derived, arch §5.1) against `imports.columns` and `imports.empty_counts`, so editing the message after upload updates it with no re-import; a field missing from the columns is a Review blocker for test send and send, never an import failure (D-083 (1)); int test: upload, add `{{clinic}}` to the message, field check shows it missing | S-041 AC; D-083; FE-1 2.6 | | |
| R20 | Downloads (invalid and problem rows with a reason column) streamed in keyset pages, never built in memory; `Content-Disposition: attachment`, `Cache-Control: no-store`; **every cell starting with `=`, `+`, `-`, `@`, tab or CR is prefixed with `'`** (CSV formula injection: officers open these in Excel, and the cells are citizen-supplied) | arch §5.2 keyset exports; §8.2 | | |
| R21 | Rows API (FE-32): paged by `row_no`, search by exact normalised address, scoped to the campaign's current `ready` import resolved on the server (no import id from the client, or if one is in the path it's checked against the campaign); another officer gets 404 (int test); search measured on the 1M fixture (number in the message; add an index on `(import_id, recipient_normalised)` only if it's slow) | arch §8.1; FE-32 DoD | | |
| R22 | Review blockers (FE-32) come from the server's status, not the client's memory, per P-14: the previous `ready` import stays in use until a replacement is `ready`; "still being checked" (blocks test send with fields, and send) while a newer import is `processing`; "failed" when the newest is `failed` and there is no `ready` one (with a `ready` one, the failure shows on the Recipients step and the old file stays); "Add recipients" when there is none | J5; FE-32 DoD; D-083 | | |
| R23 | `row_no` is the spreadsheet row per P-13 (header 1, first recipient 2, blank lines counted, multi-line cells one row); the P-13 fixture passes; no `+1`/`+2` offset anywhere in api or web code **(P-13)** | D-083 (2) | | |
| R24 | S3 config as D-082 final (`40117b0`): `S3_ENDPOINT` and `S3_PRESIGN_ENDPOINT` in `packages/core/src/config.ts` only, both local-only; path-style on exactly when `S3_ENDPOINT` is set; no force key; production refuses either; api and worker S3 clients built from the same config; no direct `process.env` reads of `AWS_ENDPOINT_URL_*`; the api never calls `HeadObject` (IE-20) | D-082 | | |

## Delivery track (fullstack-engineer-2: FE-34..FE-38; reviews SA-26, SA-27)

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| D1 | SPA mounted in the P-12 order; helmet headers (incl. CSP) on `/`, on `/campaigns/123` (fallback) and on `/assets/*`; the header test covers `/` and asserts IE-20's `connect-src` **(P-12)** | S-014 AC; D-027; IE-20 CSP | | |
| D2 | `/api/anything` and `/v1/anything` that match no route get the JSON 404, never `index.html`; POST to a client route gets 404, not `index.html`; `/health` unchanged | S-014 AC | | |
| D3 | `/assets/*` hashed files: `Cache-Control: public, max-age=31536000, immutable`; `index.html` (direct or via fallback): `Cache-Control: no-cache`; a missing `/assets/x.js` is 404, not `index.html` (else a stale chunk gets HTML); dotfiles not served | S-014 AC | | |
| D4 | Image: `apps/web/dist` built without `VITE_EDITOR_HARNESS`, `/editor` absent (test greps the built output); BullMQ Pro token still a BuildKit secret | S-014 AC; arch §4.3 | | |
| D5 | `template()` ported byte-for-byte on legacy's test cases (`legacy/shared/src/tests/templating/template-client.test.ts`), including `_url`/`_link` keys becoming links, missing params rendering empty, missing `recipient` throwing, and the output passing through `filterXSS` (`legacy/shared/src/templating/template-client.ts:157-181`); cheerio `1.0.0-rc.10` and `xss 1.0.13` pinned exactly | arch §4.1; FE-2 E2 | | |
| D6 | `template()` and the theme are subpath exports; the web's D-075 budget test still passes and the home bundle contains no cheerio (check the build output) **(P-11)** | D-075; arch §4.1 | | |
| D7 | Theme: table layout, inline styles, system font stack first (Inter/Fraunces only as named fallbacks where loaded), masthead always on (P-11), preheader, footer unsubscribe link to `${APP_ORIGIN}/unsubscribe/test` for tests; the body is inserted already templated and sanitised, and the theme escapes anything else it interpolates (preheader, sender name); HTML snapshot tests; email-client checklist file for the human | S-034 AC; D-072; legacy `shared/src/theme/index.ts` | | |
| D8 | One mail builder (FE-37): From = `MAIL_FROM` address with display name "<from_name> via Postman" (D-066) encoded per RFC 5322/2047; tests for `<`, `>`, `"`, `\`, CR/LF and non-ASCII names; reply-to set; HTML + text part; the same builder will serve S-052a | D-066; arch §5.1 | | |
| D9 | SES client `maxAttempts: 1`; `rl:ses:other` token bucket per P-10 with Redis `TIME`, TTL on the key, config `SES_OTHER_RATE_PER_S` (default 90); OTP and test send both acquire through it; int test: at a low configured rate, N acquisitions from two clients take at least the expected time; a starved caller gets 503 `ses_busy` after the 2 s cap and an EMF `ses_busy` count with a limiter label is logged (IE-21 alarm) **(P-10)** | arch §6.2; D-079; FE-2 A4 | | |
| D10 | Test send route: owner-only, drafts only, body `{ version, to: string[1..5], rowNo? }`; addresses validated by the R11 validator, normalised and de-duplicated; template read on the writer **at that version** (409 `version_conflict` otherwise, so what was tested is what the officer saw); the client flushes pending autosave first | S-050 AC; arch §5.1 version check | | |
| D11 | The same blockers as Review (empty subject/body after sanitising, invalid reply-to, template syntax, fields missing from the import's columns) checked on the server before sending; params come from the import row read on the server by `rowNo` (spreadsheet row, default 2 = first recipient, P-13), never from the client; with no `ready` import: allowed if the message has no fields, else blocker "Add recipients first" (D-084 (3)); blocked while a newer import is `processing` (P-14) | J4, J5; legacy needs an upload (`legacy/backend/src/email/services/email.service.ts:46-73`) | | |
| D12 | One SES message per address (test recipients don't see each other; legacy sent one recipient, `email.service.ts:216-227`); rendered with `template()` + theme + builder, the same chain as S-052a; SES tags mark it a test; no `deliveries` row | J4; arch §6.2 | | |
| D13 | Per-officer limit per P-9: 20 emails per rolling hour per officer, all-or-nothing, 429 with `Retry-After` (time until the oldest counted email is an hour old), own limiter label in the metric; int tests: a 5-address send after 16 sent is refused and sends nothing; after the oldest entries age out, sends are allowed again without waiting for a window edge **(P-9)** | SA-27 DoD | | |
| D14 | `last_test_sent_hash` per P-7 in the same transaction as the P-8 audit row; Review's "You changed the message after your last test" compares `messageHash(current)` with the stored hash on the writer; unit test: changing each of subject, from name, reply-to, body flips it; filling blank reply-to with the officer's address doesn't **(P-7, P-8)** | D-022, D-034; arch §5.1, §8.3 | | |
| D15 | Audit `details` exactly the P-8 keys; a test asserts the row has no `subject`, `body`, `params` key and that the body text appears nowhere in `details` **(P-8)** | arch §8.3 | | |
| D16 | Non-prod recipient allowlist (arch §8.2) applies to test sends if it exists by then; if not built yet, the review notes it as carried to S-052a | arch §8.2 | | |
| D17 | SES endpoint as `SES_ENDPOINT` in the config schema (local-only, production refuses it), passed to the one SES client; no `AWS_ENDPOINT_URL_SESV2` read in app code (D-082 final) | D-082 | | |
| D18 | Preview text per P-16, handled like the subject: nullable `email_templates.preview_text`; saved via the message route under the version check, NUL stripped, `replaceNewLinesAndSanitize`, blank → NULL, > 200 → 400; `params` derived from subject + preview text + body; a field missing from the file blocks test and send, a syntax error is `template_invalid`; rendered per recipient with `template()`, reduced to plain text, cut at 200 on a word boundary, escaped once, else the automatic preheader when blank; `messageHash` `v2` includes the stored value. Tests: a `{{name}}` in preview text is filled per row and appears in `params`; a missing field blocks; changing preview text flips the hash, blank vs NULL doesn't; theme snapshot with and without it **(P-16, D-091)** | D-090; D-091; D-087 (3) | | |
| S1 | One source per fact: no section stores its own copy of draft, recipients or `lastTest` data; section flags, summaries and the Send/Schedule reason all come from one `blockers.ts` call; unit test that the header reason and the section flags agree for each blocker **(P-17)** | D-090; SA-29 | | |
| S2 | Autosave rules kept for every field incl. preview text: one save in flight, `version` on every write, 409 conflict panel, `sessionStorage` `{ version, edits }`, retry only on network/5xx/429, no audit per save (arch §5.1, D-064, D-067); existing autosave/conflict tests ported, not deleted | D-064; D-067 | | |
| S3 | Test section status from the server's `lastTest.status`, never a client-side hash; "Send a test" sends the current `version` after flushing pending edits (D10) | P-7; P-15 | | |
| S4 | Live preview rendered by the server with `renderEmail` (no theme copy or cheerio in the web bundle; D-075 budgets green). Loaded into the iframe as its own document (`src=` a preview document route, not `srcdoc`), whose response carries its own CSP (`default-src 'none'; img-src https: data:; style-src 'unsafe-inline'`, PM agreed 2026-10-20); iframe `sandbox` with no `allow-scripts` and no `allow-same-origin`; the app's CSP unchanged (img-src opens to the allowed hosts only with S-033); preview reads on the writer, `touch: false`, `no-store` **(P-17)** | P-11; arch §4.2, §5.4 | | |
| S5 | Old wizard routes (stepper, Review page) removed or redirected to the campaign page; no dead components left; editor still a lazy chunk | D-090; D-069 (4) | | |
| S6 | FE-46 "Postman everywhere" (D-092): no user-facing "Postwoman": web copy, tab titles (`apps/web/src/shell.tsx`), footer (`Footer.tsx`), error copy (`auth/RequireSession.tsx`), OTP subject and body (`packages/core/src/identity/otp.ts`), email theme and API error messages; a test greps the built `apps/web/dist` text and a rendered OTP and campaign email for `Postwoman` (case-insensitive) and finds none. Internal identifiers stay as they are (package scope `@postwoman/*`, cookie `__Host-pw_sess`, header `x-postwoman-csrf`, `sessionStorage` key prefix, metric namespace, local `*.postwoman.localhost` defaults): renaming them breaks sessions and tooling for no user benefit | D-092 | | |
| S7 | D-093..D-095 shape: four sections (To, From, Message, Test); Message and To are routes of their own (deep-linkable, back button works), Test a dialog; `blockers.ts` maps each blocker to one section, with missing-field blockers on To (D-093 (5)) and "To do" vs "Fix this" as two states of the same computation (D-093 (1)), unit-tested | D-093; D-095 | | |
| S8 | From's explicit Save (D-095) goes through the same `PUT …/message` with `version` (409 conflict handled as elsewhere), not a second write path; unsaved accordion edits live only in that component and are the one client-side input to the Send reason ("Save or cancel your changes to From first."); Cancel discards without a request | D-095; D-064 | | |

## Questions for the PM (all answered 2026-10-20: D-083, D-084; recommendations accepted)

- **Q-1. Test-send limit.** Confirm 20 test emails per officer per hour (P-9) and the copy for hitting it
  (UX-24 has a rate-limit state).
- **Q-2. Malformed rows** (wrong number of columns). Legacy fails the whole upload at the first one
  (`legacy/backend/src/core/services/parse-csv.service.ts:67-81`). Recommendation: treat them as invalid rows with
  reason "wrong number of columns", excluded from sending like a bad address, so the officer can continue or fix
  and re-upload; one code path for all row problems. The alternative (fail the import, list the bad rows) also
  works but blocks the officer on one stray comma.
- **Q-3. Test send with no recipients uploaded.** Legacy can't (it hydrates from the first uploaded row,
  `email.service.ts:46-73`). Recommendation: allowed when the message has no fields; otherwise a blocker "Add
  recipients first, so we can fill in the fields".
- **Q-4. Non-UTF-8 files** (Excel "CSV" in Windows-1252 or UTF-16). Legacy assumes UTF-8 and shows mojibake
  (FE-1 2.2). Recommendation: detect invalid UTF-8 or a UTF-16 BOM and fail with "Save as CSV UTF-8" copy,
  like the Excel error in J3.
- **Q-5. Test addresses: any address, or `.gov.sg` only?** Legacy allowed any valid address
  (`legacy/backend/src/email/routes/email-campaign.routes.ts:54-62`). Recommendation: any address (officers test
  in Gmail/Outlook.com to see how citizens see it), with the P-9 cap and the audit row as the controls.
- **Q-6. FE-29 DoD wording.** `jobId = import-campaign-<id>` should read `import-<importId>` (P-4); please amend
  the task text.

## Held for SA-24 / SA-25 (seen in uncommitted FE-28 work, 2026-10-20; config naming superseded by D-082 final, now R24)

- Config keys `S3_PRESIGN_ENDPOINT` + `S3_FORCE_PATH_STYLE` vs IE-20's `S3_BROWSER_ENDPOINT` and "no path-style key".
- The api calls `HeadObject` at completion; IE-20 as amended says it must not (it would need `s3:GetObject` on
  `uploads`).
- Presign omits `ContentType: 'text/csv'`, which IE-20 step 2 includes.

## Review log

| Date | Range | Result | Findings sent |
|---|---|---|---|
| 2026-10-20 | SA-24: `infra.md` §1.1 at `e7d2459` (IE-20, D-082) | **Agree 9 of 12; 1 small dispute; 2 gaps.** Agree: presign host, signed Content-Length cap (SDK check: `content-length;host` signed, content-type never), no api `HeadObject`, key layout + unique `s3_key`, deletion + unversioned + 7-day backstop, CORS, CSP from the presigner (needs credentials at boot; `createApp` is sync), 300 s expiry, KMS/bucket policy. Dispute: path-style inferred from the SDK's `AWS_ENDPOINT_URL_S3` (outside `config.ts`); prefer an explicit local-only key or parsing it in the schema. Gaps: worker-jobs S3 client local settings; a 0-byte file gets the 200 MB copy (PM, copy) | infra-expert + team-lead, 2026-10-20 |
| 2026-10-20 | IE-21 (infra-expert's ops review of SA-23) | **Agreed, all folded in:** R3 `removeOnFail` age 7 d, nothing personal in job data; R5 whole-job session advisory lock + concurrent-run test (blocking; exception to arch §5.2 "xact locks only", fine without RDS Proxy, arch updated at SA-28); R7 10k batches for deletes too; R9 measured at concurrency 1 and 2; P-9 TTL in the same script; D9 `ses_busy` metric. SA-24 outcome: infra-expert adopted `S3_PRESIGN_ENDPOINT` + `S3_FORCE_PATH_STYLE` (dd721de) | infra-expert + team-lead, 2026-10-20 |
| 2026-10-20 | SA-27 part 1: FE-34 `b2cb0bf`, `ad926ca` | **Pass; 1 should-fix, 1 nit.** See below | fullstack-engineer-2 + team-lead, 2026-10-20 |

### SA-27: FE-34 (S-014) at `b2cb0bf`, `ad926ca`

| ID | Verdict | Evidence |
|---|---|---|
| D1 | pass | helmet first with `connect-src 'self' <uploads origin>` (`apps/api/src/app.ts:64-65`); SPA mounted after every router, before the JSON 404 (`app.ts:90`); origin from a real presigned URL (`apps/api/src/main.ts:14`); header test on `/`, `/login`, `/campaigns/42/message` asserts CSP, connect-src, nosniff (`apps/api/src/spa.test.ts:27-40`) |
| D2 | pass | `NOT_SPA` = `/api`, `/v1`, `/assets`, `/health` (`apps/api/src/spa.ts:13`); GET/HEAD only (`spa.ts:22`); tests for `/api`, `/api/nope`, `/v1/nope`, POST `/login` (`spa.test.ts:51-60`) |
| D3 | pass, 1 nit | `/assets/*` immutable, everything else `no-cache`, `index: false` so `/` takes the fallback header (`spa.ts:17-20`); missing asset gets JSON 404 (`spa.test.ts:52`); dotfiles ignored by `express.static` default. Nit: `path.startsWith(join(dir, 'assets'))` (`spa.ts:19`) also matches a root file named `assets…`; append `sep` |
| D4 | pass | build fails if `EditorPage` is in `apps/web/dist` (`Dockerfile:24`); detectable because the harness is a lazy route chunk named after the module (`apps/web/src/routes.tsx:66`); `**/.env*` in `.dockerignore` |
| — | should-fix | `main.ts:17-18` serves api-only with a warning when `apps/web/dist/index.html` is missing. In production that would ship a broken site that passes health checks; with `NODE_ENV=production` refuse to start instead (as `loadConfig` does for missing keys) |
| — | accepted | helmet's `upgrade-insecure-requests` kept: prod is https and browsers exempt `http://localhost`. `/editor` in the image returns `index.html` and the client shows not-found: the harness isn't there, which is what S-014 needs |
| 2026-10-20 | SA-25: FE-28 `5407e61` `dbbc5aa` `8359518` `87c2c56` `d901f5c` `0283132` `8248a62`; FE-29 `e262c54` `a764e9a` `fb042a0` `bfd530d` `fe88748` `1d9e035` `7333c9e` | **Pass; 2 should-fix, 1 nit, 3 PM items.** Clean worktree at `42a76f5`: lint, typecheck clean; unit 263/263; int 131/131 | fullstack-engineer + team-lead, 2026-10-20 |
| 2026-10-20 | SA-26 part 1: FE-31 API `6badf7a` (+ `efd5a0e`, `bfd342d`); FE-35 `9f80f55`; FE-37 `e683249`, `5f88996` | **Pass; 1 should-fix, 1 nit, 1 PM item, 1 staging check.** Same run as above | engineers + team-lead, 2026-10-20 |
| 2026-10-20 | SA-27: FE-34 fixes `0a707ca` | **Pass**: production refuses to start without the build (`apps/api/src/main.ts`); `/assets/` match has the separator, with a test | fullstack-engineer-2 + team-lead, 2026-10-20 |

### SA-25: FE-28, FE-29

| ID | Verdict | Evidence |
|---|---|---|
| R1 | pass | `ownCampaign` + drafts only on both routes (`apps/api/src/recipients.ts:61-100`); size `0..UPLOAD_MAX_BYTES`, 0 bytes is 400 `empty_file` (D-082) (`:29`, `:67`); server-built key, strict per-campaign regex (`packages/core/src/recipients/index.ts` `UPLOAD_KEY`); `onConflictDoNothing` on `s3_key` gives 409 |
| R2 | pass (deviation accepted) | import row + audit in one transaction; enqueue after commit, `failImport('internal')` + 503 if `add` throws (`recipients.ts:89-97`). `bytes` dropped from the audit details: the api can't read the object (IE-20), so a declared size would be untrustworthy. Accepted |
| R3 | pass | `import-<id>`, data `{ importId }`, attempts 5 exponential, `removeOnComplete: true`, `removeOnFail { count 1000, age 7 d }` (`packages/core/src/recipients/import.ts:42-54`); second upload runs (`apps/worker/src/jobs.int.test.ts:53`) |
| R4 | pass | `pg_advisory_xact_lock(4002, campaign)`; newer import wins whichever finishes first (`import.ts:310-335`; test `import.int.test.ts:158`) |
| R5 | pass | session lock `pg_try_advisory_lock(4001, importId)` on a dedicated client for the whole run, refused run throws, lost connection aborts at the next chunk, unlock or drop in `finally` (`import.ts:232-286`); concurrent-run, restart and late-abandon tests (`import.int.test.ts:173-226`) |
| R6 | pass | GetObject stream, `missing_file`, `file_too_large`, ETag from GetObject, DeleteObject after the commit (`import.ts:250-276`) |
| R7 | pass (deviation accepted) | one `jsonb_to_recordset` INSERT per 10k chunk with `row_count` in the same transaction (`import.ts:134-142`), not COPY; R7 allowed either, and it avoids a new dependency. Superseded rows deleted in 10k batches, each its own statement (`:145-152`) |
| R8 | pass (accepted) | one window UPDATE after the last chunk (`import.ts:293-303`). `SET LOCAL enable_nestloop = off` accepted: a fresh import id has no statistics, and the bench (1M in about 8 s) is the guard |
| R9 | pass (bar restated) | 100k 277 MB, 1M 336 MB (c=1) / 376 MB (c=2) uncapped; with `--max-old-space-size=160`, 288/289 MB. The process sits at 216 MB before any import (module load), so my 300 MB absolute bar was wrong; the property that matters holds: the import's own growth is about 25 MB and the same at 100k and 1M. Sizing (heap cap or 2 GB task) is infra-expert's at IE-24 |
| R10 | pass | `normaliseHeader` as legacy (`import.ts:64`); only `recipient` required; test with BOM, zero-width space, capitals (`import.int.test.ts:72-109`) |
| R11 | pass, 1 should-fix | one validator, `identity.normaliseEmail`, cited (`import.ts:113-117`). Should-fix: its `LOCAL` pattern (`packages/core/src/identity/email.ts:3`) accepts a leading, trailing or doubled dot (`.a@x.com`, `a..b@x.com`), which legacy's `validator.isEmail` rejects and SES will refuse at send; such rows would count as "will receive". Reject them and add them to the edge fixture |
| R12, R13 | pass | cap via `maxRows`, `too_many_rows`, rows deleted; closed error set as a DB check (`0003_recipients.sql`) |
| R14 | pass | `field_count` invalid rows, import still succeeds (test row 7) |
| R15 | pass (split accepted) | P-1 lands as `0002_imports_s3_key.sql` + `0003_recipients.sql` (0002 was already under other commits in the shared tree) |
| R23 | pass | row numbers equal Excel's: header 1, blank line counted, quoted two-line cell one row (test rows 2-9) |
| R24 | pass | `S3_ENDPOINT`, `S3_PRESIGN_ENDPOINT` in `config.ts`, path-style iff `S3_ENDPOINT` (`packages/core/src/providers/uploads.ts:30-35`), production refuses both; api only presigns, worker GetObject/DeleteObject; no `AWS_ENDPOINT_URL_*` read in app code or compose |
| — | should-fix (carry to S-052a) | `flip` doesn't check the campaign is still a draft (`import.ts:316-333`); harmless until send exists, but an import finishing after send starts must not replace the sent campaign's rows. Add the check with S-052a |
| — | nit | `params` is a plain object (`import.ts:110`): a column headed `__proto__` is silently dropped. `Object.create(null)` fixes it |
| — | PM | (1) An unreadable CSV (unclosed quote, a 1 MB row) fails as `internal` (`import.ts:265`); a `malformed_csv` code with its own J3 copy is a product call. (2) FE-29's DoD line still says blacklisted/unsubscribed rows are "flagged"; under P-3 they are joined live, so the wording should change |

### SA-26 part 1: FE-31 API, FE-35, FE-37

| ID | Verdict | Evidence |
|---|---|---|
| R16 | pass | one `classifiedRows` with the P-3 precedence, blacklist and officer-scope suppressions joined live and gated on `suppression_policy` (`packages/core/src/recipients/review.ts:15-27`); tiles, invalid list, first rows, find and downloads all read it |
| R17 | pass | every review read takes the writer |
| R18 | pass | `setKeepDuplicates`: owner + draft in the `WHERE`, no version bump, 404/409 after (`packages/core/src/campaigns/index.ts:222-233`); test shows a stale-version autosave still 200 |
| R19 | pass | field check recomputed from current params on each read (`review.ts:71-73`) |
| R20 | pass, 1 should-fix | 10k keyset pages, `no-store`, attachment, `csvCell` escapes `= + - @ tab CR` (`review.ts:101-136`). Should-fix: the download loop waits for `drain` only (`apps/api/src/recipients.ts:139`); if the officer cancels the download the socket closes, `drain` never fires and the handler hangs forever. Wait for `drain` or `close`, and stop on `close` |
| R21 | partial (FE-32 pending), 1 PM item | find by exact address or row number, limit 20; 409 ms on 1M without an index, so no index. PM: find returns only rows that will receive (`review.ts:96`), so searching for someone unsubscribed or blacklisted says "not found", which reads as "not in my file". Recommend returning any row with its status |
| D5 | pass | `TemplateRenderer.template()` and pre/post-processing match `legacy/shared/src/templating/template-client.ts:161-240` line for line; legacy's email test cases ported with the same bytes (`packages/templating/src/template.test.ts`); cheerio `1.0.0-rc.10`, xss `1.0.13` exact |
| D6 | pass, 1 nit | `./template` subpath; `.` has no cheerio; e2e asserts no `xmlMode` in web JS; D-075 budget green. Nit: `dict[key]` on a plain object (`packages/templating/src/template-client.ts:36,52`) makes `{{constructor}}` with no such column render `function Object() { [native code] }` (legacy has the same bug via lodash `mapKeys`). Null-prototype dict or `Object.hasOwn`; a deliberate, harmless departure |
| D8 | pass; staging check | one `buildEmail`: From is always `MAIL_FROM`'s address, "<name> via Postman", control chars to spaces, ASCII quoted with `"`/`\` escaped, else RFC 2047 B-words ≤ 75 chars split on characters (`packages/core/src/providers/mail.ts:32-77`); tests decode every case. The fake SES doesn't validate headers, so the human should send one quoted and one non-ASCII name through real SES in staging |
| D9 | pass (deviation accepted) | `maxAttempts: 1`; token bucket with Redis `TIME`, `PEXPIRE` 10 s, 2 s cap, 503 `ses_busy` + `Retry-After: 1`, `ses_busy` metric with limiter `ses_other` (`mail.ts:82-134`, `apps/api/src/auth.ts:79-84`). OTP acquires inside `mailer.send`, after the code is stored; on failure the code is deleted (`packages/core/src/identity/otp.ts:108-122`), so P-10's reason (no unsendable code left) holds. Accepted; no split needed |
| D17 | pass | `SES_ENDPOINT` in the schema, production refuses it (`packages/core/src/config.ts`), passed to the one client |

PM rulings on SA-25/SA-26 items (2026-10-20): `malformed_csv` code with its own copy (D-087 (4), now in R13); FE-29 DoD reworded for live blacklist/unsubscribe joins (`a38c190`); "Find a recipient" returns every row with its status, while the test-send picker offers only rows that will receive (D-088, checked at FE-32/FE-38). Should-fixes to FE-33 and FE-39; flip draft re-check carried to S-052a.

| 2026-10-20 | SA-27 part 2: FE-36 `045fbb9` | **Pass; 1 PM item.** Worktree at `045fbb9`: lint, typecheck clean; unit 271/271. Also 1 should-fix found on FE-29 while tracing params into the theme | fullstack-engineer-2, fullstack-engineer, team-lead, 2026-10-20 |

### SA-27 part 2: FE-36 (S-034) at `045fbb9`

| ID | Verdict | Evidence |
|---|---|---|
| D6 | pass | `./theme` subpath, server-only (`packages/templating/package.json`); web check for `xmlMode` and D-075 budgets green |
| D7 | pass | table layout, inline styles, MSO wrapper, system stack with Inter/Fraunces as names only (`packages/templating/src/theme/index.ts:92-167`); masthead always on (D-085); body inserted as is (already sanitised), every other interpolation escaped once (`:101`, `:123`, `:126`, `:138`, `:152`, `:154`); subject reduced to one line of plain text for the SES header, so no CR/LF can reach a header (`:90`, `textOf` collapses whitespace); preheader first 200 characters as legacy (`legacy/shared/src/theme/index.ts:33-43`); text part with links as "label (url)" and the unsubscribe URL; crest from `APP_ORIGIN` (https required in production), `/email/` never falls back to `index.html` (`apps/api/src/spa.ts`); snapshot, text, escaping and host tests |
| — | PM | The masthead says "Singapore Government emails are sent from .gov.sg addresses" (`index.ts:139`, as legacy `legacy/shared/src/theme/email-theme.mustache:179`), but every email comes from `MAIL_FROM`, whose address is Q-027 (open). If Q-027 picks a non-`.gov.sg` address the masthead contradicts the From line. Either Q-027 must be a `.gov.sg` address (and production config could refuse anything else), or the masthead copy changes |
| — | should-fix (FE-29, found here) | A CSV cell containing a NUL byte reaches `jsonb_to_recordset` as `\u0000`, which Postgres `jsonb` rejects; the chunk INSERT throws a non-`ImportFailure` error (`packages/core/src/recipients/import.ts:134-142`, `:265-266`), so the job retries 5 times and the import ends `internal`. Strip NUL in `toRow` (the draft save already strips it, arch §5.1) and add a fixture |

D-089 (human, 2026-10-20): the sender is always `@postman.gov.sg`; masthead copy stays. To check at FE-39 review: production `loadConfig` refuses a `MAIL_FROM` that is not a bare address (PM: no `Name <addr>` form; the display name always comes from D-066) or whose domain is not exactly `postman.gov.sg` (`evilpostman.gov.sg`, `postman.gov.sg.example.com` fail), for every service that sends mail. Side effect to confirm: OTP mail (blank `fromName`) then has no display name, since `buildEmail` falls back to `MAIL_FROM`'s own name (`packages/core/src/providers/mail.ts:63`). Ruled (D-089 amended): OTP mail passes the fixed sender name "Postman" (no " via Postman"); check at FE-39 that the OTP From is `"Postman" <…@postman.gov.sg>`. To do at SA-28: arch §5.1/§8.2 and Q-027 references.

2026-10-20: UI work paused while the human rethinks the campaign flow (PM). Server-side items (R*, D5-D17 server parts, P-15) still reviewed; UI-shaped parts of R22, D10-D14 (stepper, Review copy, picker) on hold until the PM sends the new flow.

| 2026-10-20 | SA-27 part 3: FE-38 server `fa6bc3a` | **Pass; 1 nit; GET exposure waits on P-15 and the UI hold.** Worktree at `fa6bc3a`: lint, typecheck clean; unit 288/288 (engineer reported 292, likely uncommitted tests in the shared tree); int 141/141 | fullstack-engineer-2 + team-lead, 2026-10-20 |

### SA-27 part 3: FE-38 server side at `fa6bc3a`

| ID | Verdict | Evidence |
|---|---|---|
| D10 | pass (server) | `ownCampaign`, drafts only, body `{ version, to[1..5] ≤ 254, rowNo ≥ 2 }` (`apps/api/src/campaigns.ts` `testBody`); one validator per address with field paths, de-duplicated; draft read on the writer, 409 `version_conflict` on a stale version (`packages/core/src/campaigns/test-send.ts:125-138`). Client autosave flush is UI (on hold) |
| D11 | pass | server blockers mirror Review, incl. P-14 `recipients_checking`, D-086 `recipients_needed`, D-083 `field_missing` (`test-send.ts:93-103`, `:140-161`); params from the row read on the server by stored `row_no`, a non-receiving row is 404 (D-088) (`:148-158`) |
| D12 | pass | one `mailer.send` per address through `rl:ses:other`; `template()` → `renderEmail` → `buildEmail`; test unsubscribe link as legacy; tags carry no address; no `deliveries` row (`:165-191`) |
| D13 | pass, 1 nit | rolling-hour sorted set, Redis `TIME`, UUID members (no address in Redis), all-or-nothing, `PEXPIRE` in the script, wait = until the needed entries leave the hour (`:48-80`); 429 with `Retry-After` and `retryAt`; `rate_limited` metric with limiter `test_send` (`apps/api/src/metrics.ts`). Accepted: tokens are taken before sending, so a failed SES send still counts. Nit: when every address fails with `ses_busy`, the 503 `test_send_failed` has no `Retry-After`; set 1 s as D9 does |
| D14 | pass (server) | `messageHash` per P-7 (`:33-37`), written with the audit row in one transaction only when an address was accepted (`:192-209`); unit tests for each field and the reply-to default. Review exposure via `testStatus` waits on P-15 columns and the UI hold |
| D15 | pass | details exactly `{ hash, version, to, failed, rowNo, importId }` (`:207`); int test asserts `toEqual` and that no subject, body, sender name or params appear |
| D16 | carried | no non-prod recipient allowlist exists yet; carried to S-052a (arch §8.2) |
| SA-27 security | pass | test send can't mail arbitrary people at volume: 20 emails per officer per rolling hour, counted before any send, refused whole (D-084); every send audited with addresses and IP; one SES message per address, so recipients can't see each other |
| 2026-10-20 | SA-27 part 3b: P-15 `c320b83` | **Pass.** `0005_test_send.sql` adds exactly the three P-15 columns (drizzle-kit + snapshot; 0004 was taken by `malformed_csv`); written in the hash + audit transaction only when an address was accepted (`packages/core/src/campaigns/test-send.ts`); draft GET (writer) returns `lastTest { status, sentAt, to, rowNo }` with status from `testStatus`, never the hash itself (`apps/api/src/campaigns.ts`). Worktree at `c320b83`: lint, typecheck clean; int 142/142 incl. none → current → changed → current | fullstack-engineer-2 + team-lead, 2026-10-20 |
| 2026-10-20 | SA-26 part 2: FE-32 `aff2b18`, `23a653f`, `470ad24`, `d00e00f` (+ SA-25/26 should-fixes) | **Pass; 1 should-fix and 1 nit still open from SA-25/SA-27.** Worktree at `d00e00f`: lint, typecheck clean; unit 292/292; int 142/142 | fullstack-engineer + team-lead, 2026-10-20 |

### SA-26 part 2: FE-32 and fixes at `d00e00f`

| ID | Verdict | Evidence |
|---|---|---|
| R11 fix | pass | dot-atom local part, ≤ 64 (`packages/core/src/identity/email.ts:3-6`); edge fixture incl. `.a@`, `a.@`, `a..b@`, 64/65 chars, non-ASCII, quoted local, IP literal (`email.test.ts`) |
| R13 | pass | `malformed_csv` in the closed set via `0004_malformed_csv.sql` (D-087 (4)) |
| R20 fix | pass | download stops on `close` and waits on drain-or-close (`apps/api/src/recipients.ts`, download route) |
| R21 | pass | `GET …/recipients/rows`: pages (`after`/`before`, ≤ 50) of receiving rows; `q` (exact address or row number) over every row with `status` and `receives` (D-088) (`packages/core/src/recipients/review.ts` `recipientRows`); `recipientRow` returns only a receiving row (FE-38); 404 for another officer and for no ready import. Dismiss route checks `importId` against the campaign and `failed` status in its `WHERE` (`packages/core/src/recipients/index.ts` `dismissFailedImport`) |
| R22 | pass (server-state logic) | blockers from `useRecipients` server state, P-14 cases unit-tested (`apps/web/src/campaigns/blockers.test.ts`); look and copy are ux's and on hold with the flow |
| R23 | pass | stored `row_no` everywhere, no offset |
| — | still open | SA-27 part 2 should-fix (NUL in a CSV cell fails the import as `internal`, `import.ts` `toRow`) and the SA-25 `__proto__` nit are not in these commits |
| — | note | engineer saw two flaky e2e/int failures under load while the other engineer's Testcontainers ran; reruns green. Worth watching in CI, not a finding |
| 2026-10-20 | FE-33 fix `7230df9` | **Pass; all SA-25/26/27 recipients findings closed** (flip draft re-check carried to S-052a). NUL stripped from headers and cells (`packages/core/src/recipients/import.ts` `noNul`), params `Object.create(null)`, fixture with NUL and a `__proto__` column. Worktree at `7230df9`: lint, typecheck clean; unit 292/292; int 143/143 | fullstack-engineer + team-lead, 2026-10-20 |
| 2026-10-20 | FE-39 `fc60b14`, `c749fc4`, `d3af587` | **Pass; 1 PM item.** Worktree at `d3af587`: lint, typecheck clean; unit 297/297; int 145/145. D-089: production `api` and `worker` require `MAIL_FROM` to be a bare dot-atom on exactly `postman.gov.sg` (`packages/core/src/config.ts` `POSTMAN_SENDER`), seven refusal cases tested; OTP From is `"Postman" <…>` via `Mail.displayName` (`packages/core/src/providers/mail.ts:66`, `packages/core/src/identity/otp.ts:114`). Template lookup is a `Map` (`packages/templating/src/template-client.ts:37,53`), a tested departure from legacy. All-`ses_busy` 503 carries `Retry-After: 1` (`packages/core/src/campaigns/test-send.ts:195`). UX-27 theme fixes and the one-recipient-per-SES-request int test reviewed, fine. PM: the OTP subject and body still say "Postwoman" (`otp.ts:103-113`), while the sender is "Postman" | fullstack-engineer-2 + team-lead, 2026-10-20 |
| 2026-10-20 | SA-29 part 1: FE-45 `5bb2390` | **Pass (D18), 1 deviation accepted.** Worktree at `5bb2390`: lint, typecheck clean; unit 300/300; int 146/146. `0006_preview_text.sql`; saved under the version check, NUL stripped, whitespace collapsed, blank → NULL, 201 chars → 400 (`packages/core/src/campaigns/index.ts`, `apps/api/src/campaigns.ts`); `fieldsOf` and `parses()` include it, so `field_missing`/`template_invalid` cover it; rendered per row with `template()` (`packages/core/src/campaigns/test-send.ts:170`); theme uses it as preheader when non-blank, else the body (`packages/templating/src/theme/index.ts`); hash `v2` (`test-send.ts:35`); int test fills `{{name}}` from row 3 into the sent preheader. Deviation from P-16: stored as normalised plain text, not run through `replaceNewLinesAndSanitize` at save. Accepted: it is a plain input, and the render path (`template()`'s `filterXSS`, then the theme's text reduction and one escape) makes it safe; storing what the officer typed is simpler | fullstack-engineer-2 + team-lead, 2026-10-20 |
| 2026-10-20 | SA-29 part 1b: `eaa1a34` (preview endpoint, FE-45 gaps) | **Pass; 1 design note for the S4 UI half.** Worktree at `eaa1a34`: lint, typecheck clean; unit 301/301; int 147/147. `GET /api/campaigns/:id/preview?rowNo=`: `ownCampaign`, `touch: false`, writer, `no-store`; one render chain `themedFor()` shared with test send (`packages/core/src/campaigns/test-send.ts`); non-receiving row 404, broken template 409, no mail sent. Blank-after-render preview text falls back (theme checks `plainText()`); `{{clinic}}` only in preview text reaches `params`; snapshot with preview text. Spec diffs: (1) plain text stored, no save-time sanitising, already accepted at part 1; (2) the 200 cap applies as typed, and normalising only shortens, so stored ≤ 200: same thing, agreed. **S4 design note:** an iframe given the HTML via `srcdoc` inherits the page's CSP, and helmet's `img-src 'self' data:` (no override in `apps/api/src/app.ts`) blocks every image the officer's body links from another host, so the preview would show broken images. Serve the preview to the iframe as its own document (`GET …/preview.html`, `src=`) with a response CSP of its own, e.g. `default-src 'none'; img-src https: data:; style-src 'unsafe-inline'`, plus the iframe `sandbox`; the app's CSP stays tight. Same question for images in the editor itself (S-033 allowed hosts) | fullstack-engineer-2 + team-lead, 2026-10-20 |
| 2026-10-20 | SA-29: FE-46 `62f38f4` (S6) | **Pass, 1 should-fix.** Worktree at `62f38f4`: lint, typecheck clean; unit 301/301; int 147/147. Copy renamed in web (title, wordmark, tab suffix, footer, login, session errors, Excel error) and the OTP mail; internal identifiers kept per D-092; tests read rendered text (`apps/web/e2e/product-name.spec.ts`) and the OTP/campaign mail objects. Should-fix: the sample CSV downloads as `postwoman_sample.csv` (`apps/web/src/recipients/RecipientsStep.tsx:340`), a file name officers see and keep; rename to e.g. `postman_sample.csv`; the e2e can't see `download` attributes, so add it to the attribute list or a unit assertion | fullstack-engineer-2 + team-lead, 2026-10-20 |
| 2026-10-20 | SA-29: `be474fe` (S4 server, preview document) | **Pass.** `GET …/preview.html`: same `previewEmail()`, `ownCampaign`, `touch: false`, `no-store`, `text/html`, response CSP replaces helmet's: `default-src 'none'; img-src https: data: <APP_ORIGIN>; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'` (`apps/api/src/campaigns.ts`); no script source at all; app CSP unchanged. Worktree at `be474fe`: lint, typecheck clean; int 148/148 incl. external https image kept, no script-src, another officer 404. The iframe `sandbox` half is checked with FE-42 | fullstack-engineer-2 + team-lead, 2026-10-20 |
| 2026-10-20 | FE-46 follow-up `e5a8570` | **Pass.** Sample CSV downloads as `postman_sample.csv` (`apps/web/src/recipients/RecipientsStep.tsx`) with a matching e2e assertion; S6 closed | fullstack-engineer + team-lead, 2026-10-20 |

2026-10-20: human approved the campaign page (`714dac9`, D-093..D-095); UI-shaped items live again (R22, D10-D14, S1-S8).
| 2026-10-20 | SA-29: blockers restructure `5a6f5f9` (S1, S7) | **Pass; 2 should-fix (client/server parity).** Worktree at `5a6f5f9`: lint, typecheck clean; unit 385/385. Every blocker has one `section` and a `kind` (todo/busy/fix); `sectionStatus` worst-wins; `sendReason` from the same array, `fromDirty` first; test blocker from `lastTest.status`; missing fields on To (`apps/web/src/campaigns/blockers.ts:38-105`); 72-combination test of flags vs reason. Should-fix: (1) no client blocker for template syntax, while the server refuses with `template_invalid` (`packages/core/src/campaigns/test-send.ts` `parses()`), so the page can show Send/Test ready and the server then refuses; add a Message `fix` blocker from `parseTemplate` over subject + preview text + body (`@postwoman/templating` `.` is web-safe). (2) reply-to is checked with a loose regex on the client (`blockers.ts:30,46`) but with `normaliseEmail` on the server, which refuses e.g. `a..b@x.com`; move `normaliseEmail` into `packages/contracts` (pure, no deps) and use it in both | fullstack-engineer + team-lead, 2026-10-20 |
| 2026-10-20 | SA-29: parity fixes `e31c596` | **Pass.** Template syntax: Message `fix` blocker from the same `parseTemplate` over subject + preview text + body as the server's `parses()`, parser loaded lazily (`apps/web/src/campaigns/templateCheck.ts`); reply-to and the server share `normaliseEmail`, now in `packages/contracts/src/email.ts` and re-exported by core identity. Agreement matrix 144 combinations. Worktree at `e31c596`: lint, typecheck clean; unit 458/458; int 150/150. Accepted: while the parser loads, no template blocker is claimed; the server still refuses | fullstack-engineer + team-lead, 2026-10-20 |
| 2026-10-20 | SA-29: follow-ups `c015886`, `bfae8a6` | **Pass.** Verdict still the server's (all three parts joined); per-part parse only names the location for the PM's copy (`apps/web/src/campaigns/templateCheck.ts`); `Blocker.field` gains `previewText`; layout owns `<title>`. Worktree at `bfae8a6`: lint, typecheck clean; unit 458/458 | fullstack-engineer + team-lead, 2026-10-20 |
| 2026-10-20 | SA-29: FE-42 + FE-44 `4772de2`, `fd24192`, `f4d5d8c`, `1e5918b` | **Pass; 2 open items (not this engineer's), 1 watch.** Worktree at `1e5918b`: lint, typecheck clean; unit 463/463; int 150/150 | fullstack-engineer-2 + team-lead, 2026-10-20 |

### SA-29: FE-42, FE-44 at `1e5918b`

| ID | Verdict | Evidence |
|---|---|---|
| S1 | pass, 1 open | one `blockersFor()` in `CampaignLayout.tsx:197` feeds flags, fix links, `sendReason` and `testReason` (`CampaignPage.tsx:27-61`); recipients from the layout's `useRecipients`; `lastTest` lives in the one draft state (`setLastTest` writes it there, `CampaignLayout.tsx:209`), and the message save now returns `testStatus` so an edit flips Test without a reload (`f4d5d8c`). **Open (FE-43):** the "Message uses {{x}}, which isn't in your recipients" blocker reads `review.fields`, a server snapshot taken at review fetch, so it goes stale after a message edit; derive it from `state.ready.columns` and the current message's fields, which the engineer has already proposed |
| S2, S3 | pass | autosave unchanged; rename and test send use `useDraftSave.versioned` (waits for the in-flight save, uses and adopts the version, 409 → conflict banner); test send flushes edits first, so it runs at the saved version |
| S4 | pass | `<iframe src=…/preview.html sandbox="" title="Email preview">` (`Preview.tsx:84-98`), reload key `v`; `touch: false`; `/email/*` now `Cross-Origin-Resource-Policy: cross-origin` (`apps/api/src/spa.ts`), needed because helmet's same-origin CORP blocked the crest in the sandboxed frame and would in webmail too; tested in `spa.test.ts` |
| S5 | pass, watch | wizard routes gone with redirects; page and Message view lazy, editor in its chunk. Watch: home JS 144.9 kB of the 150 kB D-075 budget |
| S7 | pass | To and Message are routes, Test a dialog |
| S8 | pass | From Save = `saveNow` through the same versioned `PUT …/message`; unsaved values only in `FromSection`; page sees only `fromDirty`; Cancel/Escape make no request |
| D-096 rename | pass | `PUT …/name`: owner + draft + `version` in the `WHERE`, 404/409 split, `campaign.renamed` audited in the same transaction (`packages/core/src/campaigns/index.ts` `renameCampaign`); int tests |
| — | open (fullstack-engineer) | the recipients and upload stack e2e specs still drive the removed stepper; they must be ported before FE-43 is done |
| 2026-10-20 | SA-29: stale missing-field fix `3c31a6d` | **Pass; closes S1 open item (1).** Missing-field blockers now compare the current message's fields (same `parseTemplate`, lower-cased, minus `recipient`, as the server's `field_missing`) with `state.ready.columns` (`apps/web/src/campaigns/blockers.ts` `recipientBlockers`); `review.fields` only while the parser loads; To view uses the stored `emptyCounts` (additive contract field). No refetch of a 1M-row review per save. Worktree at `3c31a6d`: lint, typecheck clean; unit 466/466; int 150/150. Still open for FE-43: port the recipients/upload stack specs | fullstack-engineer + team-lead, 2026-10-20 |
| 2026-10-20 | SA-29: wiring `22fb743` + UX-31 follow-ups `e6f6f4b` | **Pass.** The layout passes `useTemplateCheck`'s current fields into the one `blockersFor` call (`apps/web/src/campaigns/CampaignLayout.tsx:146,197`), so the 3c31a6d fix is live; page-level e2e proves it (remove `{{clinic}}` → To done, Send a test available, no reload, `e2e-stack/test-send.spec.ts`). UX-31 changes are layout only; iframe still `sandbox=""` on `preview.html`. Worktree at `e6f6f4b`: lint, typecheck clean; unit 466/466. Home JS 145.0 kB of 150 (PM now gates further growth) | fullstack-engineer-2, fullstack-engineer, team-lead, 2026-10-20 |
| 2026-10-20 | `4056af7` (UX-31 M4) | **No architecture items touched.** CSS-only change in `apps/web/src/campaigns/sections.tsx` (narrow-screen section row); visual review is ux-designer's | fullstack-engineer-2, 2026-10-20 |
| 2026-10-20 | SA-29: FE-43 `5eea4d9`, `33af31c` (+ `3c31a6d`, `22fb743` already passed) | **Pass; closes S1 open item (2).** One `useRecipients` call, in the layout (`apps/web/src/campaigns/CampaignLayout.tsx:144`); ToView, RecipientsPanel, Review and ToSection read it and render from the same `blockersFor` array; wizard leftovers gone (no `RecipientsStep`, `recipientsMeta`, `useTemplateProblem` left in `apps/web`); recipients and upload stack specs ported to the page (To view via Add/Edit recipients, Done returns focus, To states, Send reason, leave-and-cancel upload). Accepted: axe excludes `iframe[title="Email preview"]` (an empty-sandbox frame can't be analysed; the frame has a title). Worktree at `33af31c`: lint, typecheck clean; unit 466/466. Open (fullstack-engineer-2): `message.spec.ts` still expects the old Message step heading | fullstack-engineer + team-lead, 2026-10-20 |
| 2026-10-20 | SA-28 (sprint end) | `architecture.md` v4.9 matches the code at `3d45b97`; deviations and carried items recorded in its §12 review log | team-lead, 2026-10-20 |
| 2026-10-20 | `565e319` | **Pass; no architecture change.** `message.spec.ts` ported to the Message view (axe excludes the preview frame, as accepted for FE-43); campaign list "first use" judged on the query the data came with, which fixes the focus drop after "Clear search and filters", with a delayed-request e2e. Closes SA-29's last open item and likely the campaigns.spec "focus flake" seen under load | fullstack-engineer-2 + team-lead, 2026-10-20 |
| 2026-10-20 | `1e71179` (UX-31 part 3) | **Pass; no architecture change.** `sendReason` wording now one sentence (flagged, waiting, to-dos, test) from the same `blockersFor` array (S1 holds); agreement test extended to to-do and busy sections; small To view copy changes | fullstack-engineer, 2026-10-20 |
