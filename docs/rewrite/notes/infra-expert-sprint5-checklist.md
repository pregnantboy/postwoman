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
