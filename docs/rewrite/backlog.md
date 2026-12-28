# Postwoman backlog

Owner: product-manager. Status: **v1.0**, estimates from fullstack-engineer (FE-4, `notes/fullstack-engineer-estimates.md`) included.
Scope: **email only, via Amazon SES** (D-015). Stack and scope rules: `decisions.md`.
Feature IDs (`F-NN`, `M-01`, `G-NN`) are from `legacy-inventory.md`; journeys (`J1`–`J14`) from
`ux/journeys.md`; architecture sections (`arch §N`) from `architecture.md`; ADRs from `adr/`.

## Conventions

- **Priority**: `P0` = needed to switch off legacy email (MVP). `P1` = MVP, but can ship in the
  last MVP sprint or behind a flag. `P2` = after MVP.
- **Owner**: who builds it. `FE` = fullstack-engineer. `Human` = the human (Pulumi IaC, D-018).
  `PM` = product-manager. Design inputs are cited per story.
- **Status**: `todo`, `in progress`, `in review`, `done`. Code go-ahead given 2026-10-16 (D-038).
- **Estimate**: size and engineer-days from fullstack-engineer (FE-4): `S` ≤ 2, `M` 3–5, `L` 6–10.
  Anything bigger than `L` is split. Days are focused days for **one** engineer, including tests;
  they exclude review, meetings, pen-test fixes and the human's Pulumi work. Add 20% contingency.
- Every story's acceptance criteria (AC) include: tests written and passing; lint and typecheck
  clean; behaviour that copies legacy cites the `legacy/` file.
- The AC additions B1–B25 in `notes/fullstack-engineer-estimates.md` ("Backlog items implied by
  FE-2 / FE-3 findings") are part of the named stories' AC; their effort is already in the estimates.

## MVP cut line

**MVP = every P0 and P1 story (epics E0–E11).** It is the smallest product that lets OGP switch
off legacy for email. It is a brand-new app with an empty database: no legacy data is ported and legacy links are out of scope (D-045). Everything under
"Below the cut line" (E12) waits.

| Bucket | Engineer-days | With 20% contingency |
|---|---|---|
| P0 | 185 | ~222 |
| P1 | 46 | ~55 |
| **MVP (P0 + P1)** | **231** | **~277 (about 55 engineer-weeks for one engineer; ~28 weeks for two, if the work splits cleanly)** |

**Totals are stale after D-043..D-052** (S-031b and S-110b shrank, S-007 added, S-110a lost campaigns); The P0 bucket is smaller (migration epic and legacy-link stories removed, pilot moved below the line, S-007 added); recompute from the size labels before using these numbers.

Conditional priorities, pending usage data (Q-002): S-012 one.gov.sg login moves to P0 if most
officers already use it; S-083 campaign API moves to P2 if no agency uses it. If the MVP must
shrink, cut in this order: S-100, S-092, S-091, S-083, S-038, the digest part of S-062.

---

## E0. Platform foundations

| ID | Story | Acceptance criteria | Pri | Owner | Est | Status |
|---|---|---|---|---|---|---|
| S-001 | pnpm monorepo with `apps/api`, `apps/worker`, `apps/web` and shared packages (FE-5 layout) | `pnpm i && pnpm build && pnpm test` passes from a clean clone; strict TS; lint, typecheck and tests run in CI on every PR | P0 | FE | M 4 | done |
| S-002 | docker-compose that runs the whole stack locally (D-018) | One command starts Postgres, Redis/Valkey, API, worker, web, an SES stand-in and an S3 stand-in; a test email sent locally appears in the mail sink; documented in README | P0 | FE | M 4 | done |
| S-003 | Database migrations and seed data | Migrations run forwards from empty in CI against real Postgres (Testcontainers); seed creates a whitelisted officer for local login | P0 | FE | S 2 | done |
| S-004 | Audit log | Every officer and admin write action (create/send/stop/delete campaign, list changes, API key changes, suppression policy changes) records actor, action, target, time; append-only (`server_user` has INSERT only on `audit_log`); `suppression_policy` is read-only for `server_user`; module ownership enforced by the boundary lint, no per-module DB grants (D-046, arch §8.2); arch §8.3 | P0 | FE | M 3 | done (Sprint 2) |
| S-005 | Observability hooks | Structured logs with request IDs, no secrets or recipient addresses in logs, metrics for queue depth and SES send rate, health endpoints for API and worker; infra.md observability section | P1 | FE | M 3 | todo |
| S-006 | AWS environments in Pulumi (dev/staging/prod) from `infra.md` | Resources, IAM and networking match `infra.md`; staging has SES production access at ≥ 500/s for load tests | P0 | infra-expert (code), Human (AWS accounts) | n/a | Pulumi written in `postwoman-infra` (`feat/initial-infra`, 37 mock tests pass, D-213); not applied: waits for AWS accounts |
| S-007 | AWS-ready data clients (arch §3, infra.md §3, §5; D-051) | DB clients connect to the Aurora writer and read URLs over TLS (RDS CA bundle, verify-full) with passwords from the URL; Redis over TLS with an RBAC user; config-driven, off locally, on in AWS; `sslrootcert` points at the RDS CA bundle shipped in the image; on SQLSTATE 25006 (stale writer after Aurora failover) the client is discarded and the query retried (arch §7.3); tested against TLS-enabled local containers; must land before the first AWS deploy | P0 | FE | S: ~3 files + tests; no new dependency; risk low | done (Sprint 2) |
| S-008 | Schema clean-up after D-045..D-052 (arch v4.3 §5; SA proposals P1-P10) | Migrations 0000-0003 squashed into one fresh `0000` (nothing deployed; D-054): no +10M id offsets (ids start at 1), drop `api_keys.scheme`, drop `protected_messages.version` (kdf_params NOT NULL), `suppressions.via` in ('link','one_click'); remove legacy-id tests; crypto-protected v2 only; drop `domains`, `agencies`, `allowed_emails`, `users.domain_id`, `users.is_admin`, `from_addresses`, `notices`, `notice_dismissals`, narrow `feature_flags.scope` to global/user, rename `email_templates.from` to `from_name` and drop `show_logo`, seed without agency/domain/whitelist rows (D-052); collapse DB roles to `migrator_user` + `server_user` (D-046, D-050): a local-only init script creates both users and runs the same pg_partman script the human runs; grants and default privileges move into migrations (`server_user` SELECT/INSERT only on `audit_log`, SELECT only on `suppression_policy`); config takes a writer URL and a read URL with a writer pool and a reader pool, reads routed per arch §5.4; per-service timeouts via one config key agreed with infra; `drizzle-kit check` and int tests pass | P0 | FE | S/M: one migration + schema files, config, DB client, compose, testkit, init script, int tests; no data; risk low | done (Sprint 2) |
| S-009 | Restyle the web app on shadcn/ui + Tailwind, Postmark look (D-070, D-071) | Tailwind v4 + shadcn in `apps/web`; `globals.css` tokens from `ux/visual-design.md` §3; Inter and Fraunces self-hosted (no third-party font CDN); the gov.sg masthead on signed-out pages only (V-6); sign-in, campaign list and message step match `ux/mockups/`; every other built screen (timeout dialogs, conflict banner, create dialog, Review, editor toolbar) uses the same components; confirmations use alert-dialog; all existing unit, Playwright and axe tests still pass, plus a contrast check on the tokens; home page bundle stays under the 120 kB guard or the guard is raised with a reason | P0 | FE | Scope: Tailwind/shadcn setup, ~10 shadcn components, restyle of every built page; risk medium (keep a11y behaviour while swapping components) | done (Sprint 4) |
| S-014 | API serves the built web app (D-027) | The api serves `apps/web/dist` (static files plus SPA fallback to `index.html` for client routes) mounted **after** helmet, so the CSP (`font-src 'self'`) and other security headers apply to every page; long-cache headers on hashed assets, no-cache on `index.html`; `/api/*` never falls through to the SPA; the header test covers `/`; the `/editor` harness stays absent (VITE_EDITOR_HARNESS unset in the image build). Must land before the first AWS deploy | P0 | FE | S: one middleware + tests; risk low | done (Sprint 5) |

## E1. Access and accounts (J13)

| ID | Story | Acceptance criteria | Pri | Owner | Est | Status |
|---|---|---|---|---|---|---|
| S-010 | Email OTP login (F-01) | 8-character OTP, 10-minute expiry, 4 attempts, 30 s resend wait, accepts any email whose domain is `gov.sg` or ends in `.gov.sg` (D-052); same error cases as legacy (`legacy/frontend/src/components/login/login-input/LoginInput.tsx`, `legacy/frontend/src/services/auth.service.ts`), copy per `ux/journeys.md` J13, so the API tells empty/wrong length/wrong code (with tries left)/expired or out of tries/rate limited apart; tries decremented atomically; "contact us" goes to `CONTACT_URL` and a footer "Contact us" link is on every page (D-058); deferred from Sprint 2: the session-check failure screen still lacks the footer link; rate limited per email (5 sends and 10 failed verifies per hour) and per IP (100 sends and 200 verifies per 15 min) (D-054); a global OTP send ceiling from config (default 3,000 per 10 min, PROPOSED until Q-012) returns 429 with the J13 rate-limit copy, with an alarm (D-056); per-IP and global checks run before any per-email key is written; Redis keys hold hashed emails; `trust proxy` hop count from config; resend countdown and a "use a different email" link (J13) | P0 | FE | M 4 | done (Sprint 2) |
| S-011 | Sessions and logout (F-03) | httpOnly, Secure, SameSite cookie; server-side session store (arch §3); 401 sends the officer to login keeping the intended page; 30-minute idle timeout with a warning 2 minutes before and a "Stay signed in" button (WCAG 2.2.1, D-034); only user actions and "Stay signed in" count as activity, not autosave or polling (D-054); 12-hour absolute session limit with a 2-minute warning (no extend) so work can be saved (D-054); session id rotated on login; logout is POST and ends the current session (single "Sign out", D-076) | P0 | FE | M 3 | done (Sprint 2) |
| S-012 | one.gov.sg OIDC login behind config (F-02) | Login button shown only when configured; PKCE + private_key_jwt; central-logout hint after logout, as `legacy/frontend/src/components/login/OneGovSgLogoutToast.tsx` | P1 | FE | M 4 | deferred to after wave 3 (D-159; Q-002) |
| S-013 | Owner-only access to campaigns, lists and keys (F-06) | Every route checks ownership, including cancel/stop (fixes `/campaigns/:id/cancel`, SA-1 §6); data model has the reserved `team_id` (D-014) | P0 | FE | M 3 | done (Sprint 3) |

## E2. Campaign list and lifecycle (J1, J8)

| ID | Story | Acceptance criteria | Pri | Owner | Est | Status |
|---|---|---|---|---|---|---|
| S-020 | Campaign list (F-10) | Paged list; search by name; filter by status (draft, scheduled, sending, stopped, sent, halted); sort by created/sent; empty, loading and error states per `ux/wireframes`; the empty state invites the officer to create a first campaign (D-045) | P0 | FE | M 4 | done (Sprint 3) |
| S-021 | Create campaign (F-11) | Name required; type: email or password-protected email; lands on the Message step | P0 | FE | S 1 | done (Sprint 3) |
| S-022 | Rename, delete, duplicate (F-12, F-13) | Delete is soft with a confirm naming the campaign; duplicate copies the message only, name "Copy of …"; delete not offered for scheduled or sending campaigns; duplicate dialog says what is copied | P1 | FE | S 2 | done (fc101def, 9cee8542, e203fb10, 6ecbf7a6, 97fc0275), designer signed off |
| S-023 | Auto-save drafts and free step navigation (F-14) | Changes save without a modal; officer can open any step; "Review and send" lists every blocker with a link (J5) | P0 | FE | M 5 | done (Sprint 3) |

## E3. Message composition (J2, J6)

| ID | Story | Acceptance criteria | Pri | Owner | Est | Status |
|---|---|---|---|---|---|---|
| S-030 | Email message fields (F-20) | From name (display name), from address fixed to the one Postwoman sender (D-052), subject, body, reply-to (default: officer's email); validation as `legacy/backend/src/email/services/email-template.service.ts`; optional preview text (inbox line), fields allowed, blank falls back to the start of the message (D-090, D-091; built Sprint 5, FE-45) | P0 | FE | M 3 | done (Sprint 3) |
| S-031s | Editor spike (D-020): legacy HTML import corpus + sanitiser allow-list test | Corpus of legacy Word fixtures (`legacy/frontend/src/components/common/rich-text-editor/test-utils/htmlFromWord/`) + ≥ 20 stored legacy bodies loaded into TipTap 3; written report lists every diff; PM accepts or rejects the editor choice | P0 | FE | M 3 | done (TipTap accepted, D-042). Stored-body AC never met; superseded by D-043. Verdict rests on Word fixtures + legacy converter strings |
| S-031a | Editor core (F-21) on TipTap 3 | SGDS-style toolbar; bold/italic/underline, colour, H1/H2/H4, alignment, nested lists, links with variables, images by URL from allowed hosts, `{{variable}}` node; Tab leaves the editor; keyboard and screen-reader checks per `ux/accessibility.md` run in a real browser with NVDA and VoiceOver: Tab leaves the editor, toolbar buttons have accessible names, a field is announced as "field: name" (if Tab-out or the field announcement can't be made to work, D-020 reopens); the editor route's bundle size is measured in a real browser (S-031s findings 6, UX-8) | P0 | FE | L 7 | done except human screen-reader pass (Sprint 2) |
| S-031b | Editor: tables and Word paste | Tables up to 20×20; paste never loses cell text; merged cells kept; merge selected cells and split merged cells from the table toolbar, with keyboard and screen-reader support (D-047); sanitiser allows `colspan`/`rowspan` on `th` and the property test covers it (D-048); table toolbar per `ux/components.md` TableToolbar and wireframe 01 frame 8; port the spike's Word clean-up (`apps/web/src/editor/word-paste.ts`) and add Google Docs and Outlook paste fixtures; Word paste fixtures pass; an image-only paragraph saves as `<div>`, because the legacy email theme gives `<p>` a 16px margin (`legacy/shared/src/theme/email-theme.mustache:111-113`); a single pasted Word paragraph keeps its alignment. No legacy-body import or read-only fallback (D-043); also carries S-031a deferrals (D-057): image "Link to" (`legacy/frontend/src/components/common/rich-text-editor/ImageControl.tsx:150`), `{{x}}` in pasted plain text becomes a field, `{{` opens the field picker, list depth capped at 5 levels, as legacy depth 0-4 (D-069), corpus-wide re-save stability check restored | P0 | FE | Scope: 6-8 files in `apps/web/src/editor` + tests; depends on S-031a and on Google Docs/Outlook paste samples captured by a human; risk low (paste/save proven in spike), medium (table toolbar a11y incl. merge/split, D-047) | done except human screen-reader pass (Sprint 3) |
| S-038 | Fallback values `{{name\|there}}` (D-025) | Pre-pass before the parity templating; legacy templates render byte-identical with the pre-pass on | P1 | FE | M 3 | done (66f2f6b7, 36ea83a9, 18175b40, 3ff87ed3, 2e959fa1; stack spec c80448bf; D-160, D-162) |
| S-032 | Templating parity (F-23) | Case-insensitive `{{keyword}}`, `_url`/`_link` auto-link, `\n` handling and sanitisation produce byte-identical output (except the four logged departures: S-033, D-048, D-068, SA-26) to `legacy/shared/src/templating/*.ts` on a fixture set taken from legacy tests; missing-column check on Message and Recipients steps | P0 | FE | M 4 | done (wave 2): 190/200 byte-identical, 10 are the logged departures (ae4afcc); missing-column check already built |
| S-033 | Server-side allowed image hosts (D-006) | API rejects bodies with images outside the allow-list, for UI and API callers; the app CSP `img-src` (today `'self'` only, so remote images likely show broken in the editor) is opened to exactly the allowed hosts (system-architect, 2026-10-20; the campaign preview already uses its own route with `img-src https:`) | P0 | FE | S 1 | done (D-134, D-136) |
| S-034 | Email theme and branding (F-24) | `.gov.sg` masthead rule, preheader, footer with unsubscribe link; structure from `legacy/shared/src/theme/index.ts`, look per `ux/visual-design.md` Postmark (D-072): system font stack with web fonts only where supported, tested in the main email clients | P0 | FE | M 3 | done (Sprint 5) except the human's email-client check (`ux/mockups/email-preview.html` checklist) |
| S-035 | BCC me at send time (F-25) | Toggle applies to the send even if changed after upload | P1 | FE | S 1 | done (00acac79, e7d3e627), designer signed off |
| S-036 | File attachment links (F-22) | Upload ≤ 50 MB; content-type check and malware scan before the link works; link served as download with a safe content type | P1 | FE | M 5 | done (d02fe441, c7ea665a, 0dcf1b4e, 299bff25), designer signed off |
| S-138 | Upload images in the editor (new, human 2026-11-23, D-159 (2)) | Officer adds an image to the message by upload or drag-and-drop, not only by URL; Postwoman checks type and size, scans it, and hosts it at a public URL mail clients can fetch; the uploaded host is in the S-033 allow-list and the app CSP `img-src`; images by URL from allowed hosts still work; storage, URL lifetime and limits as ruled from the system-architect and infra-expert notes; editor chunk budget (150 kB) still met | P1 | FE | M: new upload route + scan hook, editor image control, allow-list and CSP change, infra (bucket, public delivery); depends on S-036's scan path; risk medium (public hosting) | done (d02fe441, c7ea665a, 0dcf1b4e, 299bff25), designer signed off |
| S-037 | Password-protected email, v2 (F-28) | Message A requires `{{protectedlink}}`; Message B encrypted in the browser with a stronger KDF tagged `v2`; officer warned before leaving the page (no draft of Message B) | P1 | FE | M 5 | dropped (D-177), replaced by the Singpass epic |

## E4. Recipients and mailing lists (J3, J10)

| ID | Story | Acceptance criteria | Pri | Owner | Est | Status |
|---|---|---|---|---|---|---|
| S-040 | CSV upload with async processing (F-30) | Direct-to-S3 upload; progress shown; ≤ 1M rows and the file-size cap from arch §5 (D-022); `recipient` column required (a message field missing from the file is a review blocker, not an import failure, D-083); UTF-8 BOM handled; sample CSV download; row problems list the first 20 rows plus a download of all, not just the first error; presigned PUT URLs are generated with `requestChecksumCalculation: 'WHEN_REQUIRED'`, because AWS SDK v3 otherwise signs an empty-body CRC32 and browser uploads fail with BadDigest (found in S-002, infra.md §1) | P0 | FE | L 7 | done (Sprint 5) |
| S-041 | Recipient review before send (F-31, F-32, D-008) | Shows valid, invalid (with reasons), duplicate and suppressed counts; downloadable invalid rows; de-duplicate on by default with an opt-out; validation at upload; depends on the data-model fix allowing kept duplicates (FE-3 C1, arch §5); field check shows each message field found/missing and counts of empty values (e.g. "41 rows have an empty date"); row problems list the first 20 rows plus a download of all of them | P0 | FE | M 5 | done (Sprint 5) |
| S-042 | Mailing lists: create, upload members, edit, delete (M-01) | Officer-owned lists (Q-008a); members de-duplicated; list shows member and unsubscribed counts; audit logged; add members by paste (one address per line) or upload; "add" vs "replace all" shows a diff summary before saving; list detail page with columns, recent campaigns and used-by; delete blocked while a scheduled or sending campaign uses the list; uploads never resubscribe an unsubscribed member | P0 | FE | L 8 | done (wave 2: 8a6cb33, 00ab2c3, 1e68c99, c99ed4f; SA-64 90bdbf8) |
| S-043 | Campaign targets a list or a one-off CSV (M-01) | Recipients step offers both; list campaigns snapshot members at send start | P0 | FE | M 3 | done (wave 2: 2dc514e, 00ab2c3; SA-64 90bdbf8) |
| S-044 | Protected-email recipients (F-33) | `recipient,password` CSV validated and encrypted in the browser; passwords never sent to the server in plain text; one-off CSV only, never a mailing list (D-024) | P1 | FE | M 5 | dropped (D-177), replaced by the Singpass epic |
| S-045 | .xlsx upload (same as S-121) | Accepts .xlsx with the same rules as CSV | P2 | FE | — | todo |

## E5. Test, send, schedule, stop (J4, J5, G-03)

| ID | Story | Acceptance criteria | Pri | Owner | Est | Status |
|---|---|---|---|---|---|---|
| S-050 | Test send (F-40) | Sends the rendered first row to an address the officer gives; re-test required after the message changes (D-022); up to 5 test addresses (prefilled with the officer's email) and the officer picks which recipient row fills the fields (J4); re-test needed when subject, from, reply-to, body or attachments change | P0 | FE | M 3 | done (Sprint 5) |
| S-051 | Send confirmation (F-44, D-009) | Recipient preview with Previous/Next across rows (J5; finding one recipient is the To view's "Find a recipient", D-088, so the preview has no Find, PM 2026-10-28); confirm shows campaign name, recipient count, list or file name, from address and subject; send errors shown, never swallowed; feedback form only after a confirmed send (F-93) | P0 | FE | M 5 | done (Sprint 6) |
| S-052a | Send pipeline core on BullMQ Pro (ADR-0001) | Materialise deliveries; chunk jobs (job ids without `:`); one group per campaign run; global limiter at 80% of 0.9 × SES quota (D-028); claim only `queued` rows; SES client `maxAttempts: 1`; forward-only result writes; the From display name ("<name> via Postman", D-066) is RFC 5322/2047-encoded when the mail is built, because drafts may hold `<`, `>` and `"` (D-067; system-architect SA-20) | P0 | FE | L 7 | done (Sprint 6) |
| S-052b | Send pipeline resilience + load test | SES throttling returns rows to `queued`; sweeper marks expired leases `unconfirmed`; reconciler rebuilds jobs after Redis loss; staging load test: 500k recipients at 360/s (D-028, 500/s quota) finish in ≤ 25 min with zero duplicate sends and zero throttling failures left in `failed` | P0 | FE | M 5 | local done (Sprint 6, 100k: 0 duplicates, 349/s clean); 500k staging run waits for Pulumi staging (runbook infra.md §9.2) |
| S-053 | Suppression at send start (D-013, ADR-0003) | List and officer scopes plus the global blacklist applied once at send start; skipped recipients appear in the report as unsubscribed/blacklisted; policy is data, audit logged | P0 | FE | M 3 | done (wave 1, D-146): skipped_* rows at materialise, one skip rule (a6495f9); tested at d2359fc (SA-58) |
| S-054 | Schedule, reschedule, cancel (F-46) | Time picker shows SGT; must be in the future; cancel returns the campaign to draft; scheduled sends honour unsubscribes that arrive before start | P0 | FE | M 3 | done (wave 2: FE-107, b65a4fb, 86f671e, 2824976; SA-64 90bdbf8) |
| S-055 | Stop and resume sending (G-03, D-022) | "Stop sending" holds every message not yet handed to SES: no new SES call for the run later than 5 s after Stop is confirmed (p95); Stopped state; "Resume" sends to everyone not yet sent; already-handed-over messages are reported | P0 | FE | M 4 | done (wave 1): Stop, Stopping, Stopped, Resume; Stop p95 192 ms at d2359fc; deadlocks fixed (063a81d, 27f5499, D-152) |
| S-056 | Retry errored messages (F-51, F-15) | Retries errored/unsent only; unconfirmed excluded unless the officer opts in; a sent campaign can't be re-sent; the status page's counts (per campaign, `campaign_stats_shards`) and its total (per run, `campaign_runs.recipient_count`) agree across retry runs (SA-34, Sprint 6) | P1 | FE | M 3 | done (6ecbf7a6), designer signed off |
| S-057 | Auto-halt on bounces (F-48) | Halts at > 10 and > 5% hard bounces (D-147 (5); legacy `legacy/docs/sending.md` used 10%); officer sees why and what to do next on the status page; next steps spelled out: download the report and filter for bounced, resume to the rest (bounced addresses are blacklisted and skipped, D-146); removing them from a list comes with S-042 | P0 | FE | M 3 | done (wave 1): halt at > 10 and > 5%; tested at d2359fc (SA-58) |
| S-058 | Completion email (F-49, D-022) | Officer gets an email when any campaign finishes, halts or a scheduled send fails (deliberate change from legacy, which only emails for scheduled/halted; D-022) | P1 | FE | S 2 | done (62918611; job in FE-126) |

## E6. Tracking and reports (J7)

| ID | Story | Acceptance criteria | Pri | Owner | Est | Status |
|---|---|---|---|---|---|---|
| S-060 | SES events via SNS → SQS (F-53, D-006) | Delivery, bounce, complaint, open events update deliveries; replayed events are no-ops and out-of-order events never move a delivery backwards (precedence table in arch §6); no public callback endpoint; complaints add to the blacklist (fixes `legacy/backend/src/email/utils/callback/parsers/ses.ts:221-229`) | P0 | FE | M 5 | done (Sprint 6) |
| S-061 | Live progress (F-50) | Counts for sent, delivered, bounced, invalid, unsubscribed/suppressed, unconfirmed; never shows "sent" before the first update (UX-1 pain point) | P0 | FE | M 4 | done (wave 2: FE-107, b65a4fb, d9824b3; SA-64 90bdbf8) |
| S-062 | Delivery report export (F-52) | CSV with recipient, status, reason, time; recipients skipped at send start (blacklisted, unsubscribed) are written as `skipped_*` rows at materialise so the report shows who was skipped at send time, not a later live join (ADR-0003 note, SA-35); available after sending; nightly job deletes recipient data 30 days after sending (D-022); weekly digest of reports expiring in 7–14 days (F-95) | P0 | FE | L 6 | done (wave 1): streamed CSV (D-149 (4)); 1M rows exported, api memory +10 MB (3f3eb7e, 37c3cde) |
| S-063 | Global blacklist (F-54) | Hard bounces and complaints suppress all future sends; transactional API rejects blacklisted main recipient as legacy | P0 | FE | S 2 | done (wave 1): blacklist and test-send refusal; transactional-API rejection moves to S-082 (D-146) |
| S-064 | Sending animation (human request 2026-10-29) | While a campaign is Starting or Sending, the status page shows a short, calm animation in the Postmark style (e.g. envelopes or a stamp moving to the post), designed by ux-designer as whole screens; stops at Sent; nothing moves under `prefers-reduced-motion`; decorative only (`aria-hidden`, no announcements, D-102 status rules unchanged); CSS or SVG, no animation library; home JS budget (D-075) still met | P1 | FE | S 2 | done (c5c12d5b), designer signed off |
| S-065 | Status page shows it updates itself, with a manual Refresh (human 2026-10-29) | Polling already works (FE-56); the human didn't realise the counts were updating. While Starting or Sending the status card says so plainly, e.g. "Updates automatically · Updated 10:54:12 am", with a "Refresh" button that fetches now (disabled for the second it's fetching); after Sent the same line shows the slower cadence; the existing "Couldn't refresh … Refresh now" state (9c) folds into it; designed by ux-designer; the status region still announces state changes only (D-102) | P1 | FE, UX | S 1 | done (b144a482, 5a3ee747, error box in 6ecbf7a6), designer signed off |

## E7. Citizen-facing pages (J11)

| ID | Story | Acceptance criteria | Pri | Owner | Est | Status |
|---|---|---|---|---|---|---|
| S-070 | Unsubscribe v2 with one-click (F-55, D-013) | Opaque token links; RFC 8058 `List-Unsubscribe-Post`; per-list or per-officer suppression; optional reason asked after (D-022); "subscribe me back"; per-IP rate limit returns 429 with a friendly page | P0 | FE | M 5 | done (wave 1): officer scope only until lists (S-042); end-to-end unsubscribe through the fake inbox (9650540) |
| S-072 | Protected email unlock page (F-28) | `v2` payloads for Postwoman campaigns decrypt in the browser; "only trust .gov.sg links" notice; per-IP rate limit returns 429 with a friendly page. Legacy `/p/1` links out of scope (D-045) | P1 | FE | S/M: ~5 files (crypto-protected v2 + known-answer tests, unlock page, one public route + D-023 limits); depends on S-010; risk low | dropped (D-177), replaced by the Singpass epic |

## E8. Programmatic API (J12)

| ID | Story | Acceptance criteria | Pri | Owner | Est | Status |
|---|---|---|---|---|---|---|
| S-080 | API keys (F-70) | Create (shown once), list (last 5 chars), edit contacts, delete; 6-month expiry; expiry badge in the list; the copy-once dialog can't close until the officer ticks "I've saved this key" | P0 | FE | M 4 | done (wave 2: 83bd609, a6810c7, c5b4459; SA-64 90bdbf8) |
| S-081 | API key expiry reminders (F-71) | Emails at 28/14/3/1 days to notification contacts, sent by an internal job (not via the public API) | P1 | FE | S 2 | done (98df21d0; #rotate link needs S-103, D-206) |
| S-082 | Transactional email API (F-72) | Same request/response contract as `legacy/backend/src/email/routes/email-transactional.routes.ts`, with contract fixtures from `legacy/backend/src/email/routes/tests/email-transactional.routes.test.ts` and `legacy/bruno/postman-email/`; cc/bcc ≤ 49; attachments refused with legacy's 403 from the shared sender (D-155 (4); attachments come with S-090); classification, tag, disable_tracking; per-user rate limit; new optional idempotency key; bodies kept 30 days | P0 | FE | L 8 | done (wave 2: FE-120 (…85a1fd2); SA-64 90bdbf8) |
| S-083 | Campaign API via API key (F-75) | Create, upload, send email campaigns with an API key, as legacy (no OpenAPI, D-037) | P1 | FE | M 4 | deferred to after wave 3 (D-159; Q-002) |

## E9. Settings and OGP admin (J9, G-02)

| ID | Story | Acceptance criteria | Pri | Owner | Est | Status |
|---|---|---|---|---|---|---|
| S-093 | Admin: suppression policy (ADR-0003) | Admin can change scope/enforcement per campaign type; audit logged. Moved to P2 (FE-4): in MVP the policy is a table seeded by migration, changed only by audited migrations (D-033) | P2 | FE | S 2 | todo |

## E10. Help and public pages

| ID | Story | Acceptance criteria | Pri | Owner | Est | Status |
|---|---|---|---|---|---|---|
| S-100 | Landing page (F-90) | Short page with sign-in, guide and contact links; counter optional | P1 | FE | S 1 | done (c1073580), designer signed off |
| S-101 | Navigation, guide/contact links, error page (F-94, F-96) | Unknown routes show the error page, not a blank page | P0 | FE | S 2 | done (9ffe9758; error page and 404 built earlier), designer signed off (UX-74) |
| S-102 | Accessibility verification | axe checks in CI on every page; manual keyboard and screen-reader audit of the 3 wireframed journeys against `ux/accessibility.md` (WCAG 2.2 AA) before pilot | P0 | FE | M 3 | todo |
| S-103 | Documentation site with Fumadocs (human request 2026-10-29) | Officer guide for Postman (sign in, create a campaign, recipients file, personalisation fields, test send, sending, status, bounces and unsubscribes) built with Fumadocs as `apps/docs`; content in MDX in the repo; search; Postman look (`ux/visual-design.md`); static export served from AWS (S3 + CloudFront, `infra.md`); linked from the app's guide link (S-101) and footer; content reviewed with the content-design guide; screenshots from the e2e suite; include how to upload an image or attachment in the editor (S-138, S-036; D-159 (3) reverses D-143 (3)); also pages for mailing lists, scheduling, stop and resume, API keys and the transactional API, protected email (with S-072) and rename, duplicate and delete (with S-022) (PM, 2026-11-23, from FE-143); the page `/api/keys/#rotate` exists, because S-081 reminder emails link to it (D-206) | P1 | FE, UX | M 4 | local done (8f7fca34, f252578e, 06936f26, ea6f7989, 2c3bd544; designer signed off UX-74; IE-61 787069aa); every criterion met except "served from AWS", which waits for the S-006 Pulumi distribution (infra.md §13 item 7) |
| S-104 | Product analytics with PostHog (human request 2026-10-29) | Set up with `@posthog/wizard` in `apps/web`; events for the main journey (campaign created, file uploaded, test sent, sent, sent without a test); never captures recipient data, message content, file names or officer emails (distinct id is an opaque officer id); session replay off, or on with every input and the preview masked; CSP `connect-src`/`script-src` updated for the PostHog host; home JS budget (D-075) met or raised with a reason; host and retention decided when it is picked up | P2 | FE | S 2 | todo (not scheduled; out of MVP for now, D-150) |
| S-105 | Officer support in PostHog Support with AI triage (human request 2026-10-29) | Officers raise support requests through PostHog Support (in-app chat widget and/or email), replacing or alongside the FormSG "Contact us" link (D-061); tickets carry the officer's session context from S-104 under the same masking rules (no recipient data or message content); PostHog AI triages and drafts answers; "self-driving" may open pull requests only against `pregnantboy/postwoman` (never `opengovsg/postmangovsg`), on a branch, never merged without human review; who answers tickets and the response time are agreed before launch | P2 | FE, Human | M 3 | todo (not scheduled; after S-104; out of MVP for now, D-150) |

## E11. Launch (D-045; no data migration)

| ID | Story | Acceptance criteria | Pri | Owner | Est | Status |
|---|---|---|---|---|---|---|
| S-111 | Launch runbook and rollback (D-045) | Go-live steps for the new app on its own hostname (Q-009), rollback rehearsed on staging; go/no-go includes granted SES quota in the new account, Postwoman sender domain verified with DKIM/DMARC, alarms live, pg_partman script run (D-051); no data cutover | P0 | FE + Human | S: runbook doc + staging/prod smoke script; depends on Pulumi envs, S-113, Q-009; risk low for FE | todo |

## E13. Redesign (D-108, next phase)

| ID | Story | Acceptance criteria | Pri | Owner | Est | Status |
|---|---|---|---|---|---|---|
| S-130 | New visual system with Impeccable | A new visual world chosen with the human from 2-3 whole-screen directions (Impeccable new-work); recorded in `apps/web/DESIGN.md` (replacing the interim issues file); bolder, more modern and more intuitive than Postmark while keeping the gov.sg masthead rules, plain voice and WCAG 2.2 AA | P1 | UX, Human | M | done (Envelope, D-119/D-120) |
| S-131 | Redesigned campaign journey | Campaign list, campaign page, test dialog, send dialog and status page rebuilt in the new system; every issue in `apps/web/DESIGN.md` "Known issues" fixed or explicitly ruled out; Send stays primary (D-108); all safety behaviour unchanged; e2e, axe and budgets green; re-critique scores higher than 26/40 | P1 | FE, UX | L | done (D-131; 33/40) |
| S-132 | Redesigned sign-in, editor, recipients review and citizen email | The remaining surfaces moved to the new system, including the citizen email theme (S-034) | P1 | FE, UX | L | done (D-132..D-145) |
| S-133 | Warn when the email is too long for Gmail | Review warns when the rendered email for the preview row passes about 95 kB, because Gmail clips at 102 kB and hides the footer and Unsubscribe (IE-44, D-135 (6)) | P2 | FE | S | todo |
| S-155 | The postie around the app (D-168) | The mascot appears in empty states (resting), errors (puzzled) and carries the sending animation (S-064), as still twins under reduced motion, with the per-pose sizes reported; officer working screens otherwise stay illustration-free (D-118) | P2 | UX, FE | per screen | todo, after S-154 |

---

## E14. Singpass-verified email: dropped (D-241)

Removed on 2026-12-28 before it was ever deployed. The code from the `done` stories below is gone, except the forward
migrations (`0018` to `0020`; `0021_drop_singpass` undoes them). The rows stay as the record; the design is in ADR 0006 (withdrawn).

| ID | Story | Acceptance criteria | Pri | Owner | Scope | Status |
|---|---|---|---|---|---|---|
| S-139 | Singpass onboarding | Login apps for staging and production with the `user.identity` scope approved (justified against the PDPC NRIC guidelines), user-journey submission accepted, JWKS registered, per-transaction price known | P1 | Human | external | dropped (D-241) |
| S-140 | Key accounts, KMS keys and alarms | Two key accounts (non-prod, prod) created with root removed; `pw-<env>-msg` and `pw-<env>-nric-mac` exist and cannot be deleted; key changes pass only through CI, with an alert on every change (no second approver, D-209); every alarm in infra.md §1.6 fires in a drill; no trail excludes KMS (Q-I20, Q-I21) | P1 | infra-expert (code), Human (AWS accounts) | infra, per §1.6 | dropped (D-241) |
| S-141 | `unlock` service infrastructure | Fourth ECS service with ALB paths `/p`, `/p/*`, `/.well-known/jwks.json`; only role with Decrypt; sealed session key secret; egress to Singpass only | P1 | infra-expert (code), Human (AWS accounts) | infra, per §1.6 | dropped (D-241) |
| S-142 | Fake Singpass for local dev and CI | A fake OIDC provider in docker-compose that issues FAPI-shaped tokens with a chosen NRIC or FIN; e2e uses it | P1 | FE | one service plus helpers | done (cca586c) |
| S-143 | NRIC and FIN format check (checksum deferred, D-192) | One shared function used by browser and server: normalise (NFKC, strip all white space, upper-case) and check `^[STFGM][0-9]{7}[A-Z]$`; no checksum until an authoritative source exists; known-answer tests for the normalising and the pattern; the checksum later replaces one module | P1 | FE | one package module plus tests | done (5bf30e7) |
| S-144 | Officer flow: Singpass campaign type | Type picked at create and fixed; `recipient` and `nric` or FIN columns; checksum check in the browser; Message B filled in the browser and never stored as a template; expiry choice (30 days, 90 days, 1 year default, 2 years); problem rows named by row number, email and reason, never NRIC (D-180); copy says Postman stores the message encrypted and shows it only to the named person; designs approved by the human first | P1 | UX, FE | create dialog, editor, upload review | done (8333523, 4501562; image hold in S-153) |
| S-145 | Import: encrypt, hash, delete | worker-jobs encrypts each row under its own KMS data key, hashes the NRIC with the KMS MAC key, binds the hash and ids into the encryption, dedupes on (address, NRIC), caps at 10,000 rows, deletes the raw file after the import commits; no NRIC in rows, logs, metrics or audit | P1 | FE | import hook points; after S-150 | done (45b7435) |
| S-146 | Citizen flow | Singpass login (PAR, PKCE, DPoP), open, mismatch, expired, cancelled and Singpass-down pages; unknown id, malformed id and mismatch show the same page; delegated logins refused; session 15 minutes; 300 login starts per IP per 15 minutes and 60 opens per session; Decrypt runs only after a match; designs approved by the human first | P1 | UX, FE | `unlock` service pages and routes | built against the fakes (d3967ec); real Singpass checks wait for S-139 and S-156 |
| S-147 | Test send for Singpass campaigns | Test emails link to a fixed `/p/test` page because the officer cannot open a citizen's message | P1 | FE | one route, one page | done (a121265) |
| S-148 | Expiry job and tombstones | A nightly job sets ciphertext and wrapped key to NULL and sets `expired_at` for messages past the officer's chosen expiry (durations per Q-S2); the row stays as a tombstone (id and MAC), so only the person it was for sees "expired" and everyone else sees "not sent to this Singpass account"; tombstones are deleted a year after expiry; no audit row per open (CloudTrail has it) | P1 | FE | one job | done (78fb3d3) |
| S-149 | Remove password-protected code | A forward migration stops with a clear error if any `kind='protected'` row exists, otherwise drops `protected_messages` and the `protected` value from the checks; the removal list in ADR 0006 §9 is done (reshape first, delete password-only parts); shared files keep their other branches | P1 | FE | one migration plus edits in about 40 files | done (06cb93c, b0e09d0) |
| S-150 | Migration: Singpass schema | Additive only, before S-145 and S-146: `singpass_messages`, `kind` value `singpass`, `singpass_retention_days`, the new error and reason codes; `protected_messages` and the `protected` kind stay in place until S-149 | P1 | FE | one migration | done (37e55b9) |
| S-151 | Opened status for Singpass messages (D-188) | `unlock` records the first-open time per message after a successful decrypt; the campaign page and report show the owner an opened count, plus a list (email, opened or not, first-opened time) and its download only while delivery data exists (30 days after the last run); after that the count only (D-191); before tombstones are deleted (a year after expiry) the nightly job writes the final count to `campaigns.singpass_opened_count` (new column in S-151's own migration; S-150's 0019 is unchanged) so "N of M opened" stays for the campaign's life, with M the run's sent count from `campaign_stats_shards`; no NRIC or FIN anywhere (D-180); the sent page no longer says Postman doesn't show who opened; database access for `unlock` reworked by architect and infra; designs approved by the human first | P1 | UX, FE | one column or table, one report view | done (0cbd220) |
| S-152 | Fake KMS for local and CI (ADR 0006 §9a) | A fake KMS service in `packages/testkit` that speaks the KMS JSON protocol for GenerateDataKey, Decrypt and GenerateMac so the real AWS SDK client runs unchanged against a local-only `KMS_ENDPOINT` (refused by production config, as `SES_ENDPOINT`); tests prove: round trip, any encryption-context change fails Decrypt, wrong KeyId or flipped byte fails, MAC deterministic per key and message and different across keys and messages, per-role denials per ADR §5 (api denied all, worker-jobs cannot Decrypt, unlock cannot GenerateDataKey), and at app level a changed id_mac, mac_key, id or link_id or a ciphertext moved to another row fails to open, and a mismatch never calls Decrypt | P1 | FE | one testkit service plus tests, before S-145 | done (6a1dc37) |
| S-153 | Hold the upload while a private-message image is checking or failed (UX-73 b-image-checking, b-image-failed, b-flag) | The sheet holds Upload while an image in the private message is still being virus-checked and shows the failed or flagged state, as for standard emails (SA-70 M13a); needs a per-image status check in the editor; the server already re-sanitises image URLs against S-033 and serves infected files as 410 | P1 | FE | one status check plus the three states | done (8be4e8d) |
| S-154 | Pop-up postie and Singpass button on the citizen pages | The pose files from the approved art (round 2 direction c, D-175) are served under `/p/assets/` as still and animated twins via `<picture>` (reduced motion), with the sizes in the mascot README; the login button uses Singpass's own button asset and rules once onboarding provides them (S-139); axe clean at 1280 and 320 | P1 | UX, FE | pose files plus one button asset | dropped (D-241); pose files were done (3280df1) |
| S-156 | Staging verification of the Singpass flow | In staging with real Singpass and KMS: a real cancel's callback, return from a mail app's built-in browser with the cookie intact, the real `acr` values, DPoP nonce behaviour, and a decrypt from outside the VPC refused (infra.md §13, needs real credentials) | P1 | FE + Human | checklist | dropped (D-241) |
| S-158 | Switch for Singpass-verified email (D-211) | One server-side setting, off by default, turns E14 on or off. Off: the option to choose Singpass-verified email is gone from the campaign page, its API routes return 404, the `unlock` routes are not served, the worker and api start with no KMS settings (`packages/core/src/config.ts:200-209`, worker `main.ts:40`), and nothing about it shows in the app; existing data is untouched. The guide is a static export, so a build-time docs switch leaves out its 4 Singpass-verified email pages. On: today's behaviour. Tests in both states; the Vercel demo (D-212) and production launch both run with it off | P0 | FE | one config key, route guards, web hides the option, tests | done (39f5ade9): switch `SINGPASS_VERIFIED_EMAIL`, off by default; campaigns made before it went off still list and open, only E14 routes 404 |
| S-157 | `unlock` self-test canary and metrics dimension (ADR 0006 §9a, infra.md §1.6 c and §13) | A one-off command run as a worker-jobs task makes a canary blob (context `pw_msg = "canary"`) stored as plain config for `unlock`; `unlock` decrypts it at start-up (the deploy fails if that fails) and every 5 minutes (`unlock_selftest`, pages after 2 failures); `unlock` emits metrics with `service=unlock`; tests over the fake KMS including a policy change that breaks the decrypt | P1 | FE | one command, one check, one dimension | done (b38b02f; suites green with 483b5c5) |

---

## E15 Vercel demo for testers (D-212, D-214 to D-218; not MVP)

Design: `docs/rewrite/notes/system-architect-demo-vercel.md` (SA-72, 827bb03a). The owner sets up every account and runs every deploy (D-218); agents write code, config and setup notes only.

| ID | Story | Acceptance criteria | Pri | Owner | Scope | Status |
|---|---|---|---|---|---|---|
| S-159 | Demo spike files (design D-0) | `vercel.json` (Function, Daemon, `sin1`, previews off), the Neon root PEM in `packages/core/certs/`, `Dockerfile.vercel` only if needed, and a step-by-step setup and pass/fail checklist the owner runs (design §6 D-0, §7) | P1 | FE + Human | config files and a checklist | files done (7505d340); owner runs Phase A of `docs/rewrite/notes/fullstack-engineer-demo-setup.md`; Neon root cert waits for the Neon host |
| S-160 | `DEMO_MODE` config (design D-1) | Five check changes and the guards in design §6 D-1; every relaxed check stays strict with `DEMO_MODE` off (tests both ways); refuses on ECS, without the Vercel signal, or with S-158 on | P1 | FE | `config.ts`, tests | done (f11d4ac7) |
| S-161 | Demo email transport (design D-2) | Fake SES moves into `packages/core/src/demo`; the two factories pick it under `DEMO_MODE`; one shared real-client builder throws under `DEMO_MODE` (test allows exactly one `new SESv2Client`); outbox in Redis | P1 | FE | core demo module, two factories, one call site | done (a7121c25) |
| S-162 | Redis-list SQS stand-in (design D-3) | Both consumers run unchanged on it under `DEMO_MODE`; one blocking connection per loop; events int test passes through it | P1 | FE | worker `main.ts`, small module | done (793fd2f6): at-most-once delivery, fine for a demo |
| S-163 | Demo screens (design D-4) | Banner on every page, `/demo/inbox` in a sandboxed iframe, OTP code on the login page, `example.gov.sg` and simulator hints; routes exist only under `DEMO_MODE`; axe clean at 1280 and 320 | P1 | FE (UX check) | two api routes, one page, login addition, banner | done (4a0a1d4b) |
| S-164 | Nightly reset and demo seed (design D-5) | 03:00 SGT: truncate as `migrator_user` (read from `MIGRATOR_DATABASE_URL` only under `DEMO_MODE`), `FLUSHDB`, exit; 3 attempts; demo seed after restart | P1 | FE | one job, one seed script | done (2321674d) |
| S-165 | Demo host moves to Railway (D-221) | The api and worker build and start on Railway from one image with `NPM_TASKFORCESH_TOKEN` as a build argument; `DEMO_MODE` accepts Railway's platform signal and still refuses on ECS; the nightly reset restarts the worker; the setup page lists the owner's steps and pass/fail checks; Vercel-only files are removed or kept with a stated reason | P1 | FE + Human | Railway config, the `DEMO_MODE` platform guard, setup page | code done (6d561e2d to 8c0e8e7f), then replaced by S-166 (D-226): the demo went back to Vercel |
| S-166 | Demo back on Vercel with a GitHub Actions image build (D-223 to D-226) | A workflow on `main` builds `Dockerfile` with the token as a BuildKit secret and pushes to Vercel's registry through OIDC, with no build args and no push to `main`; `Dockerfile.vercel` is one `FROM` line pinned by digest, used by the Function and the Daemon; `DEMO_MODE` needs `VERCEL_REGION` again and still refuses on ECS; the Railway-only rule and files are gone; `docs/vercel-demo.md` lists the owner's steps and pass/fail checks, first check "the workflow pushes the image" | P1 | FE + Human | workflow, `vercel.json`, `Dockerfile.vercel`, the `DEMO_MODE` guard, setup page | demo is up at `https://postwoman-zeta.vercel.app` (2026-12-21, pin 2e0f0722, D-229): worker and api both start. Open: sign-in and a real send, the nightly reset restart, the forged-IP check, public attachments bucket, storage integration tests, e2e suite |

## Below the cut line (E12, post-MVP)

| ID | Story | Pri | Notes |
|---|---|---|---|
| S-120 | Teams and shared campaigns/lists (G-01, J14) | P2 | D-014; `team_id` reserved now |
| S-121 | .xlsx upload (S-045) | P2 | D-022 fast follow |
| S-122 | Agency-shared mailing lists | P2 | Needs teams |
| S-123 | Webhooks for transactional email status to agency systems | P2 | useSend has it; not in legacy |
| S-090 | Custom from-addresses per agency (F-80) | P2 | Also brings transactional attachments and sending as an agency address, which legacy integrators used (D-155 (4), Q-A6). Planned after MVP (D-052); one Postwoman sender until then |
| S-091 | Admin: whitelist, agencies, logos (F-05, F-81, G-02) | P2 | Below the line by D-052 |
| S-092 | Admin: site banner (F-91, F-92) | P2 | Below the line by D-052 |
| S-113 | Agency custom from-domain DKIM | P2 | Below the line by D-052; needed with S-090 |
| S-112 | Sunset notices for SMS/Telegram/GovSG agencies and how to move to Postwoman | P2 | Moved below the line by D-045 |
| S-114 | Pilot with 2-3 volunteer agencies before wider launch | P2 | Moved below the line by D-045 |
| S-125 | Legacy link compatibility (unsubscribe v1, `/p/1`, `/v1/attachments`, legacy API keys) | P2 | Out of scope (D-045); revisit protected-message links if needed |
| S-124 | In-app request form for a new custom from address, routed to the admin console | P2 | Replaces the FormSG request (F-80); D-034 |
| S-134 | Remove one member from a found row on a list's page | P2 | UX-66 lists critique (3005698); today it's done with Remove recipients (D-155 (1)) |
| S-135 | Last-used list first in the Choose recipients picker | P2 | UX-66 recipients critique (3005698) |
| S-136 | Quick schedule picks, such as "Tomorrow 9:00 am" | P2 | UX-66 schedule critique (3005698) |
| S-137 | "Create a replacement" for an expiring API key | P2 | UX-66 API keys critique (3005698); pairs with S-081 reminders |

## Dropped (human-approved, not in backlog)

Telegram (D-010), GovSG WhatsApp (D-011), demo campaigns and `/test` pages (D-012), SMS/Twilio
and SendGrid (D-015).

Password-protected email (D-177): officer-chosen passwords are often an NRIC or date of birth and can be guessed offline
after a database leak. Its replacement, Singpass-verified email (E14), was dropped as well (D-241), so Postwoman has no
protected email type.
