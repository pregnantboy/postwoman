# Postwoman architecture (SA-2)

Owner: system-architect. Status: **draft v4.17 (2026-11-29, SA-72: matches wave 3 code on `build/redesign-2`: uploads and scanning (`files`, `/a/:id`, `scan-results`, SA-67), campaign actions, retry, completion and key-expiry emails (SA-68), migrations `0009`..`0020` listed in §5, landing and sending loop (S-100, S-064, built); nav (S-101) and docs site (S-103) are planned, not built (D-163, D-206); v4.16 (2026-11-24, D-188: Singpass first-open time and officer opened list, `unlock_user` (ADR 0006 §6a); v4.15 (2026-11-24, D-186: ADR 0006 accepted, Singpass message expiry decided; v4.14 (2026-11-24, D-177/D-178: password-protected email replaced by Singpass-verified email, ADR 0006 proposed: `unlock` service §4, §4.2, `singpass_messages` §5.1, expiry §5.2, keys and citizen login §8, §9 row; v4.13 (2026-11-19, P0 wave 2 designs as ruled in D-155: lists §5.1, scheduled start §6.1/§6.5, API keys §8.1, transactional and idempotency §5.1/§7.2, web data fetching §3; details in `notes/system-architect-wave2-{lists,schedule,api}.md`); v4.12 (2026-10-28, SA-36: D-106 test recommended, `sendWithoutTest`; v4.11 SA-35: matches Sprint 6 code (send route, materialise, worker-send, reconciler, SES event ingest, run status, allowlist; D-098..D-104); v4.10 SA-31: §6.2 limiter confirmed by FE-47, pacing required; v4.9 2026-10-20, SA-28: matches Sprint 5 code at `3d45b97`: CSV upload + `jobs:import`, recipient review, citizen email theme, `template()`, test send, `rl:ses:other`, the checklist campaign page, preview text, server preview, rename, SPA served by the api, D-082/D-089/D-092; v4.8 2026-10-19, D-076: no sign out everywhere, code at `d52aa3d`; v4.7 SA-22: web UI stack in §4.1, code at `3e3c9fe`; v4.6 2026-10-18, SA-21: matches Sprint 3 code at `712d689`: owner policies, campaign list/create/draft/save routes, shared sanitiser; v4.5 SA-17: campaigns `version`/`updated_at`/`sent_at`, list index, draft version check, no audit per autosave; v4.4 2026-10-17, SA-16: matches Sprint 2 code at `647967f`: two DB users, TLS from config, failover healing, `withTx`-only, OTP login, sessions, CSRF, D-053..D-059; v4.3 2026-10-16, D-052 any .gov.sg login, one sender, no admin; v4.2 D-049..D-051 Aurora, password URLs, protected kept forever; v4.1 D-046 two DB users + reader URL; v4.0 D-045: brand-new app, no legacy data or links; v3.3 D-043; SA-11 Sprint 1 gap fills; v3.1 after SA-6 consistency pass)**. Reflects D-015..D-022 (email only,
BullMQ Pro, pnpm, Pulumi by the human, docker-compose, ORM pending, useSend reference, PM rulings)
and infra-expert's IE-4 review. The stack in §3 is **locked by the human (D-037, 2026-10-16)**.

Inputs: `docs/rewrite/legacy-inventory.md` (F-NN, M-01, G-NN), `docs/rewrite/decisions.md`
(D-001..D-022, Q-009..Q-013), `docs/rewrite/notes/system-architect-legacy-survey.md` (SA-1),
`docs/rewrite/notes/fullstack-engineer-risks.md` (FE-1), `docs/rewrite/notes/infra-expert-legacy-survey.md` (IE-1),
`docs/rewrite/infra.md` (infra-expert), `reference/usesend` @ `2d11141` (D-021, design reference only).
Legacy paths refer to `opengovsg/postmangovsg@a06cbe6` (D-005).

ADRs: [0001 queue and send pipeline](adr/0001-bullmq-pro-queue-postgres-state.md) ·
[0002 service shape](adr/0002-modular-monolith-two-deployables.md) ·
[0003 mailing lists and suppression](adr/0003-mailing-lists-and-suppression.md) ·
[0004 legacy link and key compatibility (superseded by D-045)](adr/0004-legacy-link-and-key-compatibility.md) ·
[0005 image hosts enforced in the renderer](adr/0005-image-hosts-enforced-in-the-renderer.md) ·
[0006 Singpass-verified email](adr/0006-singpass-verified-email.md)

Naming (D-092): officers and citizens only ever see **Postman**; "Postwoman" is the codename in this repo and in
internal identifiers (`@postwoman/*` packages, the `__Host-pw_sess` cookie, the `x-postwoman-csrf` header, the
`pw:` storage prefix, the `Postwoman` metric namespace, local `*.postwoman.localhost` defaults), which stay as they are.

---

## 1. Scope

- **Email only, via Amazon SES** (D-015). No SMS, Twilio, Telegram, GovSG or SendGrid code, tables or
  callbacks. Send-rate controls (F-45) and the credential queue estimate (F-47) are gone.
- Officer features: every email feature in `legacy-inventory.md` marked `rebuild` or `change`, plus
  mailing lists with suppression (M-01, D-013, ADR 0003), recipient review (D-008), **stop sending**
  (G-03, D-022: holds the unsent queue, Stopped state, resume = retry). No admin console, whitelist,
  agencies or custom From addresses in MVP (D-052; below the cut line, not dropped).
- Not in MVP but must not be blocked: teams (G-01, D-014).
- Backlog: the stories implementing each part are mapped in section 13 (backlog v1.0, D-031).
- **Brand-new app with its own empty database (D-045).** No legacy data is ported and legacy links
  (`/unsubscribe/v1`, `/p/1`, `/v1/attachments`) and legacy API keys are out of scope; they stop working
  when legacy is switched off. Postwoman has its own hostname; legacy hostnames stay with legacy.
  **Kept:** the transactional `/v1` API keeps legacy's request/response contract, so integrators change
  only base URL and key (S-082; section 9).
- Security fixes in scope (D-006, section 8).

## 2. Context

```mermaid
flowchart LR
  officer([Public officer<br/>browser])
  agency([Agency system<br/>API key])
  citizen([Citizen<br/>email inbox])
  ops([OGP ops admin])

  subgraph PW[Postwoman, AWS ap-southeast-1]
    web[Web SPA]
    api[api]
    worker[worker-send<br/>worker-jobs]
    cit[unlock]
  end

  onegov[one.gov.sg OIDC]
  singpass[Singpass FAPI 2.0]
  kms[(KMS keys,<br/>separate key account)]
  ses[Amazon SES]

  officer --> web --> api
  ops --> web
  agency --> api
  citizen -- unsubscribe,<br/>attachment links --> web
  citizen -- Singpass-verified<br/>message link --> cit
  cit -- login --> singpass
  cit -- Decrypt, GenerateMac --> kms
  worker -- GenerateDataKey,<br/>GenerateMac at import --> kms
  citizen -- one-click unsubscribe POST --> api
  api -- login --> onegov
  worker -- campaign mail, digests,<br/>completion emails --> ses --> citizen
  api -- transactional mail, OTP,<br/>test sends --> ses
  ses -- events: SNS to SQS --> worker
```

## 3. Stack

| Layer | Choice | Status | Why | Main alternative |
|---|---|---|---|---|
| Runtime / repo | Node.js 24 LTS, TypeScript strict, **pnpm workspaces** | decided (D-017, D-037) | One language; current LTS | Node 22 LTS |
| API | **Express 5** + Zod validation middleware on every route + pino-http with log redaction. **No OpenAPI generation** (out of scope) | decided (D-037) | Most familiar and mature Node framework; legacy uses Express (`legacy/backend/src/core/loaders/express.loader.ts`). Per-route validation is our convention, enforced in review and by a test (4.2) | Fastify, NestJS, Hono (useSend) |
| Frontend | React 19 + Vite SPA, React Router; data fetching with plain `fetch` through `apps/web/src/api.ts` (as built: TanStack Query was locked in D-037 but never added); **static build served by the `api` container behind the ALB** (no CloudFront) | decided (D-037; no-CloudFront D-027) | Logged-in app, no SEO; citizen URLs carry PII, so TLS and logs stay in ap-southeast-1 | Next.js (useSend); CloudFront + S3 |
| Email editor | **TipTap 3** (ProseMirror), storing HTML, with extensions for inline styles, tables, Word paste and `{{keyword}}` in `href`; accepted after the S-031s spike (D-042). No legacy body is ever loaded into it, because no legacy campaigns are migrated (D-043; D-030's read-only fallback is superseded). No raw-HTML editing for officers | decided (D-020, D-042, D-043) | Maintained; email-safe HTML output passes the legacy sanitiser (S-031s) | Lexical, Maily |
| Database | **Aurora PostgreSQL ≥ 17.10** (writer + built-in reader endpoint), **no RDS Proxy**, small fixed pools. **Two users**, `migrator_user` and `server_user`, same names in every environment, authenticated by **passwords in the DB URLs** over TLS (no IAM tokens for now). **Two URLs**: writer and reader; routing rules in 5.4 | decided (D-037, D-046, D-050, D-051) | Source of truth for per-recipient state; starts empty (D-045) | RDS Multi-AZ instance |
| ORM | **Drizzle** + drizzle-kit SQL migrations (section 3.1) | decided (D-019) | Raw-SQL-heavy pipeline, partitioning; `COPY` inside the same transaction as the advisory lock (fullstack-engineer) | Prisma |
| Queues | **BullMQ Pro** on ElastiCache for Redis OSS 7.1 until BullMQ Pro's Valkey support is confirmed (Q-017), then Valkey. Node-based, Multi-AZ, cluster mode off, `noeviction`, `removeOnComplete`/`removeOnFail` on every queue | decided (D-016) | Groups for per-campaign fairness and stop; global limiter for the SES account rate; delayed jobs; job schedulers | n/a |
| Inbound SES events | Config set -> SNS -> SQS `provider-events` (raw delivery, queue policy) -> worker-jobs | decided (D-037, D-006) | No public email callback endpoint (D-006) | HTTPS SNS (legacy, useSend) |
| Auth / sessions | In-house email OTP + one.gov.sg OIDC (`openid-client`); **sessions, OTPs and rate limits in Redis** with TTLs | decided (D-037) | Same rules as legacy (F-01, F-02); Redis exists for BullMQ; matches legacy placement (`legacy/backend/src/core/config.ts` Redis URIs) | Postgres tables |
| Email provider | SES v2 API (HTTPS), task role, ap-southeast-1 | decided (D-015, D-037) | Message id returned directly; `EmailTags` for event correlation; no SMTP passwords | SES SMTP (legacy) |
| Compute | ECS Fargate: `api`, `worker-send`, `worker-jobs` from one image | decided (D-037) | No Elastic Beanstalk; send and jobs scale independently | Lambda |
| IaC | **Pulumi, written by the human**; the team documents resources in `infra.md` | decided (D-018) | | |
| Local dev | **docker-compose** runs the whole stack (section 4.3) | decided (D-018) | | |
| Tests | Vitest, Testcontainers (Postgres 17 + Redis 7.2), Playwright, contract tests from legacy responses | decided (D-037) | Real DB and Redis for the send pipeline (FE-1 "test coverage seen") | Jest |

### 3.1 ORM (D-019, decided: Drizzle). Reasoning kept for the record

| Criterion | Drizzle | Prisma |
|---|---|---|
| Raw SQL the pipeline needs (claim `UPDATE ... WHERE status='queued' RETURNING`, batched `UPDATE ... FROM unnest(...)`, `INSERT ... SELECT` anti-joins, `COPY`) | `sql` template tag in the same typed query builder; results typed by hand | `$queryRaw`/`$executeRaw` work but are untyped; batched updates usually end up raw anyway |
| Migrations | Generated **SQL files** we edit freely: monthly partitions with pg_partman, partial indexes, grants and default privileges, `autovacuum` per table | Prisma schema can't express table partitioning or pg_partman. Those need hand-edited SQL migrations next to a schema that doesn't know about them, so drift checks fight us |
| Runtime in BullMQ workers | Thin layer on node-postgres. We size the pool exactly (infra-expert: about 10 per task, no Proxy) | Own connection management and query engine. Pool sizing is per client instance; long-lived workers are fine but there is more to tune |
| Transactions | Plain interactive transactions on the pg client; advisory xact locks inline | Interactive transactions have default timeouts; fine but needs care for 1M-row imports in chunks |
| Testcontainers | Run SQL migrations programmatically against the container | `prisma migrate deploy` against the container; also fine |
| Legacy data import (SA-5) | Same pg driver for `COPY` streams and typed inserts | Import scripts would mostly bypass Prisma with raw SQL |
| Maturity / DX | Younger; pin versions | Mature; Studio, strong CRUD DX; useSend uses it (`reference/usesend/apps/web/prisma/schema.prisma`) |

Recommendation: **Drizzle.** Most of the critical code is SQL-shaped, the schema needs partitioning
from day one (infra-expert IE-4 #5), and the worker pools must be small and predictable. Prisma is the
better choice only if the team values CRUD ergonomics over control of the hot path. In that case,
expect a raw-SQL module for the send pipeline either way.

## 4. Components and service boundaries

One codebase (pnpm workspaces), **two deployables** (ADR 0002): `api` and `worker`. The worker image
runs as two ECS services (infra-expert): **`worker-send`** (BullMQ `send` queue) and **`worker-jobs`**
(BullMQ `jobs` queue + SQS event consumer). A 1M-row import or export can't starve sending, and the
IAM grants stay narrow. The same image also runs a fourth ECS service, **`unlock`**, for Singpass-verified email only: it
alone holds the Singpass client keys and `Decrypt` on the message key (ADR 0006 §5).

```mermaid
flowchart TB
  subgraph API[api - Express 5, ALB + regional WAF<br/>also serves the static web SPA]
    httpOfficer[Officer routes<br/>cookie session]
    httpPublic[Public API /v1<br/>API key, sync transactional]
    httpCitizen[Citizen routes<br/>unsubscribe, one-click,<br/>attachments]
  end
  subgraph CIT["unlock - same image, ALB paths /p, /p/*, /.well-known/jwks.json"]
    open[Singpass login,<br/>open message, ADR 0006]
  end
  subgraph WS[worker-send]
    send[send queue<br/>Pro groups per run<br/>global limiter]
  end
  subgraph WJ[worker-jobs]
    jobs[jobs queue: import, materialise,<br/>export, digests, notify, key expiry,<br/>redaction, sweeper, reconciler,<br/>audit export]
    ingest[SQS consumers<br/>SES events, scan results]
  end
  pg[(Aurora PostgreSQL 17<br/>writer + reader)]
  redis[(ElastiCache Redis OSS 7.1<br/>then Valkey after Q-017<br/>BullMQ, sessions, OTP, rate limits)]
  sqs[[SQS provider-events + DLQ]]
  s3[(S3: uploads, attachments,<br/>exports, audit Object Lock)]
  sm[(Secrets Manager)]
  ses[SES v2]
  sns[SNS topic]
  gd[GuardDuty Malware<br/>Protection, attachments bucket]
  cf[CloudFront files.<br/>uploaded images]
  guide[CloudFront guide.<br/>docs site, own docs bucket]

  API --> pg & redis & s3 & sm & ses
  CIT --> pg & redis & sm
  CIT --> kmsk[("KMS singpass keys<br/>key account")]
  jobs --> kmsk
  send --> redis & pg & ses
  jobs --> redis & pg & s3 & ses
  ses --> sns --> sqs --> ingest --> pg
  cf -- images/ --> s3
  s3 --> gd -- "scan result, SQS scan-results" --> ingest
```

### 4.1 Modules and ownership

| Module | Owns | Responsibilities | Main legacy reference |
|---|---|---|---|
| `identity` | `users`, `api_keys`, `feature_flags`; Redis `sess:*`, `otp:*` | OTP + one.gov.sg login for any `.gov.sg` address (D-052), sessions, API keys, flags (F-01, F-02, F-04, F-70) | `legacy/backend/src/core/services/auth.service.ts`, `one-gov-sg.service.ts`, `api-key.service.ts` |
| `campaigns` | `campaigns`, `email_templates`, `singpass_messages` | Drafts, templates, preview, test send (re-test required after the message changes, D-022), schedule, rename, delete, duplicate, BCC me, Singpass-verified email (ADR 0006) (F-10..F-25, F-28, F-40, F-44, F-46) | `legacy/backend/src/core/routes/campaign.routes.ts`, `legacy/backend/src/email/` |
| `uploads` | `files`; Redis `rl:files:*` | Officer image and attachment uploads (S-036, S-138): presign, scan result, signature check, `/a/:id` (F-22; `notes/system-architect-wave3-uploads.md`) | `legacy/backend/src/core/middlewares/file-attachment.middleware.ts` |
| `notifications` | — (markers on `campaign_runs`, `campaigns`, `api_keys`) | Completion and failed-start emails, the BCC me copy, API key expiry reminders (S-058, S-035, S-081; `notes/system-architect-wave3-actions.md`) | `legacy/worker/src/core/loaders/message-worker/index.ts`, `legacy/sst/packages/functions/src/cron-jobs/api-key-expiry/` |
| `recipients` | `mailing_lists`, `mailing_list_members`, `imports`, `import_rows`, `suppressions`, `suppression_policy`, `email_blacklist` | Import, validation, dedupe, lists, unsubscribe, blacklist (F-30..F-33, F-54..F-56, M-01) | `legacy/backend/src/core/services/upload.service.ts`, `parse-csv.service.ts`, `unsubscriber.service.ts` |
| `delivery` | `campaign_runs`, `deliveries`, `delivery_events`, `campaign_stats_shards`; queue `send` | Materialise, send, stop/halt, stats, export, retention (F-15, F-48..F-52, G-03) | `legacy/docs/sending.md`, `legacy/worker/src/core/loaders/message-worker/` |
| `transactional` | `transactional_emails`, `transactional_email_recipients`; Redis `rl:*` | Transactional email API (F-72), idempotency | `legacy/backend/src/email/routes/email-transactional.routes.ts` |
| `providers` | SES client; SES limiter for non-campaign mail; the one sender address (config) | Sending from one Postwoman address with the officer's display name and reply-to (D-052); custom From (F-80) is post-MVP | `legacy/backend/src/email/services/email-template.service.ts` |
| `admin` | `audit_log` | Audit (8.3). Admin console, banners and announcements (G-02, F-91, F-92) are post-MVP (D-052) | `legacy/backend/src/core/services/` |
| `templating`, `theme` (libraries) | — | Byte-compatible port of legacy templating + XSS options (F-23) and the email theme (F-24, F-81). Fallback values (`{{name|there}}`, S-038, D-025) are additive syntax outside the parity port, **built** (66f2f6b, D-160): `TemplateClient.parseTemplate` reads them; a field used only with a fallback is not a required field of the message; fallbacks work in text only, and one in an `href` or `src` is a test and send blocker (`fallback_in_attribute`), not stripped (`KEYWORD_REGEX` in `xss-options.ts` keeps it), except a fallback holding a quote, `<`, `>`, backtick or brace, which the save still strips because it can't sit safely in an attribute (D-162). The officer's own CSV columns are all kept on `import_rows.params`, so a fallback-only field still takes the file's value when the column exists. Built in 66f2f6b7, 18175b40, 3ff87ed3, 2e959fa1, c80448bf, 36ea83a9 (drift-checked at SA-72). Every legacy template renders byte-identical. The port pins `cheerio 1.0.0-rc.10` and `xss 1.0.13`, because later cheerio serialisers change output bytes (FE-2 E2). **Built so far (S-030):** `packages/templating` has `XSS_EMAIL_OPTION` (legacy + D-048 `th` spans + D-068 no `url(` in styles), `filterXSS`, `replaceNewLinesAndSanitize` and `parseTemplate` (variables only) on `xss@1.0.13` and `mustache@4.2.0` as legacy; the api and the web editor import the same client. **Built in Sprint 5:** `template()` (with legacy's pre/post-processing, `_url`/`_link` links, empty for missing fields, a missing `recipient` throws; legacy's test cases ported byte for byte) on the subpath `@postwoman/templating/template`, the only place cheerio `1.0.0-rc.10` is loaded; field lookup is a `Map`, so `{{constructor}}` with no such column renders empty (a deliberate, tested departure from legacy's plain object). The citizen email theme (S-034, D-072, D-085) on `@postwoman/templating/theme`: `renderEmail({ subject, previewText, body, fromName, unsubLink, assetOrigin })` → `{ subject, html, text }`, table layout and inline styles, system font stack, gov.sg masthead always on (every sender is `.gov.sg`, D-085; legacy `legacy/backend/src/email/services/email.service.ts:95-96`), preheader = officer preview text else the body's first 200 characters cut on a word boundary (legacy `legacy/shared/src/theme/index.ts:33-43`), body inserted as sanitised and everything else escaped once, the subject reduced to one plain line for the SES header, and a text part. Neither subpath is imported by the web app (D-075 budget test checks). The image-host filter comes with S-033 | `legacy/shared/src/templating/`, `legacy/shared/src/theme/` |

Web UI stack (`apps/web`, Sprint 4): React 19 + react-router 8 SPA on **shadcn/ui + Tailwind CSS v4** (D-070, no
SGDS). shadcn components are copied into `apps/web/src/components/ui/` (one `cn()` in `src/lib/utils.ts`), built on
Radix (`radix-ui`) with `class-variance-authority`, `clsx`, `tailwind-merge` and `lucide-react`; Tailwind and its
Vite plugin are build-time only. The Postmark tokens (D-071, `ux/visual-design.md`) live in
`apps/web/src/styles/globals.css`. Fonts (Inter, Fraunces) are self-hosted woff2 from `@fontsource-variable`, with CSP
`font-src 'self'`. The TipTap editor keeps its own tested controls, styled with the tokens (D-074), and stays a
lazy chunk. Budgets enforced by `apps/web/e2e/editor.spec.ts` (D-075): home JS < 150 kB gzip, CSS < 15 kB gzip,
fonts < 150 kB (home JS 145.0 kB at sprint end; further growth needs the PM's OK). Locally Vite serves the SPA and
proxies `/api`; the image serves it from the api (S-014, 4.2).

Campaign page (Sprint 5, D-090, D-093..D-096), replacing the four-step wizard: `/campaigns/:id` is one page with four
sections (To, From, Message, Test), each with a status (`done`, `todo`, `busy` "Checking…", `fix`), a summary and one
action, a live preview beside them, and Send/Schedule in the header (unavailable with a reason; until S-052a, "Sending
arrives in a later release.", D-096 (2)). `/campaigns/:id/message` (subject, optional preview text and the lazy
editor) and `/campaigns/:id/to` (upload and review) are full-width routes; the old wizard paths redirect. From edits in
an inline accordion with an explicit Save through the same versioned message save (D-095); Test is a dialog. **One
source per fact:** `CampaignLayout` holds the draft (incl. `lastTest`) and one `useRecipients()` (polls while a file is
checked), and one `blockersFor()` call (`apps/web/src/campaigns/blockers.ts`) gives every section flag, every summary,
the Send and Test reasons; the only client-side extra input is the From accordion's unsaved state. The client's
blockers use the same checks as the server: `parseTemplate` over subject + preview text + body (loaded lazily) and the
shared `normaliseEmail` from `packages/contracts`; a missing-field blocker compares the current message's fields with
the ready import's columns, so editing a field out takes effect without refetching a 1M-row review. The preview is the
server's `renderEmail` output loaded as its own document into `<iframe sandbox="">` (4.2, 8.2).

Conventions: every module write method takes a transaction handle (`tx`), so callers compose
multi-module writes (e.g. audit + action) in one transaction (FE-2 C7). Each module declares its tables
in its own `schema.ts`; a `schema.ts` may import another module's `schema.ts` only to declare a foreign
key (lint-enforced, S-003). Queries still go through the owning module's `index.ts`.

### 4.2 HTTP surface

Express 5 (D-037). Every route is declared through one helper, `route({ method, path, auth, access, body, query, params, handler })`:
- Zod schemas for `body`/`query`/`params` are run by a validation middleware. Failures use the legacy
  celebrate error shape on `/v1` (FE-2 D3): 400 `{ code: 'api_validation', message }`; a malformed
  body is 400 `{ code: 'malformed', message }`; anything unexpected is 500 `{ code: 'internal_server', message }`
  (`legacy/backend/src/core/loaders/express.loader.ts`, `legacy/backend/src/core/errors/rest-api.errors.ts`).
  Officer `/api` routes use the same `{ code, message }` envelope; validation errors there may add
  `fields: [{ path, message }]` for forms. `/v1` never gets `fields`.
- `auth` (`session` | `apiKey` | `public`) and `access` (the `canAccess` policy) are required fields.
- A test fails if any route is registered without schemas or an access policy, or if any `app.use()`
  handler is not a router or explicitly marked as app-wide middleware (`middleware()`). That is how
  "validation on every route" is enforced, now that there's no schema-first framework.
- Express 5 forwards rejected promises from async handlers to the error middleware, so no wrapper is needed.
- Logging is pino-http with redaction of `authorization`, `cookie`, request bodies, and query strings
  on citizen routes (8.2).
- There is no OpenAPI generation (D-037). The public `/v1` contract is pinned by contract tests built
  from legacy responses (FE-1 10; `bruno/postman-email`), and by written API docs.


- Officer routes `/api/...`: cookie session, **SameSite=Lax** + custom-header CSRF check on every
  state-changing request. Strict would drop the cookie on the one.gov.sg callback, which is a
  top-level cross-site navigation (FE-2 D1). As built (S-010/S-011, `apps/api/src/route.ts`, `auth.ts`):
  - `route()` rejects any non-GET `/api/` request without `x-postwoman-csrf: 1` (403 `csrf`), before
    auth, so the pre-session OTP routes are covered too. `/api` answers no CORS preflight, so another
    site can't send the header. The SPA's one fetch helper (`apps/web/src/api.ts`) always adds it.
  - `auth: 'session'` routes resolve the session and load the user from the writer on every request; a
    missing or `disabled_at` user ends the session (401; D-058). `touch` (default true) slides the idle
    timeout; `touch: false` for requests that aren't officer activity.
  - Auth routes: `POST /api/auth/otp`, `POST /api/auth/login`, `GET /api/auth/session` (the timeout
    poll, `touch: false`), `POST /api/auth/session` ("Stay signed in", and the D-059 activity ping),
    `POST /api/auth/logout` (this session only; no "sign out everywhere", D-076), `GET /api/auth/config` (public;
    `CONTACT_URL` for the login page, D-058). Logout is POST only (legacy used GET,
    `legacy/backend/src/core/routes/auth.routes.ts:149`).
  - Activity (D-054 (3), D-059): the SPA sends `POST /api/auth/session` on `keydown`/`pointerdown`, at most
    once every 5 minutes. Autosave and polling don't count. Session responses carry
    `X-Session-Idle-Expires-At`/`X-Session-Absolute-Expires-At` (the page corrects for clock skew from
    `Date`) and `Cache-Control: no-store`.
  - After a 401 the SPA goes to `/login?next=`; `next` is kept only if `new URL(next, origin)` has the
    same origin (a prefix check is bypassed by `/%09/evil`, SA-15 F20).
  - `trust proxy` = `TRUST_PROXY_HOPS` (1 in AWS, required in production), so `req.ip` is the client
    for per-IP limits and audit rows.
- Campaign and recipient routes (all `auth: 'session'`, `ownCampaign`, drafts only for writes, writer reads; as built
  Sprint 3-5, `apps/api/src/campaigns.ts`, `recipients.ts`):
  - `POST`/`GET /api/campaigns`, `GET /api/campaigns/:id` (incl. `lastTest { status, sentAt, to, rowNo }`, never the
    hash), `PUT …/message` (partial fields incl. `previewText`; returns the new version and `testStatus`),
    `PUT …/name` (rename, D-096: same version check, audited).
  - `GET …/preview?rowNo=` (JSON: subject, preheader, html, row) and `GET …/preview.html?rowNo=&v=` (the same email as
    a document for the iframe, with its own CSP, 8.2); both `touch: false`, `no-store`; a non-receiving row 404s.
  - `POST …/test-send` (6.2 "Test send").
  - `POST …/send { version, sendWithoutTest? }` (S-052a, D-106, `apps/api/src/send.ts`, `campaigns/send.ts`): 202 `{ runId, status, startedAt }`;
    404, then 409 `already_sent`, `version_conflict`, `send_blocked` (`blockers`, incl. `not_allowlisted` with `count`),
    in that order (6.1 step 3). `GET …/run` (run status and counts, 5.1; `touch: false`; 404 before a send).
  - `POST …/upload` (presigned PUT, 6.1), `POST …/imports` (completion: creates the import, enqueues the job),
    `POST …/imports/:importId/dismiss` (sets a failed replacement aside, checked against the campaign, D-087),
    `GET …/recipients` (import state, the "N checked so far" poll, `touch: false`), `GET …/recipients/review`,
    `GET …/recipients/rows` (pages of receiving rows; `q` = exact address or row number over every row with its
    status, D-088), `GET …/recipients/download?kind=` (streamed CSV, formula cells prefixed with `'`),
    `PUT …/recipients/settings` (`keepDuplicates`).
  - Wave 3 (SA-68, D-164; `apps/api/src/campaigns.ts`, `run.ts`): `DELETE /api/campaigns/:id` (204; 409 `not_deletable`
    for scheduled or sending, `still_stopping` while a stop job runs; under the flip lock, then the campaign, then the run);
    `POST …/duplicate { name? }` (201, "Copy of …" cut to 100; copies kind, the template fields and a Singpass campaign's expiry choice, D-203);
    `PUT …/bcc { bccMe }` (drafts, no version bump); `PUT …/name` in every non-deleted state (D-164 Q-A6, amends D-096);
    `POST …/resume { includeUnconfirmed? }` also retries a `sent` campaign (409 `nothing_to_retry`, `report_deleted`).
  - Uploads (SA-67, `apps/api/src/files.ts`): `POST …/files { kind, filename, size, contentType }` (row `pending`, audit
    `file.uploaded`, presigned PUT with length and type signed; 429 over 100 images, 20 attachments or 1 GiB per officer per
    24 h) and `GET /api/files/:fileId` (`ownFile`, `touch: false`, the editor's 2 s poll while `pending`).
- `GET /api/auth/config` (public) also returns `guideUrl` = `GUIDE_URL` (the landing page's Guide link, S-100; the officer nav's
  Guide link comes with S-101, todo); the worker uses the same key for the key-expiry email's `${GUIDE_URL}/api/keys/#rotate` link (D-206).
- The built web app (S-014, `apps/api/src/spa.ts`): mounted after helmet and every router, before the JSON 404:
  `express.static` then a GET/HEAD fallback to `index.html`; `/api`, `/v1`, `/assets`, `/email` and `/health` never
  fall back. `/assets/*` (hashed) `public, max-age=31536000, immutable`; everything else `no-cache`; `/email/*` (the
  crest) also `Cross-Origin-Resource-Policy: cross-origin` so mail clients and the sandboxed preview can load it. CSP
  adds `connect-src 'self' <uploads origin>`, the origin taken at startup from a real presigned URL. In production the
  api refuses to start without the build. Client routes (`apps/web/src/routes.tsx`): `/` shows the landing page to a
  signed-out visitor (S-100, its own lazy chunk and stylesheet) and sends an officer to `/campaigns`; an unknown path
  renders `NotFound` and a render or loader error renders the root `errorElement` `ErrorPage` (both exist; S-101's nav
  and its acceptance are still todo), so the SPA fallback never
  shows a blank page. The landing art and the sending loop (S-064) are hashed `/assets` SVGs in `<img>` with still twins
  in `<picture>`, so they add no CSP change; the sending loop (`apps/web/src/campaigns/Ride.tsx`) runs only while sending
  and the last refresh worked, with a visible Pause (D-198).
- Docs site (S-103, todo; planned as `apps/docs`, Fumadocs static export): not served by the api. S3 + CloudFront on `guide.<app host>`
  (D-163, infra.md); the app only links to it through `GUIDE_URL`.
- Public API `/v1/...` (`Authorization: Bearer`): legacy paths and JSON shapes for `/v1/transactional/email`
  and the email campaign routes are kept (F-72, F-75; FE-1 10), **including the legacy validation error
  body shape** (celebrate/Joi errors, `legacy/backend/src/core/loaders/express.loader.ts`; FE-2 D3).
  API-driven campaigns get the D-008 review defaults automatically: dedupe on, invalid and suppressed
  rows skipped, counts in the response (D-029). SMS, Telegram and GovSG paths return `410 Gone`,
  pointing to the sunset notice.
- Citizen routes, all on Postwoman's own hostname: `/unsubscribe?t=` and one-click `/unsubscribe/one-click?t=`
  (**acts on POST only**; a GET shows the page and changes nothing, so link scanners can't unsubscribe
  people; FE-2 D2), and attachment links `/a/:id` (S-036, SA-67 §6: no file name in the path; 302 to a 5-minute
  presigned GET as an `application/octet-stream` download only for a `ready` row, `no-store`; `pending` or unknown 404, any
  other state 410). Uploaded images are not served by the app: CloudFront on `files.<app host>` (`FILES_PUBLIC_ORIGIN`)
  serves `images/<uuid>.<ext>`, gated by the scan tag in the bucket policy (D-163). Rate-limited per IP. No legacy
  paths are served (D-045).
- Singpass-verified email, served by the **`unlock` service** (same image, ALB path rules; ADR 0006 §5, §6), plain HTML
  pages: `GET /p?id=` (login page, identical for every id; with a citizen session, the message or "This message wasn't
  sent to this Singpass account"), `POST /p/login` (PAR, 303 to Singpass), `GET /p/callback`, `POST /p/logout`,
  `GET /p/test` (test-email target), `GET /.well-known/jwks.json`. The id is never in a path. Replaces the password
  unlock (`/p` page, `POST /api/protected/kdf|unlock`, SA-66 §6; D-177). The api serves none of these.
- **No provider callbacks** (SES via SQS only).

### 4.3 Local stack (docker-compose, D-018)

fullstack-engineer owns `docker-compose.yml`, and it is authoritative (D-026). This section mirrors the
file as built through Sprint 5 (S-002, S-014, S-040):

| Service | Image | Purpose |
|---|---|---|
| `postgres` | `docker/postgres` (Postgres 17 + pg_partman 5) | App DB; `initdb.d` creates the two users and installs pg_partman (D-046) |
| `redis` | `redis:7.2`, `--maxmemory-policy noeviction` (switch to `valkey/valkey:8` together with prod after Q-017) | BullMQ Pro, sessions, OTPs, rate limits |
| `s3`, `s3-init` | SeaweedFS (D-041; replaces MinIO) | Buckets `uploads`, `attachments`, `exports`, `audit`; `-s3.allowedOrigins=http://localhost:5173,http://localhost:3000` for browser PUTs |
| `ses` | fake SES v2 server from `packages/testkit` | Accepts `SendEmail`, stores and lists messages. **With S-060:** emits only the prod event set (Delivery, Bounce, Complaint, Reject, DeliveryDelay, Open) as SNS raw-delivery bodies to `sqs`, and forces bounce, complaint and throttle per address |
| `sqs` | ElasticMQ | `provider-events` queue + DLQ (stands in for SNS -> SQS) |
| `migrate` | app image | One-shot: migrations as `migrator_user`, then the dev seed |
| `api` | app image | Express 5; serves the built SPA on `:3000` (S-014); `S3_ENDPOINT=http://s3:8333`, `S3_PRESIGN_ENDPOINT=http://localhost:8333`, `SES_ENDPOINT=http://ses:8005` |
| `worker` (or `worker-send` + `worker-jobs` under the `split-workers` profile) | app image, `--role=all\|send\|jobs` | `all` locally; `send` and `jobs` are the two ECS services in AWS |
| `web` | Vite dev server | Proxies `/api` to `api` |

Not emulated: GuardDuty (with `SCANNER=fake`, refused in production, worker-jobs tags each new object and sends a
GuardDuty-shaped event to an ElasticMQ `scan-results` queue, so the real result path runs; EICAR is a threat), one.gov.sg (OTP login only), Secrets Manager
(env vars locally). The app image build needs the BullMQ Pro token as a BuildKit secret mount, never a
copied `.npmrc` (FE-2 A7); pnpm 11 reads its auth line from user-level npmrc, not the repo `.npmrc`.
infra.md §12 matches this list.

## 5. Data model

Postgres 17. `snake_case`, `bigint` identity ids starting at 1, UUIDs for Singpass-verified messages and
attachments, `timestamptz`. The database starts empty: no legacy ids, offsets or mapping tables (D-045).
Since S-008 the schema starts from one squashed migration, `packages/core/src/db/migrations/0000_init.sql` (D-054 (1)), and later changes are drizzle-kit migrations on top: `0001_campaign_version` (Sprint 3), `0002_imports_s3_key`, `0003_recipients`, `0004_malformed_csv`, `0005_test_send`, `0006_preview_text` (Sprint 5), `0007_send` (run `import_id`, `recipient_count`, `progress`, `progress_at`), `0008_campaign_runs_index` (`campaign_runs(campaign_id)`) (Sprint 6), `0009_campaign_runs_latest_idx`, `0010_suppression`, `0011_run_control` (wave 1), `0012_lists`, `0013_schedule`, `0014_api_keys_transactional` (wave 2), `0015_protected` (later undone), `0016_files` (S-036, S-138), `0017_retry_notifications` (S-035, S-056, S-058, S-081), `0018_drop_protected` (S-149), `0019_singpass` (S-150), `0020_singpass_opens` (S-151, `unlock_user` grants) (wave 3 and E14). Owner-scoped tables carry `owner_user_id`
plus a nullable `team_id` reserved for G-01 (D-014). All access checks go through `canAccess(user, resource)`.

```mermaid
erDiagram
  users ||--o{ api_keys : owns
  users ||--o{ mailing_lists : owns
  users ||--o{ campaigns : owns
  mailing_lists ||--o{ mailing_list_members : contains
  mailing_lists ||--o{ suppressions : "scope = list"
  users ||--o{ suppressions : "scope = officer"
  campaigns ||--o| email_templates : has
  campaigns }o--o| mailing_lists : "targets (or one-off import)"
  campaigns ||--o{ imports : "one-off CSV"
  imports ||--o{ import_rows : rows
  campaigns ||--o{ campaign_runs : "initial + retries"
  campaign_runs ||--o{ deliveries : "one per recipient"
  deliveries ||--o{ delivery_events : "SES events"
  campaigns ||--o{ campaign_stats_shards : "16 counter shards"
  campaigns ||--o{ singpass_messages : has
  users ||--o{ files : uploads
  campaigns ||--o{ files : "uploaded from"
```

### 5.1 Tables (MVP)

Identity
- `users(id, email unique lowercase, rate_limit_per_s default 10, created_at, disabled_at)`, created on first
  successful OTP. Login accepts an address only if its domain is exactly `gov.sg` or ends in `.gov.sg`,
  checked on the normalised domain part (so `evilgov.sg` and `gov.sg.example.com` fail) (D-052; legacy
  matched a `domains` whitelist, `legacy/backend/src/core/models/user/user.ts`).
- Redis (S-010/S-011, `packages/core/src/identity/`): no key holds a raw session id or email.
  - `sess:<sha256(id)>` hash `{u, c, s}` (user, created, last seen). The id is 256 random bits in the
    host-only cookie `__Host-pw_sess` (`HttpOnly; Secure; SameSite=Lax; Path=/`, no `Domain`, no `Max-Age`;
    legacy shared `.postman.gov.sg`, `legacy/backend/src/core/config.ts:861`). **30-minute idle**, capped at
    **12 hours from login** (D-034); the warning before the 12-hour limit has no extend button (D-054 (6)).
    Login always issues a new id and deletes the one the browser sent (legacy didn't rotate on OTP login,
    `legacy/backend/src/core/middlewares/auth.middleware.ts:92`).
  - No per-user session index (D-076 removed "sign out everywhere"). A session ends by logout, idle or the
    12-hour limit; to cut off an officer, ops sets `users.disabled_at`, which every request checks (D-058).
  - `otp:<sha256(email)>` hash `{mac, tries, created}`: HMAC-SHA256 with `OTP_HMAC_KEY` (its own secret, api
    only) over email and code, compared with `timingSafeEqual`. Legacy rules: 8 chars from a 32-char
    alphabet, 4 tries, 10 min, 30 s resend (`legacy/backend/src/core/services/auth.service.ts:25-37`). Lua
    scripts spend a try before the compare and consume only the compared code, so parallel guesses can't
    share a try (legacy read, compared and wrote back, `auth.service.ts:249-262`).
  - Rate limits (D-054 (2), D-056), fixed windows, `INCR` and TTL in one script: per IP 100 sends and 200
    verifies per 15 min; global 3,000 sends per 10 min; per email 5 sends and 10 failed verifies per hour
    (across codes). Order: per-IP, domain rule, resend wait, global, per-email, so made-up addresses create no
    per-email keys. Keys: `rl:otp:send:ip:<ip>`, `rl:otp:verify:ip:<ip>`, `rl:otp:send:email:<hash>`, `rl:otp:fail:email:<hash>`, `rl:otp:send:global`. Every limiter 429 (not the resend-wait 429) logs an
    EMF `rate_limited` metric by limiter (`ip`/`email`/`global`); each send logs `otp_sent` (infra §7).
  - Normalised email (trim, lower-case, one `@`, ASCII) is the key for all of the above and `users.email`.
  - Known: anyone who knows an officer's address can block their sign-in for up to an hour with the per-email
    limits (flagged to the PM at SA-15; a side effect of D-054 (2)). A Redis failover may drop sessions and OTPs; officers log in again.
- `api_keys(id, user_id, label, client_id unique, secret_hash, last_five, valid_until NOT NULL, notification_contacts[], last_used_at, deleted_at)`.
  Wave 2 (SA-61 §3, D-155): `valid_until` = created + 6 months; soft delete; `last_used_at` at most once a minute; no scopes.
  Keys are `pw_<clientId>_<secret>`, looked up by `client_id` and verified against `secret_hash` (SHA-256 of a 256-bit secret).
  `reminded_days` (`0017`, 28|14|3|1) is the last expiry reminder stage sent, so a missed day sends the current stage late
  and a re-run sends nothing twice (S-081, SA-68 §8).
- `feature_flags(key, scope 'global'|'user', scope_id, value jsonb)` replaces `user_experimental` (F-04).

Campaigns
- `campaigns(id, owner_user_id, team_id, name, kind 'standard'|'singpass', status 'draft'|'scheduled'|'sending'|'stopped'|'halted'|'sent',
  target_type 'list'|'import', mailing_list_id null, bcc_me bool, scheduled_at, last_test_sent_hash, last_test_sent_at, last_test_to text[], last_test_row_no, keep_duplicates bool default false, **version int default 1**,
  **updated_at**, **sent_at null**, deleted_at, redacted_at, schedule_failed_notified_at, singpass_retention_days, singpass_opened_count, created_at)`.
  Wave 3 (SA-68, `0017`): `deleted_at` is set by Delete; every officer read filters it, redaction does not (a deleted
  campaign's recipients still go after 30 days, a deleted draft's on the next night; D-164). `bcc_me` is read when sending
  starts (one copy, 7.2). `schedule_failed_notified_at` marks the "scheduled send didn't start" email (15 minutes late,
  D-164 Q-A3). `singpass_opened_count` (`0020`) keeps the final opened count after delivery data goes (D-191). Index `(owner_user_id, created_at DESC) WHERE deleted_at IS NULL`
  serves the list (S-020); filters and the sent sort run over one officer's rows, which stay small.
  `sent_at` is set when the first run starts (S-05x), so the list can sort by sent without joining runs.
  **Draft writes use a version check (S-023, decided at SA-17):** every draft write (rename, message
  autosave) sends the `version` it last read; `UPDATE … SET …, version = version + 1, updated_at = now()
  WHERE id = $id AND owner_user_id = $user AND deleted_at IS NULL AND version = $version RETURNING version`.
  No row and the campaign exists for that owner: 409 `version_conflict` with the current version, and the
  page says the draft changed in another tab and offers to reload. No row otherwise: 404. A retry whose
  first attempt did land gets a 409; the client then reads the draft and, if it already equals what it
  sent, takes the new version silently. Last-write-wins is rejected: two tabs would silently drop edits.
  As built (S-021/S-023/S-030, `packages/core/src/campaigns/index.ts`, D-064, D-067):
  - Create: name trimmed, 1-100 characters (D-065; legacy allowed 255), `kind`, status `draft`, `target_type`
    `import`; the campaign, an empty `email_templates` row with `reply_to` = the officer, and `campaign.created`
    in one `withTx`.
  - The message save (`PUT /api/campaigns/:id/message`, partial fields) runs the conditional `UPDATE` on
    `campaigns` (also `status = 'draft'`; a non-draft is 409 `not_editable`), then the template update, in
    one transaction. Drafts take any value (D-067): NUL is stripped (Postgres `text` can't hold it), the
    body is sanitised with the shared allowlist, the subject with `replaceNewLinesAndSanitize`, CR/LF in
    `from_name` become spaces, `reply_to` is trimmed and lower-cased with blank meaning the officer. Problems
    (empty after sanitising, invalid reply-to, sender-name characters, template syntax) are blockers on
    Review, never save errors. Caps: body 1,000,000 characters, subject 1,000, from name 200.
  - The client keeps unsaved edits in `sessionStorage` as `{ version, edits }` under
    `pw:draft:<userId>:<campaignId>` (never `localStorage`), cleared once saved and on sign-out; restored
    edits are sent with their stored base version, so a newer save elsewhere gives the conflict panel.
    One save in flight; auto-retry only for network errors, 5xx and 429.
  There is no `cancelled` status: cancelling a schedule returns the campaign to `draft` (S-054; UX has
  no cancelled state). `last_test_sent_hash` is `sha256(JSON.stringify(['v2', subject, previewText ?? '', fromName,
  replyTo || officer email, bodyHtml, sorted attachment sha256s]))` over the **stored template fields** (not the
  rendered email), computed only on the server by `campaigns.messageHash` (SA-23 P-7, D-090 adds preview text).
  `testStatus` compares it with the current draft (`none` | `current` | `changed`); send is blocked unless `current` or the officer confirms sending without a current test (D-106: `sendWithoutTest`, below)
  (D-022, D-034). `last_test_sent_at`, `last_test_to` (addresses SES accepted) and `last_test_row_no` are display only
  (P-15), written in the same transaction as the hash and the audit row. `keep_duplicates` is set by
  `PUT …/recipients/settings` as an absolute value, drafts only, without the version check or a version bump (a bump
  would give another tab a false autosave conflict; SA-23 P-2). Rename (`PUT …/name`, D-096) is version-checked,
  bumps the version and writes `campaign.renamed`.
- `email_templates(campaign_id, subject, preview_text, body_html, from_name, reply_to, params[])`. Mail goes from the one
  Postwoman sender address with `from_name` as the display name and `reply_to` defaulting to the officer (D-052);
  recipients see "<from_name> via Postman" (D-066, as legacy `legacy/backend/src/email/services/email-template.service.ts:186-207`).
  `params` is derived on the server from the stored subject, preview text and body (D-091), never taken from the client;
  unparseable templates give `[]`. `preview_text` (D-090, D-091) is optional plain text: NUL stripped, whitespace and
  line breaks collapsed, blank stored as NULL, at most 200 characters as typed; it may use fields, filled per recipient
  with `template()` like the subject, and a blank result falls back to the automatic preheader.
  The From header is built by `providers.buildEmail` (6.2).
  No agency logo in MVP (the logo part of S-034 is below the cut line).
- `imports(id, campaign_id | mailing_list_id, s3_key unique, etag, filename, status 'processing'|'ready'|'failed'|'superseded',
  row_count, invalid_count, duplicate_count, columns text[], empty_counts jsonb, error, created_at)`. `error` is a closed
  set: `no_recipient_column`, `no_rows`, `too_many_rows`, `file_too_large`, `missing_file`, `not_utf8`,
  `malformed_csv`, `internal` (D-084 (4), D-087 (4)). `columns` (normalised headers) and `empty_counts` (per column,
  over non-invalid rows) make the field check a lookup that follows message edits (D-083 (1)). No stored blacklist or
  unsubscribe counts: those are joined live (6.1). A campaign uses its newest `ready` import; a newer one `processing`
  blocks test send and send, and a failed replacement leaves the ready one in use (SA-23 P-14).
- `import_rows(import_id, row_no, recipient_normalised, params jsonb, problem null|'invalid'|'duplicate', reason)`.
  `row_no` is the spreadsheet row (header = 1, blank lines counted, a quoted multi-line cell is one row; D-083 (2),
  SA-23 P-13). `reason` (`invalid_email` | `missing_recipient` | `field_count`) is set exactly when `problem = 'invalid'`.
  The check still allows `blacklisted`/`unsubscribed`, but nothing writes them.
- `singpass_messages(id bigint, link_id uuid, first_opened_at, campaign_id, import_id, row_no, id_mac bytea, mac_key, enc_v, ciphertext bytea, wrapped_key bytea,
  expired_at, created_at)` (ADR 0006 §3; replaces `protected_messages`, D-177, D-178; migrations `0018` (kind swap, S-149) and `0019` (the table, S-150)).
  One KMS data key per message (context: the internal `id` only), AES-256-GCM with an AAD binding `id`, `link_id` and the MAC; `id_mac` is a KMS HMAC of the normalised NRIC/FIN; no
  recipient address, no NRIC/FIN, no Singpass identifiers. Written by `jobs:import` from the browser-built
  `recipient,nric,message` file, whose object is deleted when the import ends. `campaigns.kind` is `'standard'|'singpass'`;
  a Singpass campaign carries `singpass_retention_days` (30, 90, 365, 730) and always uses `target_type='import'`
  (no NRIC lists, D-024's rule kept).
- `files(id uuid, owner_user_id, campaign_id, kind 'image'|'attachment', original_name, content_type, size 1..50 MiB, s3_key unique,
  status, status_at, created_at)` (`0016`; replaces the never-written `common_attachments`; SA-67 §9). `status`:
  `pending` → `ready` | `infected` | `unsupported` | `scan_failed` | `wrong_type` | `abandoned`, or `removed` by ops; every state
  but `pending` is final, and the scan handler updates only `WHERE status = 'pending'`. Only `ready` (clean scan **and** a
  matching file signature) is usable. Keys are `images/<uuid>.<png|jpg|gif>` and `files/<uuid>` in the attachments bucket,
  never the file name. Files are kept (D-164 Q-U3): delete and duplicate never touch them; a duplicate references the same
  URLs. Test and send are blocked while a referenced file is `pending` (`file_checking`) or not `ready` (`file_unusable`,
  including another officer's file as `not_found`). `messageHash` does not hash files: each upload is a new URL in the body.

Lists and suppression (ADR 0003; scopes per D-022)
- `mailing_lists(id, owner_user_id, team_id, name, member_count, version, columns, empty_counts, updated_at, created_at, deleted_at)`.
  Wave 2 (SA-59, D-155): members change only through a checked upload or paste applied as add (merge), replace (exact) or
  remove, each one transaction with `version` checked; a list campaign's members are copied into a **snapshot import**
  (`imports.source_list_id`) at send start, so materialise, Resume, the report and redaction treat it as a CSV campaign
  with the list scope.
- `mailing_list_members(list_id, recipient_normalised, params jsonb, added_at, source_import_id)`, PK `(list_id, recipient_normalised)`.
- `suppressions(id, scope_type 'list'|'officer', scope_id, recipient_normalised, source_campaign_id, reason null,
  via 'link'|'one_click', created_at, digest_sent_at, lifted_at)`. Partial
  index on `(scope_type, scope_id, recipient_normalised) WHERE lifted_at IS NULL`. The reason is
  optional and asked for after the unsubscribe (D-022).
- `suppression_policy(campaign_target_type, records_scope, enforced)`. **Seeded by migration; no admin UI
  in MVP; changes go through an audited migration** (D-033; admin UI is S-093, P2). Defaults:
  `list -> list` and `import -> officer`, both enforced. The scopes don't cross (D-022).
- `email_blacklist(recipient_normalised pk, reason 'hard_bounce'|'complaint'|'manual', source_event_id, created_at)`. Global; includes complaints (D-006).

Sending
- `campaign_runs(id, campaign_id, kind 'initial'|'retry', status 'materialising'|'running'|'stopped'|'halted'|'done', import_id, chunk_count, recipient_count, progress, progress_at, materialised_at, finished_at, include_unconfirmed, notified_at, bcc_copy_sent_at, created_at)`, indexed on `campaign_id`.
  Wave 3 (`0017`, SA-68): `include_unconfirmed` is the retry's opt-in, stored so a re-run materialise picks the same rows;
  `notified_at` marks the completion email (partial index `WHERE notified_at IS NULL`); `bcc_copy_sent_at` marks the one
  BCC me copy (initial run only). The migration marks both on runs that already existed, so the deploy emails nobody.
  `import_id` is the import the run sends (picked by the send route, never "the newest ready" again); `recipient_count`
  is the rows materialised (the denominator for counts); `progress`/`progress_at` are the reconciler's probe (6.5).
  `created_at` is every delivery's `queued_at` (6.1 step 3). As built in Sprint 6 (D-098): campaigns go `draft` →
  `sending` (send route) → `sent` (run `done`); runs go `materialising` → `running` → `done`, or `materialising` →
  `done` when nobody is eligible at materialise (the campaign ends Sent with 0, D-101 (5)). Stop, halt, schedule, Resume
  and retry came later (6.2, SA-68 §6).
- `deliveries(id, campaign_id, first_run_id, active_run_id, chunk_no, import_row_no, recipient, params jsonb, status, attempt,
  lease_until, provider_message_id, error_class, error_code, error_detail, queued_at, sent_at, delivered_at, opened_at)`,
  **partitioned monthly by `queued_at`** (pg_partman). `queued_at` is set once, when the initial run
  materialises, and never changes, so retries never move rows between partitions.
  - **One row per recipient for the life of the campaign** (FE-2 C2). A retry or resume does not
    insert rows. It sets `active_run_id` to the retry run, renumbers `chunk_no`, and moves the
    eligible rows back to `queued`.
  - Uniqueness is `UNIQUE (first_run_id, import_row_no, queued_at)`, not on the recipient (FE-2 C1).
    Duplicates are removed at materialise when dedupe is on (the D-008 default). The officer's
    "keep duplicates" opt-out then works without breaking the key.
  - At most 3 indexes (IE-4 #5): PK `(id, queued_at)`, `(active_run_id, chunk_no)`, and the unique
    key. `status` is not indexed, and `fillfactor=85`, so status updates can be HOT.
  - Status: `queued -> sending -> accepted -> delivered | opened | bounced | complained | rejected | failed`,
    plus `unsent` (held by stop/halt), `skipped_blacklisted`, `skipped_unsubscribed`, `invalid`, `unconfirmed`.
- `delivery_events(provider_event_id, occurred_at, delivery_id, transactional_id, type, raw jsonb)`,
  **partitioned weekly by `occurred_at`** and dropped after 30 days. Unique `(provider_event_id, occurred_at)`.
  `delivery_id` and `transactional_id` have **no FK**: `deliveries` is partitioned (an FK would need
  `(id, queued_at)`), events can outlive redacted rows, and weekly drops must not cascade.
- `campaign_stats_shards(campaign_id, shard 0..15, counters...)`. Writers pick a random shard and
  batch their increments per chunk or SQS batch. Reads sum the shards. This removes the hot stats row
  (IE-4 #3, FE-2 C3). **As built (SA-30 P-9, `packages/core/src/delivery/stats.ts`):** each column counts the
  campaign's rows *now* in that status. Every statement that changes `deliveries.status` passes the old and new status
  of the rows it actually changed (`RETURNING`) to `applyStatusDeltas`, which adds +1 new / −1 old on one random shard
  in the same transaction, so a replay can't double count; a single shard may go negative, only sums are read.
  `queued` and `sending` aren't counted: "not finished" = `campaign_runs.recipient_count` − the counted sum. The run
  status read (`GET /api/campaigns/:id/run`, `delivery/run-status.ts`) is the latest run plus the 16 shard rows, on the
  writer, never `deliveries`. A retry run's `recipient_count` is the campaign total (D-147), so these reads stay right.

Transactional
- `transactional_emails(...)` and `transactional_email_recipients(email_id, email, kind 'cc'|'bcc', error_code)`,
  with the same fields as `legacy/backend/src/email/models/email-message-transactional.ts` (subject, body, from and
  reply_to in `params`, as legacy, which the API returns), plus `body_deleted_at`, `api_key_id`, `idempotency_key` and
  `request_hash`. Subject and body are removed from `params` after 30 days (D-022, D-155 Q-A3; SA-61 §4.10).
  A request `from` other than the Postwoman sender gets legacy's 400 `invalid_from_address` (D-052;
  `legacy/backend/src/core/errors/rest-api.errors.ts`); a display name is allowed.
- `Idempotency-Key` is stored on the row: unique `(user_id, idempotency_key)`, with the request hash; a replay returns the
  row's outcome (SA-61 §4.5). Postgres, not Redis: Redis has no AOF here, and a forgotten key would email a citizen twice.

Admin
- `audit_log(id, at, actor_user_id, actor_api_key_id, actor_ip, action, resource_type, resource_id, details jsonb)`, insert-only (8.3).

### 5.2 Retention, partitioning, vacuum

- **Users and extension (D-046, replaces the role part of D-040).** The environment provides two login
  users: `migrator_user` (owns the schema, runs migrations) and `server_user` (api and every worker).
  Postwoman creates no roles and sets no `ALTER ROLE` defaults. pg_partman is not a trusted extension, so
  `CREATE SCHEMA partman` + `CREATE EXTENSION pg_partman` (v5) + `migrator_user`'s partman grants need
  `rds_superuser` once per environment: **the human runs that short script as the master user** (D-051,
  D-050 path B; it also grants `migrator_user` `CREATE` and `TEMPORARY` on the database). Migrations assume
  it has run. Aurora PG 17.10+ ships pg_partman 5.4.3, so the v5 syntax holds; after an engine upgrade that
  ships a newer pg_partman, the human runs `ALTER EXTENSION pg_partman UPDATE`. Locally, `/docker-entrypoint-initdb.d` (and the Testcontainers
  setup) creates the two users and runs the same script. Everything else is in migrations run as
  `migrator_user`: tables, the `ops` schema, `create_parent`, and the `server_user` grants (8.2) with
  `ALTER DEFAULT PRIVILEGES IN SCHEMA public` (no `FOR ROLE`), so partitions created later by maintenance
  are covered too (infra.md §4.3, §9).
- **Partition maintenance:** premake ≥ 3 monthly `deliveries` and ≥ 4 weekly `delivery_events`
  partitions, with `infinite_time_partitions = true` on both, so premake counts from now() and not from the
  newest row (otherwise a quiet stretch sends inserts to the default partition; infra-expert IE-10). An hourly
  BullMQ job scheduler in worker-jobs (same heartbeat alarm as other jobs, 7.2) calls
  `ops.run_partition_maintenance()`, a `SECURITY DEFINER` function owned by `migrator_user` with a fixed
  `search_path` and `SET lock_timeout = '5s'` that only calls `partman.run_maintenance()` (partition DDL
  must not queue behind a long transaction and block every insert; a timed-out run retries next hour).
  `server_user` gets `EXECUTE` on it and no DDL of its own. It wraps the function, not
  `run_maintenance_proc()`, because a `SECURITY DEFINER` routine can't run transaction control. Not
  pg_cron: one scheduler, no parameter-group restart. Default partitions are kept, so an insert never
  fails at send time; alarms fire when the furthest-ahead partition is fewer than 2 intervals away or a
  default partition has rows (infra.md §7). Per-table storage parameters for `deliveries` go on a
  template table created by the migration **before** `create_parent` (passed as `p_template_table`),
  because template changes only reach children created afterwards. Maintenance always runs on the writer.
- **Redaction (F-52, D-022): delete, not null.** A nightly `jobs:redaction` deletes `deliveries`
  and `import_rows` for campaigns whose last run finished more than 30 days ago
  (the S3 import CSV is already gone: `jobs:import` deletes it when the import ends, `import.ts:371,381`). Counts survive in `campaign_stats_shards`. Export is refused afterwards, as
  in legacy (`legacy/backend/src/core/middlewares/campaign.middleware.ts#isCampaignRedacted`). Empty
  monthly partitions are dropped (typically after 2-3 months) (IE-4 #5).
- `singpass_messages` are not touched by the 30-day redaction. They expire after the campaign's
  `singpass_retention_days` (30 days, 90 days, 1 year default or 2 years, changeable until sending starts; D-186 replaces D-049; ADR 0006 §7): a nightly job nulls
  `ciphertext` and `wrapped_key` and sets `expired_at`; the tombstone is deleted a year later.
- Transactional bodies: 30 days. `delivery_events`: weekly partitions dropped after 30 days. `audit_log`: per government retention (infra.md placeholder: 2 years in S3, 1 year in the DB).
- Vacuum: per-table `autovacuum_vacuum_scale_factor=0.01` on `deliveries`, a parameter group per
  infra.md, `REINDEX CONCURRENTLY` only when the bloat alarm fires (not scheduled). **No long transactions**: imports
  commit in chunks, and exports use keyset pagination in short transactions, never a long cursor (IE-4 #6).
- DB connections: no RDS Proxy. Two pools per task (`DB_POOL_MAX` 10, `DB_READ_POOL_MAX` 5), 10 s
  connect timeout, TCP keepalive, idle-client errors logged at warn without the URL. Transaction-scoped
  `pg_advisory_xact_lock` is the default (IE-4 #1, which was about RDS Proxy pinning; there is no Proxy). **One
  exception (IE-21):** `jobs:import` holds a session lock `pg_try_advisory_lock(4001, importId)` on one dedicated pool
  client for the whole run, so a stalled-job redelivery can't run the same import twice at once; it is released in
  `finally`, or by Postgres when that connection drops (the run then aborts at its next chunk). **Timeouts per service, via the `DB_OPTIONS` config key**
  (passed as `options` to both pools; required in production; the URLs can't carry `options`, D-053),
  not `ALTER ROLE`, since one user serves every service: `api` and
  `worker-send` statement 30 s, lock 10 s, idle-in-transaction 60 s, transaction 60 s; `worker-jobs`
  5 min / 10 s / 60 s / 10 min; `migrate` lock 10 s, idle-in-transaction 60 s. The parameter group also
  sets `idle_in_transaction_session_timeout = 60s` as a safety net (infra.md §3, §9).

### 5.3 Legacy "managed lists": what they were and why M-01 differs

Legacy added `lists` in 2022 (`legacy/backend/src/database/migrations/20220916073818-create-lists.js`).
It held only `s3key, etag, filename, channel`, shared via `user_lists` (`20220916073818-create-userlists.js`),
plus a campaign flag `should_save_list` (`20221005155310-add-should-save-list-col.js`). So a list was
a saved CSV to reuse, with no members and no suppression. All three were dropped on 2023-07-10
(`20230710095720-remove-managed-list.js`). The same day `managed_list_campaigns` was created with an
unlinked `managed_list_id` (`20230710101423-create_managed_list_campaigns.js`). No code uses it.
**The repository does not record why lists were removed** (shallow clone, no design doc), and we don't
guess. M-01 is a different feature: real members and enforced suppression (ADR 0003).

### 5.4 Writer and reader (D-046)

The app gets a writer URL and a read URL: Aurora's cluster (writer) endpoint and its reader endpoint
(D-051). The reader endpoint spreads connections across the Aurora replicas, which read the same shared
storage, so lag is normally well under a second but is not zero; the rules below assume it can be
seconds. Locally and in tests both URLs point at the same Postgres, so the code path is the same
everywhere. **The default is
the writer**; a query uses the reader only if it is on the left-hand list. Once a request or job has
written, the rest of it stays on the writer.

| On the **reader** (seconds of lag are fine) | On the **writer** (read-your-writes or correctness) |
|---|---|
| Campaign list, mailing-list index and member pages, suppressed-recipients pages | Anything in a write transaction, and every read after a write in the same request or job |
| Delivery report and list exports (keyset pages; retry a page on a replica conflict, SQLSTATE 40001) | Campaign detail and editor load, including the autosave version check (S-023) |
| Stats and progress dashboards (`campaign_stats_shards` sums) | Campaign status, send/schedule/stop/resume state, and the test-send gate (`last_test_sent_hash`) |
| Audit-log queries for support | Recipient review counts once an import flips to `ready` (the officer goes straight from upload to review) |
| Candidate scans by digest and reminder jobs (their per-row writes go to the writer) | Login (`users`), API-key lookup (a revoked key must fail at once), `canAccess` ownership checks |
| | Send pipeline: materialise (`eligible_recipients()` must see an unsubscribe made seconds ago), claims, run-status checks, result writes, reconciler, sweeper, event ingest |
| | Citizen routes: unsubscribe, one-click, Singpass-verified open, attachment scan check |
| | Transactional API, including `GET /v1/transactional/email/:id` (integrators poll right after `POST`) |
| | Redaction and partition maintenance |

Prod has at least one Aurora replica at the writer's instance class (it is the failover target), with an
alarm when `AuroraReplicaLag` > 2 s for 5 minutes. A reader query can still be cancelled by a replay
conflict (SQLSTATE 40001): export pages run in short transactions and a cancelled page is retried; the
related parameters stay at their defaults (infra.md §9). Where there is no replica (dev, staging), the
reader endpoint connects to the writer, so there is no fallback code. After a
failover the reader endpoint can briefly point at a different instance; the pools reconnect.

In code (`packages/core/src/db/client.ts`), `createDb(config)` returns `db` (writer, typed `DbWriter`) and
`dbRead` (reader, plain `Db`); it refuses to start without `DATABASE_READ_URL`. `migrate` and the seed use
`createWriterDb`. Writes and `withTx` take `DbWriter`, so passing the reader is a type error. Module read
methods that may use the reader take the handle as a parameter, so the choice is visible at the call site.
The reader pool adds `-c default_transaction_read_only=on`, so a write sent to it fails with 25006 locally
too, where both URLs reach the same server.

## 6. Sending at scale

### 6.1 Flow

1. **Recipients.** Pick a list or upload a CSV. The CSV goes by presigned PUT, capped at **1M rows
   (D-022) and 200 MB**. 200 MB is about 200 bytes per row at the cap, enough for wide personalisation
   (legacy nginx allowed 51 MB; IE-1 9). `jobs:import` streams it, normalises headers as legacy does
   (FE-1 2.1), validates with one email validator (FE-1 3.1), and flags invalid and duplicate rows
   (blacklisted and suppressed are joined live at review and send). It writes `import_rows` in **chunked transactions** keyed by
   `import_id`, then flips `imports.status` to `ready` (and the previous import to `superseded`) in
   one small transaction. That gives atomic visibility without a long transaction (IE-4 #6). Concurrent
   uploads each get their own job (`jobId = import-<importId>`) and are ordered by `pg_advisory_xact_lock` on the
   flip, where the newest import wins (FE-1 2.5, D-084 (6)).
   **As built (S-040, Sprint 5; `packages/core/src/recipients/import.ts`, infra.md §1.1, D-082):**
   - Upload: `POST …/upload` with `{ filename, size }` (`size` 1..200 MiB; 0 bytes is 400 `empty_file`) returns a
     presigned PUT for `campaigns/<id>/<uuid>.csv`, valid 300 s, with `Content-Length` signed so S3 enforces the
     cap. The browser PUTs, then `POST …/imports { key, filename }` (key must be under that campaign) creates the
     `imports` row `processing` and audits `campaign.recipients_imported` in one transaction, then adds the job
     after commit; if `add` throws, the import is failed `internal` and the route returns 503. The api never reads
     the bucket (no `s3:GetObject`); the worker checks the object.
   - Job: `jobId = import-<importId>` (a per-campaign id would make BullMQ drop a second upload made while the first
     runs, D-084 (6)), data `{ importId }`, 5 attempts with backoff, `removeOnComplete: true`, `removeOnFail
     { count 1000, age 7 d }`. The run holds the import's session lock (5.2); an import no longer `processing` is
     done without reading S3; a `processing` one deletes its partial rows and starts over. After the last attempt
     the import is failed unless a live run holds it.
   - Parse: S3 stream → strict UTF-8 decode (`not_utf8`) → csv-parse (records over 1 MB or an unclosed quote:
     `malformed_csv`); headers as legacy (lower-cased, BOM and zero-width characters removed,
     `legacy/backend/src/core/services/parse-csv.service.ts:40-46`); only `recipient` is required (D-083 (1)); NUL
     stripped; one validator `normaliseEmail` (ASCII dot-atom; stricter than legacy's send-time
     `validator.isEmail`, `legacy/worker/src/core/loaders/message-worker/email.class.ts:132-134`); a wrong column
     count is an invalid row (D-084 (2)); stops past 1,000,000 rows (`too_many_rows`).
   - Write: one `jsonb_to_recordset` INSERT per 10,000 rows, each its own transaction with the `row_count` progress
     (the "N checked so far" poll reads Postgres, never BullMQ). Then one window `UPDATE` marks second and later
     occurrences of an address among valid rows as `duplicate` (with `enable_nestloop = off`, because a new import
     has no statistics; 1M rows in about 8 s). Then the flip under `pg_advisory_xact_lock(4002, campaign_id)`: a
     newer import of the campaign wins whichever finishes first, older ones become `superseded`. The CSV is deleted
     after the commit; rows of superseded and failed imports are deleted in 10k batches. Measured: 1M rows in about
     12 s, the import's own memory growth about 25 MB whatever the size (R9).
   - Carried to S-052a: the flip doesn't re-check that the campaign is still a draft.
2. **Review (D-008)** with counts and samples. Dedupe defaults on. Test send, recommended: without a current test the
   officer must tick an acknowledgement in the confirm dialog (D-106, amending D-022's "re-test required"). The confirm dialog shows name, count and file (D-009).
   **As built (S-041):** one classification query (`recipients.classifiedRows`, `review.ts`) over the ready import:
   `invalid` > `blacklisted` (live join on `email_blacklist`) > `unsubscribed` (live join on the officer-scope
   `suppressions` the `suppression_policy` enforces for imports, ADR 0003) > `duplicate` > `ok`. The review tiles,
   lists, find, downloads and the test-send row all read it, and `eligible_recipients()` (step 3) will be
   `ok`, plus `duplicate` when `keep_duplicates`; so tiles add up to the row count and match what will be sent. All
   review reads are on the writer (5.4).
3. **Materialise** (`jobs:materialise`, added after the send transaction commits, whether Send now or a scheduled start,
   `jobId = materialise-<runId>`). In chunked `INSERT ... SELECT` transactions it writes `deliveries`
   from `recipients.eligible_recipients(campaign, at)`. That function belongs to the `recipients`
   module, so `delivery` never reads recipient tables directly (FE-2 C6). It returns the ready import
   or the list members, minus `email_blacklist` and the campaign's enforced `suppressions` scope at
   that moment (ADR 0003), with duplicates removed unless the officer opted out. It assigns `chunk_no` (C = 50 rows per chunk),
   then `addBulk`s the `send` jobs and sets the run to `running`.
   **Scheduled start (S-054, SA-60, D-155):** no per-campaign delayed job. A `scheduled-sends` job scheduler polls every
   15 s for `status = 'scheduled' AND scheduled_at <= now()` (database clock) and starts each due campaign through the same
   transaction as Send now, so Postgres is the only record of a schedule and Redis loss or a worker restart loses none.
   Cancel and reschedule are status writes under the same locks. One lock order on every path: flip lock `(4002,
   campaign)`, campaign, list, run, deliveries.
   **As built (S-052a, Sprint 6; `packages/core/src/campaigns/send.ts`, `delivery/materialise.ts`; SA-30 P-2..P-5):**
   - The send route runs in one transaction: `pg_advisory_xact_lock(4002, campaign)` (the import flip's lock, so a
     flip and a send are serialised, and the flip now refuses a campaign that isn't a draft), then the campaign row
     `FOR UPDATE`; then 404, `already_sent` (one-shot, as legacy `canSendCampaign`), `version_conflict`,
     `send_blocked`. The blockers are one server function shared with test send (`campaigns/blockers.ts`); send adds
     "a file is always needed", nobody receives, `test_needed`/`test_changed` (dropped only when the body has
     `sendWithoutTest: true`, the dialog's acknowledgement, D-106; every other blocker still blocks, and a body
     without the flag, such as an old tab's, still gets them), and the allowlist count (8.2). Then the
     run (`materialising`, `import_id`), the campaign `sending` with `sent_at`, and `campaign.send_started` (8.3).
     The materialise job is added after commit; if that fails the route still answers 202 and the reconciler re-adds it.
   - `recipients.eligibleRecipients` is the Review classification (`ok`, plus `duplicate` with keep-duplicates), live
     at materialise. Batches of 10,000 rows, each its own transaction under the run row's lock (a redelivered job
     waits its turn), keyset on `row_no`; `chunk_no = (recipient_count + row_number − 1) / C` with the running total
     kept on the run, so chunks stay continuous across a restart; `queued_at` = the run's `created_at` for every row
     (one partition; a repeated batch hits the unique key). Measured: 1M-row file in 11.1 s. Job options: 5 attempts,
     backoff, `removeOnComplete` and `removeOnFail: true`. `SEND_CHUNK_SIZE` (C, default 50) must divide 10,000.
4. **Send** (6.2). 5. **Events** (6.4).
6. **Finish:** when no row of the run is `queued` or `sending`, the run is `done` (as built: the send job checks the
   16 shard rows after each chunk and runs the finish transaction once everything is counted; the reconciler also
   can, 6.5), and the officer **always** gets a completion email (S-058, built in wave 3: the `notify` job every 60 s finds runs `done`
   or `halted` with `notified_at` null and campaigns still `scheduled` 15 minutes late, sends under the session lock
   `(4003, 0)`, then marks; owner only, never on the officer's own Stop; SA-68 §7, D-164) (D-022; legacy sent it only for scheduled or halted campaigns,
   `legacy/worker/src/core/loaders/message-worker/index.ts#sendFinalizedNotification`).

### 6.2 Send queue (BullMQ Pro)

API names below were checked by fullstack-engineer against the BullMQ / BullMQ Pro docs (FE-2 review).

- **Job = chunk** `{runId, chunkNo}`, `jobId = send-<runId>-<chunkNo>`. **BullMQ custom job ids must
  not contain `:` and must not be all digits** (FE-2 A1). Jobs are added with `addBulk` after the
  materialise commit. A 1M-recipient campaign is 20,000 jobs. **`removeOnComplete: true`** and a
  bounded `removeOnFail` on every queue keep memory flat under `noeviction` (infra-expert), and let
  the reconciler re-add the same `jobId` later (FE-2 A2).
- **Group = campaign run** (`group: { id: runId }`). Pro groups are served round-robin, so a small
  campaign isn't stuck behind a 1M one. Legacy was FIFO (`legacy/backend/src/database/migrations/20221116075840-update-get-next-job.js`).
- **SES account rate (D-028).** `usable = 0.9 × account quota`. The `send` queue's global limiter is
  `0.8 × usable / C` jobs per second: at a 500/s quota, 7 jobs/s of 50 after rounding down, 350/s (D-103). Every other
  SES call (transactional, test sends, OTP, digests, completion emails) shares the Redis bucket
  `rl:ses:other` at the remaining 90/s. **Built (Sprint 5, D-079, `packages/core/src/providers/mail.ts`):** a Lua
  token bucket in one hash `rl:ses:other` (`tokens`, `ts`), refilled at `SES_OTHER_RATE_PER_S` (default 90) on
  Redis `TIME`, capacity one second, `PEXPIRE` 10 s on every call (no key without a TTL under `noeviction`); a
  caller takes one token per message, waits up to 2 s, then gets 503 `ses_busy` with `Retry-After: 1` and logs a
  `ses_busy` EMF count (limiter `ses_other`). A token bucket rather than a 1 s window, because a window edge would
  allow 2 × 90 in one second on top of 360/s of campaigns (SA-23 P-10). OTP and test sends go through it; OTP takes
  its token after its own limiters, and a failed send deletes the stored code. The split is static because BullMQ's limiter can't borrow
  idle headroom. That's accepted (under-send, `legacy/docs/sending.md`). **Confirmed by the FE-47 spike (SA-31,
  `notes/fullstack-engineer-s052-spike.md`, bullmq-pro 7.49):** the queue-level `limiter` counts grouped jobs across
  every group and every worker (one Redis key), so every worker-send task sets
  `limiter: { max: floor(0.8 × 0.9 × quota / C), duration: 1000 }` from the same config value (7 jobs/s, 350 msg/s
  at a 500/s quota: `floor` under-sends by 10/s rather than overshoot). It is a fixed 1 s window: all 7 jobs start at
  the window edge, so pacing inside the job (step 3) is required, not optional.
- **SES client: `maxAttempts: 1`** (FE-2 A4). AWS SDK v3 retries by default up to 3 attempts and
  treats `ECONNRESET`, `ETIMEDOUT` and `TimeoutError` as retryable. For a non-idempotent `SendEmail`
  that is a hidden double-send. All retry decisions go through our error classes (7.1). Keep-alive
  agent with `maxSockets` of about 100. Built for non-campaign mail (`new SESv2Client({ maxAttempts: 1 })`).
- **One mail builder** (`providers.buildEmail`, Sprint 5): From is always the `MAIL_FROM` address (bare,
  exactly `info@mail.postman.gov.sg`, D-099) with the display name "<from_name> via Postman" (D-066), or "Postman" for OTP mail;
  control characters become spaces, ASCII names are quoted with `"` and `\` escaped, others are RFC 2047 UTF-8
  B-words of at most 75 characters split between characters; reply-to, subject, HTML and text in UTF-8. The send
  pipeline reuses it.
- **Test send** (S-050, `packages/core/src/campaigns/test-send.ts`, `POST …/test-send`): body `{ version, to[1..5],
  rowNo? }`; addresses through `normaliseEmail`, de-duplicated; the draft at that `version` (else 409
  `version_conflict`; the client saves pending edits first); the same blockers as Review (409 `test_blocked` with
  codes); fields filled from a receiving row read on the server (default the first; a message with no fields needs no
  file, D-086). Then the officer's limit: **20 test emails per rolling hour** (D-084), a sorted set
  `rl:test:user:<id>` of random members scored by Redis `TIME`, all-or-nothing in one Lua script with `PEXPIRE`, 429
  with `Retry-After` and `retryAt`, limiter `test_send`. One SES message per address through `rl:ses:other`, rendered
  by the same chain as the preview (`template()` → `renderEmail` with the test unsubscribe link
  `${APP_ORIGIN}/unsubscribe/test`, as legacy `legacy/backend/src/core/services/unsubscriber.service.ts:71-73` →
  `buildEmail`); tags carry no address; no `deliveries` row. If at least one address was accepted, the hash, the
  P-15 display columns and the `campaign.test_sent` audit row are written in one transaction; if none were, nothing
  is written (503 `test_send_failed`, with `Retry-After: 1` when SES was busy). Legacy sent one address filled from
  the first row, with no limit (`legacy/backend/src/email/services/email.service.ts:46-73, 216-227`).
- **As built (S-052a/b, Sprint 6; `apps/worker/src/send.ts`, `packages/core/src/delivery/send.ts`):** chunk jobs carry
  `{ runId, chunkNo }`, `group: { id: runId }`, 3 attempts with exponential backoff, `removeOnComplete` and
  **`removeOnFail: true`** (a kept failed job would stop the reconciler re-adding its id; failures are the `job_failed`
  metric). Limiter `max = floor(72 × SES_MAX_SEND_RATE / (100 × C))` per 1,000 ms, at least 1: 7 jobs/s = 350/s at
  500/s (D-103). `SEND_JOB_CONCURRENCY` 12 per task (D-104), `SEND_INFLIGHT_PER_JOB` 10, keep-alive `maxSockets` =
  their product. SES client `maxAttempts: 1`, connect timeout 3 s, request timeout 15 s with `throwOnRequestTimeout`
  (without it `@smithy/node-http-handler` 4.x only warns and a hung call never ends). Every message uses the test-send
  chain (`campaigns.themedFor` → `buildEmail`), tags `delivery_id`, `run_id`, `kind=campaign`, `ConfigurationSetName`
  = `SES_CONFIGURATION_SET_TRACKING`. Until S-070 the unsubscribe link is the `${APP_ORIGIN}/unsubscribe/test`
  placeholder with no List-Unsubscribe headers (D-098 (5)); the allowlist (8.2) keeps those off citizens. Measured
  locally (FE-51): 100k at 349/s clean; with a throttle and a `SIGKILL` mid-chunk, 0 duplicates, 0 failed, and only the
  killed job's 7 claimed, unsent rows `unconfirmed`.
- **Processing a job** (safe under BullMQ's at-least-once redelivery):
  1. If `campaign_runs.status <> 'running'`, complete the job without sending.
  2. Claim: `UPDATE deliveries SET status='sending', attempt=attempt+1, lease_until=now()+'180 s'
     WHERE active_run_id=$1 AND chunk_no=$2 AND status='queued' RETURNING id, attempt, recipient, params`.
     A redelivered job gets only rows still `queued`. The 180 s lease is longer than an Aurora failover (IE-4 #2).
  3. Send row by row with bounded concurrency, **paced**: send *i* of a chunk starts no earlier than
     `i × 1000 / C` ms after the job starts (20 ms at C = 50), so a chunk spans about a second (SA-31). Re-check the run status
     every 10 messages. Check the allowlist (8.2; a refused row is `failed`, `error_class = 'not_allowlisted'`,
     never sent). Render (templating, theme, opaque v2 unsubscribe link and RFC 8058 headers from S-070) and
     call `SendEmail` with `EmailTags` `delivery_id`, `run_id` (values `[A-Za-z0-9_-]`, FE-2).
  4. Classify each outcome (7.1) and write all results in **one batched, forward-only UPDATE**:
     `... FROM unnest(...) WHERE d.id = u.id AND d.status IN ('sending','unconfirmed') AND d.attempt = u.attempt`
     (FE-2 A8). A late or duplicate writer can't overwrite a newer state. Stats-shard increments go in
     the same transaction. As built: every row the write may touch is locked first in id order (as the event ingest
     locks them, so they can't deadlock); an `ambiguous` call is written `unconfirmed` here at once (D-104 (4a));
     the write retries through a database failover for up to 120 s with the results in memory (IE-26), except on
     SQLSTATE classes 22, 23 and 42.
  5. **On a throttle, a stop, or a not-sent transient error mid-chunk:** in one transaction, set the
     rows that were **not attempted**, plus those that came back **throttled or not-sent**, back to
     `queued` (`WHERE status='sending' AND attempt=$n`). Rows already accepted keep their result. Then:
     - throttle: `worker.rateLimit(ms)`, then `throw Worker.RateLimitError()`, so the job is retried
       without counting as a failure (FE-2 A3);
     - account blocked (as built): pause the `send` queue (ops resume it), then the same `rateLimit` +
       `RateLimitError`, so the job waits in the paused queue;
     - not-sent transient: throw a normal error; the job retries with backoff and claims only `queued` rows. On the
       job's last attempt (`job.attemptsMade + 1 >= attempts`; BullMQ counts finished attempts) those rows are
       `failed` instead (SA-30 P-7); a throttle never counts as an attempt;
     - stop: complete.
     Re-claimed rows pass through the limiter again, so retries never bypass the SES rate (FE-2 2.3).
- **Stop sending (G-03, D-022; D-147, design in `notes/system-architect-wave1-engine.md`).** Stop is accepted only when the
  run is `running` (409 while materialising). In one transaction the run becomes `stopped` with `stopped_at` and the
  campaign `stopped`. In-flight chunks stop at their next status check, about 200 ms (step 3). A result write that
  finds the run no longer `running` writes **`unsent`** where it would have requeued. A `stop-<runId>` job runs
  `deleteGroup(runId)`, marks every remaining `queued` row `unsent`, sweeps expired leases to `unconfirmed`, and sets
  `finished_at` once nothing is `queued` or `sending`; the reconciler re-adds it if lost. **Resume = retry** (wave 3: also from `sent`, for `failed` and `unsent` rows plus `unconfirmed` when the officer opts in; never `rejected` or anything SES accepted; SA-68 §6): a new `retry`
  run, allowed once `finished_at` is set and before redaction, takes the `unsent` + `failed` rows (`unconfirmed` excluded,
  D-022). It re-checks the blacklist and suppressions (`skipped_*`), sets the rest's `active_run_id`, renumbers chunks,
  sets them `queued`, then enqueues fresh jobs under the new run's group. Its `recipient_count` is the campaign total. The
  old group is never resumed (FE-2 A2). **Auto-halt (F-48)** is the same path with status `halted`, set by the system
  (6.4). The officer sees it on the status page; an email waits for S-058 (D-147 (5)).

Why no ops table: legacy copied rows into `*_ops` tables to keep the working set small
(`legacy/docs/sending.md`). Here the working set is the BullMQ chunk jobs. `deliveries` is touched only
by `(active_run_id, chunk_no)` lookups, and partitions bound its size. There is no copy-back step that can
lose updates (FE-1 5.1; SA-1 section 6 on `log_job_email`).

### 6.3 Capacity

- Assumptions (infra-expert, pending Q-012): SES 500/s, 5M/day; design target 1M recipients, which
  takes about 48 min at 350/s (D-103). worker-send tasks: one task with 12 concurrent jobs carries the full 350/s (FE-51: about 0.3 of a core, under 300 MiB), min 1, max 8.
- Per message: one insert, two batched updates and 1-3 event updates. That's about 1-1.5M event
  updates per 500k campaign, batched per SQS receive by the ingest.
- Ceiling: the SES quota. Above about 5,000/s, raise C, add tasks, and sub-partition `deliveries` by hash.

### 6.4 SES events

- Config set event destinations: **Delivery, Bounce, Complaint, Reject, DeliveryDelay, Open**. Not
  Send: the message id comes from the API response (IE-4 #7). Legacy subscribed to Send (`legacy/README.md`).
- SNS -> SQS with **raw message delivery**. Authenticity comes from the queue policy (only the topic
  ARN may `SendMessage`) plus SSE, so there is no signature code (IE-4 #7).
- The ingest maps `mail.tags.delivery_id` / `transactional_id`, inserts `delivery_events` (dedupe on
  the event id), applies legacy precedence (FE-1 6.2: out-of-order guard; Open never overrides an
  error), and adds hard bounces and complaints to `email_blacklist` (D-006). Any event for an
  `unconfirmed` row reconciles it.
- **As built (S-060, Sprint 6; `packages/core/src/delivery/events.ts`, `apps/worker/src/events.ts`; SA-30 P-8, P-13;
  infra.md §6.1, §6.2):**
  - Four long-poll loops on worker-jobs (`SES_EVENTS_QUEUE_URL`); one transaction per receive, then
    `DeleteMessageBatch`; a failed batch is retried one event at a time; any failure of a batch is logged and the loop
    carries on (the messages come back, dedupe absorbs them). Unreadable bodies stay and reach the DLQ after 10
    receives; an unknown `delivery_id` or run is deleted with `ses_event_unmatched`; other event types are deleted.
  - SES events have no id and raw delivery drops the SNS envelope, so `provider_event_id =
    <eventType>:<mail.messageId>:<feedbackId, else the type's timestamp>` and `occurred_at` is the type's own timestamp
    (`mail.timestamp` for Reject).
  - Precedence by rank, an event only moves a row up: `sending` = `unconfirmed` = `accepted` < `delivered` < `opened`
    < `bounced` = `rejected` < `complained`; a Reject after Delivery or Open changes nothing; events for `queued`,
    `failed` or `unsent` rows change nothing and count `ses_event_unexpected_state` (a non-zero count means a call
    classed as not sent was sent). An event for a row still `sending` applies (it proves SES accepted it) and fills
    `provider_message_id` and `sent_at`; the worker's guarded result write then skips the row (P-8). Unlike legacy,
    which guarded by timestamp (`legacy/backend/src/email/utils/callback/query.ts`).
  - Rows are found through the run tag (its campaign's first run `created_at` is the rows' `queued_at`, so one
    partition) and locked in id order. `raw` keeps the event block but drops `mail.headers`, `commonHeaders`, `source`
    and `destination`. Logs carry ids, the error name and SQLSTATE, never a body.
  - Blacklist: permanent bounces from `bounce.bouncedRecipients`; complaints from `complaint.complainedRecipients`
    unless `not-spam`, including complaints with no feedback type (D-101 (4); legacy read `bouncedRecipients` for both,
    `legacy/backend/src/email/utils/callback/parsers/ses.ts:221-229`); test and OTP mail too (D-101 (3)); a
    suppression-list bounce is a `bounced` hard bounce. `normaliseEmail`, first reason wins, `source_event_id` kept.
- Auto-halt (S-057, D-147 (5)): after an ingest batch with a hard bounce commits, and in the reconciler's per-minute
  probe, a `running` run halts when **H > 10 and H × 20 > S** (more than 5%). H counts hard bounces since the run's
  baseline, from the new shard counter `hard_bounced`; `OnAccountSuppressionList` bounces are left out. S counts rows
  SES accepted since the baseline. Legacy halted at 10% over every message with a status
  (`legacy/backend/src/email/utils/callback/query.ts:139-212`); SES reviews the shared account at 5%.
- Unknown rows: deleted with a metric (as built); unreadable messages go to the DLQ.

### 6.5 Keeping BullMQ and Postgres consistent

- **Postgres is authoritative.** BullMQ jobs carry only ids. Every job is idempotent: claims check
  status, `jobId`s dedupe, and results are written in one transaction.
- **Enqueue after commit.** Materialise commits rows first, then calls `addBulk`. If the process dies
  in between, the rows are `queued` with no job.
- **Reconciler** (`jobs` scheduler, every minute, and on demand right after any resume or retry):
  for runs in `running` only, re-add `send` jobs for chunks that still have `queued` rows. This is
  safe because completed jobs are removed (`removeOnComplete`), and live jobs dedupe by `jobId`. (Scheduled starts need no
  re-creation: they are polled from Postgres, §6.1 step 3.) Finish runs with no `queued`/`sending` rows.
- **Sweeper** (every minute): `sending` rows past their lease become `unconfirmed`, never `queued`.
- **As built (S-052b, `packages/core/src/delivery/reconcile.ts`; SA-30 P-10):** one `reconciler` job scheduler on
  `jobs`, every 60 s, heartbeat after a successful tick. `status` isn't indexed (HOT), so a per-minute sweep would
  read every row of every running run; instead: (1) runs `materialising` for over a minute get their job re-added
  (over 5 minutes they count in `runs_stalled`); (2) each running run is probed through its 16 shard rows against
  `campaign_runs.progress`; only a run with no progress for 2 minutes is **stalled**, and only then is it swept
  (expired leases → `unconfirmed`, in id order, with deltas), its chunks with `queued` rows and no live job re-added
  (`getJob` first, so `reconciler_reenqueued` counts real losses), and finished if nothing is `queued` or `sending`.
  Since D-104 (4a) a live worker writes an ambiguous call `unconfirmed` itself, so the lease and the sweep only matter
  for a worker that died; such a run ends 3-5 minutes after its last send. An hourly `partition-maintenance`
  scheduler calls `ops.run_partition_maintenance()` (5.2).
- **Redis loss** (no AOF on ElastiCache; a failover can lose recently acknowledged jobs): the
  reconciler rebuilds within about a minute, and officers log in again. Nothing is lost that matters.

## 7. Failure handling and idempotency

### 7.1 Delivery guarantee (FE-1 5.1) and error classes

Classified by one pure function (`packages/core/src/delivery/classify.ts`, table-tested; SA-30 P-11 as amended at SA-33 and IE-27). Confirmed by fullstack-engineer from `@aws-sdk/client-sesv2` types: `SendEmail` has no idempotency
token. BullMQ is at-least-once. The SDK's own retries are off (`maxAttempts: 1`, 6.2). The guarantee:

> **Each delivery row gets at most one accepted SES call**, unless an officer explicitly retries rows
> marked `unconfirmed`. Rows are re-sent automatically only when SES definitely did not accept them.

| Class | Examples | Row becomes | Retried automatically? |
|---|---|---|---|
| `accepted` | 200 with `MessageId` | `accepted` | — |
| `rejected_permanent` | `MessageRejected`, `BadRequestException` | `failed` (officer can retry) | No |
| `throttled` | `TooManyRequestsException`, `LimitExceededException`, unless the message mentions the daily quota | `queued` | Yes, through the limiter (6.2 step 5) |
| `not_sent_transient` | 5xx with a response from SES; `ECONNREFUSED`, `ENOTFOUND`, `EAI_AGAIN`; the SDK's connect timeout ("did not establish a connection") | `queued` | Yes, job backoff; on the job's last of 3 attempts -> `failed` |
| `account_blocked` | `AccountSuspendedException`, `SendingPausedException`, `MailFromDomainNotVerifiedException`, `NotFoundException` (config set missing), a throttle name whose message matches `/daily/` (which exception carries it is to confirm in staging), any other 4xx from SES (e.g. `AccessDeniedException`), `CredentialsProviderError` | `queued`; the `send` queue is paused and an alarm raised | After ops clears it and resumes the queue |
| `ambiguous` | request or socket timeout after the request was written, `ECONNRESET` mid-response, anything else | `unconfirmed`, written by the worker at once (D-104 (4a)); a dead worker's rows by the sweep after the lease | **No**. Reconciled by any later SES event for the `delivery_id`; after 24 h excluded from retry by default (D-022) |

### 7.2 Other idempotency

| Operation | Mechanism |
|---|---|
| Transactional send (F-72) | Optional `Idempotency-Key`, stored on the `transactional_emails` row (unique per officer, never reused); same key with a different body returns 409; in flight returns 409, taken over as Unconfirmed after 60 s; no key keeps legacy behaviour. Synchronous like legacy (returns after SES accepts). SA-61 §4.5. |
| Send / schedule / stop | Status transitions in one transaction; a repeated click gets 409; one-shot rule (`legacy/backend/src/core/middlewares/campaign.middleware.ts#canSendCampaign`). |
| Materialise | `jobId = materialise-<runId>`; each batch under the run row's lock and guarded by run status `materialising`; unique `(first_run_id, import_row_no, queued_at)` with one `queued_at` per run. |
| Send chunk | `jobId = send-<runId>-<chunkNo>` + `queued`-only claim + forward-only result write. |
| Import | `jobId = import-<importId>` + whole-run session lock per import + chunked inserts under `import_id` + atomic status flip (newest wins). |
| SES events | `(provider_event_id, occurred_at)` built from the event (6.4), insert `ON CONFLICT DO NOTHING`, only fresh events apply; forward-only by rank. |
| Scheduled work | **BullMQ job schedulers** (one per job type; settled with infra-expert, see review log). Digests mark `digest_sent_at` per row, as legacy did (`legacy/sst/packages/functions/src/cron-jobs/unsub-digest/helper.ts`). A per-job heartbeat metric + alarm replaces Cronitor. Wave 3 (SA-68): `notify` (every 60 s) sends completion and failed-start emails and the one BCC me copy (D-164 Q-A1: the first receiving row's email rendered as a test, tag `kind=bcc_copy`, no `delivery_id`, so its events never touch a citizen's row), each **sent, then marked** (`notified_at`, `schedule_failed_notified_at`, `bcc_copy_sent_at`), so a crash repeats at most one email and Redis loss loses none; `api-key-expiry` (08:00 SGT) marks `api_keys.reminded_days` after every address is sent. Both go through `rl:ses:other` and the allowlist and carry no recipient data. |

### 7.3 Failure modes

| Failure | Behaviour |
|---|---|
| Worker task killed | BullMQ redelivers the stalled job, which skips claimed rows; those become `unconfirmed` after the lease. No dead-worker table or ECS `ListTasks` (`legacy/worker/src/core/loaders/message-worker/util/assignment.ts`). |
| Redis failover | Sending pauses briefly; the reconciler rebuilds jobs; sessions lost. |
| DB failover (Aurora: under 60 s, often under 30 s; budget 120 s) | Jobs fail and retry with backoff; the 180 s lease covers it. A pooled connection that lands on the old writer, now a reader, gets SQLSTATE `25006` (read-only transaction): treat it like a connection error, discard that client and retry, so pools heal onto the new writer. As built (S-007): the writer pool evicts a client that returned 25006, `pool.query` retries up to the pool size (every idle client may be stale), and `withTx` retries the whole transaction the same way. **`withTx(db, fn)` is the only way to start a transaction**: a lint rule (`no-restricted-syntax` on `.transaction(`) bans direct calls, which would evict but not retry and show officers 500s for the failover window. `fn` must keep non-database side effects outside, because it can run more than once. |
| Redis failover (ElastiCache) | Clients on the old primary get `READONLY`; `reconnectOnError` reconnects and resends (`packages/core/src/redis.ts`). BullMQ connections use `maxRetriesPerRequest: null`; request-path connections 1 retry, 5 s connect, 2 s command timeout, so a request fails fast. |
| SES throttling / daily quota | Limiter below quota; manual backoff on throttle; on daily quota exhaustion, pause the `send` queue and alarm. |
| Event backlog | SQS absorbs it; stats lag; alarm on queue age. |
| Malware found | The `scan-results` event sets the `files` row `infected`, audits `file.infected` and deletes every object version; `/a/:id` returns 410 and the editor shows the file as deleted. |
| Scan missing (GuardDuty outage) | A reconciler step reads the object tag for rows `pending` over 5 minutes; no result 15 minutes after the object arrived is `scan_failed` (never clean, D-163); no object an hour after presign is `abandoned`; alarms on `scan_failed` and `infected`. |

## 8. Security and audit logging

### 8.1 Authentication and authorisation

- OTP (S-010) and one.gov.sg (later story) as legacy (F-01, F-02); OTP limits, storage and session details in
  §5.1 and §4.2. Sessions in Redis, cookie `__Host-pw_sess; HttpOnly; Secure; SameSite=Lax` plus the CSRF
  header check (FE-2 D1). 30-minute idle timeout
  with a 2-minute warning, 12-hour absolute limit (D-034, to confirm against IM8); ops revokes an officer by `users.disabled_at` (D-058).
- API keys (F-70, F-71): issued as `pw_<clientId>_<secret>`, looked up by `client_id` and verified
  against `secret_hash` (SHA-256, no pepper; SA-61 §3). Legacy keys are not accepted (D-045). No scopes in wave 2: a key
  authorises `/v1/transactional/email` only; scopes wait for the campaign API (F-75).
- `canAccess` on every resource route; a test asserts that every route registers a policy (prevents
  the legacy missing cancel check, SA-1 section 6). As built (S-013, `apps/api/src/access.ts`): owner
  policies `ownCampaign`, `ownList`, `ownApiKey` check `id AND owner_user_id AND deleted_at IS NULL` on the
  writer (`DbWriter`); another officer's, a deleted and a missing resource get the **same 404** (legacy
  answered 403, `legacy/backend/src/core/middlewares/campaign.middleware.ts:230-246`). `route()` refuses at
  boot any path with `:campaignId`, `:listId` or `:keyId` unless `auth: 'session'` and a tagged owner
  policy; path ids are positive safe integers (else 400). Writes repeat the owner condition in their own
  `WHERE`. Collection routes (`POST`/`GET /api/campaigns`) filter by the session user. `team_id` joins the
  check with teams (D-014).
- Citizens (ADR 0006 §6): Singpass Login, FAPI 2.0 (PAR, PKCE S256, DPoP, `private_key_jwt`, JWE ID token, `openid-client`
  6.x), scope `openid user.identity`. State, nonce, verifier and the per-login DPoP key are sealed into the
  `__Secure-pw_spl` binding cookie (10 min); nothing the api can write to Redis is trusted. Only `account_type = standard`, `identity_coi = SG`, `acr` loa:2+, no `act` are accepted. The
  citizen session is a **sealed cookie** `__Secure-pw_cit` (Lax, host-only, `Path=/p`): AES-GCM over the identity MACs and
  expiry under `CITIZEN_SESSION_KEY`, which only the `unlock` role reads, so the api can't forge one through the shared
  Redis. 15 minutes absolute, no account. Nothing from the ID token is stored.
- Any `.gov.sg` mailbox can sign in (D-052); the OTP proves control of the mailbox, and OTP send is
  rate-limited per email and IP. There is no admin role in MVP; support actions are audited SQL by ops.
  Ops can block an account by setting `users.disabled_at`: login answers 403 and any live session ends on
  its next request (D-058).

### 8.2 Input, content, infra security (D-006)

- No public callbacks. SES events via a queue-policy-restricted SQS.
- Citizen URLs carry only opaque tokens (AES-GCM unsubscribe tokens, ADR 0003; Singpass-verified message UUIDs, in the query), never
  an email. There is no CloudFront (D-027): the SPA and API are served from the ALB in ap-southeast-1, and
  the shared logger drops query strings and the Referer header anyway (infra.md §7, §11 item 2).
- Non-prod SES: staging has SES production access for load tests, so `api` and `worker-*` enforce a
  config `recipient_allowlist` (OGP test domains, `*@simulator.amazonses.com`) in dev and staging (infra.md §2).
  **As built (D-101, `packages/core/src/allowlist.ts`, `RECIPIENT_ALLOWLIST`):** exact addresses and `*@domain` (that
  domain only), case-insensitive, or `*` alone for everyone. **Required by `api` and `worker` whenever
  `NODE_ENV=production`** (staging runs production mode too, so this fails closed); unset locally means everyone (the
  sink). Production sets `*` only once S-070 has landed, which is the D-098 (5) gate in config. Checked in three
  places: the send route refuses the whole send with `not_allowlisted` and the count (computed in the same query as
  will-receive); a test send refuses each address outside it (400, D-101 (6)); worker-send re-checks each row before
  `SendEmail`. OTP mail is not checked. `/api/auth/config` tells the page whether an allowlist is on (D-102 (4)).
- Templates: legacy XSS allowlist ported byte-for-byte (F-23), with two deliberate changes (D-048 `th` spans,
  D-068 no `url(` in styles), applied by the api on every save. The editor emits HTML already run through the
  same `filterXSS` (SA-20 J3), so the server's pass is a byte-for-byte no-op and opening a draft never looks
  like an edit; property and corpus tests prove it. **Server-side allowed-image-host check**
  (FE-1 1.7); hosts in typed config (F-99).
- CSP (helmet, `apps/api/src/app.ts`): `font-src 'self'`, `connect-src 'self' <uploads bucket origin> <attachments bucket
  origin>` (each taken from a presigned URL at startup, so it can't drift from the signed host), `img-src 'self' data:
  <IMAGE_HOSTS> <FILES_PUBLIC_ORIGIN>/`, otherwise helmet's defaults. The landing page, error page and sending animation
  need no change (same-origin `/assets`). The email preview is a separate document,
  `GET …/preview.html`, whose response replaces the CSP with `default-src 'none'; img-src <APP_ORIGIN> <IMAGE_HOSTS>
  <FILES_PUBLIC_ORIGIN>/; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'` (no script source at all),
  loaded in `<iframe sandbox="">` (no scripts, opaque origin), because the body is officer HTML and the row is
  citizen data (SA-23 P-17).
- CSV uploads and downloads: the key is built from ids, never the filename (CloudTrail keeps keys); downloads prefix
  any cell starting with `=`, `+`, `-`, `@`, tab or CR with `'` (CSV injection; officers open them in Excel).
- Uploads (S-036, S-138, SA-67, D-163, D-164): images PNG, JPEG or GIF up to 5 MiB (no SVG, no WebP); attachments up to
  50 MiB with an extension from legacy's list minus `dgn`, `dwf`, `ent`
  (`legacy/backend/src/core/services/file-extensions.service.ts`), checked at presign and again on the first 4 KiB after
  the scan (magic bytes, `packages/core/src/uploads/`). **GuardDuty Malware Protection on the attachments bucket only**
  (not the CSV uploads bucket); files it can't open, such as password-protected PDFs, are refused (`unsupported`). Three
  gates, so nothing is served, linked or sent before clean: the bucket policy denies `GetObject` unless the scan tag is
  `NO_THREATS_FOUND` (CloudFront and presigned GETs alike); `/a/:id` redirects only a `ready` row, as an
  `application/octet-stream` `attachment` download; test and send are blocked on any referenced file not `ready`.
  `isAllowedImageSrc` accepts `<FILES_PUBLIC_ORIGIN>/images/<uuid>.<ext>` and nothing else on that origin, in the editor,
  the blocker and the renderer (ADR 0005). Per-officer limits stop a stolen session using it as free hosting.
  Transactional attachments (≤ 10 MB) aren't stored; SES scans outbound mail for viruses (infra-expert).
  CSV uploads aren't scanned (parsed as text, never served).
- Secrets: separate Secrets Manager entries (unsubscribe token key, OIDC key, session secret, and the DB URLs:
  writer and reader for `server_user`, writer for `migrator_user`, each with its password, D-051). No legacy
  secrets are carried over (D-045). SES via the task role. No baked `.env` (IE-1 hazard 1).
- DB: password auth over TLS (D-051): the cluster forces SSL (`rds.force_ssl=1`), and the client
  verifies the server certificate from one config key, `DB_SSL_ROOT_CERT` (path to the ap-southeast-1 RDS CA
  bundle shipped in the image; required in production), giving `ssl: { ca, rejectUnauthorized: true }`. The
  DB URL secrets carry **no query parameters**, and config rejects any: node-postgres lets URL params
  override explicit config (`pg/lib/connection-parameters.js:60`), so a hand-edited `sslmode=no-verify` or
  `options=` would silently turn off verification or the per-service timeouts, which `rds.force_ssl` can't
  catch (infra-expert, S-007). No `rds-db:connect` anywhere.
  Two users with the same names in every environment (D-046, D-050): `migrator_user` (schema owner) and `server_user`
  (api and all workers; DML on app tables, `EXECUTE` on the partition-maintenance wrapper, no DDL). A third, `unlock_user`, is
  recommended for the `unlock` service only (ADR 0006 §6a, D-188): `SELECT` on `singpass_messages` and `campaigns`, `UPDATE
  (first_opened_at)` on `singpass_messages`, nothing else; the human creates it.
  Module ownership is enforced in code (boundary lint, ADR 0002), not by DB roles; IAM still differs per
  service. Migrations grant `server_user` DML on all tables and sequences in `public`, then revoke two
  things that protect records rather than modules: `UPDATE, DELETE` on `audit_log` (insert-only, 8.3) and
  `INSERT, UPDATE, DELETE` on `suppression_policy` (changes only by migration, D-033) (S-004). The reader
  uses the same `server_user`.
  With `NODE_ENV=production`, `loadConfig(env, service)` refuses to start unless each service has what it
  uses (one image runs all three; IE-16): `api`, `worker` and `migrate` need `DB_SSL_ROOT_CERT` and
  `DB_OPTIONS`; `api` and `worker` need a `rediss://` `REDIS_URL`, a `MAIL_FROM` that is exactly `info@mail.postman.gov.sg`
  (D-099), `RECIPIENT_ALLOWLIST` (D-101) and an https `APP_ORIGIN`; `worker` needs a non-default
  `SES_CONFIGURATION_SET_TRACKING`; both refuse the local-only
  `S3_ENDPOINT` and `SES_ENDPOINT` (and `worker` `SQS_ENDPOINT`); `api` and `worker` need an explicit https `GUIDE_URL` (the default is the legacy guide) and a bare `https:` `FILES_PUBLIC_ORIGIN` (`unlock` too: its page CSP adds it to `img-src`, `apps/api/src/protected-page.ts`); `worker` needs `SCAN_RESULTS_QUEUE_URL` and refuses `SCANNER=fake`; `api` alone needs `CONTACT_URL`, `OTP_HMAC_KEY`, `TRUST_PROXY_HOPS ≥ 1`, explicitly set `TERMS_URL` and `PRIVACY_URL` (footer links,
  D-077; served by `GET /api/auth/config` with `CONTACT_URL`), refuses `S3_PRESIGN_ENDPOINT`, and refuses to start
  without the built web app (`packages/core/src/config.ts`, `apps/api/src/main.ts`). The default service is `api`,
  the strictest. S3 settings come only from the schema (D-082): `S3_BUCKET_UPLOADS`; locally `S3_ENDPOINT` (server
  side, also turns on path-style) and `S3_PRESIGN_ENDPOINT` (the host the browser reaches); no code reads the SDK's
  `AWS_ENDPOINT_URL_*` variables. Config errors name keys, never values. The bundle is `packages/core/certs/rds-ap-southeast-1-bundle.pem`
  (the three ap-southeast-1 G1 roots, checked by the human against the RDS trust store).
  Redis: TLS + RBAC user from `rediss://<user>:<pass>@…` (Node's trust store; ElastiCache certs chain to public
  roots), private subnets.
- Singpass-verified email (ADR 0006, D-178): messages encrypted under the `pw-<env>-msg` KMS key and NRIC/FIN hashed
  with the `pw-<env>-nric-mac` HMAC key, both in separate key accounts and never deletable (infra.md §1.6, D-179). `worker-jobs` may
  `GenerateDataKey` and `GenerateMac`; only the `unlock` service may `Decrypt` (after a match) and `GenerateMac`; the api
  has neither. CloudTrail on every `Decrypt` with a volume alarm. The Singpass client signing and encryption keys are a
  Secrets Manager secret of the `unlock` service. Replaces PBKDF2 in the browser and the per-message try lock (D-023, D-177).

### 8.3 Audit logging

Written in the same transaction as the action: `admin.audit(tx, entry)` takes a `Tx`, so it can't run outside one, and `action` is a closed union of the table below (S-004, `packages/core/src/admin/index.ts`). `details` never holds an OTP, session id, API-key secret, password or body. Autosave writes no audit row (it would write one every few seconds); the message is captured when it matters, at test send and send (decided at SA-17). Sprint 2 wires `auth.login`, `auth.login_failed` (attempted email and reason), `auth.logout` (`auth.logout_everywhere` removed with D-076). Sprints 3-5 wire `campaign.created`, `campaign.renamed` (`{ name }`), `campaign.recipients_imported` (at upload completion, with the officer's IP: `{ importId, filename }`; no size, since the api can't see the object) and `campaign.test_sent` (`{ hash, version, to, failed, rowNo, importId }`, never subject, body, sender name, params or rendered output, written only when SES accepted an address). Sprint 6 wires `campaign.send_started` (`{ runId, version, hash, importId, willReceive, keepDuplicates, test }`, `test` = `current` | `none` | `outdated` computed on the server (D-106), in the send route's transaction, never subject, body, sender name, params, file name or addresses; SA-30 P-5); a run finishing writes no audit row (system event: a log line and metrics). A nightly `jobs:audit-export` writes NDJSON to an S3
bucket with Object Lock (COMPLIANCE), SSE-KMS and a PutObject-only role. Retention is a placeholder of
2 years, pending IM8 (infra.md).

| Area | Actions |
|---|---|
| Auth | login success/failure (no OTP values), logout, one.gov.sg login |
| API keys | created, contacts changed, deleted, first use from a new IP per day |
| Campaigns | created (a duplicate adds `duplicatedFrom`), renamed, target set, recipients imported, test sent, send started (with `bccMe`), scheduled, rescheduled, schedule cancelled, stopped, resumed (`includeUnconfirmed` for a retry), halted (system), deleted, report exported, Singpass retention set, opens exported |
| Files | uploaded (at presign: id, kind, campaign, name, size), infected (system) |
| Lists | created, renamed, members imported, member removed, list deleted |
| Citizen | unsubscribe / resubscribe (scope recorded), one-click. Singpass-verified opens write no audit row; `unlock` sets `singpass_messages.first_opened_at` once, shown to the campaign owner as a count and, while delivery data lasts (30 days), a per-email list (D-188, ADR 0006 §6a) |
| Ops | user disabled, feature flag or `suppression_policy` changed (by audited migration or SQL) |

## 9. Legacy coexistence (D-045)

Postwoman is a separate app. It shares no data, hostnames, secrets or links with legacy (it does share the sending domain, verified separately in its own SES accounts, D-099),
and legacy keeps its own hostnames until it is switched off (outside this plan). Officers start fresh,
and all mail goes from `info@mail.postman.gov.sg` (D-052, D-099), the address legacy sends from, with its own SES identity and DKIM records in Postwoman's accounts (infra.md §6).

| Legacy artefact | Postwoman |
|---|---|
| Transactional API `/v1/transactional/email` (`legacy/backend/src/email/routes/email-transactional.routes.ts`) | **Same request/response contract**, including the legacy validation error body (4.2), on Postwoman's own hostname. Integrators change base URL and API key only (S-082). |
| Unsubscribe v1 links, `/p/1/<uuid>`, `/v1/attachments/...`, `<name>_v1_<key>` API keys | Out of scope; not served or accepted (D-045). |
| Password-protected email (`legacy/backend/src/core/services/protected.service.ts`, `legacy/frontend/src/components/protected/Protected.tsx`) | Not rebuilt (D-177). Legacy's password links keep working on legacy until it is switched off. Postwoman offers Singpass-verified email instead (ADR 0006). |
| SES events for legacy mail | Stay with legacy. |

Hostname (Q-009): Postwoman's own primary hostname (e.g. `app.postman.gov.sg`, the human to decide) serves
the SPA, API and citizen routes. Two more hostnames join it (D-163): `files.<app host>` (CloudFront, uploaded images
in citizens' emails, so it must never change after launch) and `guide.<app host>` (CloudFront, the docs site, S-103). Go-live and rollback (S-111): rollback means switching Postwoman off;
legacy is unaffected. `migration.md` is superseded and kept as a short launch note.

## 10. Lessons from useSend (D-021: design reference only, AGPL-3.0, no code copied)

useSend (`reference/usesend`, commit `2d11141`) is an open-source SES sending platform: Next.js +
tRPC dashboard, Hono public API, Prisma, BullMQ (OSS), TipTap editor, a separate SMTP server app.

| Area | What useSend does (path) | Adopt? | Why |
|---|---|---|---|
| Queue topology | Separate BullMQ queues per region for transactional vs marketing, with a configurable transactional quota percentage (`apps/web/src/server/service/email-queue-service.ts`, `SesSetting.transactionalQuota`) | **Adopt the idea** (campaign/other split, 6.2), **not the mechanism** | Its "rate" is worker `concurrency`, which caps parallelism, not messages per second, and multiplies across instances. We use BullMQ Pro's global limiter plus a Redis bucket. |
| One job per email | Each recipient becomes an `Email` row plus a BullMQ job (`jobId = emailId`) with rendered HTML stored per row (`campaign-service.ts#processContactEmail`) | **No** | 1M jobs and 1M HTML copies. We use chunk jobs and render at send time. |
| Campaign batching | Scheduler tick every 1.5 s (repeatable job) enqueues a batch job per running campaign; batches page contacts by cursor (`lastCursor`, `batchSize`, `batchWindowMinutes`) (`jobs/campaign-scheduler-job.ts`, `CampaignBatchService`) | **Partly**: we keep the "pause = skip work" check and the idempotent-batch idea | We materialise all recipients up front, because we need the suppression snapshot, review counts and exact stats. Delayed jobs + reconciler replace polling ticks. |
| Duplicate protection | Checks `CampaignEmail` existence before processing; comment says "while unique is not enforced" | **No**, use a DB unique key | Ours is enforced by `UNIQUE (first_run_id, import_row_no, queued_at)`, the `queued`-only claim and forward-only result writes. |
| SES events | HTTPS SNS subscription; validity = TopicArn match only, auto-confirms the subscription (`app/api/ses_callback/route.ts`); events queued to BullMQ then parsed (`service/ses-hook-parser.ts`); race with `sesEmailId` handled by lookup | **No** for the endpoint; **yes** for "queue then parse" | No signature check is weaker than legacy. We use SNS -> SQS with a queue policy. Tagging with `delivery_id` removes the message-id race. |
| Suppression | Team-wide `SuppressionList` (HARD_BOUNCE, COMPLAINT, MANUAL) checked per email, cc/bcc filtered too; contacts carry `subscribed` + `unsubscribeReason` (`prisma/schema.prisma`, `suppression-service.ts`) | **Adopt** reason enum and cc/bcc filtering (already legacy behaviour for transactional) | Our blacklist is global (cross-agency), and suppressions are scoped rows that survive a member being removed and re-added (ADR 0003). |
| Unsubscribe links | `sha256(id + secret)` compared with `!==`, contact id in URL, one-click endpoint (`campaign-service.ts#createUnsubUrl`, `app/api/unsubscribe-oneclick/route.ts`); blocks sending a campaign without an unsubscribe placeholder | **Adopt** one-click and the "must contain unsubscribe" guard (our theme always adds it); **no** to the hashing | We use an AEAD opaque token (no ids or email in the URL) and constant-time checks. |
| Idempotency | Redis `SET NX` lock 60 s + cached result 24 h per team and key (`service/idempotency-service.ts`) | **Adopt** the pattern | Simple, fits Redis; matches the FE-1 5.2 requirement. |
| API keys | `us_<clientId>_<token>`, lookup by `clientId`, verify hashed token; `FULL`/`SENDING` permission, optional domain scoping, `lastUsed` (`service/api-service.ts`) | **Adopt** for v2 keys and scopes | Indexable lookup without a global salt; easy display and rotation. |
| Public API rate limit | Per team, Redis, 1 s window (`public-api/hono.ts`) | **Adopt** (legacy has the same per-user rule, FE-1 4.2) | Contract parity. |
| Domains | BYODKIM key pair per domain, custom MAIL FROM subdomain, SPF/DMARC guidance, periodic verification job (`server/aws/ses.ts`, `jobs/domain-verification-job.ts`) | **Partly**: adopt the verification job and DNS-record display for the custom From admin flow (F-80) | Legacy uses Easy DKIM CNAMEs in two regions (`legacy/backend/src/email/services/custom-domain.service.ts`). Re-verification in ap-southeast-1 is a migration step (Q-011). BYODKIM is an option if agencies can't publish new CNAMEs; decided in SA-5. |
| Click tracking | Per-domain open/click tracking via config sets | **No** for MVP | Legacy has opens only plus `disable_tracking`; click tracking rewrites links (privacy review needed). |
| Webhooks | Signed webhook dispatch with retries, backoff and auto-disable after consecutive failures (`service/webhook-service.ts`) | **Not MVP**; candidate for agency integrations (status push instead of polling) | Not in legacy; flagged to PM as a possible later item. |
| SMTP server | Separate SMTP relay app (`apps/smtp-server`) | **No** | Not in legacy; adds an internet-facing protocol surface. |
| Double opt-in, contact book properties, templates library | `ContactBook.doubleOptIn*`, `Template` model | **No** for MVP (templates: maybe later) | Officer-uploaded lists, not self-subscribe. |
| Body cleanup | Nightly job nulls email bodies after N days (`jobs/cleanup-email-bodies.ts`) | **Adopt** (30 days, D-022) | Same rule. |
| Stack | Next.js + tRPC + Prisma | **No** | A separate SPA + Express 5 suits our split api/worker deployables (D-037); ORM per 3.1. |
| Editor | TipTap 2 with a JSON document rendered to email HTML via `jsx-email` (`packages/email-editor`) | Input to D-020 (ux-designer / fullstack-engineer) | It stores JSON, not HTML; we store email-safe HTML that passes the legacy sanitiser. |

## 11. Open questions (not decided here)

Answered: earlier questions in D-015, D-022, D-029, D-045 (no migration, no legacy links; webhooks
post-MVP as backlog S-123), D-049 (protected messages kept forever; replaced by D-186's expiry, ADR 0006 §7) and D-051 (Aurora, password URLs). Still open with the human:

1. Q-009: Postwoman's own primary hostname and its DNS owner (narrowed by D-045).
2. Q-012: real volumes and SES quota (sets the limiter numbers and worker counts).
3. Q-013: BullMQ Pro licence for government production.
5. Q-017: BullMQ Pro on Valkey (until then, Redis OSS 7.1).
6. Q-018: SES tenants per agency (post-MVP; needs agencies, D-052).

## 12. Review log

| Date | Reviewer | Concern | Outcome |
|---|---|---|---|
| 2026-10-15 | infra-expert (pre-review) | Fargate, one image, no EB / callback env | Agreed (3) |
| 2026-10-15 | infra-expert | SES -> SNS -> SQS, no public email callback | Agreed (6.4) |
| 2026-10-15 | infra-expert | SES v2 with task role | Agreed |
| 2026-10-15 | infra-expert | Account-wide SES limit across all mail types | Agreed: usable = 90 % of quota; campaigns 80 % via BullMQ global limiter; everything else via `rl:ses:other` (6.2) |
| 2026-10-15 | infra-expert | Idempotent sends, at-least-once infra | In design (6.5, 7.1) |
| 2026-10-15 | infra-expert | Twilio items, KMS credential column, X-Twilio-Signature | Moot (D-015) |
| 2026-10-15 | infra-expert / lead | CDK | Superseded: Pulumi by the human (D-018) |
| 2026-10-15 | infra-expert / lead | Scheduled jobs: EventBridge, pg-boss or BullMQ | **Settled: BullMQ job schedulers in worker-jobs**, heartbeat metric + alarm (7.2) |
| 2026-10-15 | infra-expert IE-4 #1 | RDS Proxy pins on SET, session advisory locks, cursors, >16 KB statements | Agreed: no Proxy; pools ~10/task; `ALTER ROLE` timeouts; xact locks only (5.2) |
| 2026-10-15 | IE-4 #2 | 60 s lease shorter than Multi-AZ failover | Agreed: 180 s (6.2) |
| 2026-10-15 | IE-4 #3 | Hot `statistics` row | Agreed: 16 counter shards (5.1) |
| 2026-10-15 | IE-4 #4 | One bucket must cover transactional, tests, digests, notifications; 10 % headroom | Agreed (6.2) |
| 2026-10-15 | IE-4 #5 | Partition from day one; vacuum plan; redaction DELETE | Agreed: weekly `delivery_events`, monthly `deliveries` via pg_partman, ≤ 3 indexes, status unindexed, redaction deletes (5.1, 5.2) |
| 2026-10-15 | IE-4 #6 | Long transactions in import/export | Agreed: chunked COPY + status flip; keyset exports (6.1, 5.2) |
| 2026-10-15 | IE-4 #7 | Remove `/v1/callback/email`; raw delivery + queue policy instead of signature code; no Send events | Agreed (4.2, 6.4) |
| 2026-10-15 | IE-4 #10 | GuardDuty on attachments only; tag-gated bucket policy; presigned 302 instead of a new host | Agreed (8.2) |
| 2026-10-15 | IE-4 #11 | Audit export to Object Lock bucket | Agreed (8.3) |
| 2026-10-15 | IE-4 #12 | worker-send and worker-jobs as separate services; maxSockets ~100 | Agreed (4, 6.2) |
| 2026-10-15 | IE-4 #13 | Hostname plan; MOM deployment | Plan adopted as default (9); MOM raised to lead (11) |
| 2026-10-15 | IE-4 #14 | Postgres 17, gp3 400 GiB, throttle session `last_seen` | Agreed (sessions in Redis, 5-min refresh); storage is infra-expert's |
| 2026-10-15 | infra-expert (BullMQ follow-up) | Node-based Valkey, noeviction, cluster mode off; addBulk chunk jobs; claim before SES call | Agreed (3, 6.2, 6.5) |
| 2026-10-15 | fullstack-engineer FE-2 A1 (blocker) | BullMQ job ids can't contain `:` | Fixed: `send-<run>-<chunk>`, `materialise-<run>`, `import-<type>-<id>` (6.2, 7.2) |
| 2026-10-15 | FE-2 A2 (blocker) | Paused chunks stranded on resume (completed job blocks re-add) | Fixed: `removeOnComplete` on all queues; resume creates a retry run with fresh jobs in a new group; reconciler only for `running` runs, and runs on demand after resume (6.2, 6.5) |
| 2026-10-15 | FE-2 A3 (blocker) | Throttling strands claimed rows as `unconfirmed` | Fixed: unattempted, throttled and not-sent rows go back to `queued` before `worker.rateLimit()` + `throw Worker.RateLimitError()` (6.2 step 5) |
| 2026-10-15 | FE-2 A4 (blocker) | SDK v3 default retries double-send | Fixed: SES client `maxAttempts: 1`; our error classes decide (6.2, 7.1) |
| 2026-10-15 | FE-2 D1 (blocker) | SameSite=Strict breaks the one.gov.sg callback | Fixed: `SameSite=Lax` + CSRF header check (4.2, 8.1) |
| 2026-10-15 | FE-2 A5 | Error-class table | Added (7.1) |
| 2026-10-15 | FE-2 A6 | Does the queue limiter count grouped jobs? | Spike item (6.2) |
| 2026-10-15 | FE-2 A7 | BuildKit secret for the Pro token | Adopted (4.3) |
| 2026-10-15 | FE-2 A8, 3.3 | Forward-only result writes | Adopted (6.2 step 4) |
| 2026-10-15 | FE-2 2.3 | In-lease retries bypass the bucket | Fixed: retries requeue through the limiter (6.2 step 5) |
| 2026-10-15 | FE-2 C1 | Keep-duplicates conflicts with the unique key | Fixed: unique on `(first_run_id, import_row_no, queued_at)` (5.1) |
| 2026-10-15 | FE-2 C2 | Retry runs duplicate rows | Fixed: one row per recipient; `active_run_id` (5.1) |
| 2026-10-15 | FE-2 C3 / IE-4 #3 | Hot stats row | Sharded counters with batched increments (5.1) |
| 2026-10-15 | FE-2 C4 | `suppression_policy` as a code constant for MVP | **Partly agreed:** it stays a table, because the lead asked for the scope to be data, not code. It is seeded by migration, has no admin UI in MVP, and changes are made by an audited migration or admin SQL. |
| 2026-10-15 | FE-2 C5, F4 | `kdf_params`; PBKDF2-SHA256 600k in a Web Worker pool | Adopted (D-023; ADR 0004) |
| 2026-10-15 | FE-2 C6 | Materialise crosses module tables | Fixed: `recipients.eligible_recipients()` (6.1) |
| 2026-10-15 | FE-2 C7 | Write methods take `tx` | Adopted (4.1) |
| 2026-10-15 | FE-2 D2 | One-click acts on POST only | Adopted (4.2) |
| 2026-10-15 | FE-2 D3 | Legacy `/v1` error bodies are contract | Adopted (4.2) |
| 2026-10-15 | FE-2 E2 | Pin cheerio rc.10 and xss 1.0.13 in the templating port | Adopted (4.1) |
| 2026-10-15 | FE-2 F1 | Keep legacy campaign ids | Already designed (5; migration.md §1) |
| 2026-10-15 | FE-2 1.1 | TipTap is 3.x and needs extensions for legacy HTML | Adopted (D-020; S-031s spike) |
| 2026-10-15 | infra-expert IE-4 (v2) #7 | DKIM per account: sending authorization at cutover, then republish | Adopted in migration.md §4 (Q-019) |
| 2026-10-15 | IE-4 (v2) #8 | SES Send events back for reconciliation? | Not needed: any later Delivery/Bounce/Complaint/Reject/Open event carries `delivery_id` and reconciles `unconfirmed`. Settled as "no Send events" (infra.md v0.4) |
| 2026-10-15 | IE-4 (v2) #9 | SES tenants per agency | `agencies.ses_tenant` reserved (5.1); Q-018 |
| 2026-10-15 | IE-4 (v2) #10 | api creates agency SES identities at runtime | Agreed: admin flow (F-80) owns them; IaC doesn't manage them |
| 2026-10-15 | IE-4 (v2) #11 | Account-level SES suppression list on | Agreed: a send to an account-suppressed address yields a bounce event, mapped to `skipped_blacklisted` and added to `email_blacklist` |
| 2026-10-15 | lead / infra-expert | Cache engine wording | "ElastiCache for Redis OSS 7.1 until BullMQ Pro's Valkey support is confirmed (Q-017), then Valkey" (3, 4, 4.3) |
| 2026-10-16 | system-architect (SA-7/SA-11) | Gaps found writing the Sprint 1 checklists | Specified: officer `/api` error envelope (4.2); no FK on `delivery_events` ids (5.1); identity `BY DEFAULT` for preserved ids (5); `run_maintenance()` via a BullMQ scheduler, storage params via the partman template (5.2). `notices` columns still open: taken from the S-003 code |
| 2026-10-16 | infra-expert (pre-IE-10) | `CREATE EXTENSION`/roles need rds_superuser; maintenance is DDL but `jobs` is DML-only | Agreed: bootstrap SQL for roles, timeouts, extension; BullMQ scheduler calls a migrator-owned `SECURITY DEFINER` wrapper of `run_maintenance()`; premake 3/4; default partitions + alarms (5.2). Follow-up: 5 s `lock_timeout` on the wrapper; template table before `create_parent`; migrator gets partman grants, never rds_superuser; REINDEX alarm-driven only. Kept `ALTER ROLE` timeouts in the bootstrap (setting another role's config needs CREATEROLE/ADMIN) |
| 2026-10-16 | system-architect SA-9 (S-003 code) | Doc gaps found reviewing `52e059f` | Specified: cross-module `schema.ts` imports for FKs only (4.1); `notices` columns from the code; transactional `subject`/`body_html`/`reply_to` (bodies kept 30 days needs somewhere to keep them); `suppression_policy` read-only for app roles (8.2) |
| 2026-10-16 | product-manager (D-043) | No legacy campaigns migrated | Applied: editor row (3) drops the D-030 fallback; id rationale (5) keeps the offsets for collision safety; new `legacy_campaigns` map, `protected_messages.legacy_campaign_id`, `suppressions.source_legacy_campaign_id` (5.1); §9 rows. Schema change sent to fullstack-engineer |
| 2026-10-16 | system-architect SA-11 (sprint end) | Docs vs code at HEAD | 4.3 mirrors the built compose (SeaweedFS D-041, bootstrap via initdb, migrate + seed, split-workers profile, fake SES events deferred to S-060, user-level npmrc); 4.2 enforcement covers unmarked `app.use()`; `legacy_campaigns` columns marked S-110b (D-044). No other drift found |
| 2026-10-16 | human (D-045) | Brand-new app: no data ported, no legacy links or keys | Applied (v4.0): scope (1); citizen routes on own hostname (4.2); ids from 1, no offsets, no `legacy_campaigns`, one API-key scheme, one protected-message format, `suppressions.via` without legacy values (5, 5.1); secrets and crypto (8); §9 rewritten as coexistence; ADR 0004 superseded. S-003 schema simplifications proposed to PM for next sprint |
| 2026-10-16 | human (D-046) | Two DB users (`migrator_user`, `server_user`), writer + read URLs | Applied (v4.1): §3 row; 5.2 bootstrap now extension + grants + role defaults only, wrapper owned by `migrator_user` with `EXECUTE` to `server_user`, `SET LOCAL` for long jobs; new 5.4 writer/reader rules (default writer); 8.2 grants: no per-module roles, keep insert-only `audit_log` and read-only `suppression_policy`. Bootstrap/wrapper design sent to infra-expert |
| 2026-10-16 | infra-expert (D-046 DB design) | No roles bootstrap; extension per Q-I15; grants in migrations; timeouts per service via `PGOPTIONS` | Agreed, replacing my `ALTER ROLE` + `SET LOCAL` proposal (simpler, no `CREATEROLE`). Added: revoke writes on `suppression_policy` as well as `audit_log` (5.2, 8.2) |
| 2026-10-16 | human (D-049, D-051) | Aurora PostgreSQL ≥ 17.10; human installs pg_partman; password URLs; same user names; protected messages kept forever | Applied (v4.2): §3 row, diagram, 5.2 extension step and protected retention, 5.4 checked for Aurora's reader endpoint (still holds: default writer, reader only for lag-tolerant reads; locally both URLs one DB), 7.3 failover, 8.2 secrets and DB auth, §11 closed |
| 2026-10-16 | infra-expert (D-051 Aurora details) | pg_partman 5.4.3 + `ALTER EXTENSION` after upgrades; failover `25006` on stale writer connections; lag alarm; `verify-full` TLS with CA bundle in the image | Agreed and applied (5.2, 5.4, 7.3, 8.2) |
| 2026-10-16 | human (D-052) | Any `.gov.sg` login; one sender; no admin, agencies, whitelist, custom From, banner or logos in MVP | Applied (v4.3): §1, 4.1 modules, logo route removed (4.2), 5.1 tables (`users` without `domain_id`/`is_admin`; no `domains`/`agencies`/`allowed_emails`/`from_addresses`/`notices`; `email_templates.from_name`), 5.4, 8.1, 8.3, §9, §11, §13. Schema drops added to S-008 proposals |
| 2026-10-17 | infra-expert (S-007) | URL `ssl*`/`options` params override explicit pg config | Agreed: TLS from `DB_SSL_ROOT_CERT`, URLs with no query params, config rejects them (8.2) |
| 2026-10-17 | system-architect SA-16 (sprint end) | Docs vs code at `647967f` (S-008, S-007, S-004, S-010, S-011; reviews SA-12..SA-15 in `notes/system-architect-sprint2-checklists.md`) | Applied (v4.4): squashed `0000_init` (5); `DB_OPTIONS` replaces `PGOPTIONS`, pool settings (5.2); `DbWriter`/`dbRead`, read-only reader pool (5.4); 25006 eviction + retry, `withTx`-only lint rule, Redis `READONLY` row (7.3); Redis keys, cookie, OTP HMAC + Lua, limits and order, metrics (5.1); CSRF in `route()`, auth routes, `touch`, D-059 activity ping, `next` origin check, `TRUST_PROXY_HOPS` (4.2); production-required config, CA bundle, Redis RBAC, `disabled_at` block, per-service production checks (8.1, 8.2). One deviation recorded: OTP mail is outside `rl:ses:other` until S-082 (6.2) |
| 2026-10-18 | system-architect SA-17 (Sprint 3 start) | Campaign shell needs a list index, a sent sort and an autosave concurrency rule | Decided (5.1): `campaigns.version`, `updated_at`, `sent_at`; index `(owner_user_id, created_at DESC) WHERE deleted_at IS NULL`; draft writes are version-checked (409 `version_conflict`), not last-write-wins. 8.3: autosave writes no audit row; `template saved` replaced by `renamed` |
| 2026-10-18 | system-architect SA-21 (sprint end) | Docs vs code at `712d689` (S-013, S-020, S-021, S-023, S-030, S-031b; reviews SA-18..SA-20 in `notes/system-architect-sprint3-checklists.md`) | Applied (v4.6): owner policies, 404, boot-time check (8.1); create, message save, drafts take anything, caps, NUL, client `{ version, edits }` storage and retry policy (5.1); `params` server-side, "via Postman" (5.1); shared sanitiser built, D-068, editor emits sanitised HTML (4.1, 8.2). Routes as built: `POST`/`GET /api/campaigns`, `GET /api/campaigns/:id` (writer, `touch: false`), `PUT /api/campaigns/:id/message` (`touch: false`). No deviation left open; carried to the send story: From display-name encoding |
| 2026-10-19 | system-architect SA-22 (Sprint 4 end) | Postmark restyle at `3e3c9fe` (FE-25..FE-27; review in `notes/system-architect-sprint4-checklists.md`) | Applied (v4.7): web UI stack paragraph in 4.1 (shadcn/ui + Tailwind v4, tokens file, self-hosted fonts and CSP, D-074 editor controls, D-075 budgets, SPA served by the api with S-014). No server or schema change in the sprint apart from CSP `font-src 'self'` |
| 2026-10-19 | human (D-076), code `d52aa3d` | Remove "sign out everywhere" | Applied (v4.8): route list (4.2), no `user_sess:*` set (5.1), audit action (8.3). Revoking an officer's sessions is `users.disabled_at` (D-058), checked on every request |
| 2026-10-20 | system-architect SA-23, infra-expert IE-21 | Sprint 5 decisions before code (`notes/system-architect-sprint5-checklists.md` P-1..P-17) | Adopted: keep-duplicates on the campaign; live blacklist/unsubscribe joins in one classification; `import-<importId>` jobs with newest-wins flip; idempotent restart; SQL duplicate marking; test-send hash, audit and 20/rolling-hour limit; `rl:ses:other` token bucket; theme subpath; SPA order; spreadsheet row numbers; P-15 last-test columns; P-16 preview text; P-17 one blockers source and a server-rendered sandboxed preview. IE-21 added the whole-run import lock (5.2) |
| 2026-10-20 | system-architect SA-24 | IE-20 browser upload spec | Agreed 9 of 12; PM settled the rest (D-082): S3 settings only through the config schema, `S3_ENDPOINT` + `S3_PRESIGN_ENDPOINT` local only, path-style from `S3_ENDPOINT`, `SES_ENDPOINT` likewise; empty file gets the "no rows" copy |
| 2026-10-20 | human / PM (D-083..D-096) | Recipient review, test send, sender, preview text, campaign page, naming | Applied (v4.9): missing field is a blocker, not an import failure; spreadsheet row numbers; malformed rows invalid; non-UTF-8 and malformed CSV fail with their own codes; find returns every row with its status; sender always a bare `@postman.gov.sg` address and OTP from "Postman" (D-089); preview text with fields (D-090, D-091); checklist campaign page with four sections (D-090, D-093..D-095); rename (D-096); Postman in all user-facing text (D-092) |
| 2026-10-20 | system-architect SA-25..SA-29, SA-28 (sprint end) | Docs vs code at `3d45b97` (S-014, S-040, S-041, S-034, S-050, campaign page; reviews in `notes/system-architect-sprint5-checklists.md`) | Applied (v4.9): naming note; 4.1 templating/theme as built and the campaign page; 4.2 campaign, recipient, preview and test-send routes, SPA serving; 4.3 compose; 5 migrations 0001-0006; 5.1 campaigns (test columns, keep_duplicates, v2 hash), `email_templates.preview_text`, `imports`/`import_rows` as built; 5.2 the session-lock exception; 6.1 import and review as built; 6.2 `rl:ses:other`, mail builder, test send; 8.2 production config, D-082 keys, CSP and preview CSP, CSV injection; 8.3 wired campaign actions; 9 sender. **Deviations kept:** inserts instead of COPY; `enable_nestloop = off` for the duplicate pass; no size in the import audit; preview text stored as typed (made safe at render); `import_rows.problem` check still lists `blacklisted`/`unsubscribed` though nothing writes them. **Carried:** import flip draft re-check and the non-prod recipient allowlist (8.2) to S-052a; app `img-src` for allowed hosts to S-033 |

### SA-4: system-architect review of `infra.md` v0.2 (sent to infra-expert 2026-10-15)

| # | infra.md section | Point | Outcome |
|---|---|---|---|
| 1 | §1 `web` row | Serve the SPA from the `api` container behind the ALB, no CloudFront (PII in citizen URLs; WAF logs and TLS stay in-region) | **Agreed**; architecture §3, §4 and §8.2 updated |
| 2 | §4.3, §8 | Transactional reserve 50/s vs architecture's 80/20 split | Reconciled: one config `other_reserve` = `(1 − campaign_share) × 0.9 × quota`, which is 90/s at a 500/s quota. It covers the 50/s transactional peak plus test sends, OTP, digests and completion emails, all through `rl:ses:other` (6.2). Asked infra-expert to use the same formula in §8 |
| 3 | §8 Valkey | Chunk of 100 vs 50 | Keep 50: at 360/s that's 7 jobs/s, which gives finer rate granularity. Memory is trivial either way |
| 4 | §8 vacuum | "status in a partial-index predicate" and the weekly REINDEX of the `queued` partial index are outdated | v3 has no status index and uses `fillfactor=85`, so updates can be HOT. REINDEX only when the bloat alarm fires. Asked infra-expert to update |
| 5 | §5 secrets | The v2 unsubscribe-token key (AES-GCM) is missing, and it becomes irreplaceable once Postwoman sends mail | Asked infra-expert to add it with the same protection as the v1 HMAC key (recovery window, deny-delete, escrow) |
| 6 | §3 NAT | NAT egress "for image-host checks" isn't needed: the allowed-image-host check validates the URL's host against config and doesn't fetch the image | Asked infra-expert to drop it; NAT is for one.gov.sg only |
| 7 | §2 staging SES | Staging has production SES access, so it needs an app-level recipient allowlist | **Agreed**: config `recipient_allowlist` in dev/staging (architecture §8.2) |
| 8 | §4.3 DB users | `api`, `worker`, `jobs`, `migrator`, `readonly` | **Agreed**; architecture §8.2 updated |
| 9 | §1 queue name | `provider-events` | **Agreed**; architecture renamed |
| 10 | §6 alarms | Add: reconciler/sweeper heartbeat missing; `unconfirmed` deliveries > 0.1 % of a run; `send` queue waiting > 0 with the global limiter idle (stuck group) | Asked infra-expert to add |
| 11 | §9 cost | BullMQ Pro licence is a non-AWS line item (lead request; Q-013) | Asked infra-expert to show it as a separate line ("TBD, licence") |
| 12 | §7 backups | Backups keep redacted data up to 14 days past 30-day redaction | Agree it is a human question (Q-I5); migration.md and the privacy notice will state it |
| 13 | §7 Redis failover requirements (a) and (b) | Claim before send; re-derive jobs | Already designed: architecture §6.2 and §6.5, ADR 0001 decisions 5 and 8 |
| 14 | §10 item 9 hostnames | All legacy hostnames point at the ALB | **Agreed** as the Q-009 default; detailed in migration.md |
| 2026-10-28 | system-architect SA-30..SA-35, infra-expert IE-25/IE-26 (Sprint 6) | Send pipeline decisions before code (`notes/system-architect-sprint6-checklists.md` P-1..P-13), FE-47 spike, reviews of FE-48..FE-57 | Applied (v4.11): send route and materialise as built (4.2, 6.1); stats shards as current-status counters with deltas from `RETURNING` (5.1); limiter floor 7 jobs/s, pacing, concurrency 12 (6.2, D-103, D-104); reconciler probe instead of per-minute scans (6.5); ingest as built, events apply to `sending` rows (6.4, P-8 revised after IE-25); error classes amended (7.1: unverified MAIL FROM, missing config set, other 4xx and missing credentials pause the queue; connect timeout is not-sent; ambiguous written `unconfirmed` at once, D-104 (4a)); allowlist (8.2, D-101); `campaign.send_started` (8.3). IE-25 v0.13 mapped a suppression-list bounce to `skipped_blacklisted`; agreed `bounced` (6.4). Deviation logged: ADR-0003 §5 says skipped recipients are kept as `skipped_*` rows; materialise inserts only eligible rows for now, so S-062 adds them (ADR-0003 note). |
| 2026-11-24 | human (D-177, D-178, D-186) | Password-protected email dropped; Singpass-verified email with KMS; expiry approved | Applied (v4.14..v4.16, D-188 opened status): ADR 0006 (accepted D-182, D-186; cross-reviewed with infra-expert); `unlock` service (4, 4.2); `singpass_messages` replaces `protected_messages` (5, 5.1); expiry replaces keep-forever (5.2); citizen login, keys, audit (8.1-8.3); §9 row; §13 rows. Redaction text corrected: the import CSV is deleted when the import ends, not at redaction |
| 2026-11-29 | system-architect SA-72 (sync after wave 3) | Doc behind the code: `files`, scanning, campaign actions, retry, notifications, `0016`..`0020`, landing, error page, guide host | Applied (v4.17): §4 diagram and modules (`uploads`, `notifications`), §4.2 routes, §4.3 fake scanner, §5 migration list, §5.1 `files` and the `0017`/`0020` columns, §6.1, §7.2, §7.3, §8.2 CSP, uploads and config, §8.3, §9 hostnames. Designs stay in `notes/system-architect-wave3-{uploads,actions}.md` (D-164). Preview CSP corrected: `img-src` is the allowed hosts, not `https:` |

## 13. Backlog mapping (backlog.md v1.0)

| Architecture part | Stories |
|---|---|
| Monorepo, compose, migrations, audit, observability, Pulumi from infra.md (§3, §4.3, §8.3) | S-001, S-002, S-003, S-004, S-005, S-006 |
| Identity: OTP, sessions (Lax), one.gov.sg, `canAccess` (§8.1) | S-010, S-011, S-012, S-013 |
| Campaigns, editor, templating, theme, campaign actions, uploads (§4.1, §5.1, §8.2) | S-020..S-023, S-030, S-031s/a/b, S-032..S-036, S-038, S-138 (S-037 dropped, D-177) |
| Singpass-verified email: officer upload, import with KMS, `unlock` service and login, expiry, password-code removal (§4.2, §5.1, §8, ADR 0006) | E14: S-139..S-151 (S-037, S-044, S-072 dropped, D-177) |
| Imports, review, lists, targets (§5.1, §6.1, ADR 0003) | S-040..S-043, S-045 (S-044 dropped, D-177) |
| Send pipeline on BullMQ Pro (§6.2, §6.5, §7, ADR 0001) | S-050, S-051, S-052a (core), S-052b (resilience + load test at 360/s campaign rate, D-028), S-053 (suppression at send start), S-054..S-058, S-064 (status page animation, web only) |
| SES events, progress, export, blacklist (§6.4, §5.2) | S-060..S-063 |
| Citizen routes: unsubscribe, one-click, attachments (§4.2, ADR 0003) | S-070, S-073 (legacy-link parts dropped by D-045; S-071 dropped; S-072 dropped by D-177) |
| Public API (§4.2) | S-080..S-083 (S-081 reminders link to the docs site, D-206) |
| Public pages and docs (§4.2, §9) | S-100 landing, S-101 nav and error page, S-103 docs site on `guide.` |
| Custom From, admin, notices | S-090..S-093 below the cut line (D-052; S-093 P2, D-033) |
| Launch (§9; `migration.md` launch note) | S-111 (go-live/rollback runbook); S-113 agency DKIM below the cut line (D-052); migration stories dropped, S-112/S-114 below the cut line (D-045) |
| Post-MVP hooks kept open (`team_id`) | S-120, S-122, S-123 |

