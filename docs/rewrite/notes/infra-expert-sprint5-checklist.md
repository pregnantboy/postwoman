# infra-expert Sprint 5 checklist (IE-22, IE-23) and review log (IE-20..IE-24)

Owner: infra-expert. Date: 2026-10-20. Branch `build/sprint-5`.

Checked against `infra.md` §1.1 (IE-20, as amended by SA-24 and D-082), §4.3, §6, §9, §12. Same protocol as Sprint 2
(`notes/infra-expert-sprint2-checklist.md`): **Blocking** fails the review until fixed or disputed to the PM;
**Advisory** doesn't. Evidence marked **(self)** when I ran it.

## A. FE-28, FE-29 upload path and import worker (IE-22)

| # | Check | Kind |
|---|---|---|
| A1 | Presign signs `ContentLength` = declared size and `ContentType: 'text/csv'`, 300 s, `requestChecksumCalculation: 'WHEN_REQUIRED'`; size > 209715200 gets the size error, 0 gets "no rows" (D-082) | Blocking |
| A2 | Int test: a body 1 byte longer or shorter than signed gets 403, the exact size 200 | Blocking |
| A3 | Config from the schema only (D-082): `S3_BUCKET_UPLOADS`, `S3_ENDPOINT`, `S3_PRESIGN_ENDPOINT`; production refuses both endpoints; path-style whenever `S3_ENDPOINT` is set; no `S3_FORCE_PATH_STYLE`, no `AWS_ENDPOINT_URL_S3` in code or compose | Blocking |
| A4 | Key `campaigns/<campaignId>/<uuid>.csv` from ids only; completion checks the prefix; `imports.s3_key` unique | Blocking |
| A5 | No `HeadObject`/`GetObject` from the `api` (its role can't read `uploads`) | Blocking |
| A6 | Worker: `ContentLength <= cap` and missing object fail the import; ETag from its `GetObject`; `DeleteObject` only after the `ready`/`failed` commit | Blocking |
| A7 | Per-import session advisory lock held for the whole job; two concurrent runs of one import: one works, rows and counts correct (IE-21) | Blocking |
| A8 | `jobId = import-<importId>`, data `{ importId }` only, `removeOnComplete: true`, bounded `removeOnFail` | Blocking |
| A9 | Compose: `-s3.allowedOrigins=http://localhost:5173,http://localhost:3000`; api/worker env carry the A3 keys and dummy credentials; `docker compose config` parses | Blocking |
| A10 | 1M fixture: peak RSS < 300 MB and wall time at import concurrency 1 and 2 | Advisory (sizing input for IE-24) |

## B. FE-34 SPA serving, FE-37 SES sender (IE-23)

| # | Check | Kind |
|---|---|---|
| B1 | SPA mounted after helmet and after every router, before the JSON 404 | Blocking |
| B2 | `/assets/*` `public, max-age=31536000, immutable`; `index.html` (direct and fallback) `no-cache`; missing asset is 404, not HTML; dotfiles not served | Blocking |
| B3 | `/api/*`, `/v1/*`, `/health` never fall through; non-GET client routes 404 | Blocking |
| B4 | CSP `connect-src 'self' <uploads origin>` from the presigner at startup; header test asserts it on `/` | Blocking |
| B5 | BuildKit secret rule: token only in the fetch RUN's secret mount; no `.env*` in the build context; image fails to build with the editor harness | Blocking |
| B6 | Works behind the ALB: `/health` unchanged for the target-group check; no host or scheme assumptions | Blocking |
| B7 | FE-37: `SES_ENDPOINT` from config (no `AWS_ENDPOINT_URL_SESV2`, prod refuses it); From = `MAIL_FROM` with "<name> via Postman" (RFC 2047); SES client `maxAttempts: 1`; `rl:ses:other` token bucket (Redis `TIME`, TTL on the key, `SES_OTHER_RATE_PER_S` default 90); OTP and test send acquire through it; `ses_busy` metric | Blocking |

## Review log

| Date | Range | Result | Notes |
|---|---|---|---|
| 2026-10-20 | IE-20 spec | `infra.md` §1.1 (3857538, e7d2459, dd721de, 2c34d3e) | Signed `Content-Length` checked on SeaweedFS 4.48 **(self)**: `SignedHeaders=content-length;host`, exact size 200, ±bytes 403, Content-Type not enforced |
| 2026-10-20 | IE-21 | SA-23 (12080f4) | Agree on Redis memory, COPY 10k, worker-jobs RSS bar, `rl:ses:other`. Blocking addition: per-import advisory lock against stalled-job double runs (A7) |
| 2026-10-20 | IE-23 part 1: FE-34 `b2cb0bf`, `ad926ca` | **Pass** (B1-B6) | B1 `apps/api/src/app.ts:89-90` (after routers, before 404). B2 `apps/api/src/spa.ts:17-20` (static `index: false`, dotfiles ignored by default), `:22-25` fallback no-cache; asset 404 because `/assets` is in `NOT_SPA` `:13`. B3 `spa.ts:13,22`; tests `apps/api/src/spa.test.ts:54,59`. B4 `apps/api/src/main.ts:14`, `app.ts:64-65`, test `spa.test.ts:37`. B5 `Dockerfile:14-18` unchanged; `.dockerignore:11` `**/.env*`; `Dockerfile:24` grep guard: a `VITE_EDITOR_HARNESS=1` web build contains `EditorPage` (guard fires) and the default build doesn't **(self)**. B6 `/health` route untouched. `spa.test.ts` 4/4 pass, `docker compose config -q` OK **(self)**. Advisory: none. FE-37 (B7) pending |
| 2026-10-20 | IE-22 part 1: FE-28 `87c2c56`, `5407e61`, `8359518`, `0283132`, `d901f5c` | **Fail** (1 blocking: A3) | **A3 fail:** code predates the final D-082. `packages/core/src/config.ts:40,73` name the server-side endpoint `AWS_ENDPOINT_URL_S3` (must be `S3_ENDPOINT`; a schema key with the SDK's own env name is also read implicitly by every `S3Client` in the process, the read D-082 bans); `config.ts:42,74`, `packages/core/src/providers/index.ts:52`, `docker-compose.yml:135` keep `S3_FORCE_PATH_STYLE` (must go; `forcePathStyle: !!S3_ENDPOINT`); `providers/index.ts:49,53`, `docker-compose.yml:133` follow the rename. **Pass:** A1 `providers/index.ts:38,52,59-60` (300 s, WHEN_REQUIRED, signed ContentLength, text/csv), `apps/api/src/recipients.ts:20,38` (cap, 0 → `no_rows`); A2 `scripts/smoke-s3.mjs:43-48` (10 → 200, 11/9 → 403) **(self)**; A4 `packages/core/src/recipients/index.ts:22-24` (strict key regex, prefix check at `recipients.ts:51`), `migrations/0002_imports_s3_key.sql` unique; A5 no S3 read in `recipients.ts:44-62`; A9 origins `docker-compose.yml:75`, `docker compose config -q` OK, uploads + config unit tests 21/21 **(self)**. Advisory: `providers/index.ts:13` comment still names `AWS_ENDPOINT_URL_SESV2` (moves with FE-37's `SES_ENDPOINT`). A6-A8, A10 and the worker env wait for FE-29 |
| 2026-10-20 | IE-23 part 2: FE-37 `e683249` | **Fail** (1 blocking: B7 `SES_ENDPOINT`) | **Fail:** the SES endpoint still comes from the SDK's `AWS_ENDPOINT_URL_SESV2` (`packages/core/src/providers/mail.ts:117,123`, `docker-compose.yml:129`); D-082 final puts it in config as `SES_ENDPOINT` (local only, production refuses it): `new SESv2Client({ maxAttempts: 1, endpoint: config.SES_ENDPOINT })`. **Pass:** From = `MAIL_FROM` address only, display name "<name> via Postman" as an RFC 5322 quoted-string or RFC 2047 B-words ≤ 75 chars, control chars stripped (`mail.ts:31-47,59-66`); `maxAttempts: 1` (`mail.ts:123`); token bucket on Redis `TIME`, capacity = rate, `PEXPIRE` 10 s each call, atomic in one script (`mail.ts:78-92`); 2 s cap then 503 `ses_busy` + `Retry-After: 1` (`mail.ts:100-111`); `SES_OTHER_RATE_PER_S` default 90 = §9 split (`config.ts:32`); OTP acquires after its limiters and deletes the code on failure (`identity/otp.ts`). `mail.test.ts` 12/12, `mail.int.test.ts` 3/3 (real Redis) **(self)**. **Advisory:** (1) no `ses_busy` signal for the §7 alarm (IE-21): log one `warn` with `code: 'ses_busy'` at `mail.ts:108`, and I'll alarm on a log metric filter; (2) `ConfigurationSetName`: not needed until S-060 consumes events (account-level suppression already applies); then add `SES_CONFIGURATION_SET` = `pw-<env>-no-tracking` for non-campaign mail (§6) |
| 2026-10-20 | IE-22 A3 re-check: `8248a62` | **A3 pass** | `packages/core/src/config.ts:43-44,76-77` (`S3_ENDPOINT`, `S3_PRESIGN_ENDPOINT`, production refuses both); `packages/core/src/providers/uploads.ts:29-34` (`endpoint` from config, `forcePathStyle: !!endpoint`); `docker-compose.yml:133-134`; no `AWS_ENDPOINT_URL_S3`/`S3_FORCE_PATH_STYLE` left in code or compose (grep) **(self)**. Found while reading `createUploadSource` (`uploads.ts:57-66`, catches `NoSuchKey`): in AWS a role without `s3:ListBucket` gets 403 for a missing key, so `missing_file` would never trigger. Fixed on the infra side: `worker-jobs` gets prefix-scoped `s3:ListBucket` (`infra.md` §1.1, §4.3); no code change |
| 2026-10-20 | IE-23 re-check: FE-37 `5f88996`, FE-34 `0a707ca` | **Pass** (IE-23 complete) | B7: `packages/core/src/config.ts:46,78` (`SES_ENDPOINT`, refused in production for api and worker), `packages/core/src/providers/mail.ts:126` (`endpoint: config.SES_ENDPOINT`, `maxAttempts: 1`), `docker-compose.yml:129`; no `AWS_ENDPOINT_URL_SESV2` left in apps/packages/scripts/compose (grep); `pnpm smoke:email` OK **(self)**. Advisory (1) done: EMF metric `ses_busy` (namespace `Postwoman`, dimensions `service`, `limiter=ses_other`) from `apps/api/src/auth.ts:64,84`; the §7 alarm uses that metric. FE-34 follow-up: `apps/api/src/main.ts` refuses to start in production without the web build (only the api entrypoint; workers unaffected), `apps/api/src/spa.ts` `/assets/` match ends in `sep`. Config + SPA tests 23/23, `docker compose config -q` OK **(self)** |
