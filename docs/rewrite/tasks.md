# Rewrite Plan v1 — shared task list

## Resume here (2026-12-19, wave 3 stories done except S-101 and S-103)

- **Current work (2026-12-24, D-230):** the colour-block post office with stamps, E16 in backlog.md. S-167 (foundation and campaign list) first, then S-168 (sign in, not found, error), S-169 (campaign page, send sheet, status) and S-170 (mailing lists, API keys). S-171 (landing) is unblocked (D-235: C's text approved, waving postie instead of the cycling arrival) and built. Contract: `ux/redesign/flourish/BUILD.md`. The first screenshots go to the owner with the points in Q-036. S-155 is closed. A coordinator runs the build in Orca. **Status:** S-167 to S-170 are built and passing in the shared tree but not committed, with last fixes in progress. New owner decisions: D-232 (email headings, S-172), D-233 (no legs on the Sent page, S-169), D-234 (postie at a CRT computer on API keys, S-170), D-236 (site footer on the landing page only, S-173), D-237 (cut-card lift replaces the button flap, S-167; being built). S-171, S-172 and S-173 are built in the shared tree, not committed (S-172 now also covers private message headings, D-232 as extended). D-238 (new logo: the o wears the postie's cap) adds S-174 (logo and favicon), todo. D-239: no Contact us link in the signed-in bar.
- **State:** every wave 3 story is built and signed off except S-101 (nav, guide and contact links, error page) and S-103 (docs site). S-100 landing (c1073580), S-064 and S-065 (status page), S-022, S-035, S-036, S-138, S-056, S-058, S-081 and S-038 are done (backlog.md). Password-protected email was replaced by Singpass-verified email (S-149, ADR 0006); its build is done up to staging.
- **Now:** S-101 and S-103 (UX-73 mockups, then FE-145 and FE-146; designer sign-off; IE-61). S-103 must ship `/api/keys/#rotate`: S-081 reminder emails link there, and production must not send reminders before the guide is live (D-206).
- **Local stack ports:** 47100 to 47119, one env var each (README "Ports", 141f2be8).
- **Owner answers (2026-12-19):** S-005 observability stays in the launch wave. `scripts/protected-timing.html` is dropped (already deleted; the D-167 timing check is no longer needed). The S-140 second KMS approver was dropped later that day (D-209); `main` needs no PR review (D-210).
- **Waiting on the owner (skip, do not block):** Pulumi staging (S-006, infra.md §13) and the launch wave; Singpass production (S-139, S-140, S-141, S-156); the rest of the citizen emails and the unsubscribe page (Q-035), and the design points in Q-036.
- **Launch wave (needs S-006 staging):** S-005, S-102, S-111, S-052b 500k staging run. Deferred, not dropped: S-012, S-083 (Q-002). P2s unchanged.
- **Budgets:** home JS 144.7 of 150 kB by the gate (never the vite log); editor chunk 142.5 of 150; CSS 10.7 of 15; landing chunk 15 kB max with its own stylesheet. The docs site must add nothing to the signed-in home JS.
- **Rules to keep:** shared tree, commit only your own paths; never suggest `git stash`; SVG as `<img>` ignores reduced motion in Chromium, so ship still twins via `<picture>`; hashes from `git log`.

# Wave 3 (D-159): protected email, uploads, campaign actions, landing page, docs site

Stories (backlog.md): **S-037**, **S-044**, **S-072** protected email (together, D-153); **S-022** rename, delete, duplicate;
**S-035** BCC me; **S-036** attachment upload; **S-038** fallback values; **S-138** image upload in the editor (new); **S-056** retry
errored; **S-058** completion email; **S-081** API key expiry reminders; **S-064** sending animation; **S-065** status page
auto-update (human: important); **S-100** landing page (human: most important of the public pages); **S-101** navigation, guide and
contact links, error page; **S-103** docs site (Fumadocs). Not in this wave: S-012, S-083 (deferred, Q-002); S-005, S-102, S-111
(launch wave).

**Order.** (1) In parallel, now: UX-69 landing directions (first); SA-66 protected email note, SA-67 uploads note, SA-68 campaign
actions, retry and notifications note (IE-59 cross-reviews all three); IE-58 infra note (SA-69 cross-reviews); IE-60 budget baseline;
UX-70..UX-72 mockups; test-only commits FE-124, FE-130, FE-136; FE-131 S-038 (no note: D-025 and the legacy fixtures are the spec);
FE-143 docs outline (prose, no code). (2) **Human gate PM-17:** landing direction picked; then UX-73 (docs site and nav in the picked
direction). (3) PM rules each note (PM-16). Server work then starts without waiting for the human: FE-126, FE-127, FE-132, FE-137,
FE-138. (4) Buildability FE-125, FE-133, FE-139, FE-142; SA-70 drift check. (5) **Human gate PM-18:** whole-screen mockups, in this
order: status animation and auto-update, protected email, editor uploads and campaign actions, landing build, docs and nav. No screen
code before its go-ahead. (6) Screens FE-128, FE-134, FE-140, FE-144..FE-146; reviews SA-70, UX-74. (7) IE-62 budgets, SA-71 sweep.
(8) Fixes FE-129, FE-135, FE-141, FE-147. (9) PM-19 docs, PM-20 close, stop for the human's review.

**Scope rulings (D-159, earlier decisions).** (a) Protected email: v2 is PBKDF2-SHA256 via WebCrypto, 600k iterations in a Web
Worker, iteration count stored per message; unlock page 5 failed tries per message then a 15-minute lockout, plus per-IP limits
(D-023). Passwords never reach the server in plain text; recipients from a one-off CSV only, never a mailing list (D-024): the
recipients step must show the list option unavailable for a protected campaign. Legacy `/p/1` links are out of scope (D-045).
(b) S-138 is new (legacy took images by URL only). Storage, public URL lifetime, limits, scanning and the allow-list/CSP change are
for SA-67 and IE-58 to propose and the PM to rule. S-036 keeps its AC (≤ 50 MB, content-type check and malware scan before the link
works, D-006). (c) S-038's pre-pass must leave every legacy template byte-identical (D-025; the S-032 fixtures prove it).
(d) S-058 emails on finish, halt or a failed scheduled send (D-022, deliberate change). S-058 and S-081 are system emails: reuse the
OTP sender path; IE says how they count against the D-155 (4a) quota split. (e) S-056 retries errored and unsent only; a sent
campaign can't be re-sent; counts and totals agree across retry runs (SA-34); D-152 lock order. (f) S-065 folds the existing
"Couldn't refresh" state in; the status region still announces state changes only (D-102). S-064 is decorative, `aria-hidden`,
still under `prefers-reduced-motion`, CSS or SVG, no animation library. (g) Landing page at `/` for signed-out visitors: sign-in,
guide and contact links, counter only if cheap (F-90). (h) Every new screen follows the D-156 copy rules.

**Specs.** `CLAUDE.md`; `apps/web/DESIGN.md` (Envelope, locked); `apps/web/PRODUCT.md`; `docs/rewrite/architecture.md` (§5, §6, §7,
§8); ADR-0003, ADR-0004; `backlog.md` rows above; `legacy-inventory.md` F-12, F-13, F-15, F-21, F-21b, F-22, F-25, F-28, F-33, F-49,
F-51, F-71, F-90, F-94, F-96; decisions D-006, D-022..D-025, D-045, D-102, D-142..D-159; wave 2 notes
`notes/system-architect-wave2-*.md`; mockups `docs/rewrite/ux/redesign/envelope/` (README, `_gen/`, `tokens.css`, `app.css`,
`status.html`, `editor.html`, `recipients.html`, `list.html`, `confirm.html`, `errors.html`, `signin.html`, `email.html`); safety
checklist `notes/system-architect-redesign-checklist.md`; `infra.md` §1, §6, §13. Legacy references (cite them):
`legacy/frontend/src/components/dashboard/create/email/ProtectedEmailRecipients.tsx`, `legacy/frontend/src/services/protect-csv.service.ts`,
`legacy/frontend/src/services/crypto.service.ts`, `legacy/frontend/src/components/protected/Protected.tsx`,
`legacy/backend/src/core/services/protected.service.ts` (S-037, S-044, S-072);
`legacy/frontend/src/components/common/rich-text-editor/controls/InlineAttachmentControl.tsx`,
`legacy/backend/src/core/routes/common-attachment.routes.ts`, `legacy/backend/src/core/middlewares/file-attachment.middleware.ts` (S-036);
`legacy/frontend/src/components/common/rich-text-editor/` (S-138, image by URL today); `legacy/frontend/src/components/dashboard/campaigns/Campaigns.tsx`,
`legacy/frontend/src/components/dashboard/create/duplicate-campaign-modal/DuplicateCampaignModal.tsx`,
`legacy/backend/src/core/routes/campaign.routes.ts` (S-022, S-035); `legacy/frontend/src/components/dashboard/create/email/EmailTemplate.tsx` (S-035);
`legacy/frontend/src/components/common/progress-details/ProgressDetails.tsx`, `legacy/docs/sending.md`, the `/retry` routes in
`legacy/backend/src/*/routes/*-campaign.routes.ts` (S-056); `legacy/worker/src/core/loaders/message-worker/index.ts` (`finalize`, S-058);
`legacy/sst/packages/functions/src/cron-jobs/api-key-expiry/` (S-081); `legacy/frontend/src/components/landing/Landing.tsx`,
`legacy/backend/src/core/routes/stats.routes.ts` (S-100); `legacy/frontend/src/components/common/nav-bar/NavBar.tsx`,
`legacy/frontend/src/components/error/Error.tsx` (S-101). If `legacy/` is missing, run `scripts/fetch-legacy.sh`. Skills:
`secure-auth` for S-037/S-044/S-072 and the upload routes; `production-crud` for S-022, S-036, S-138.

**Rules.** As wave 2 (the "Rules" list in the wave 2 section below): own paths only, `git commit -m ... -- <paths>` with the
Co-Authored-By trailer, no push or PR; reviewers send pass/fail with file:line to the author and `main`; only the PM rules on design,
layout or scope; screenshots at 1280×720 and 320 in `apps/web/ux-review/`; tests per D-154 (3); stack per D-154 (1), one run at a
time, announced, never AWS; mocked Playwright one at a time. Additions:
- **Migrations are serialised:** fullstack-engineer-2 `0015` (protected email), then fullstack-engineer-3 `0016` (uploads, campaign
  actions), then fullstack-engineer `0017` (retry, notifications) if needed. Announce before generating.
- **Budgets:** home JS 144.7/150 kB; editor chunk 142.5/150 kB, so the upload controls must say their chunk cost before they're built
  (IE-60); the landing page and docs site must not add to the signed-in home JS.
- **File split.** fullstack-engineer (S-056, S-058, S-081, S-064, S-065): `apps/web/src/campaigns/RunStatus.tsx`, `StatusBadge.tsx`,
  the send sheet and status code, `apps/worker/src/`, `packages/core/src/delivery/` (except `materialise.ts`),
  `packages/core/src/campaigns/send.ts`, new `packages/core/src/notifications/`, `apps/api/src/run.ts`, `send.ts`, retry routes.
  fullstack-engineer-2 (S-037, S-044, S-072, S-038): `packages/crypto-protected/`, `packages/templating/`, `packages/core/src/recipients/`,
  new `packages/core/src/protected/`, `apps/api/src/recipients.ts`, protected and unlock routes, `apps/web/src/recipients/`,
  `ReviewPanel.tsx`, new `apps/web/src/protected/`. fullstack-engineer-3 (S-022, S-035, S-036, S-138):
  `packages/core/src/campaigns/` (except `send.ts`), new `packages/core/src/uploads/`, the S-033 allow-list code, attachment and image
  routes, `apps/web/src/editor/`, `CampaignsPage.tsx`, `CampaignLayout.tsx`, `FromSection.tsx` and the message fields, rename, delete
  and duplicate dialogs. fullstack-engineer-4 (S-100, S-101, S-103): new `apps/docs/`, new `apps/web/src/landing/`, `NotFound` and the
  error page, `Footer.tsx`. **Shared files** (small, additive, announced, committed in the same step): as wave 2, plus
  `apps/web/src/shell.tsx` (nav: fullstack-engineer-4 leads), `packages/core/src/providers/uploads.ts`, `pnpm-workspace.yaml`, CSP in
  `apps/api/src/app.ts`.

## Wave 3: product-manager

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| PM-16 | Rulings and decision log | SA-66..SA-68, IE-58 and cross-reviews; messages | `decisions.md` | Each note ruled before its server build starts; every disagreement settled and logged | todo |
| PM-17 | Human gate: landing page direction | UX-69; FE-142 | Landing Directions artifact | The human picks a direction (or asks for changes); logged before UX-73 and FE-144 | todo |
| PM-18 | Human gate: wave 3 mockups | UX-70..UX-73; FE-125, FE-133, FE-139, FE-142; SA-70 | Wave 3 Mockups artifact | Go-ahead (or changes) logged per surface before its screen code | todo |
| PM-19 | Backlog, PRODUCT.md, inventory | build outcome | `backlog.md`, `apps/web/PRODUCT.md`, `legacy-inventory.md` | Statuses and AC match what was built | todo |
| PM-20 | Close wave 3, plan the launch wave | SA-71, IE-62 | `decisions.md`, `tasks.md` | Gates shown green; launch wave (S-005, S-102, S-111, S-052b) planned for the human | todo |

## Wave 3: system-architect

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| SA-66 | Protected email note (S-037, S-044, S-072) | D-023, D-024, D-045; arch §5, §6, §8; `packages/crypto-protected/`; `materialise.ts`; legacy F-28/F-33 files (Specs); `secure-auth` skill | `docs/rewrite/notes/system-architect-wave3-protected.md` | Rules on: v2 payload format and known-answer test vectors; what the server stores and never sees; how `materialise` and the send path treat a protected campaign (Message A with `{{protectedlink}}` per recipient); one-off CSV only and how the recipients step blocks lists; no draft of Message B and the leave-page warning; unlock route, D-023 lockout and per-IP limits, 429 page; test send of a protected campaign; schema for `0015`; invariants as testable lines | done: de537a5 (+ bde93bc, 32d5934, fdf3a1b); ruled D-164 |
| SA-67 | Uploads note (S-036 attachments, S-138 images) | D-006, D-159 (2); S-033 code and `system-architect-s033.md`; `packages/core/src/providers/uploads.ts`; `infra.md` §1; legacy F-22 files (Specs) | `docs/rewrite/notes/system-architect-wave3-uploads.md` | Rules on: upload flow (presigned PUT as for CSVs or through the API), size and type limits, scan before use and what the officer sees meanwhile, public URL format and lifetime, what happens to files when a campaign is deleted or duplicated, ownership and audit, the S-033 allow-list and app CSP change, citizen-facing download headers; schema for `0016`; invariants | done: bde93bc (+ fdf3a1b, 73fdd09, 0514371); ruled D-164 |
| SA-68 | Campaign actions, retry and notifications note (S-022, S-035, S-056, S-058, S-081) | arch §6, §7; D-022, D-152; SA-34; wave 2 schedule note; `send.ts`, `delivery/*`, `stats.ts`; `api_keys` table; legacy files (Specs) | `docs/rewrite/notes/system-architect-wave3-actions.md` | Rules on: soft delete and which states block it; what duplicate copies; BCC applied at send time; retry as a new run (errored and unsent only, unconfirmed opt-in), counts and totals across runs, lock order; completion email triggers and dedupe; expiry reminder job (28/14/3/1, idempotent, internal, not the public API); invariants | done: 3bab96d (+ fdf3a1b, 73fdd09); ruled D-164 |
| SA-69 | Cross-review IE-58 | infra-expert's IE-58 | message to infra-expert and `main` | Agree or disagree per point | done: per-point message to infra-expert and `main` (agree on all but item 9 detail: one column, not a table) |
| SA-70 | Drift check of mockups, then review build ranges | UX-70..UX-73; SA-66..SA-68 as ruled; FE-124..FE-147 commits | messages to authors and `main`; checklist section M | Every ruled behaviour kept in the mockups or a deliberate change sent to `main`; each build range pass/fail with file:line | in progress: mockups UX-70..UX-72 pass; all server ranges pass (FE-132, FE-137, FE-138, FE-126/127; M17, M18 closed); next: UX-73, screen ranges |
| SA-71 | Final invariants sweep | full stack run | checklist file | Every invariant (old and new) shown by a passing test | todo |

## Wave 3: infra-expert

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| IE-58 | Infra note for wave 3 | `infra.md` §1, §6, §7, §13; SA-66..SA-68 drafts; backlog rows | `infra.md` new section + §13 + message to system-architect and `main` | Covers: public delivery of uploaded images and attachments (bucket, CloudFront, cache, headers, abuse); malware scanning option and its cost; lifecycle and retention; unlock page behind WAF and its rate limits; system emails (S-058, S-081) against the D-155 (4a) quota split; the expiry-reminder schedule; landing page at `/` (caching, CSP); docs site static hosting (S3 + CloudFront); everything the human's Pulumi needs, per story | done |
| IE-59 | Cross-review SA-66, SA-67, SA-68 | the three notes | messages to system-architect and `main` | Agree or disagree per point; ops items added (metrics, no passwords, keys or addresses in logs) | done |
| IE-60 | Budget baseline for wave 3 | `pnpm --filter @postwoman/web build`; `routes.tsx`, `RunStatus.tsx`, editor chunk | `infra.md` §1.2 + message to the four engineers | States headroom for the animation and auto-update line on the status page, the upload controls in the editor chunk, the protected-email Web Worker, and the landing route (does `/` count as home JS?) | done |
| IE-61 | Review the landing build and docs site delivery | FE-144, FE-146 builds | message to fullstack-engineer-4 and `main` | Landing adds nothing to signed-in home JS; docs static export size, cache headers and CSP checked | todo |
| IE-62 | Final budgets and §13 | builds after the screens | `infra.md` | All D-075 budgets green, or the overage and an option to `main`; §13 matches what was built | todo |

## Wave 3: ux-designer

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| UX-69 | Landing page: 2 or 3 directions (first) | DESIGN.md; backlog S-100; F-90 and `legacy/frontend/src/components/landing/Landing.tsx`; `signin.html` | `docs/rewrite/ux/redesign/envelope/landing/` (one whole page per direction at 1280 and 320, real copy, sign-in, guide and contact links, optional counter) + `shots/` | 2 or 3 complete, distinct directions on whole screens (not swatches); each one sentence on its idea; D-156 copy; sloplint clean; sent to `main` | in progress: round 2 after the human found round 1 boring (impeccable; A Cancelled, B Departures, C Sorting run in `landing/round-2/`) |
| UX-70 | Mockups: sending animation and auto-update (S-064, S-065) | `status.html`; backlog S-064, S-065; D-102 | updated `status.html` (Starting, Sending, Sent, couldn't refresh, reduced motion) + `shots/` | Every state at 1280 and 320; animation storyboard or CSS prototype in the page; "Updates automatically · Updated …" with Refresh; sent to `main` | done: c8b0f14 (CSS prototype in `status.html#9b`; sync line; `refreshing`, `reduced`) |
| UX-71 | Mockups: protected email | `editor.html`, `recipients.html`, `confirm.html`; SA-66 draft; legacy F-28/F-33 files | `envelope/protected.html` (turn protection on, Message A with `{{protectedlink}}`, Message B, leave-page warning, `recipient,password` upload and errors, lists unavailable, test send) and `envelope/unlock.html` (citizen page: password, wrong, locked out, 429, ".gov.sg links only" notice) + `shots/` | Every state at 1280 and 320; sent to `main` | done: ecbd9de (to SA-66 draft and recommended Q-P1..Q-P5; `protected.html`, `unlock.html`) |
| UX-72 | Mockups: editor uploads and campaign actions | `editor.html`, `list.html`, `campaign-v4.html`, `email.html`; SA-67, SA-68 drafts | updated `editor.html` (image upload and drag-drop, attachment upload, scanning, failed, too big), `list.html` (rename, delete, duplicate), BCC me, retry on `status.html`, fallback-value hint, completion and expiry reminder emails + `shots/` | Every state at 1280 and 320; sent to `main` | done: f72083a, 2142b9f, a3102f4, 6aa5684 (to SA-67/68 drafts and recommended Q-U, Q-A) |
| UX-73 | Mockups: docs site and nav (after PM-17) | picked landing direction; backlog S-101, S-103; F-94, F-96; `errors.html` | `envelope/docs/` (home, article, search), nav with guide and contact links, error page + `shots/` | In the picked direction; Fumadocs-buildable (check with fullstack-engineer-4); sent to `main` | todo |
| UX-74 | Review built surfaces, critique, DESIGN.md | screenshots; built app | findings to authors and `main`; `.impeccable/critique/`; `apps/web/DESIGN.md` | Matches the mockups at 1280 and 320; focus, contrast, reduced motion, forced colours; every P0/P1 sent to `main`; DESIGN.md describes what was built | todo |

## Wave 3: fullstack-engineer (S-056, S-058, S-081, S-064, S-065; status page, worker)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-124 | Test-only commits before the changes | checklist; `delivery/*`, `stats.ts`, `send.ts`, `RunStatus.tsx`, `apps/worker/src/` | test commits | Current run-status, stats and polling invariants without a test get one; no product code changed; green | done (6c4d09f, b24bf19) |
| FE-125 | Buildability check of UX-70 and the retry part of UX-72 | `status.html`; IE-60 | message to ux-designer and `main` | Each state mapped to code; animation cost against home JS; risks named with options | done: UX-70 (c8b0f14) and UX-72 retry and system emails (a3102f4, 8fa1bdc, 6aa5684) buildable; sent to ux-designer and main |
| FE-126 | Build S-056 retry and S-058 completion email server | SA-68 as ruled | `delivery/`, `notifications/`, retry route, tests | Retry per SA-68 with a two-connection lock-order test; counts and totals agree across runs; completion email per trigger, deduped; unit and int tests | done (8f96496, e5c23f5, 06ea48a, 684d5e8, 4241333, 34c4a04, ceb5513, 074657b, 329e1cb, 71019fd, b77ce5d) |
| FE-127 | Build S-081 expiry reminders | SA-68 as ruled; IE-58 | `notifications/`, worker job, tests | 28/14/3/1-day emails to notification contacts, idempotent across restarts, internal job only; tests with a fake clock | done (4241333, 329e1cb) |
| FE-128 | Screens (after PM-18): animation, auto-update, retry | UX-70, UX-72 as approved | `apps/web/src/campaigns/`, tests | Per mockup at 1280 and 320; every state; reduced motion; mocked e2e, axe, screenshots; home JS change reported | todo |
| FE-129 | Review fixes and gates | SA/IE/UX findings | fix commits | Every finding fixed or disputed in writing to `main`; all gates green | todo |

## Wave 3: fullstack-engineer-2 (S-037, S-044, S-072, S-038; protected email, templating)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-130 | Test-only commits for templating, recipients and crypto paths | `packages/templating/`, `recipients/`, `packages/crypto-protected/` | test commits | Tests for each path exist before the change; green | done: no new commit needed. Templating: `template.test.ts`, `template-client.test.ts`, `legacy-parity.test.ts` (50 legacy cases); recipients: `import.int.test.ts`, `skip.int.test.ts`, review fields in `apps/api/src/recipients.int.test.ts`; `crypto-protected` is a stub (FE-132 brings its tests) |
| FE-131 | Build S-038 fallback values (starts now) | D-025; S-032 fixtures; `packages/templating/` | templating pre-pass, tests | `{{name\|there}}` renders the fallback when the field is empty or missing; every S-032 legacy fixture still byte-identical; missing-column check treats a field with a fallback as satisfied | done: 66f2f6b; parity suite unchanged and green |
| FE-131b | S-038 fallback in a link or image source is a blocker (D-160 (2)) | D-160; S-033 image rule; web blockers | sanitiser, contracts code, server and page blocker, tests | A save keeps `{{field\|x}}` in an href or img src; test and send refuse it as `fallback_in_attribute`; the page flags Message with the D-160 copy (final copy from UX-72) | done: 18175b4 (server, contracts), 3ff87ed (page; home JS +0.09 kB gzip) |
| FE-132 | Build S-037, S-044, S-072 server and crypto | SA-66 as ruled; migration `0015`; `secure-auth` skill | `packages/crypto-protected/`, `packages/core/src/protected/`, unlock route, tests | v2 known-answer tests; server never sees plain passwords; one-off CSV only; D-023 lockout and per-IP limits; invariants as tests | done: f63a78c (0015), cf19bd5 (M1), e7e8bd8 (M9-M11), 1fc6c6e + 272f64d + 2501a6a (unlock page per D-165, M12-M13; unlock JS 9.9 kB gzip, 8.7 kB br), 39bb5ef + aae8e58 (import, M3-M5), d0bee51 (M8), ddd3cc8 + 7851632 (M7; home JS 145.1 kB), 36ea83a, 9c4a1af, f963cb9 (timing page). M6 holds structurally (no route writes kind), no dedicated test. Q-P2 cap with `main` |
| FE-133 | Buildability check of UX-71 | `protected.html`, `unlock.html`; IE-60 | message to ux-designer and `main` | Each state mapped to code; Web Worker and chunk plan; risks named with options | done: buildable, sent to ux-designer and `main`; to rule: unlock frame height (sandbox vs auto-size), Q-P2 laptop measurement, separate unlock build; asks to fullstack-engineer-3 (editor ids, leave guard) and fullstack-engineer (`/p` dev rewrite) |
| FE-134 | Screens (after PM-18): protected compose, recipients, unlock page | UX-71 as approved | `apps/web/src/protected/`, `apps/web/src/recipients/`, tests | Per mockup at 1280 and 320; every state; lazy route; mocked e2e, axe, screenshots | todo |
| FE-135 | Review fixes and gates | findings | fix commits | Every finding fixed or disputed in writing to `main`; all gates green | todo |

## Wave 3: fullstack-engineer-3 (S-022, S-035, S-036, S-138; campaign actions, uploads)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-136 | Test-only commits for campaign, editor and allow-list paths | `packages/core/src/campaigns/`, S-033 allow-list code, `apps/web/src/editor/` | test commits | Tests for each path exist before the change; green | done (fb9d25d): soft-delete seams pinned; allow-list and editor already pinned (app.test.ts:112, test-send.int.test.ts:366, campaigns.int.test.ts:323-383, images.test.ts, editor.spec.ts:236,303,348,368) |
| FE-137 | Build S-022 and S-035 server | SA-68 as ruled; `production-crud` skill | `packages/core/src/campaigns/`, routes, tests | Soft delete blocked for scheduled and sending; duplicate copies the message only as "Copy of …"; BCC applied at send time; ownership checks and audit; tests | done, SA-70 pass (fb9d25d, 3670221, 37cb1da; retention, flip and BCC copy by their owners) |
| FE-138 | Build S-036 and S-138 server | SA-67, IE-58 as ruled; migration `0016`; `secure-auth`, `production-crud` skills | `packages/core/src/uploads/`, upload routes, allow-list and CSP change, tests | Limits, type check and scan gate per SA-67; public URLs per the ruling; uploaded host in the allow-list and `img-src`; no file served before it passes; tests incl. a fake scanner | done, SA-70 pass (ef28ef0..1c570e3, incl. c144ad6, 8706efd, baf5a72, 7f46f92, c9405cc, 5234546, 6b72717); send path closed by fullstack-engineer (71019fd, 074657b, 329e1cb) |
| FE-139 | Buildability check of UX-72 (editor and campaign actions) | `editor.html`, `list.html`; IE-60 | message to ux-designer and `main` | Each state mapped to code; editor chunk cost of the upload controls; risks named with options | done: buildable, about +4-5 kB editor chunk (to ~147), 4 risks with options sent to ux-designer and main |
| FE-140 | Screens (after PM-18): uploads in the editor, rename, delete, duplicate, BCC | UX-72 as approved | `apps/web/src/editor/`, campaign list and page, tests | Per mockup at 1280 and 320; every state; editor chunk ≤ 150 kB; mocked e2e, axe, screenshots | todo |
| FE-141 | Review fixes and gates | findings | fix commits | Every finding fixed or disputed in writing to `main`; all gates green | todo |

## Wave 3: fullstack-engineer-4 (S-100, S-101, S-103; landing, nav, docs site)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-142 | Buildability check of UX-69 directions, then UX-73 | `envelope/landing/`, later `envelope/docs/`; IE-60 | message to ux-designer and `main` | Per direction: route plan, budget, anything unbuildable named; for UX-73, what Fumadocs gives and what needs custom work | in progress: UX-69 part sent 2026-11-23; UX-73 part after PM-17 |
| FE-143 | Docs outline (prose only, starts now) | backlog S-103; the built app; README sign-in and send walkthroughs; `content-design-principles` skill | `docs/rewrite/notes/fullstack-engineer-4-docs-outline.md` | Page list and draft text for each S-103 topic plus image and attachment upload (S-138, S-036); screenshots named by the e2e spec that will make them; sent to ux-designer and `main` | done: outline written; upload pages wait on SA-67, UX-72 |
| FE-144 | Build the landing page (after PM-17 and PM-18) | picked direction | `apps/web/src/landing/`, routes, tests | Per mockup at 1280 and 320; signed-out visitors at `/`, signed-in go to Campaigns; no change to signed-in home JS; mocked e2e, axe, screenshots | todo |
| FE-145 | Build S-101 nav, guide and contact links, error page (after PM-18) | UX-73 as approved; F-94, F-96 | `shell.tsx` (announced), `Footer.tsx`, error page, tests | Unknown routes show the error page; guide link to the docs site, contact link to the FormSG form (D-061); mocked e2e, axe | todo |
| FE-146 | Build the docs site (after PM-18) | UX-73 as approved; FE-143 outline | `apps/docs/` (Fumadocs, MDX, search, static export), tests | Content per FE-143 reviewed with the content-design guide; screenshots from the e2e suite; builds in CI; delivery per IE-58 | todo |
| FE-147 | Review fixes and gates | findings | fix commits | Every finding fixed or disputed in writing to `main`; all gates green | todo |


## Previous state (2026-11-19, P0 wave 2 started, D-153)

- **State:** P0 wave 1 is done (D-152, SA-58 at d2359fc). P0 wave 2 (templates, lists, schedule, progress, API keys, transactional API) is planned below and the team is spawned. Gate-free work runs now: design notes, cross-reviews, mockups, test-only commits, S-032. Server code waits for its note to be ruled; screen code waits for the human's go-ahead on the mockups (PM-12).
- **Decisions:** D-146 (wave plan), D-152 (lock order), D-153 (wave 2 scope; S-072 to wave 3, human kept it), D-154 (standing local stack OK, fullstack-engineer-3, fewer full runs), D-155 (wave 2 design rulings).
- **Budgets:** home JS 147.2 of 150 kB (D-142): every new page is a lazy route; CSS 10.1/15, fonts 75.1/150, editor chunk 142.5/150.
- **Stack:** standing OK (D-154 (1)): start, stop and run the local stack without asking, one run at a time, announced to everyone. Never AWS.
- **Open:** S-133 Gmail size warning; a real screen-reader pass; the human's email-client check for S-034; Q-030 DNS owner; untracked `.hallmark/` folders, `apps/web/pw-nocors.tmp.config.ts`, `apps/web/src/.DS_Store`.
- **Team:** system-architect, infra-expert, ux-designer, fullstack-engineer, fullstack-engineer-2, fullstack-engineer-3 (D-154 (2)). The PM is reached with `SendMessage` `to: "main"`.

# P0 wave 2 (D-153): officers can run real campaigns

Stories (backlog.md): **S-032** templating parity; **S-042** mailing lists; **S-043** campaign targets a list or a one-off CSV;
**S-054** schedule, reschedule, cancel; **S-061** live progress; **S-080** API keys; **S-082** transactional email API.
**S-072** (protected email unlock page) is not in this wave: it only opens `v2` payloads, which only S-037 and S-044 make, so the
three ship together in wave 3 (D-153). S-006 (AWS) stays the human's Pulumi; infra-expert keeps `infra.md` §13 current.

**Order.** (1) In parallel: SA-59 lists note, SA-60 schedule and progress note, SA-61 API keys and transactional note (IE-54
cross-reviews all three); IE-53 infra note (SA-62 cross-reviews); IE-55 budget baseline; UX-62, UX-63, UX-64 mockups; FE-106 and
FE-112 test-only commits; FE-113 S-032 (no note needed: the legacy fixtures are the spec). (2) PM rules each note (PM-11). Server work
then starts without waiting for the human: FE-114 (S-042, S-043 server), FE-107 (S-054, S-061 server), FE-119 (S-080 server), then FE-120
(S-082). (3) Buildability FE-109 and FE-115; SA-63 drift check; IE-56 transactional abuse and deliverability review. (4) **Human gate
(PM-12):** lists and the recipients step first, then schedule and progress, then API keys. No code on those screens before the go-ahead.
(5) Build FE-110 and FE-116; reviews SA-63, UX-65. (6) UX-66 critique, IE-57 budgets, SA-64 sweep. (7) Fixes FE-111, FE-117.
(8) PM-13 docs, PM-14 wave 3 plan, then stop for the human's review.

**Scope rulings (D-153).** (a) Lists are officer-owned (Q-008a); the `mailing_lists`, `mailing_list_members` and `api_keys` tables and
`campaigns.mailing_list_id`, `scheduled_at` already exist in `0000_init.sql`: change them only where a note says so. (b) A list campaign
snapshots members at send start through the existing materialise step; an unsubscribe from a list email writes the list scope
`('list', list_id)` (ADR-0003); one-off CSV campaigns keep the officer scope from wave 1. (c) S-054's "scheduled sends honour unsubscribes
that arrive before start" is already true, because suppressions apply at materialise (wave 1, `packages/core/src/delivery/materialise.ts`):
test it, don't rebuild it. Scheduling locks the campaign first (D-152 lock order). (d) S-082 waits for S-080 (keys authenticate it), and
carries S-063's deferred rule: a blacklisted main recipient is rejected as legacy does (D-146 (c)). (e) Legacy API keys don't carry over
(D-045): new key format, hashed at rest. (f) S-061 shows counts on the status page; the live-updating look and Refresh button stay S-065
(not scheduled).

**Specs.** `CLAUDE.md`; `apps/web/DESIGN.md` (Envelope, locked); `apps/web/PRODUCT.md`; `docs/rewrite/architecture.md` (§5 data model,
§6 sending, §7 failure handling, §8 security and API); `docs/rewrite/adr/0003-mailing-lists-and-suppression.md`;
`docs/rewrite/adr/0004-legacy-link-and-key-compatibility.md`; `backlog.md` rows S-032, S-042, S-043, S-054, S-061, S-080, S-082;
`legacy-inventory.md` F-23, F-46, F-50, F-70, F-72, M-01; decisions D-013, D-014, D-022, D-024, D-045, D-142..D-153; wave 1 notes
`notes/system-architect-wave1-engine.md`, `notes/system-architect-wave1-suppression.md`; mockups `docs/rewrite/ux/redesign/envelope/`
(README, `list.html`, `recipients.html`, `confirm.html`, `status.html`, `tokens.css`, `app.css`, `_gen/`); safety checklist
`notes/system-architect-redesign-checklist.md`. Legacy references (cite them): `legacy/shared/src/templating/` and
`legacy/shared/src/tests/templating/template-client.test.ts` (S-032); `legacy/frontend/src/components/dashboard/create/scheduling-modal/`,
`legacy/frontend/src/components/dashboard/create/cancel-scheduling-modal/`, `legacy/backend/src/core/routes/campaign.routes.ts` (S-054);
`legacy/frontend/src/components/custom-hooks/use-poll-campaign-stats.ts`, `legacy/frontend/src/components/common/progress-details/`
(S-061); `legacy/frontend/src/components/dashboard/settings/api-key/`, `legacy/backend/src/core/routes/api-key.routes.ts`,
`legacy/backend/src/core/services/credential.service.ts` (S-080); `legacy/backend/src/email/routes/email-transactional.routes.ts`,
`legacy/backend/src/email/services/email-transactional.service.ts`, `legacy/backend/src/core/services/file-extensions.service.ts`,
`legacy/backend/src/email/routes/tests/`, `legacy/bruno/postman-email/` (S-082); `legacy/frontend/src/classes/List.ts` and
`legacy/backend/src/database/migrations/20230710095720-remove-managed-list.js` (M-01 history). If `legacy/` is missing, run
`scripts/fetch-legacy.sh`. Skills: `secure-auth` for S-080/S-082, `production-crud` for S-042/S-080.

**Rules.** Same as wave 1 (D-038, D-078, D-120, D-144).
- Only engineers write app code. Everyone commits only their own paths: `git commit -m ... -- <paths>`. End messages with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. No push, no PR.
- Reviewers review commit ranges and send pass/fail with file:line to the author and `main`. Only the PM rules on design, layout or
  scope; send spec conflicts and scope questions to `main` as advice, never rule to an engineer.
- Screenshots at 1280×720 and 320 in `apps/web/ux-review/`.
- Budgets: home JS 150 kB gzip (147.2 used). Lists, API keys and any other new page are lazy routes; every commit touching `RunStatus`,
  `CampaignLayout` or the entry reports the home JS change. CSS 15 kB; fonts 150 kB; editor chunk 150 kB.
- Tests (D-154 (3), amends D-144 (4)): a change runs its unit tests, its int tests (testcontainers) and only the stack specs that
  cover it (`--grep`). No per-batch full stack run. The full stack suite runs once at the closing sweep (SA-64), and again only to
  confirm a fix to what that sweep found.
- Stack (D-154 (1)): standing OK to start, stop, rebuild and run the local stack; one run at a time across the team, announced to
  everyone first, under `caffeinate -dims`, `--workers=1`. A failed run needs its cause named before a rerun counts. Never AWS.
  Mocked Playwright runs in `apps/web` are also one at a time (D-149 (8)).
- **Migrations are serialised.** fullstack-engineer-2 generates `0012` (lists), then fullstack-engineer `0013` (schedule), then
  fullstack-engineer-3 `0014` (API keys, transactional). Announce before generating; never generate while another engineer has an
  uncommitted migration.
- **File split.** fullstack-engineer-3 (S-080, S-082; API keys page, D-154 (2)) takes from the list below: `packages/core/src/transactional/`,
  new `packages/core/src/api-keys/`, the API key and `/v1` transactional routes in `apps/api/src/`, new `apps/web/src/settings/`.
  fullstack-engineer (S-054, S-061; status page, confirm step's schedule) keeps the rest:
  `apps/web/src/campaigns/RunStatus.tsx`, `StatusBadge.tsx`, `CampaignLayout.tsx`, the confirm/send step, `CampaignsPage.tsx`,
  `routes.tsx`, root `package.json`, styles and `components/ui/`; new `apps/web/src/settings/` (API keys); `apps/worker/src/`;
  `packages/core/src/delivery/` (except `materialise.ts`, shared), `packages/core/src/campaigns/send.ts`, `packages/core/src/transactional/`,
  new `packages/core/src/api-keys/`; `apps/api/src/run.ts`, `send.ts`, new schedule, API key and `/v1` transactional routes.
  fullstack-engineer-2 (S-032, S-042, S-043; lists pages, recipients step): `packages/templating/`, `packages/core/src/recipients/`,
  `packages/core/src/suppression/`, new `packages/core/src/lists/`, `apps/api/src/recipients.ts`, new list routes,
  `apps/web/src/recipients/`, `ReviewPanel.tsx`, new `apps/web/src/lists/`, `packages/core/src/campaigns/test-send.ts`.
  **Shared files** (small, additive, announced, committed in the same step): `apps/api/src/app.ts`, `apps/web/src/routes.tsx`,
  `apps/web/src/shell.tsx` (nav), `packages/contracts/src/index.ts`, `packages/core/src/config.ts`, root `package.json`,
  `docker-compose.yml`, `apps/worker/src/main.ts`, `packages/core/src/queues.ts`, `packages/core/src/delivery/schema.ts`,
  `packages/core/src/delivery/materialise.ts`, `packages/testkit/src/fake-ses.ts`, `packages/core/src/db/migrations/`.

**Local stack:** commands as in wave 1 below; standing OK (D-154 (1)).

## Wave 2: product-manager

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| PM-11 | Rulings and decision log | SA-59..SA-61, IE-53 and cross-reviews; messages | `decisions.md` | Each note ruled before its server build starts; every disagreement settled and logged | done (D-155) |
| PM-12 | Human gate on the wave 2 mockups | UX-62 (first), UX-63, UX-64; FE-109, FE-115, SA-63 | Envelope Mockups artifact republished | Go-ahead (or changes) logged before code on the lists pages, recipients step, schedule, progress or API keys page | done: go-ahead 2026-11-20 on the UX-68 trimmed mockups (D-157) |
| PM-13 | Backlog, PRODUCT.md, inventory | build outcome | `backlog.md`, `apps/web/PRODUCT.md`, `legacy-inventory.md` | Statuses and AC match what was built | done: 73dcc34, 0bbc707, wave 2 stories marked done (D-158) |
| PM-15 | Republish trimmed mockups for PM-12 | UX-68, SA-65 | Wave 2 Mockups artifact (same URL), before/after word counts | Human sees trimmed screens; go-ahead or changes logged | done: artifact FNH4tpRVhTrJmQhDiEeFxd version 2 |
| PM-14 | Plan wave 3 (S-072 with S-037, S-044; P1s) | wave 2 outcome | `tasks.md` wave 3 tables | Written after wave 2 lands | done: human set scope 2026-11-23 (D-159); tables in Wave 3 |

## Wave 2: system-architect

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| SA-59 | Lists design note (S-042, S-043) | ADR-0003; arch §5, §6.1; D-013, D-024, D-153 (a)(b); `0000_init.sql` list tables; `packages/core/src/recipients/import.ts`, `review.ts`; `packages/core/src/delivery/materialise.ts`; `packages/core/src/suppression/`; M-01 legacy history | `docs/rewrite/notes/system-architect-wave2-lists.md` (amend ADR-0003 only if it is wrong) | Rules on: schema changes (if any) for `0012`; add vs replace-all with the diff summary computed before saving; uploads never resubscribe an unsubscribed member; snapshot at send start and what Resume uses; list-scope unsubscribe token and footer copy hook; delete blocked while a scheduled or sending campaign uses the list; member and unsubscribed counts at 1M members; audit rows; `team_id` reserved; invariants for the checklist | done (4affc0b; ruled D-155) |
| SA-60 | Schedule and progress note (S-054, S-061) | arch §6, §7; D-152 lock order; wave 1 engine note; `packages/core/src/campaigns/send.ts`, `delivery/run-status.ts`, `stats.ts`, `reconcile.ts`; `apps/worker/src/`; legacy scheduling and polling files (Specs) | `docs/rewrite/notes/system-architect-wave2-schedule.md` | Rules on: how a scheduled send starts (delayed job vs DB poll) and survives Redis loss and worker restart; reschedule and cancel racing the start (lock order); cancel returns to draft; SGT display vs UTC storage; what "in the future" means at the boundary; S-061 counts and their source, poll interval and cost at 1M, never "sent" before the first update; invariants | done (bfce478; ruled D-155) |
| SA-61 | API keys and transactional API note (S-080, S-082) | arch §8; ADR-0004; D-045, D-146 (c), D-153 (d)(e); `0000_init.sql` `api_keys`; `packages/core/src/transactional/`; legacy files for F-70, F-72 (Specs); `secure-auth` skill | `docs/rewrite/notes/system-architect-wave2-api.md` | Rules on: key format, hashing and lookup, shown once, 6-month expiry, last 5 chars; auth path and audit (`actor_api_key_id`); the transactional request/response contract mapped field by field to the legacy route and its tests (a fixture list FE can copy); cc/bcc ≤ 49, attachment allow-list and 10 MB; blacklist rejection; idempotency key; per-user rate limit; how transactional sends share the SES rate with campaigns; bodies kept 30 days; invariants | done (7911898; ruled D-155, (4a)) |
| SA-62 | Cross-review IE-53 | infra-expert's IE-53 | message to infra-expert and `main` | Agree or disagree per point | done (agrees except two points IE accepted; c9b0bc5) |
| SA-63 | Drift check of mockups, then review build ranges | UX-62..UX-64; SA-59..SA-61 as ruled; FE-106..FE-117 commits | messages to authors and `main`; checklist section L | Every ruled behaviour kept in the mockups or a deliberate change sent to `main`; each build range pass/fail with file:line | done: every server and screen range passed (FE-110, FE-116, FE-121, FE-123); fix ranges touching behaviour or SA-65 copy come back to SA |
| SA-65 | Must-keep copy list for the copy cut (D-156) | every Envelope mockup; arch §6, §8; D-148, D-155 | message to ux-designer and `main` | Each sentence that guards an irreversible action, a legal or unsubscribe duty, or a data-loss case, named by screen and state, with why | done: confirmed against 8591123, all 26 kept, no drift |
| SA-64 | Final invariants sweep | full stack run (with the human's OK) | checklist file | Every invariant (old and new) shown by a passing test, first run | done: 90bdbf8 (sweep at 0a377a7; L1..L27 each backed by a passing test; 2 test-only fixes bba8846, bc5834a) |

## Wave 2: infra-expert

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| IE-53 | Infra note for wave 2 (includes wave 1's IE-52) | `infra.md` (§1.2, §6, §9, §13); arch §6, §8; SA-59..SA-61 drafts; backlog rows | `infra.md` new section + §13 brought up to date for wave 1 and wave 2 + message to system-architect and `main` | Covers: scheduler timing and clock (UTC, SGT shown); `/v1` API path behind the ALB/CloudFront, WAF and per-key rate limits; where transactional attachments and bodies live and how 30-day deletion runs; key hashing secret (Secrets Manager or KMS); list upload size and storage (reuse `providers/uploads.ts`); metrics and alarms per story; everything the human's Pulumi needs, per story | done (c9f3de9, c9b0bc5; absorbs IE-52) |
| IE-54 | Cross-review SA-59, SA-60, SA-61 | the three notes | messages to system-architect and `main` | Agree or disagree per point; ops items added (metrics, no addresses or keys in logs) | done (281bd97, 96ea2f4, 14e8c38, 951a6f9) |
| IE-55 | Budget baseline for wave 2 | `pnpm --filter @postwoman/web build`; `routes.tsx`, `RunStatus.tsx`, `shell.tsx` | `infra.md` §1.2 + message to both engineers | States the lazy chunks for lists and API keys, the home JS headroom for progress counts and the nav entries | done (c9f3de9: home JS 147.2, 2.8 kB left) |
| IE-56 | Transactional abuse and deliverability review | SA-61 as ruled; IE-53; legacy F-72 limits | message to fullstack-engineer, system-architect, `main` | SES quota split between campaigns and transactional; the 5% halt and the blacklist for API sends; per-key limits; leaked-key response named | done (8cdfcc2; ruled D-155 (4a)) |
| IE-57 | Final budgets and §13 | builds after FE-110, FE-116 | `infra.md` | All D-075 budgets green, or the overage and an option to `main`; §13 matches what was built | done: e106c89 (infra.md v0.32); all D-075 budgets green, home JS 144.7/150 kB; §13 wave 2 Pulumi list as built |

## Wave 2: ux-designer

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| UX-62 | Mockups: mailing lists (first) | DESIGN.md; `list.html`, `recipients.html`; backlog S-042, S-043; SA-59 draft; `ux/journeys.md` J3, J10 | `docs/rewrite/ux/redesign/envelope/lists.html` (index, create, detail with members, columns, recent campaigns, used-by; add by paste or upload; add vs replace-all diff before saving; delete blocked while in use; empty states) and the recipients step's list-or-CSV choice in `recipients.html`, via `_gen/`, + `shots/` | Whole screens at 1280 and 320; sloplint clean; copy list; sent to `main` | done (0149137, 8afa566, 7e50e11) |
| UX-63 | Mockups: schedule and live progress | `confirm.html`, `status.html`, `list.html`; backlog S-054, S-061; SA-60 draft; legacy scheduling modal | updated `confirm.html` (send now or schedule, SGT shown), scheduled state on `status.html` and the campaign list (reschedule, cancel back to draft), progress counts on `status.html` + `shots/` | Every state at 1280 and 320; never shows "sent" before the first update; sent to `main` | done (b708439, 7e50e11) |
| UX-64 | Mockups: API keys | DESIGN.md; backlog S-080; legacy API key page (Specs) | `docs/rewrite/ux/redesign/envelope/api-keys.html` + `shots/` | List with last 5 chars and expiry badge; create with label and contacts; copy-once dialog that can't close until "I've saved this key" is ticked; edit contacts; delete confirm; empty state; sent to `main` | done (585fd02, 7e50e11) |
| UX-65 | Review each built surface | screenshots for FE-110, FE-116 | findings to the author and `main` | Matches the mockups at 1280 and 320; focus, contrast, reduced motion, forced colours | done: FE-110, FE-116, FE-121, FE-123 closed |
| UX-66 | Critique the new screens | built app | `apps/web/.impeccable/critique/<ts>__<surface>.md` | `/impeccable critique` on lists, recipients step, schedule, status progress, API keys; every P0/P1 sent to `main` | done: 3005698, mockup fix a47a420; 1 P2 + 5 build P3s assigned (FE-111, FE-117, FE-122); 4 backlog P3s as S-134..S-137 |
| UX-68 | Copy cut across every Envelope mockup (D-156) | D-156 rules; SA-65 list; all `envelope/*.html` and `_gen/`; README | regenerated HTML + `shots/`; README "Copy cut" table | Every screen and state follows D-156; SA-65 copy kept; word count before/after per screen in README; sloplint 0 FAIL; commit hash sent to `main` | done: 8591123; sloplint 0 FAIL |
| UX-67 | DESIGN.md sections | build outcome | `apps/web/DESIGN.md` | New screens described as built | done: 422cdb6 (includes the UX-66 fixes as assigned; checks shots as each lands) |

## Wave 2: fullstack-engineer (S-054, S-061, S-080, S-082; schedule, progress, API keys page)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-106 | Test-only commits before the changes | checklist; `packages/core/src/campaigns/send.ts`, `delivery/*`; `apps/api/src/send.ts`, `run.ts`; `RunStatus.tsx` | test commits | Every current send-start, run-status and stats invariant without a test gets one; a test that an unsubscribe before materialise skips the recipient (D-153 (c)); no product code changed; green | done (a57377a, 052d7d1) |
| FE-107 | Build S-054 and S-061 server | SA-60 as ruled; migration `0013` after `0012` | `packages/core/src/campaigns/`, `delivery/`, `apps/worker/`, `apps/api/src/` schedule routes and run stats, tests | API and worker only: schedule, reschedule, cancel; start survives worker restart and Redis loss; counts API; lock order per D-152 with a two-connection test; unit and int tests; one stack run per batch | done (e72e985, 9341e6e, 1dd12f8, 678c271; SA-63 pass; stack send + run-status 14/14) |
| FE-108 | (moved to fullstack-engineer-3: FE-119, FE-120, D-154 (2)) Build S-080 then S-082 server | SA-61 as ruled; IE-53; `secure-auth` skill | `packages/core/src/api-keys/`, `packages/core/src/transactional/`, `apps/api/src/` key and `/v1` routes, contract fixtures from legacy tests, tests | Keys hashed, shown once, expire at 6 months; transactional contract matches the legacy fixtures; cc/bcc, attachment, blacklist, rate-limit and idempotency cases tested; no keys or addresses in logs; one stack run per batch | moved to FE-119, FE-120 |
| FE-109 | Buildability check of UX-63 and UX-64 | `confirm.html`, `status.html`, `api-keys.html`; IE-55 | message to ux-designer and `main` | Each state mapped to code and API; anything unbuildable or over budget named with an option | done (UX-63, UX-64 buildable) |
| FE-110 | Screens (after PM-12): schedule, progress (API keys page moved to FE-121), plus D-156 copy on campaign list, send sheet, status | UX-68 mockups (D-157) | `apps/web/src/campaigns/`, `apps/web/src/settings/`, tests | Per mockup at 1280 and 320; every state; mocked e2e, axe, screenshots; home JS change reported | done: b65a4fb, 844a6e5; SA-63 pass; UX-65 fixes 86f671e, 2824976 (FE-111) |
| FE-111 | Review fixes and gates | SA/IE/UX findings; bump `@smithy/core` past the deprecated 3.36/3.37 (IE, low priority) | fix commits | Every finding fixed or disputed in writing to `main`; lint, typecheck, unit, stack e2e and budgets green | done: 86f671e, 2824976, 11870d2 (list-line test), 6895231 (@smithy/core), d9824b3 (UX-66), 46c373e (compose.spec without API_URL) |

## Wave 2: fullstack-engineer-2 (S-032, S-042, S-043; lists pages, recipients step)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-112 | Test-only commits for list and import paths | SA-59 draft; `recipients/import.ts`, `review.ts`, `materialise.ts`, `suppression/` | test commits (failing-first ones skipped) | Tests for each path exist before the change; green | done (f1d8b15, 84fc223) |
| FE-113 | Build S-032 templating parity | `legacy/shared/src/templating/*.ts`, `legacy/shared/src/tests/templating/template-client.test.ts`; `packages/templating/src/` | `packages/templating/`, fixture set, tests | Byte-identical output to legacy on a fixture set taken from the legacy tests (case-insensitive keys, `_url`/`_link`, `\n`, sanitisation); missing-column check on the Message and Recipients steps; stack run in a batch (shared path) | done (ae4afcc; S-032 met, D-155 (5)) |
| FE-114 | Build S-042 and S-043 server | SA-59 as ruled; migration `0012`; `production-crud` skill | `packages/core/src/lists/`, list routes, `recipients/`, materialise change, tests | Lists CRUD with ownership checks; add vs replace diff; uploads never resubscribe; list campaigns snapshot at send start; list-scope unsubscribe; delete blocked while in use; audit rows; int tests at 100k members; one stack run per batch | done (935611d, 753ac14, 3422941; SA-63 pass) |
| FE-115 | Buildability check of UX-62 | `lists.html`, `recipients.html`; IE-55 | message to ux-designer and `main` | Each state mapped to code; lazy-route plan; risks named with options | done (UX-62 buildable) |
| FE-116 | Screens (after PM-12): lists pages, recipients step | UX-68 mockups (D-157) | `apps/web/src/lists/`, `apps/web/src/recipients/`, tests | Per mockup at 1280 and 320; every state; mocked e2e, axe, screenshots; lazy route; home JS change reported | done: 2dc514e, 8a6cb33, 00ab2c3; SA-63 pass; UX-65 closed after FE-117 1e68c99 |
| FE-117 | Review fixes and gates | SA/IE/UX findings; the unbuilt `unsubscribe{via,result}` metric (D-147 (9), D-155 (5)) | fix commits | Every finding fixed or disputed in writing to `main`; the metric built; all gates green | done: 3812cb5 (chunking, home JS 144.7/150 kB), 1e68c99 (UX-65), b7110a0 (unsubscribe metric), c99ed4f (UX-66); stack 13/13 |

## Wave 2: fullstack-engineer-3 (S-080, S-082; API keys page; D-154 (2))

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-118 | Test-only contract fixtures for S-082 | SA-61 §fixtures (cc43c77); `legacy/backend/src/email/routes/tests/email-transactional.routes.test.ts`; `legacy/bruno/postman-email/` | contract fixture tests (failing-first ones skipped) | Every fixture in SA-61's table is a test, skipped until FE-120; green | done (74e14db; on in d79c1c4, 59/59) |
| FE-119 | Build S-080 API keys server | SA-61 as ruled (D-155 (4)); migration `0014` after `0013`; `secure-auth` and `production-crud` skills | `packages/core/src/api-keys/`, API key routes, tests | Key format, SHA-256 at rest, shown once, 6-month expiry, last 5, Last used, soft delete, ownership checks, audit; no keys in logs; invariants L19..L22 as tests | done (83bd609, 0014 9fc5122; SA-63 pass) |
| FE-120 | Build S-082 transactional API | SA-61 as ruled; IE-53, IE-56; FE-118 fixtures | `packages/core/src/transactional/`, `/v1` routes, tests | All fixtures pass; cc/bcc ≤ 49; file parts 403 (no attachments, D-155 (4)); multipart fields via busboy; blacklist rejection; per-officer limit; per-recipient SES tokens with the OTP floor; Postgres idempotency with the 60 s lease; 10 s SES timeout as ambiguous; 30-day body removal; invariants L23..L27 as tests | done (d79c1c4..f1cea86, 1819887, 5b5fa49, 85a1fd2; SA-63 pass; legacy 400 and 413 order kept) |
| FE-121 | API keys page (after PM-12) | `api-keys.html` as trimmed in UX-68 (D-157) | `apps/web/src/settings/`, tests | Per mockup at 1280 and 320; every state incl. copy-failed and Never; key only in dialog state; lazy route; mocked e2e, axe, screenshots; home JS change reported | done: a6810c7 (URL /settings/api-keys, accepted by PM); SA-63 pass; UX-65 pass; its 4 fixes verified in 5ad3e79, 363609c |
| FE-123 | D-156 copy cut on built wave 1 screens: campaign page, editor, preview and test, sign-in, errors, unsubscribe | UX-68 mockups and README "Copy cut (UX-68)"; SA-65 list | `apps/web/src/` (those screens), tests | Built copy matches UX-68; SA-65 sentences word for word; copy assertions in tests updated; mocked e2e and axe green | done: 678f397, b614c2c, 3fc520a, 4342976, 0f0468c, d8b6e7a, e0e3c79; SA-63 and UX-65 pass |
| FE-122 | Review fixes and gates | SA/IE/UX findings | fix commits | Every finding fixed or disputed in writing to `main`; all gates green | done: 5ad3e79, 363609c (UX-65), c5b4459 (UX-66 quiet Delete), b637106 (amber partial note) |

# P0 wave 1 (D-146): safe to send to citizens

Stories (backlog.md): **S-070** unsubscribe v2 with one-click (RFC 8058); **S-063** global blacklist; **S-053** suppression, the report
half; **S-062** delivery report export; **S-057** auto-halt on bounces; **S-055** stop and resume. S-006 (AWS) is the human's Pulumi;
infra-expert only keeps `infra.md` §13 current with what each story needs.

**Order.** (1) In parallel: SA-53 suppression note and SA-54 run-engine note (IE-48 cross-reviews both); IE-47 infra note (SA-55
cross-reviews); IE-49 budget baseline; UX-57 citizen unsubscribe page + email footer mockups; FE-94 and FE-100 test-only commits.
(2) PM rules each note (PM-7). Backend work then starts without waiting for the human: FE-101 (S-063, S-053), FE-102 (S-070 server
half), FE-95 (S-055, S-057 engine), FE-96 (S-062 export and retention). (3) UX-58 status-page mockups; buildability FE-97 and
FE-103; SA-56 drift check; IE-50 email deliverability review. (4) **Human gate (PM-8):** the unsubscribe page and email footer first,
then the status-page states. No code on those screens before the go-ahead. (5) Build FE-98 (status page) and FE-104 (unsubscribe page,
footer); reviews SA-57, UX-59. (6) UX-60 critique, IE-51 budgets, SA-58 sweep. (7) Fixes FE-99, FE-105. (8) PM-9 docs, PM-10 wave 2 plan,
then stop for the human's review.

**Scope rulings (D-146).** (a) Wave 1 has no mailing lists, so every unsubscribe writes the officer scope, `('officer',
owner_user_id)` (ADR-0003); the list scope comes with S-042/S-043. (b) S-057's "remove them from the list" step has no list in wave 1:
hard bounces go to the global blacklist (S-063), so Resume skips them; the officer can download the bounced addresses from the report.
(c) S-063's "transactional API rejects a blacklisted main recipient" lands with S-082 (wave 2); wave 1 covers campaign sends, test
sends and the review panel. (d) Resume sends to everyone not yet sent, excluding `unconfirmed` by default (D-022). (e) S-062's weekly
digest of expiring reports (F-95) is in wave 1 unless the human moves it. (f) Completion email (S-058) is not in this wave.

**Specs.** `CLAUDE.md`; `apps/web/DESIGN.md` (Envelope, locked); `apps/web/PRODUCT.md`; `docs/rewrite/architecture.md` (§5 data
model, §6 sending, §6.4 SES events, §7 failure handling, §8.2 security); `docs/rewrite/adr/0003-mailing-lists-and-suppression.md`;
`docs/rewrite/adr/0004-legacy-link-and-key-compatibility.md`; `docs/rewrite/backlog.md` rows S-053, S-055, S-057, S-062, S-063, S-070;
decisions D-013, D-022, D-098, D-120..D-146; mockups `docs/rewrite/ux/redesign/envelope/` (README, `status.html`, `email.html`,
`tokens.css`, `app.css`, `_gen/`); safety checklist `docs/rewrite/notes/system-architect-redesign-checklist.md`. Legacy references
(cite them): `legacy/backend/src/core/routes/unsubscriber.routes.ts`, `legacy/backend/src/core/services/unsubscriber.service.ts`,
`legacy/frontend/src/components/unsubscribe/Unsubscribe.tsx` (unsubscribe), `legacy/backend/src/email/` ( callbacks `utils/callback/parsers/ses.ts`, stats), `legacy/docs/sending.md`
(halt thresholds), `legacy/backend/src/database/migrations/20210501133459-create-enqueue-messages-email-function.js` (blacklist),
`legacy/sst/packages/functions/src/cron-jobs/` (digests, redaction). If `legacy/` is missing, run `scripts/fetch-legacy.sh`.

**Rules.** Same as before (D-038, D-078, D-120).
- Only engineers write app code. Everyone commits only their own paths: `git commit -m ... -- <paths>`. End messages with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. No push, no PR.
- Reviewers review commit ranges and send pass/fail with file:line to the author and `main`. Only the PM gives design or layout
  rulings; send spec conflicts and scope questions to `main` as advice, never rule to an engineer.
- Screenshots at 1280×720 and 320 in `apps/web/ux-review/`.
- D-075 budgets: home JS 150 kB gzip (147.2 used); D-142: more than about 1 kB on `/` needs a lazy route first, and every commit
  touching `CampaignLayout` or the entry reports the home JS change. CSS 15 kB; fonts 150 kB; editor chunk 150 kB. The citizen
  unsubscribe page is plain HTML from the api (D-147), not a web route.
- D-144 tests: docs-only, none; CSS or copy, that surface's mocked spec and screenshots; logic in one area, unit tests plus the specs
  that cover it; a full stack run only for shared paths (auth, the api, the worker, `packages/contracts|core|templating`, migrations,
  test config) and the closing sweep. Most wave 1 backend commits touch shared paths, so **batch them**: one full stack run per batch,
  not per commit. Reviewers read results and rerun only a spec they doubt.
- Stack runs: one at a time across the team, announced to everyone first, under `caffeinate -dims`, with `--workers=1`. A failed run
  needs its cause named before a rerun counts. Ask `main` before starting or stopping the stack.
- **Migrations are serialised.** fullstack-engineer-2 generates `0010` (suppression, unsubscribe tokens, blacklist), then
  fullstack-engineer `0011` (run states, halt, report). Announce before generating; never generate while the other has an
  uncommitted migration. Later migrations alternate in the same way.
- **File split.** fullstack-engineer (S-055, S-057, S-062; status page): `apps/web/src/campaigns/RunStatus.tsx`, `StatusBadge.tsx`,
  `CampaignLayout.tsx`, `routes.tsx`, root `package.json`, styles and `components/ui/` (as before); `apps/worker/src/send.ts`;
  `packages/core/src/delivery/send.ts`, `run-status.ts`, `stats.ts`, `reconcile.ts`; new `packages/core/src/delivery/report*.ts`
  and the nightly retention and digest jobs; `apps/api/src/run.ts` and new report routes. fullstack-engineer-2 (S-070, S-063,
  S-053; citizen page, email footer): `packages/templating/` (theme and footer), `packages/contracts/`, `apps/api/src/` unsubscribe
  routes (new file), `apps/api/src/recipients.ts`, `apps/api/src/send.ts`, `packages/core/src/recipients/`,
  `packages/core/src/delivery/events.ts`, `classify.ts`, `packages/core/src/campaigns/test-send.ts`, new `packages/core/src/suppression/`,
  the citizen unsubscribe page as an api route and plain-HTML template (D-147 (1)), `ReviewPanel.tsx`, `recipients/Review.tsx`.
  **Shared files** (small, additive, announced, committed in the same step): `apps/api/src/app.ts`, `apps/web/src/routes.tsx`,
  `packages/contracts/src/index.ts`, `packages/core/src/config.ts`, root `package.json`, `docker-compose.yml`,
  `apps/worker/src/main.ts`, `apps/worker/src/events.ts`, `packages/core/src/queues.ts`, `packages/core/src/delivery/schema.ts`, `packages/testkit/src/fake-ses.ts`,
  `packages/core/src/delivery/materialise.ts`, `packages/core/src/db/migrations/`.

**Local stack** (only with the human's OK, through `main`): start `API_HOST_PORT=3002 POSTGRES_HOST_PORT=5433 REDIS_HOST_PORT=6381
pnpm run setup`; web `API_PROXY_TARGET=http://localhost:3002 pnpm --filter @postwoman/web dev -- --port 3000` (the compose web on
:5173 has no source mount and shows stale code); fake inbox http://localhost:8005; rebuild after server changes `docker compose build
ses` then `docker compose up -d --no-deps --force-recreate api worker`; sign-in limit: delete only `rl:*` keys (`docker compose exec
-T redis sh -c "redis-cli --scan --pattern 'rl:*' | xargs -r redis-cli del"`), never all of Redis.

## Wave 1: product-manager

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| PM-7 | Rulings and decision log | SA-53, SA-54, IE-47 and their cross-reviews; messages | `decisions.md` | Each note ruled before its build starts; every disagreement settled and logged objectively | ongoing (D-146 to D-149) |
| PM-8 | Human gate on the wave 1 mockups | UX-57 (first), UX-58; FE-97, FE-103, SA-56, IE-50 | Envelope Mockups artifact republished | Go-ahead (or changes) logged before code on the unsubscribe page, footer or status-page states | done (D-148: go, as drawn) |
| PM-9 | Backlog, PRODUCT.md, inventory | build outcome | `backlog.md`, `apps/web/PRODUCT.md` (stop is now possible; unsubscribe built), `legacy-inventory.md` | Statuses and AC match what was built | done (wave 1 stories done in backlog; PRODUCT.md 605b1f7) |
| PM-10 | Plan wave 2 | wave 1 outcome | `tasks.md` wave 2 tables | Written after wave 1 lands, not before | done (D-153) |

## Wave 1: system-architect

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| SA-53 | Suppression design note (S-070, S-063, S-053) | ADR-0003, ADR-0004; arch §5, §6.1, §6.4, §8.2; D-013, D-022, D-098 (4)(5), D-146 (a)(c); `packages/core/src/delivery/materialise.ts`, `events.ts`, `classify.ts`, `send.ts:43,151`; `packages/core/src/recipients/review.ts`; legacy unsubscribe and SES callback code; Q-032 | `docs/rewrite/notes/system-architect-wave1-suppression.md` (ADR if architectural) | Rules on: token format and lifetime (opaque, per delivery, no address in the URL); the GET page vs the RFC 8058 POST (`List-Unsubscribe`, `List-Unsubscribe-Post`) and which host serves each; what a click writes (officer scope), "subscribe me back" (lifted_at), optional reason after; test-send link behaviour; which SES events blacklist (hard bounce, complaint) and whether soft bounces ever do; how S-053 writes `skipped_*` rows at materialise; per-IP 429 at the app; data and indexes for migration `0010`; legacy cited; sent to infra-expert and `main` | done (fc21b32, b560f5e; D-147) |
| SA-54 | Run-engine design note (S-055, S-057, S-062) | arch §6.1–6.5, §7; D-022 (stop, unconfirmed), D-098 (3), D-146 (b)(d)(e); `apps/worker/src/send.ts`; `packages/core/src/delivery/send.ts`, `run-status.ts`, `reconcile.ts`, `stats.ts`; `legacy/docs/sending.md` | `docs/rewrite/notes/system-architect-wave1-engine.md` | Rules on: run states (Stopping, Stopped, Halted) and transitions; how Stop holds every message not yet handed to SES and how "no SES call later than 5 s after Stop (p95)" is measured on the stack; Resume semantics; halt thresholds (> 10 and > 10% hard bounces) and when they are evaluated; report CSV columns, the `skipped_*` rows, streaming for 1M rows; 30-day deletion job and weekly digest; data for migration `0011`; legacy cited; sent to infra-expert and `main` | done (fc21b32, b560f5e; D-147) |
| SA-55 | Cross-review IE-47 | infra-expert's IE-47 | message to infra-expert and `main` | Agree or disagree per point | done (agrees; 6b938ed) |
| SA-56 | Drift check of the wave 1 mockups | UX-57, UX-58; checklist; SA-53, SA-54 as ruled | messages; checklist additions (section K) | Every safety behaviour and copy meaning kept or a deliberate change sent to `main`; new invariants added (one-click POST works without JS or cookies; Stop holds within 5 s; halted runs never resume unasked; report shows skipped rows) | done (857c864, 2c4e420; items ruled by PM) |
| SA-57 | Review wave 1 build ranges | FE-94..FE-99, FE-100..FE-105 commits | messages to the author and `main` | Pass/fail with file:line; no behaviour change outside the rulings | done (063a81d and 27f5499 reviewed, D-152) |
| SA-58 | Final invariants sweep | full stack run (with the human's OK) | checklist file | Every invariant (old and new) shown by a passing test, first-run | done (4cd56af: 0 fail, 0 gap at d2359fc; stack 59/0 in 49849e0) |

## Wave 1: infra-expert

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| IE-47 | Infra design note for wave 1 | `infra.md` (§1.2, §13); arch §8.2; SA-53, SA-54 drafts; backlog S-062, S-070 | `infra.md` new section + message to system-architect and `main` | Covers: the one-click POST and GET page host and path, CSP for the citizen page; real client IP for the per-IP 429 behind the ALB/CloudFront; where report CSVs are built and stored (stream vs S3 object, lifetime, KMS) and download auth; how the nightly retention job and weekly digest are scheduled; SES configuration-set and event changes; each item's §13 Pulumi needs | done (49d6210, ad00dd6; SA-55 agrees) |
| IE-48 | Cross-review SA-53 and SA-54 | the two notes | messages to system-architect and `main` | Agree or disagree per point; ops items added (metrics for unsubscribes, halts, stop latency; no addresses in logs) | done (D-147) |
| IE-49 | Budget baseline for wave 1 | `pnpm --filter @postwoman/web build`; `RunStatus.tsx`, `routes.tsx` | `infra.md` §1.2 + message to both engineers | States which chunk `RunStatus` lands in, the headroom for Stop/Resume/Halted/Download, and the lazy-route plan for the citizen page | done (ff90437) |
| IE-50 | Email deliverability review of the footer and headers | UX-57 footer; SA-53 header ruling; `packages/templating/src/theme/index.ts` | message to ux-designer, fullstack-engineer-2, `main` | RFC 8058 and Gmail/Yahoo bulk-sender rules met (one-click POST, DKIM covers the headers); footer size and dark-mode risks named | done (footer and headers pass; DKIM coverage checked on the first staging send, infra.md §13) |
| IE-51 | Final budgets | build after FE-98, FE-104 | `infra.md` | All D-075 budgets green, or the overage and an option to `main` | done (all budgets pass at 02a209a; compression added in 404f5aa) |
| IE-52 | Keep infra.md in step | phase outcome | `infra.md` (§13) | Matches what was built; everything for the human's Pulumi listed per story | moved to IE-53 (wave 2) |

## Wave 1: ux-designer

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| UX-57 | Mockups: citizen unsubscribe page and the email footer (first) | DESIGN.md; `email.html`; backlog S-070; D-022 (reason after, subscribe back); SA-53 draft; legacy unsubscribe page (`legacy/frontend/src/components/unsubscribe/Unsubscribe.tsx`); gov.sg masthead (V-6) | `docs/rewrite/ux/redesign/envelope/unsubscribe.html` and an updated `email.html` footer, via `_gen/`, + `shots/` | Every state at 1280 and 320: landing, unsubscribed, optional reason, reason thanks, subscribe me back, subscribed again, invalid or expired link, too many requests (429), error; signed-out masthead; sloplint clean; copy list for the PM; sent to `main` | done (9a31bb8, 9f162f6, 9811b15, 2a5c375); at PM-8 |
| UX-58 | Mockups: status-page states | `status.html`; SA-54 draft; backlog S-055, S-057, S-062 | `status.html` new states + `shots/` | Stop confirm dialog, Stopping, Stopped, Resume confirm, Halted with next steps (download bounced, resume to the rest), Download report (ready, preparing, deleted after 30 days); 1280 and 320; sloplint clean; copy list; sent to `main` | done (07f40ac, 9811b15, 2560fa2); at PM-8 |
| UX-59 | Review each built surface | screenshots in `apps/web/ux-review/` for FE-98, FE-104 | findings to the author and `main` | Matches the mockups at 1280 and 320; focus, contrast, reduced motion, forced colours | done (FE-104 and FE-98 pass) |
| UX-60 | Critique the new screens | built app | `apps/web/.impeccable/critique/<ts>__<surface>.md` | `/impeccable critique` on the unsubscribe page and the status page; every P0/P1 sent to `main` | done (7d89a4b; unsubscribe 31/36, status 35/40; no P0/P1) |
| UX-61 | DESIGN.md sections | build outcome | `apps/web/DESIGN.md` | Unsubscribe page and status-page states described as built | done (418d31f, 0ddb8c8) |

## Wave 1: fullstack-engineer (S-055, S-057, S-062; status page)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-94 | Test-only commits before the engine changes | checklist; `apps/worker/src/send.ts`, `packages/core/src/delivery/*`; `RunStatus.tsx` | test commits | Every current run and status-page invariant without a test gets one; no product code changed; green | done (dbc1c12, 2397cf0) |
| FE-95 | Build S-055 and S-057 engine | SA-54 as ruled by `main`; migration `0011` after fullstack-engineer-2's `0010` | `apps/worker/`, `packages/core/src/delivery/`, `apps/api/src/run.ts`, tests | API and worker only, no status-page UI: Stop holds within 5 s p95 (measured on the stack as SA-54 says); Resume; halt at > 10 and > 10% hard bounces; audit rows; unit and int tests; one stack run per batch | built (9cebd28, a053127, 424da88, 81a383e, 34f6d66; SA-57 pass); 5 s stop waits for the stack run |
| FE-96 | Build S-062 report export and retention | SA-54, IE-47 as ruled | `packages/core/src/delivery/report*.ts`, api report route, nightly jobs, tests | CSV with recipient, status, reason, time, incl. `skipped_*` rows; streams 1M rows; recipient data deleted 30 days after sending; weekly digest; no UI yet | built (a053127, b2598f3, bd7b309; SA-57 pass); 1M export waits for the stack run |
| FE-97 | Buildability check of UX-58 | `status.html`; IE-49 | message to ux-designer and `main` | Each state mapped to code and API; anything unbuildable or over budget named with an option | done (all buildable; PM rulings sent) |
| FE-98 | Status page in Envelope (after PM-8) | `status.html` as approved | `RunStatus.tsx`, `StatusBadge.tsx`, tests | Per mockup at 1280 and 320; every state; mocked e2e, axe, screenshots; home JS change reported | built (02a209a, d9fbe49; SA-57 and UX-59 pass) |
| FE-99 | Review fixes and gates | SA/IE/UX findings | fix commits | Every finding fixed or disputed in writing to `main`; lint, typecheck, unit, stack e2e and budgets green | done (063a81d, 27f5499; all gates green at d2359fc, 49849e0) |

## Wave 1: fullstack-engineer-2 (S-070, S-063, S-053; unsubscribe page, footer)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-100 | Test-only commits for suppression paths | SA-53 draft; materialise, events, review, test-send, send | test commits (failing-first ones skipped) | Tests for each path exist before the change; green | done (0924574) |
| FE-101 | Build S-063 and S-053 | SA-53 as ruled; migration `0010` | `packages/core/src/delivery/events.ts`, `classify.ts`, `materialise.ts`, `packages/core/src/suppression/`, tests | Hard bounces and complaints blacklist; blacklisted and unsubscribed recipients written as `skipped_*` rows at materialise; review panel counts unchanged or as ruled; int tests; one stack run per batch | done (6f0afec, 8fdfcd1, 7f96653; SA-57 pass on the first two) |
| FE-102 | Build S-070 server half | SA-53, IE-47 as ruled | `apps/api/src/` unsubscribe routes, `packages/core/src/suppression/`, send path headers, `packages/contracts/`, tests | Opaque per-delivery tokens; `List-Unsubscribe` and `List-Unsubscribe-Post` on every campaign email; POST works without JS or cookies; officer-scope suppression written and audited; subscribe-back lifts it; per-IP 429; placeholder link gone; no page UI yet | done (da9bdc0, 9b28433, 599f610; SA-57 pass) |
| FE-103 | Buildability check of UX-57 | `unsubscribe.html`, `email.html` footer; IE-49 | message to ux-designer and `main` | Each state mapped to code; lazy-route plan; footer mapped to `theme/index.ts`; risks named with options | done (all states buildable as api HTML; PM rulings sent) |
| FE-104 | Unsubscribe page and footer (after PM-8) | `unsubscribe.html`, `email.html` as approved; D-147 (1) | api route + plain-HTML template, `packages/templating/src/theme/`, tests | Served by the api with no JS (D-147); every state at 1280 and 320; works at 320 with no sign-in; snapshot and fake-inbox render checked; mocked e2e, axe, screenshots | built (9a427cd, 4b95bcb; SA-57 and UX-59 pass); fake-inbox render waits for the stack run |
| FE-105 | Review fixes and gates | findings | fix commits | Every finding fixed or disputed in writing to `main`; gates green | done (gates green at d2359fc, 49849e0) |

# S-132 + S-033 (D-132): remaining surfaces in Envelope, server-side image hosts

**Order.** (1) In parallel: SA-47 S-033 design note (IE-42 cross-reviews), IE-41 preview `img-src` ruling (SA-49 cross-reviews),
IE-43 budget baseline, UX-51 audit, FE-83 test-only commits. (2) FE-88 builds S-033 once SA-47 is ruled; FE-89 narrows the preview
CSP once IE-41 is ruled; SA-48 reviews both. (3) UX-52 and UX-53 mockups; buildability FE-82, FE-90; SA-50 drift check; IE-44 email
deliverability review. (4) **Human go-ahead on the mockups and the email design (PM-6).** (5) Build FE-84, FE-85 (fullstack-engineer)
and FE-91, FE-92 (fullstack-engineer-2); reviews SA-51, UX-54. (6) UX-55 critique, IE-45 budgets, SA-52 sweep. (7) Fixes FE-86, FE-93.

**Specs.** `apps/web/DESIGN.md` (Envelope, locked); `apps/web/PRODUCT.md`; `docs/rewrite/ux/redesign/envelope/` (README, `app.css`,
`tokens.css`, the v4 screens); checklist `docs/rewrite/notes/system-architect-redesign-checklist.md`; decisions D-108..D-132; backlog
S-033, S-034, S-132.

**Rules.** Same as Build v4 (D-038, D-078, D-120): only engineers write app code; everyone commits only their own paths with
`git commit -m ... -- <paths>`; reviewers review commit ranges and send pass/fail with file:line to the author and `team-lead`; only the
PM gives design or layout rulings (send inconsistencies to `team-lead`, never rule to an engineer); screenshots at 1280×720 and 320 in
`apps/web/ux-review/`; lint, typecheck, unit and e2e green per commit; D-075 budgets (home JS 150 kB gzip, 146.3 used; CSS 15 kB; fonts
150 kB). File split (D-132 (7)): fullstack-engineer owns `apps/web/src/auth/`, `apps/web/src/editor/`, `MessageView.tsx`, plus the Build v4
files it already owns (styles, `components/ui/`, shell, routes, root `package.json`); fullstack-engineer-2 owns `apps/api/`,
`packages/contracts`, `packages/templating`, `apps/web/src/recipients/Review.tsx`, `ReviewPanel.tsx`, `UploadDialog.tsx`, plus its
Build v4 files. To change the other's file, ask them.

**Local stack** (only with the human's OK): `API_HOST_PORT=3002 POSTGRES_HOST_PORT=5433 REDIS_HOST_PORT=6381 pnpm run setup`; web
`API_PROXY_TARGET=http://localhost:3002 pnpm --filter @postwoman/web dev -- --port 3000`; fake inbox http://localhost:8005. Rebuild api
and worker: `docker compose build ses` then `docker compose up -d --no-deps --force-recreate api worker`. Sign-in limit: delete only
`rl:*` keys (`docker compose exec -T redis sh -c "redis-cli --scan --pattern 'rl:*' | xargs -r redis-cli del"`).

## S-132 + S-033: product-manager

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| PM-5 | Rulings and decision log | messages from the team | `decisions.md` | Every disagreement settled and logged | done (D-132..D-144) |
| PM-6 | Human gate on the S-132 mockups and the email design | UX-52, UX-53, FE-82, FE-90, SA-50, IE-44 | Envelope Mockups artifact republished | Human go-ahead (or changes) logged before any S-132 code | done (D-136: go, email A) |

## S-132 + S-033: system-architect

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| SA-47 | S-033 design note | D-006, D-127, D-132; `packages/contracts/src/index.ts:24`; `apps/api/src/campaigns.ts`; `packages/templating/src/xss-options.ts`; `apps/web/src/editor/sanitise.ts`; legacy server-side image check (grep `legacy/backend` for allowed image sources) | `docs/rewrite/notes/system-architect-s033.md` (ADR if the rule is architectural) | Names every path that saves or sends a body (UI save, API callers, test-send, send) and where the check sits; rules on `data:` URIs, on relative and protocol-relative URLs, on hosts' subdomains and on `http:`; error code and copy proposed; legacy cited; sent to IE-42 and `team-lead` | done (3cf3dec, e6e80d5; ADR 0005; D-134) |
| SA-48 | Review S-033 and preview CSP commits | FE-88, FE-89 commits | messages | Pass/fail per item with file:line; tests prove each path in SA-47 rejects a foreign host and accepts each allowed one | done (pass at 72ea5d8) |
| SA-49 | Cross-review IE-41 | infra-expert's IE-41 ruling | message to infra-expert and `team-lead` | Agree or disagree per point (incl. `data:` and the app origin in the preview CSP) | done (agrees with IE-41) |
| SA-50 | Drift check of the S-132 mockups | UX-52, UX-53; checklist; D-052 (sign-in), D-128/D-129 (lazy editor), S-034 | messages; checklist additions for sign-in, editor dialogs, email | Every safety behaviour and copy meaning kept or a deliberate change sent to `team-lead`; new invariants added to the checklist | done (checklist I da1bf5b, J d5ca591) |
| SA-51 | Review S-132 build ranges | FE-83..FE-86, FE-91..FE-93 commits | messages | Pass/fail with file:line; no behaviour change outside the decisions | done (every S-132 range passes) |
| SA-52 | Final invariants sweep | stack e2e run (with the human's OK) | checklist file | Every invariant (old and new) shown by a passing test | done (1d80a63 at af36ae9; 57/0 stack, first-run) |

## S-132 + S-033: infra-expert

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| IE-41 | Rule on the preview route's `img-src` | `apps/api/src/campaigns.ts:69-72,159`; `apps/api/src/test-send.int.test.ts:328`; D-127; Q-031; SA-47 | `infra.md` section + message to system-architect and `team-lead` | Recommends narrow or keep, with the exact directive; covers `data:`, the app origin and images in already-saved bodies; closes or updates Q-031 | done (03df8b2: narrow to APP_ORIGIN + IMAGE_HOSTS; SA-49 to cross-review) |
| IE-42 | Cross-review SA-47 | SA-47 note | message to system-architect and `team-lead` | Agree or disagree per point; anything ops-facing (logging of rejected hosts without content, metrics) added | done (a9b2982) |
| IE-43 | Budget baseline for S-132 | `pnpm --filter @postwoman/web build`; `LoginPage.tsx`, `editor/editor.css`, `RichTextEditor.tsx` | `infra.md` + message to both engineers | States which chunk the sign-in page and `editor.css` land in, current sizes, and the headroom each S-132 surface has against D-075 | done (03df8b2; editor chunk cap D-133 (8)) |
| IE-44 | Email deliverability review of UX-53 | `email.html` mockup; `packages/templating/src/theme/index.ts`; D-111 (3), D-115 (4) | message to ux-designer and `team-lead` | Size under Gmail's clip (102 kB) for a typical body; no remote fonts; images only from `/email/*` with new names; dark-mode and Outlook risks named | done (b2de7f6; A 7.3 kB, B 7.7 kB) |
| IE-45 | Final budgets on every route | build after FE-84, FE-85, FE-91 | `infra.md` | All D-075 budgets green, or a concrete overage and option to `team-lead` | done (403ad5e at eda32a7; 95f1e39 at 634c01a; all four pass) |
| IE-46 | Keep infra.md in step | phase outcome | `infra.md` | Matches what was built; anything for the human's Pulumi listed | done (c5e2997; infra.md v0.28; nothing new for Pulumi) |

## S-132 + S-033: ux-designer

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| UX-51 | Audit what is still in the old look | code: `apps/web/src/auth/LoginPage.tsx`, `apps/web/src/editor/` (`RichTextEditor.tsx`, `extensions.ts`, `editor.css`; toolbar, image and link dialogs), `MessageView.tsx`, `apps/web/src/recipients/Review.tsx` (used by ReviewPanel, UploadDialog, RunStatus), `packages/templating/src/theme/index.ts`, error and 404 pages; DESIGN.md | `docs/rewrite/ux/redesign/envelope/s132-audit.md` | Each surface and state listed with file:line, what is off-system (tokens, type, components), and whether it needs a mockup or only a token swap; anything else found in the old look listed; sent to `team-lead` | done (9232ac9; rulings D-133) |
| UX-52 | Mockups: sign-in, editor dialogs, recipients review parts | UX-51; DESIGN.md; `../../mockups/` for current copy and states; D-052, D-128, SA-47 error copy | `docs/rewrite/ux/redesign/envelope/signin.html`, `editor.html`, `errors.html` (D-133 (5)) + `shots/` | Every state drawn (sign-in: email, code, wrong code, expired, rate-limited, network error; editor: toolbar at 1280 and 320, image dialog incl. a host outside the allow-list, link dialog, Loading editor…); generated from `_gen/`; sloplint clean; copy changes listed for the PM | done (ae3ba64, a17e25f, d46aa19; D-135) |
| UX-53 | Citizen email design | `packages/templating/src/theme/index.ts` and its snapshot; S-034; D-115 (4); `ux/mockups/email-preview.html` | `docs/rewrite/ux/redesign/envelope/email.html` + `shots/` (desktop 600 px and mobile 320, light and dark) | Table-layout email HTML; masthead rule, preheader, unsubscribe footer kept; font stacks unchanged; email-client checklist (Gmail, Outlook desktop and web, Apple Mail, iOS) written for the human | done (7a16483, dfd5dd2; A or B at PM-6) |
| UX-54 | Review each built surface | screenshots in `apps/web/ux-review/` for FE-84, FE-85, FE-91, FE-92 | findings to the author and `team-lead` | Matches the mockups at 1280 and 320; focus, contrast, reduced motion, forced colours | done (FE-84..FE-86, FE-91..FE-93 pass) |
| UX-55 | Critique each surface | built app | `apps/web/.impeccable/critique/<ts>__<surface>.md` | `/impeccable critique` on sign-in, editor and review parts; every P0/P1 sent to `team-lead` | done (350adfb; D-143) |
| UX-56 | DESIGN.md sections for the new surfaces | UX-52, UX-53, build outcome | `apps/web/DESIGN.md` | Sign-in, editor dialogs and email theme described as built | done (59336e7) |

## S-132 + S-033: fullstack-engineer (sign-in, editor)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-82 | Buildability check of UX-52 | `signin.html`, `editor.html`; IE-43; current code | message to ux-designer and `team-lead` | Each state mapped to code; anything unbuildable, risky to the D-128 lazy-editor handoff, or over budget named with an option | done (D-135) |
| FE-83 | Test-only commits before any restyle | checklist; existing sign-in and editor tests | test commits | Every sign-in and editor invariant without a test gets one against the current UI; no product code changed; all green | done (6f631a1, d5330d0, acc5e59) |
| FE-84 | Sign-in in Envelope | `signin.html` (after PM-6) | `apps/web/src/auth/`, tests | Per mockup at 1280 and 320; every state; no new dependency in the sign-in route; e2e, axe, screenshots; budgets measured | done (d8a6b81, 39cab9d, 61d3919; SA-51 and UX-54 pass; D-138 fixes in FE-86) |
| FE-85 | Editor toolbar, image and link dialogs in Envelope | `editor.html` (after PM-6); D-128, D-129; FE-88's error code | `apps/web/src/editor/`, `MessageView.tsx`, tests | Per mockup; image dialog shows the S-033 rejection; lazy-editor handoff e2e still green; e2e, axe, screenshots | done (e17d84f, 3859914, a7da076, 4be9b3f, c6120a6; SA-51 and UX-54 harness pass; full stack run 57 pass at c6120a6; D-140 items in FE-86) |
| FE-86 | Review fixes and gates | SA/IE/UX findings | fix commits | Every finding fixed or disputed in writing to `team-lead`; lint, typecheck, unit, stack e2e and budgets green | done (61d3919, 1cf9595, 1f05cc3, 851bf89, 2c61b9a, 634c01a; full stack run 57 pass at 634c01a; SA-51 and UX-54 pass) |

## S-132 + S-033: fullstack-engineer-2 (S-033, email, review parts)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-87 | Test-only commits for S-033 paths | SA-47 draft; `apps/api/src/campaigns.ts`, test-send and send routes | failing-first tests (skipped or marked) | Tests for each save and send path exist before the check is added | done (7c47113; rejections skipped until FE-88) |
| FE-88 | Build S-033 | SA-47 as ruled by `team-lead`; `IMAGE_HOSTS` | `apps/api/`, `packages/contracts`, `packages/templating`, tests | Every path rejects a foreign host and accepts each allowed one; error code in contracts; the "moves to config" comment fixed; API caller int test; message to fullstack-engineer with the error code for FE-85 | done (1f2f086, 7dfa3e6, 72ea5d8, 501a08a) |
| FE-89 | Preview CSP per IE-41 | IE-41 as ruled | `apps/api/src/campaigns.ts`, `test-send.int.test.ts` | Directive matches the ruling; tests pinned | done (48ac669; Q-031 closed) |
| FE-90 | Buildability check of UX-53 and the review parts | `email.html`, `review-parts.html`; theme snapshot tests | message to ux-designer and `team-lead` | Each part mapped to `theme/index.ts`; risks named with options | done (A and B buildable) |
| FE-91 | Recipients review parts in Envelope | UX-51 §3 swap list, `recipients.html#review*` (after PM-6); D-133 (6) dead link | `recipients/Review.tsx`, `ReviewPanel.tsx`, `UploadDialog.tsx`, tests | Per mockup or audit at 1280 and 320; e2e, axe, screenshots | done (2dce0e9, 35078f9, 3973eb1; SA-51 and UX-54 pass) |
| FE-92 | Citizen email theme | `email.html` (after PM-6) | `packages/templating/src/theme/`, snapshots | Matches the mockup; masthead, preheader, unsubscribe kept; snapshot and fake-inbox render checked; FE-93 covers fixes | done (6442dff; SA-51 and UX-54 pass) |
| FE-93 | Review fixes and gates | findings | fix commits | Every finding fixed or disputed in writing; gates green | done (3973eb1; SA-51 and UX-54 pass) |

# Build v4 (D-120): build the Envelope campaign journey

**Order.** (1) In parallel: UX-46 (remaining v4 states), SA-42 (drift check of v4), FE-72 (test-only commits), FE-77 prep (state map of
the new dialog). (2) FE-73 foundation and Storybook spike, reviewed by IE-36 and UX-48. (3) In parallel: FE-74, FE-75 (fullstack-engineer)
and FE-78..FE-80 (fullstack-engineer-2), each reviewed by SA-43/SA-44 per commit range. (4) UX-49 build review, UX-50 re-critique,
IE-39 budgets, SA-46 invariants sweep, PM-3 Codex review. (5) Fixes FE-76 and FE-81, then the human's review.

**Specs (read these, not the older mockups).** `apps/web/DESIGN.md`; `apps/web/PRODUCT.md`; `docs/rewrite/ux/redesign/envelope/`:
`campaign-v4.html` (campaign page), `preview-test.html` (Preview and test dialog), `recipients.html` (upload dialog and review panel),
`confirm.html` (send dialog), `status.html` (status page), `list.html` (campaign list), `README.md`, `shots/`. Decisions D-110..D-120.
Safety checklist `docs/rewrite/notes/system-architect-redesign-checklist.md`. `campaign.html`, `test.html` and `campaign-v2*/v3` are
superseded records; `campaign.html` still lists the states UX-46 redraws.

**Rules.** Same as the redesign phase below (D-038, D-078, D-109, D-110): only engineers write app code; everyone commits only their
own paths with `git commit -m ... -- <paths>`; reviewers review commit ranges and send pass/fail with file:line to the author and the PM;
only the PM gives design or layout rulings; screenshots at 1280×720 and 320 in `apps/web/ux-review/`; lint, typecheck, unit and e2e
green per commit; D-075 budgets (home JS 150 kB gzip, CSS 15 kB, fonts 150 kB). File split to avoid collisions: fullstack-engineer owns
`apps/web/src/styles/`, `components/ui/`, `shell.tsx`, `Footer.tsx`, Storybook config, `CampaignsPage.tsx`, `CreateCampaignDialog.tsx`,
`RenameDialog.tsx`, `CampaignPage.tsx`, `CampaignLayout.tsx`, `sections.tsx`, `FromSection.tsx`, `MessageView.tsx`; fullstack-engineer-2
owns `TestDialog.tsx` (becomes the Preview and test dialog), `Preview.tsx`, `SendDialog.tsx`, `RunStatus.tsx`, new `UploadDialog.tsx`
and `ReviewPanel.tsx`, a shared status badge, and `packages/core` problem rules. Shared files (routes, `package.json`): the owner of
the foundation (fullstack-engineer) edits; the other asks them.

## Build v4: product-manager

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| PM-3 | Independent cross-model review via an Orca Codex worker | built campaign journey; specs above; SA-37 checklist | `docs/rewrite/notes/codex-v4-review.md` | Findings triaged; each fixed, ruled out, or logged | review done (6 P2, D-128); fixes in FE-76/FE-81 |
| PM-4 | Rulings and decision log | messages from the team | `decisions.md` | Every disagreement settled and logged | ongoing |

## Build v4: ux-designer

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| UX-46 | Redraw the remaining campaign-page states in the v4 layout | `campaign.html` (27 states, the list to cover), `campaign-v4.html`, D-117, D-118, D-120 | `campaign-v4.html` + `shots/` | Every state in `campaign.html` exists in v4 (saving, save failed, blockers, importing, sending, sent, etc.) or is ruled out by the PM; 1280 and 320; sloplint clean | superseded by later waves (D-159) |
| UX-47 | Message-on-the-sheet spec | D-120 (1); old `MessageView.tsx` behaviour; `ux/mockups/campaign-page.html` editor states | `campaign-v4.html` states + DESIGN.md section | Read-only first paint and the "Loading editor…" state (D-121 (1)), toolbar, fields insert, unknown-field warning, save states, autosave failure, and keyboard order drawn and written down | superseded by later waves (D-159) |
| UX-48 | Review the foundation and Storybook stories | FE-73 commits; Storybook | findings to fullstack-engineer and the PM | Tokens, type, paper texture and primitives match DESIGN.md in every story; pass/fail with file:line | superseded by later waves (D-159) |
| UX-49 | Review each built surface | FE-74, FE-75, FE-78..FE-80 screenshots in `apps/web/ux-review/` | findings to the author and the PM | Matches the mockups at 1280 and 320; focus, contrast, reduced motion, forced colours | superseded by later waves (D-159) |
| UX-50 | Re-critique | built app | `apps/web/.impeccable/critique/<ts>__src-campaigns.md` | `/impeccable critique apps/web/src/campaigns` above 26/40; every P0/P1 sent to the PM | done (33/40, be0731a, D-130) |

## Build v4: fullstack-engineer (foundation, list, campaign page)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-72 | Test-only commits before any restyle (D-111 (5)) | SA-37 checklist; existing tests in `apps/web/src/campaigns/`, `apps/web/e2e-stack/` | test commits | Every invariant in the checklist that has no test gets one, against the current UI; all green; no product code changed | superseded by later waves (D-159) |
| FE-73 | Foundation and Storybook spike | DESIGN.md; D-115 (fonts), D-116 (Storybook), `infra.md` §1.2 | `apps/web/src/styles/`, `components/ui/`, `shell.tsx`, `Footer.tsx`, Storybook config and stories for the primitives | Tokens, Bricolage via `opsz.css`, paper texture (hidden in forced colours), primitives restyled; D-121 (2): `/email/*` max-age=86400 and checklist H2, H3 (img-src), H4, H6, H9, H11, H12 built and tested; Storybook runs locally with stories for every primitive; budgets measured; gates green | superseded by later waves (D-159) |
| FE-74 | Campaign list and create/rename dialogs | `list.html`; D-110, D-117 (2) | `CampaignsPage.tsx`, `CreateCampaignDialog.tsx`, `RenameDialog.tsx`, tests | Per mockup at 1280 and 320; uses fullstack-engineer-2's status badge; Sort and filters per D-117 (2); e2e, axe, screenshots | superseded by later waves (D-159) |
| FE-75 | Campaign page as the v4 compose window | `campaign-v4.html` (after UX-46/47); D-118, D-119, D-120 | `CampaignPage.tsx`, `CampaignLayout.tsx`, `sections.tsx`, `FromSection.tsx`, `MessageView.tsx`, tests | From in place; To row opens fullstack-engineer-2's upload dialog and review panel; message written on the sheet, editor lazy-loaded on first use (D-121 (1)); "Preview and test" then "Send" (paper-plane icon) top right; Send never flashes enabled; every blocker and save state; e2e, axe, screenshots | superseded by later waves (D-159) |
| FE-76 | Review fixes and run the gates | SA/IE/UX/PM/Codex findings | fix commits | Every finding fixed or disputed in writing to the PM; lint, typecheck, unit, int, stack e2e and budgets green | superseded by later waves (D-159) |

## Build v4: fullstack-engineer-2 (dialogs, status, shared rules)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-77 | Prep: state map of the Preview and test dialog (no code) | `preview-test.html`; `TestDialog.tsx`, `Preview.tsx` and tests; D-083, D-084, D-086, D-106, D-110, D-119 | `docs/rewrite/notes/fullstack-engineer-2-preview-test-map.md` | Every mockup state mapped to an API response or client state; anything with no backing named to the PM | superseded by later waves (D-159) |
| FE-78 | Preview and test dialog | FE-77; `preview-test.html` | `TestDialog.tsx` (renamed if useful), `Preview.tsx`, tests | One dialog at `#preview`: row picker, find, letter preview, "Send a test to me" (up to 5, remembered per browser, cleared on sign-out); all 16 states; focus as in DESIGN.md; e2e, axe, screenshots | superseded by later waves (D-159) |
| FE-79 | Send dialog, status page, shared badge and problem rules | `confirm.html`, `status.html`; D-102, D-106, D-110 (3a), D-117 (1) | `SendDialog.tsx`, `RunStatus.tsx`, badge component, `packages/core` `failedCount()`/`runHasProblems()` + SQL parity test | Per mockups; "Sent with problems" computed on the server; D-106 warning and checkbox; every error path kept; e2e, axe, screenshots | superseded by later waves (D-159) |
| FE-80 | Upload dialog and review panel | `recipients.html`; D-008, D-118 | `UploadDialog.tsx`, `ReviewPanel.tsx`, tests | `#upload` and `#review`; progress shown in the To row; "Upload a different file" while checking; late error focus rule; counts, dedupe opt-out | superseded by later waves (D-159) |
| FE-81 | Review fixes | findings | fix commits | Every finding fixed or disputed to the PM; gates green | superseded by later waves (D-159) |

## Build v4: system-architect

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| SA-42 | Drift check of v4 and Preview and test against the checklist | `campaign-v4.html`, `preview-test.html`, SA-37 checklist, D-119, D-120 | new section in the checklist file; findings to the PM | Every invariant and copy line present, or its removal covered by a decision | superseded by later waves (D-159) |
| SA-43 | Review fullstack-engineer's ranges | FE-72..FE-76 commits | checklist log; messages | Pass/fail per item with file:line; no behaviour change outside the decisions | superseded by later waves (D-159) |
| SA-44 | Review fullstack-engineer-2's ranges | FE-78..FE-81 commits | same | Same; D-106 gate, D-086 gating, problem rule parity verified in tests | superseded by later waves (D-159) |
| SA-45 | Cross-review IE-36 and IE-39 | infra-expert's findings | message to infra-expert and the PM | Agree or disagree per point; disagreements to the PM | superseded by later waves (D-159) |
| SA-46 | Final invariants sweep | stack e2e run (with the human's OK) | checklist file | Every invariant shown by a passing test | done (bca855e: stack 50 passed, 1 skipped; unit 672/672) |

## Build v4: infra-expert

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| IE-36 | Review the foundation bundle | FE-73 commits; `pnpm --filter web build` output | messages; `infra.md` | Font, CSS and JS budgets measured on /login and /campaigns/:id with dialogs open (D-111); CSP holds; pass/fail with file:line | superseded by later waves (D-159) |
| IE-37 | Storybook delivery check | FE-73 Storybook config | message | Storybook is dev-only, not in the production bundle or image; CI impact stated | superseded by later waves (D-159) |
| IE-38 | Cross-review SA-42 | SA-42 | message to system-architect and the PM | Anything ops-facing added | superseded by later waves (D-159) |
| IE-39 | Final budgets on every route | build after FE-74..FE-80 | `infra.md` | All D-075 budgets green, or a concrete overage and option to the PM | superseded by later waves (D-159) |
| IE-40 | Keep infra.md in step | phase outcome | `infra.md` | Matches what was built; anything for the human's Pulumi listed | superseded by later waves (D-159) |

# Redesign phase (D-108): new visual system and campaign journey

**Order.** (1) Directions: UX-40 writes 2-3 whole-screen direction briefs; PM-1 has a Codex worker in Orca render them as images
(campaign page, send dialog, status page per direction) into `docs/rewrite/ux/redesign/`; UX-41 checks the images against the briefs.
In parallel, prep that needs no direction: FE-60, FE-66, SA-37, IE-31, and the cross-reviews SA-38/IE-32.
(2) **Human picks a direction and gives the go-ahead.** (3) UX-42 DESIGN.md, UX-43 screen mockups; PM-1 renders comps of the chosen
direction. (4) Buildability: FE-61, FE-67, IE-33, SA-39 (all before code). (5) Build: FE-62 foundation first, then FE-63/FE-64 and
FE-68..FE-70 in parallel. (6) Reviews: SA-40, SA-41, IE-34, UX-45 (incl. re-critique). (7) Fixes FE-65, FE-71.

**Rules (D-038, D-078, D-109, D-110).** Keep product truth, content, behaviour and every safety rule (D-008, D-009, D-086, D-100,
D-101, D-102, D-106); Send stays the primary button (D-108); gov.sg masthead on signed-out and citizen pages only (V-6, D-077);
WCAG 2.2 AA. Only engineers write app code; ux-designer runs Impeccable with its shell and commits its own paths
(`docs/rewrite/ux/`, `apps/web/DESIGN.md`, `apps/web/.impeccable/`). Everyone commits only their own paths with
`git commit -m ... -- <paths>`. Reviewers review commit ranges and send pass/fail with file:line. Engineers save screenshots to
`apps/web/ux-review/`, one at 1280×720 and one at 320 for every UI review. **Only the PM gives design or layout rulings to engineers;**
reviewers send inconsistencies to the PM. Images are design references only and their prompts carry no real recipient data, officer
emails or message content. No pushes, no PRs. Local stack: `API_HOST_PORT=3001 REDIS_HOST_PORT=6381 pnpm run setup`, only with the
human's OK.

**Impeccable** (ux-designer, from the repo root): `"/Users/ian/Library/Application Support/orca/claude-profiles/813fcbd3-d85a-4312-8194-c325e12ee382/home/skills/impeccable/scripts/impeccable" context --target apps/web/src/campaigns`;
playbooks in `/Users/ian/Library/Application Support/orca/claude-profiles/813fcbd3-d85a-4312-8194-c325e12ee382/home/skills/impeccable/reference/` (`new-work.md` for directions, `document.md` for DESIGN.md, `critique.md` for the re-critique);
reports go to `apps/web/.impeccable/critique/`. Baseline: `.impeccable/critique/2026-10-30T03-33-09Z__src-campaigns.md` (26/40).

## product-manager

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| PM-1 | Image generation via a Codex worker in Orca (`/orchestration`) | UX-40 briefs; reference screenshots `apps/web/ux-review/*-1280.png` | `docs/rewrite/ux/redesign/directions/<letter>-{campaign-page,send-dialog,status-page}.png`; later `redesign/comps/` | One image per screen per direction at 1280×720, fictional data from the mockups only; misfits from UX-41 regenerated | done (3 rounds; round 3 built as HTML, D-113) |
| PM-2 | Directions to the human | UX-41 | message | Human picks a direction (or a mix) and gives the go-ahead; logged as a decision | done (Envelope, D-114) |

## ux-designer (designs, runs Impeccable, reviews; commits its own paths)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| UX-40 | 2-3 whole-screen direction briefs | Impeccable context; `new-work.md`; `PRODUCT.md`; `DESIGN.md` known issues; `ux/visual-design.md` (old look, anti-reference); `ux/mockups/campaign-page.html`; screenshots `apps/web/ux-review/`; IE-31 constraints once sent | `docs/rewrite/ux/redesign/directions.md` | Each direction named, with its world (type, colour, layout, density, motion), the composition of the campaign page, send dialog and status page (the send dialog is the signature moment: count loudest, irreversibility weighted), how it fixes each Known issue, masthead and WCAG notes, Send primary; plus one image prompt per screen using only fictional data from the mockups; committed and sent to the PM | done (rounds 1-3: directions.md, directions-2.md, round-3/; Envelope b988215) |
| UX-41 | Check the generated images | PM-1 images; UX-40 | `directions.md` (notes per image) | Each image checked against its brief: Send primary, product truth and copy intact, contrast plausible, nothing unbuildable implied; regenerations requested from the PM | done (6791e71, critique 34/40) |
| UX-42 | DESIGN.md for the chosen direction | human's pick (PM-2); `document.md`; IE-31; SA-37 | `apps/web/DESIGN.md` (replaces the interim file), `.impeccable/` | Tokens as Tailwind v4 CSS variables (colour, type, spacing, radius, elevation, motion) with contrast pairs listed; components (button, badge, dialog, table, section, status) with states; masthead and footer; reduced motion; a "Known issues" ledger with each row fixed (how) or ruled out (D-110 (3d)); sent to the PM and both engineers | done (d37894a, eee91ab) |
| UX-43 | Screen mockups of the campaign journey | UX-42; every state in `ux/mockups/campaign-page.html` (incl. 8a-8i, 9a-9e) and `campaign-list.html` | `docs/rewrite/ux/redesign/mockups/*.html`; `ux/journeys.md`, `ux/components.md` updated | Campaign list (incl. empty, "Sent with problems"), campaign page, test dialog, send dialog (every 8x state), status page (every 9x state) at 1280×720 and 320; copy unchanged unless the PM rules; sent to the PM | in progress (6447740; UX-43b redraws per D-117) |
| UX-44 | Buildability pass (via the PM) | FE-61, FE-67, SA-39, IE-33 findings | design changes or replies to the PM | Every point answered or the design changed; disagreements go to the PM to rule | done (folded into D-115..D-117) |
| UX-45 | Review the build and re-critique | screenshots in `apps/web/ux-review/`; built app (stack with the human's OK) | findings to the PM; `.impeccable/critique/<ts>__src-campaigns.md` | Matches UX-42/43; focus, contrast, reduced motion; re-critique of `apps/web/src/campaigns` scores above 26/40 with each Known issue checked | superseded by Build v4 (D-120) |

## fullstack-engineer (foundation, list, campaign page)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-60 | Prep: current UI inventory (no code) | `apps/web/src/styles/globals.css`, `components/ui/`, `shell.tsx`, `campaigns/`; D-075 budgets; `ux/visual-design.md` | `docs/rewrite/notes/fullstack-engineer-redesign-inventory.md` | Lists tokens and where Postmark styles live, shadcn components in use, fonts and their sizes, current JS/CSS/font budget headroom (measured), e2e and unit tests tied to markup or copy; sent to ux-designer and the PM | done (a4273a6) |
| FE-61 | Buildability of UX-42 and UX-43 (with fullstack-engineer-2) | UX-42, UX-43, FE-60 | findings to the PM | Each token, component and state confirmed buildable in Tailwind v4 + shadcn within the D-075 budgets, or a concrete problem and option named | done (D-115, D-117) |
| FE-62 | Foundation (after go-ahead) | UX-42; IE-31 | `apps/web/src/styles/`, `components/ui/`, `shell.tsx`, `Footer.tsx`, fonts | New tokens, fonts (per IE-31), primitives and shell; current-nav marker on `/campaigns/:id`; lint, typecheck, unit, e2e green; budgets checked; landed and announced to fullstack-engineer-2 before either builds surfaces | superseded by Build v4 (D-120) |
| FE-63 | Campaign list and create/rename dialogs | UX-43; D-110 (3) | `CampaignsPage.tsx`, `CreateCampaignDialog.tsx`, `RenameDialog.tsx` | Per mockups; status badge from fullstack-engineer-2; no Type column; protected option hidden; works at 320 without horizontal scroll; e2e, axe, screenshots | superseded by Build v4 (D-120) |
| FE-64 | Campaign page | UX-43; DESIGN.md issues 1, 4, 5 | `CampaignPage.tsx`, `CampaignLayout.tsx`, `sections.tsx`, `FromSection.tsx`, `MessageView.tsx`, `Preview.tsx` | One "Send a test", Schedule hidden, no pencil on the Draft badge, Send never flashes unavailable while loading, preview names its row ("Row 2 · email"), SGT labels; Send primary; e2e, axe, screenshots; SA-40, UX-45 pass | superseded by Build v4 (D-120) |
| FE-65 | Review fixes and run the gates | SA/IE/UX/PM findings | fix commits | Every finding fixed or disputed in writing to the PM; lint, typecheck, unit, int, stack e2e and budgets shown green | superseded by Build v4 (D-120) |

## fullstack-engineer-2 (test dialog, send dialog, status page)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-66 | Prep: state map of the dialogs and status page (no code) | `TestDialog.tsx`, `SendDialog.tsx`, `RunStatus.tsx` and their tests; `ux/mockups/campaign-page.html` 8a-8i, 9a-9e; D-100, D-102, D-106 | `docs/rewrite/notes/fullstack-engineer-2-redesign-states.md` | Every state, its trigger, copy and test that covers it; which tests assert on markup or classes and will break on a restyle; sent to ux-designer, system-architect and the PM | done (9d35169) |
| FE-67 | Buildability of UX-42 and UX-43 (with fullstack-engineer) | UX-42, UX-43, FE-66 | findings to the PM | Every dialog and status state confirmed buildable or a concrete problem named | done (D-117) |
| FE-68 | Test dialog | UX-43; D-110 (3c); DESIGN.md issue 5 | `TestDialog.tsx`, tests | Opens on the previewed row; remembers addresses per browser, cleared on sign-out; "Done" primary after success; every D-102 (10) error path kept; e2e, axe, screenshots | superseded by Build v4 (D-120) |
| FE-69 | Send dialog | UX-43; DESIGN.md issue 1; D-009, D-100, D-102, D-106 | `SendDialog.tsx`, tests | Summary in body colour with `aria-describedby` on the list; count largest; "Replies go to" and "Last test" rows; irreversibility line weighted beside the buttons; title doesn't clip with the acknowledgement; every 8x state and the D-106 checkbox gate unchanged; e2e, axe, screenshots; SA-41, UX-45 pass | superseded by Build v4 (D-120) |
| FE-70 | Status page and status badge | UX-43; D-110 (3a); DESIGN.md issue 2 | `RunStatus.tsx`, a shared badge component, tests | "Sent with problems" per D-110 (3a) on the page and (through the shared badge) in the list; complaints in the headline; "What you sent" renders fields as the officer sees them; polling and counts per D-102 unchanged; e2e, axe, screenshots | superseded by Build v4 (D-120) |
| FE-71 | Review fixes | SA/IE/UX/PM findings | fix commits | Every finding fixed or disputed in writing to the PM; gates shown green | superseded by Build v4 (D-120) |

## system-architect (safety checklist, reviews)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| SA-37 | Safety invariants checklist for a restyle | D-008, D-009, D-086, D-100, D-101, D-102, D-106, D-108; `apps/web/src/campaigns/` and its tests; `apps/web/e2e-stack/` | `docs/rewrite/notes/system-architect-redesign-checklist.md` | Each invariant as a testable UI behaviour with the test that covers it today (or "no test": a gap to add); sent to both engineers, ux-designer, infra-expert and the PM | done (fde3a97, 83cf5b0, ed90226) |
| SA-38 | Cross-review IE-31 | IE-31 | message to infra-expert and the PM | Agree or disagree per point with reasons; disagreements to the PM | done (D-111) |
| SA-39 | Review UX-42/UX-43 for behaviour drift | UX-42, UX-43, SA-37 | findings to the PM | Every state and copy line from the old mockups present or its removal covered by a decision | done (82bf646; D-117) |
| SA-40 | Review fullstack-engineer's ranges | FE-62..FE-64 commits; SA-37 | log in the checklist file; messages | Pass/fail per item with file:line; no behaviour change outside D-110 | superseded by Build v4 (D-120) |
| SA-41 | Review fullstack-engineer-2's ranges | FE-68..FE-70 commits; SA-37 | same | Same; D-106 gate, D-100 (1) no-reply state, D-102 (11) save-failure state verified in tests | superseded by Build v4 (D-120) |

## infra-expert (delivery constraints, reviews)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| IE-31 | Front-end delivery constraints for the redesign | D-075 budgets; `apps/web/vite.config.ts`, `index.html`, `public/`; `infra.md` (static hosting, CSP) | `docs/rewrite/infra.md` (new section) | States: font hosting (self-hosted vs CDN) and the CSP it needs, font budget and how many weights fit, image and icon asset rules, how the citizen email's assets differ; sent to ux-designer, both engineers, system-architect and the PM before UX-42 | done (33ab66c, 9accbfd) |
| IE-32 | Cross-review SA-37 | SA-37 | message to system-architect and the PM | Agree or disagree per item; anything ops-facing (budgets, CSP, caching) added | done (section H) |
| IE-33 | Review UX-42 for delivery | UX-42 | findings to the PM | Fonts, weights, images and motion fit IE-31 and D-075 | done (8e62e60, D-115) |
| IE-34 | Review FE-62 and the built bundle | FE-62 commits; build output | messages | Budgets measured, CSP holds, fonts load as IE-31 says; pass/fail with file:line | superseded by Build v4 (D-120) |
| IE-35 | Keep infra.md in step | phase outcome | `infra.md` | Matches what was built; anything for the human's Pulumi listed | superseded by Build v4 (D-120) |

## Previous state (2026-10-29, Sprint 6 and the D-106 follow-up built and reviewed; awaiting the human's review)

- **State:** Sprint 6 "Sending for real" built and reviewed on `build/sprint-6` (off `build/sprint-5`), not pushed. Stories:
  S-051 send confirmation, S-052a send pipeline, S-052b resilience (local; 500k staging run waits for Pulumi), S-060 SES events;
  follow-up D-106 (human): a test send is recommended, not required (officer ticks "Send without a test").
  S-053's send-start half is covered by materialise. Decisions this sprint: D-098..D-106. Docs in step: `architecture.md` v4.11,
  `infra.md` v0.15 (§13 has the Sprint 6 Pulumi checklist, §9.2 the 500k staging runbook), `ux/` (UX-37).
- **Verified by the PM at sprint end:** lint and typecheck clean; unit 630/630; int 203 passed, 5 skipped (env-gated timings);
  stack e2e 26 passed, 1 skipped (on-request screenshots). Decisions also D-105 (no Find in the send preview).
  Load test (FE-51 note): 100k with throttle + worker kill: 0 duplicates, 0 failed, 7 unconfirmed (the killed chunk); clean 100k at
  349/s, Sent at the last send.
- **Runs locally:** `pnpm run setup` (on Ian's machine: `API_HOST_PORT=3001 REDIS_HOST_PORT=6381 pnpm run setup`, because other apps hold 3000 and 6379; the load-test and resume scripts read the same overrides), then `localhost:5173`; mail sink `:8005`.
  Create a campaign, upload a CSV with simulator addresses (README "Send a campaign"), send a test, press Send, confirm, watch
  Starting → Sending → Sent; `bounce@simulator.amazonses.com` and `complaint@…` update the counts and the blacklist. Load test:
  `node scripts/load-test.mjs 100000` (README). Schedule stays unavailable (S-054).
- **Not in Sprint 6 (D-098):** Schedule (S-054), Stop (S-055), Retry (S-056; also re-sends `unconfirmed` rows), auto-halt (S-057),
  completion email (S-058), live progress beyond the status page (S-061), report (S-062, now must write `skipped_*` rows),
  real unsubscribe link and List-Unsubscribe headers (S-070, required before any citizen send).
- **Next phase (D-108, human 2026-10-30): redesign the whole app with Impeccable** (E13, S-130..S-132). Inputs: `apps/web/PRODUCT.md`, `apps/web/DESIGN.md` (critique issues, 26/40). Not started; runs in a fresh session with the prompt in `docs/rewrite/REDESIGN-KICKOFF.md` (D-109: ux-designer has a shell; Codex image generation via Orca orchestration).
- **Other candidates:** S-070 unsubscribe (gate for citizens), S-054 schedule, S-055 stop, S-062 report, S-042/S-043 mailing lists,
  S-033 allowed image hosts (Q-031).
- **Human to-dos:** Pulumi per `infra.md` §13 "Sprint 6 checklist" (worker-jobs also needs `APP_ORIGIN`, `RECIPIENT_ALLOWLIST`,
  `SES_CONFIGURATION_SET_TRACKING`; deploy the api only after `pw-<env>-no-tracking` exists, or OTP sign-in breaks); then the 500k
  staging run (`infra.md` §9.2); in staging confirm which SES v2 exception says "Daily message quota exceeded" (SA-31) and send one
  quoted and one non-ASCII sender name through real SES (SA-26); check the citizen email in real clients; Q-030 DNS owner (now 9 DKIM
  CNAMEs, `pw-bounce.mail.postman.gov.sg`, no DMARC change; ask legacy's MAIL FROM subdomain); Q-031; Q-032 (deferred).
  Still open from Sprint 4: editor screen-reader pass (43 checks), Google Docs/Outlook paste samples, push branches.
- **Watch:** home page JS 145.3 of 150 kB (D-075); stack e2e flakes when agents share the stack (load runs, rebuilds).
- **Team:** spawned 2026-10-28 as system-architect, infra-expert, ux-designer, fullstack-engineer, fullstack-engineer-2 (PM address
  `team-lead`). Lesson: a hold on the shared compose stack must reach both engineers before anyone restarts it.

## Sprint 6 follow-up: test send optional (D-106, human 2026-10-28)

Order: UX-38 first (copy and states), then FE-58 (server) and FE-59 (UI) in parallel; FE-58 fixes the contract change first and tells fullstack-engineer-2. Same review protocol; screenshots at 1280×720.

| ID | Owner | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|---|
| UX-38 | ux-designer | Test-optional states | D-106; `ux/mockups/campaign-page.html` (Test section, `#dlg-confirm`, 8a-8i); J4, J5 | `ux/mockups/campaign-page.html`, `ux/journeys.md` J4/J5, `ux/components.md` | Test section "Recommended" state (no test; outdated test); Ready header with Send live; confirm dialog with the warning and the acknowledge checkbox (unticked, ticked, error if Send pressed unticked), focus and screen-reader rules; final copy; sent to the PM | done (UX-38 commit; rulings D-106 (5)) |
| FE-58 | fullstack-engineer | Server: send without a current test | D-106; `packages/core/src/campaigns/send.ts`, `blockers.ts`; `packages/contracts/src/send.ts` | core, api, contracts, int tests | `sendWithoutTest?: boolean` on `POST …/send`; `test_needed`/`test_changed` block only when it is absent; every other blocker unchanged; audit details `test: current/none/outdated`; contract announced to fullstack-engineer-2; int tests for all three cases plus the 409 backstop; SA-36 pass | done (1b92f09, 8f73eb9; send.int 12/12; SA-36 pass; architecture.md v4.12) |
| FE-59 | fullstack-engineer-2 | UI: Test section and confirm dialog | UX-38; FE-58 contract; `apps/web/src/campaigns/` | web, unit, stack e2e | Test section and Send per UX-38; dialog warning and checkbox gate Send and send `sendWithoutTest: true`; the 409 `test_needed`/`test_changed` maps to the warning state; e2e: send with no test after ticking; axe; screenshots incl. 1280×720; UX-39, SA-36 pass | done (061abaa, 1ce8e5e, fc6bd32; e2e 28 passed; SA-36, UX-39 pass) |
| SA-36 | system-architect | Review FE-58, FE-59 | ranges; D-106 | checklist file | Backstop holds (no skip without the flag); audit detail correct; nothing else loosened | done (3401183 FE-58; FE-59 pass) |
| UX-39 | ux-designer | Review FE-59 | screenshots | findings to PM | Matches UX-38; focus, labels, contrast | done (L1 refetch fixed fc6bd32) |

# Sprint 6 (build): Sending for real (done, 2026-10-28; awaiting human review)

Stories: **S-051** (send confirmation), **S-052a** (send pipeline core), **S-052b** (resilience; local parts only, the
500k staging load test waits for the human's Pulumi staging), **S-060** (SES delivery events). Branch `build/sprint-6`
off `build/sprint-5` (D-097). Outcome: an officer presses Send on a ready campaign, confirms, and every recipient's
email arrives in the local mail sink once; the campaign page shows Sending, then Sent with counts; fake SES delivery,
bounce and complaint events update the counts and blacklist bounced and complaining addresses.

**Scope rulings (D-098, PM defaults):** Send goes live; Schedule stays unavailable with "Scheduling arrives in a later
release." (S-054). After a send the page shows a minimal read-only status (Starting, Sending, Sent, with counts);
full live progress is S-061. No completion email (S-058). No auto-halt (S-057) and no Stop (S-055). S-053's
send-start suppression is covered by materialise using `eligible_recipients()`; its report half waits for S-062.
Real sends keep the placeholder unsubscribe link (`/unsubscribe/test` pattern) and no List-Unsubscribe headers;
the opaque per-delivery link and RFC 8058 headers come with S-070, which must land before any send to citizens.
Non-prod recipient allowlist (arch §8.2) is built now. Local load test: 100k recipients (S-052b local).

**Two engineers, two tracks.** fullstack-engineer = pipeline track (S-052a, S-052b). fullstack-engineer-2 = events and
UI track (S-060, S-051). Order: SA-30, IE-25 and UX-32/UX-33 before code that depends on them; FE-47 (spike) and
FE-53 (fake SES events) start at the go-ahead. **FE-47's result goes to system-architect and the PM before FE-49
starts.** Junction: fullstack-engineer owns `POST /api/campaigns/:id/send` and `packages/contracts/src/send.ts`
(announced to fullstack-engineer-2 as soon as the shape is fixed); fullstack-engineer-2 owns the run status read API
and `packages/contracts/src/run.ts`. FE-51's load test needs FE-53's throttle hook.

**Process (D-038, D-078):** only engineers write code; reviewers review commit ranges and reply with pass/fail and
file:line; architect and infra expert cross-review each other (SA-32, IE-26); a story is done when its backlog AC
pass with lint, typecheck and test output shown. Everyone commits only their own paths with
`git commit -m ... -- <paths>`; PM commits ux-designer's `ux/` files. Engineers save review screenshots to
`apps/web/ux-review/` (gitignored), one at 1280×720 in every UI review. **Only the PM gives design or layout rulings
to engineers;** reviewers send inconsistencies to the PM. **Shared files** (D-078 list plus, this sprint,
`apps/worker/src/main.ts`, `apps/worker/src/events.ts`, `packages/core/src/queues.ts`, `packages/core/src/delivery/schema.ts`,
`packages/testkit/src/fake-ses.ts`): edits are small and additive, announced to the other engineer first, and
committed in the same step. Nobody pushes or opens PRs.

## fullstack-engineer (builds: pipeline track)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-47 | Spike: BullMQ Pro global limiter with groups (FE-2 A6) | arch §6.2 (limiter, groups); ADR-0001; BullMQ Pro docs (Context7); `packages/core/src/queues.ts` | `docs/rewrite/notes/fullstack-engineer-s052-spike.md`, throwaway test under `apps/worker/` | Measured with a local Redis: does a queue-level `limiter` cap jobs across many groups at once (e.g. 7 jobs/s with 50 groups)? does `worker.rateLimit` + `RateLimitError` work inside a group? does `pauseGroup` stop a group mid-run? Numbers and the code used are in the note; result sent to system-architect and the PM **before FE-49 starts** | done (697fc69; limiter holds: 7.13 jobs/s across 50 groups; 1 s window means each chunk paces its sends, SA-31 to rule) |
| FE-48 | S-052a part 1: send route + materialise | backlog S-052a; arch §5.1 `campaign_runs`, `deliveries`, §6.1 step 3, §6.5, §7.2; SA-30 checklist; arch §8.2 allowlist; legacy `legacy/backend/src/core/middlewares/campaign.middleware.ts#canSendCampaign` | `packages/core/src/delivery/`, `apps/api/src/` send route, `packages/contracts/src/send.ts`, int tests | `POST /api/campaigns/:id/send { version }`: owner-only (404 for others), draft version check (409 `version_conflict`), same blockers as the campaign page re-checked on the server (409 `send_blocked` with codes), one-shot (second click 409), run + `campaign.send_started` audit in one transaction, `jobs:materialise` (`jobId = materialise-<runId>`) added after commit; materialise writes `deliveries` from `eligible_recipients()` in chunked `INSERT … SELECT`, `chunk_no` of 50, `addBulk` of `send-<runId>-<chunkNo>` jobs, run `running`; the import flip refuses when the campaign is no longer a draft (carried, SA-23); recipient allowlist per D-101 (key required whenever `NODE_ENV=production`, `*` = everyone; send refused with 409 `send_blocked` `not_allowlisted` + count; worker backstop; test sends refused per address); production `MAIL_FROM` check changed to exactly `info@mail.postman.gov.sg` (D-099), tests and config comments updated; contract announced to fullstack-engineer-2; SA-33, IE-27 pass | done (ef60eb3..de78cf6 incl. b71f809 R9, de78cf6 allowlist; SA-33 pass 541a954, IE-27 pass 3828e4e) |
| FE-49 | S-052a part 2: send processor on worker-send | arch §6.2 "Processing a job", §7.1; FE-47 result; SA-30; `packages/core/src/providers/mail.ts` (`buildEmail`); `packages/templating/` | `apps/worker/src/`, `packages/core/src/delivery/`, int tests | `send` queue with group per run and the global limiter from config (`floor(0.8 × 0.9 × quota / 50)` jobs/s, D-103), each chunk's sends paced across about 1 s (R17); job skips unless the run is `running`; claim only `queued` rows with a 180 s lease; render with the test-send chain (`template()` → `renderEmail` → `buildEmail`, "<name> via Postman" encoded, D-066/D-067); SES v2 `maxAttempts: 1`, `EmailTags` `delivery_id` and `run_id`, `ConfigurationSetName` from config (IE-25); every outcome classified per arch §7.1; results in one batched forward-only UPDATE; run status re-checked every 10 messages; int test shows a redelivered job sends nothing twice; SA-33, IE-27 pass | in review (3013ed5, d6db696, 450f15e, e2d76a6, 4989127, fix 5579e7a; SA-33 pass except R16/R19 re-check; IE-27 pass) |
| FE-50 | S-052b: resilience | backlog S-052b; arch §6.2 step 5, §6.5, §7.1, §7.3; SA-30 | `apps/worker/src/`, `packages/core/src/delivery/`, int tests | Throttle returns unattempted and throttled rows to `queued` then `rateLimit` + `RateLimitError`; not-sent transient retries with backoff, `failed` after 3 attempts; `account_blocked` pauses the `send` queue and logs an alarm metric; reconciler tick every minute; sweep expired leases to `unconfirmed` (never `queued`), re-add missing chunk jobs and finish the run only when the run has not progressed for 2 minutes; the send job also finishes the run after its last chunk; run `done` when nothing is `queued` or `sending`, and the campaign shows as sent (SA-30 P-10, b3269e1); heartbeat metrics per IE-25; int tests for each path (Redis flushed mid-run, worker killed mid-chunk); SA-33, IE-27 pass; add-on (PM): a scheduler runs `ops.run_partition_maintenance()` with its heartbeat | in review (04d52d3, 365bf5a partition maintenance; SA-33 pass ee50664, IE-27 pass) |
| FE-51 | S-052b local load test | FE-53 throttle hook; backlog S-052b AC (staging numbers for reference) | `scripts/` load-test script, `docs/rewrite/notes/fullstack-engineer-s052b-load.md` | One command runs 100k recipients through the compose stack against fake SES at the configured 350/s (D-103) with injected throttling and one worker restart mid-run: zero duplicate `delivery_id`s in the sink, zero throttle-caused `failed` rows, every row `accepted` or explained; duration, peak Redis memory and worker memory recorded; runnable by the human | done (1eb0925; fault run: 100k, 0 duplicates, 0 failed, 7 unconfirmed from the killed chunk, 334/s; clean run 3: 349/s, done at last send; SA-33 pass ddd6e84) |
| FE-52 | Review fixes + local guide | SA/IE/PM review messages | fix commits, `README.md` Local development | Every finding fixed or disputed in writing to the PM; README shows how to send a campaign and run the load test locally; commands verified by running them | done (3dc3d33 guide; D-104 fixes 3488747 concurrency 12, ae709f1 ambiguous → unconfirmed) |

## fullstack-engineer-2 (builds: events and UI track)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-53 | Fake SES: events to ElasticMQ + test hooks (first) | IE-25 event shape (start from AWS's SES event JSON, align when IE-25 lands); `packages/testkit/src/fake-ses.ts`; `docker/elasticmq.conf`; arch §6.4 | `packages/testkit/src/`, compose if needed, tests | For each accepted message the fake puts SES-shaped Delivery events (raw SNS delivery, with `mail.tags`) on `provider-events`; SES mailbox-simulator style addresses produce Bounce (permanent), Complaint and Reject; a throttle hook (rate or on/off, via env or an HTTP endpoint) returns `TooManyRequestsException`; a counting mode keeps memory flat for 100k messages while the sink UI still shows recent mail; hooks announced to fullstack-engineer (FE-51 needs them); IE-28 pass | done (d246ba3, 64a13b1, aed988f; SA-34 and IE-28 pass) |
| FE-54 | S-060 events ingest | backlog S-060; arch §6.4, §5.1 `delivery_events`, `email_blacklist`; SA-30 precedence table; IE-25; legacy `legacy/backend/src/email/utils/callback/parsers/ses.ts` (fixes :221-229) | `apps/worker/src/` (jobs role), `packages/core/src/delivery/`, int tests | SQS consumer on the jobs role, batched per receive; `delivery_events` deduped on the event id; legacy precedence and out-of-order guard (Open never overrides an error, nothing moves a delivery backwards); an event for an `unconfirmed` row reconciles it; hard bounces and complaints add to `email_blacklist`; OTP/test mail events (`kind` tags) are ignored safely; unknown or failing messages retry, then reach the DLQ; int tests replay every event twice and out of order; SA-34, IE-28 pass | done (e49ffa1, 488aeac, e9a5d22, fix d0c9509; SA-34 pass 793647b, IE-28 pass) |
| FE-55 | S-051 Send live + confirm dialog | backlog S-051; J5; D-009; `ux/mockups/campaign-page.html` `#dlg-confirm`; UX-33; FE-48 contract; `apps/web/src/campaigns/` | web, Playwright | Buildability of UX-32/UX-33 confirmed to the PM before building; Send enabled when every section is ready ("Send to N recipients"), Schedule keeps a reason (D-098); confirm dialog per J5 (Campaign, From, Subject, Recipients with file name, Starts Now; "Go back" gets focus; "Starting…" in flight, not dismissable; every send error shown in the dialog with Try again, never swallowed); preview Previous/Next/Find across rows checked against J5 and gaps fixed; e2e: send a ready campaign and see every recipient in the sink; axe; screenshots incl. 1280×720; UX-36, SA-34 pass | built (b8490d1, 611f77a, 55e88d9, 61c74ec; fixes ea2bd20, 15b3cdd; SA-34 pass; UX-36 re-check pending) |
| FE-56 | Post-send status state + run status API | UX-32; D-093 (4); arch §5.1 `campaign_runs`, stats shards; S-061 (later, not this sprint) | `apps/api/src/`, `packages/contracts/src/run.ts`, web, Playwright | Owner-only read API with run status and counts (queued, accepted, delivered, bounced, complained, failed, unconfirmed) from Postgres, cheap at 1M rows (SA-30 rules how); the campaign page after send is read-only and shows Starting, Sending or Sent with the counts, polling politely; campaign list shows Sending/Sent; "Tell us how this went" link only after Sent (F-93); e2e + axe; screenshots incl. 1280×720; SA-34, UX-36 pass | built (620f0f2, 0cb4cfd, 9fe435b; fixes f92b401, 5652925, 5b8eb1f; SA-34 pass; UX-36 re-check pending) |
| FE-57 | Review fixes + local guide | SA/IE/UX/PM review messages | fix commits, `README.md` | Every finding fixed or disputed in writing to the PM; README shows how to trigger a bounce and a complaint locally and see the counts change; commands verified by running them | done (d28f1e6 guide; d0c9509, f92b401, 5652925, ea2bd20, 15b3cdd, 5b8eb1f, 4c97151) |

## system-architect (specs and reviews)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| SA-30 | Sprint 6 checklists before code | arch §5.1, §6, §7, §8.2, §8.3; ADR-0001, ADR-0003; backlog S-051, S-052a, S-052b, S-060; D-098 | `docs/rewrite/notes/system-architect-sprint6-checklists.md`, sent to both engineers, infra-expert and the PM | Testable items for: send route (blockers, version, one-shot, audit details), `campaigns.status` and `campaign_runs.status` transitions, materialise SQL and chunking, claim/lease and forward-only writes, SES v2 error-to-class mapping, reconciler and sweeper rules, event precedence table and dedupe, blacklist writes, allowlist location and production rule, run status counts (stats shards or a query), what the deferred unsubscribe link means for staging; open questions listed for the PM | done (d69608d; Q-1..Q-5 ruled in D-101) |
| SA-31 | Rule on the FE-47 spike | FE-47 note | `architecture.md` §6.2 (if it changes), message to PM and fullstack-engineer | States whether the limiter design in §6.2 holds; if not, a replacement the engineer can build, sent before FE-49 starts | done (5f299e3; limiter holds, chunk pacing required, 350/s, D-103) |
| SA-32 | Cross-review IE-25 | `infra.md` §6 (IE-25) | message to infra-expert + PM | Agree or disagree per point (event shape, queue settings, config keys, IAM, which worker runs ingest) with reasons; disagreements go to the PM | done (c03b323; P-8 revised: ingest applies events to `sending` rows) |
| SA-33 | Review FE-48..FE-51 | commit ranges, SA-30 | messages; log in checklist file | Pass/fail per item with file:line; duplicate-send proof checked in tests and the load-test note | done (9ca2414) |
| SA-34 | Review FE-53..FE-56 | commit ranges, SA-30 | same | Same; precedence and out-of-order tests, send route used as specified by the UI, read API cost | done (cab1752) |
| SA-35 | Keep architecture.md in step | sprint code | `architecture.md` | Matches the code at sprint end; deviations in the review log | done (7e4e022, ba0411d; architecture.md v4.11; ADR-0003 note on `skipped_*` rows) |

## infra-expert (specs and reviews)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| IE-25 | SES events + send config spec, before code | infra.md §1, §4.3, §6, §9, §12; arch §6.2-§6.4; `docker/elasticmq.conf` | `infra.md` §6, §9, §12 | States: configuration set name and event destinations; SNS→SQS raw delivery and a sample event JSON per type the fake must match; consumer settings (batch, visibility, DLQ); SES identity for `mail.postman.gov.sg` shared with legacy (D-099): DKIM records for Postwoman's account, a MAIL FROM subdomain distinct from legacy's, DMARC alignment, and what changes in Q-030's DNS request; config keys for SES quota, limiter rate, chunk size, config set, allowlist per environment; worker-send sizing and env; metrics and alarms (heartbeats, unconfirmed rate, stuck runs, `account_blocked`); sent to both engineers, system-architect and the PM | done (8d51999, 85578ce, 85bfebb; infra.md v0.14; new Q-032) |
| IE-26 | Cross-review SA-30 for ops | SA-30 checklist | message to system-architect + PM | Agree or disagree per item: Redis memory for 20k jobs under `noeviction`, `removeOnFail`, connection counts, lease vs DB failover, sweeper and reconciler load at 1M rows | done (4c71a99; settled with SA: worker-jobs DB pool 15, R20, R26, R27) |
| IE-27 | Review FE-48..FE-51 infra-facing changes | commit ranges | messages; `docs/rewrite/notes/infra-expert-sprint6-checklist.md` | Config keys, compose, worker roles, metrics match IE-25; `docker compose config` parses; pass/fail with file:line | done (04750e8, d029611) |
| IE-28 | Review FE-53, FE-54 | commit ranges | same | Fake event shape matches real SES; SQS consumer settings and DLQ match IE-25 | done (FE-53 b9872dd; FE-54 failed on unguarded SQS delete, fixed d0c9509, pass) |
| IE-29 | 500k staging load-test runbook | backlog S-052b; FE-51 note; infra.md §9 | `infra.md` (new section) | Steps the human runs after Pulumi staging: SES mailbox-simulator recipients, quota and limiter values, what to watch, pass criteria (500k at 360/s in ≤ 25 min, zero duplicates, zero throttling failures left `failed`), how to clean up | done (76da0e2, 22278fb, 496304a) |
| IE-30 | Keep infra.md in step + Pulumi notes | sprint code | `infra.md` | Matches the code at sprint end; new env, IAM, alarms listed for the human's Pulumi | done (bc841f7, infra.md v0.15; §13 Sprint 6 Pulumi checklist) |

## ux-designer (designs and reviews; no shell, PM commits `ux/`)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| UX-32 | Post-send status state | D-093 (4), D-098; J7; `ux/mockups/campaign-page.html`; `ux/visual-design.md` | `ux/mockups/campaign-page.html` (new states) | Whole screens: Starting, Sending (counts), Sent (counts incl. bounced, complained, failed, unconfirmed with plain explanations), read-only sections; list row chips Sending/Sent; feedback link after Sent; 1280×720 and narrow; copy final; sent to the PM | done (ba1dab0; rulings D-100) |
| UX-33 | Send-live states and confirm dialog errors | J5; D-009, D-096, D-098; `#dlg-confirm` | `ux/mockups/campaign-page.html` | Send enabled label, Schedule unavailable reason, confirm dialog final copy for: in flight, service busy, campaign changed in another tab, a blocker appeared since opening, already sent, non-prod allowlist refusal; copy final; sent to the PM | done (ba1dab0; rulings D-100) |
| UX-34 | A11y spec for the confirm dialog and status polling | `ux/accessibility.md`, `ux/components.md`; WCAG 2.2 AA | `ux/components.md` (SendConfirmDialog, RunStatus), `ux/accessibility.md` | Focus on open, close and error; live region rules for status changes (announce state changes, not every count); sent to the PM | done (ba1dab0) |
| UX-35 | Buildability pass with fullstack-engineer-2 (via the PM) | UX-32, UX-33; FE-55/FE-56 replies | findings to the PM | Every point fullstack-engineer-2 flags is answered or the design changed; PM rules on disagreements | done (buildable; rulings D-102) |
| UX-36 | Review built UI | FE-55, FE-56 screenshots in `apps/web/ux-review/` | findings to the PM only | Matches UX-32/UX-33; focus, live regions, contrast, copy; each finding with a screenshot path | done (parts 1, 2 and re-check pass; 8g spacing nit to FE-57) |
| UX-37 | Keep ux/ in step | sprint outcome | `ux/` (journeys J5, J7) | Docs match what was built | done |

# Sprint 5 (build): CSV recipients, review, email theme, test send (done)

Stories: **S-014** (api serves the SPA), **S-040** (CSV upload + async import), **S-041** (recipient review),
**S-034** (citizen email theme, added by the human 2026-10-20), **S-050** (test send). Branch `build/sprint-5` off
`build/sprint-4`. Outcome: an officer uploads a CSV for a campaign, sees the review counts, and sends a test email
that looks like the real citizen email to up to 5 addresses (visible in the local mail sink at `:8005`).

**Out of scope (PM rulings for this sprint):** mailing lists and the "Use a mailing list" card (S-042, S-043): the
Recipients step offers upload only and the list card arrives with S-043; the "Save these recipients as a new mailing
list" checkbox (S-042); `.xlsx` (S-121, D-022); the send pipeline (S-052a); the unsubscribe page (S-070): the theme
renders the footer link, test emails point it at a placeholder that S-070 replaces; allowed image hosts (S-033).

**Two engineers, two tracks.** fullstack-engineer = recipients track (S-040, S-041). fullstack-engineer-2 = delivery
track (S-014, S-034, S-050). Order: IE-20 (upload spec), SA-23 (checklists) and UX-23..UX-25 (mockups) before UI
code; FE-28 and FE-34 can start at the go-ahead. FE-38 (test send UI) needs FE-32's import-rows API.

**Process (D-038, D-078):** only engineers write code; reviewers review commit ranges and reply with pass/fail and
file:line; architect and infra expert cross-review each other (SA-24, IE-21); a story is done when its backlog AC
pass with lint, typecheck and test output shown. Everyone commits only their own paths with
`git commit -m ... -- <paths>`; PM commits ux-designer's `ux/` files. Engineers save review screenshots to
`apps/web/ux-review/` (gitignored). **Only the PM gives design or layout rulings to engineers;** ux-designer sends
findings to the PM. **Shared files** (`apps/api/src/app.ts`, `apps/web/src/routes.tsx`,
`packages/contracts/src/index.ts`, `packages/core/src/config.ts`, root `package.json`, `docker-compose.yml`): edits are small and additive, made
and committed in one step, and announced to the other engineer first, because both work in one working tree and
`git commit -- <path>` would take the other's uncommitted hunks. Contracts go in per-domain files
(`packages/contracts/src/recipients.ts`, `test-send.ts`) re-exported from `index.ts`. Nobody pushes or opens PRs.

## fullstack-engineer (builds: recipients track)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-28 | S-040 part 1: presigned upload | backlog S-040; arch §6.1 step 1, §5.1 `imports`; infra.md §1 upload spec (IE-20); legacy `legacy/backend/src/core/services/upload.service.ts` | `packages/core/src/recipients/`, `apps/api/src/recipients.ts` (new router), `packages/contracts/src/recipients.ts`, int tests | Owner-only route (S-013 policy) returns a presigned PUT for the uploads bucket, signed with `requestChecksumCalculation: 'WHEN_REQUIRED'` and for the host the browser reaches (IE-20); 200 MB cap enforced in the signature, not just the client; `imports` row created `processing` when the officer's browser reports the upload complete, not at presign (IE-20 amended, e7d2459), so abandoned uploads leave no stuck import; presigned URL expires in 300 s; a browser PUT to local SeaweedFS succeeds (Playwright); IE-22 and SA-25 pass | done (5407e61..0283132, 8248a62; IE-22, SA-25 pass) |
| FE-29 | S-040 part 2: `jobs:import` worker (first job on the `jobs` queue) | arch §6.1 step 1, §6.2 job rules, ADR-0001; SA-23 checklist; legacy `legacy/backend/src/core/services/parse-csv.service.ts`, `legacy/backend/src/core/utils/recipient.ts` (header normalisation, email validator) | `apps/worker/src/`, `packages/core/src/recipients/`, int tests | Streams the CSV (never whole file in memory); UTF-8 BOM handled; `recipient` column required, missing message fields are a review blocker not a failure (D-083); spreadsheet row numbers (D-083); one email validator, cited; invalid and duplicate rows flagged at import, blacklist and officer unsubscribes joined live at review and send (SA-23 P-3); chunked inserts of 10k rows into `import_rows` (SA-23 R7); status flip to `ready` (previous import `superseded`) under `pg_advisory_xact_lock`; `jobId = import-<importId>` (no `:`; D-084), `removeOnComplete: true`, bounded `removeOnFail`; stops at 1M rows with the J3 message; a Postgres advisory lock per import held for the whole job, with a test that runs the same import twice at once (IE-21: a stalled-job retry otherwise deletes rows the first run is writing); `removeOnFail` bounded (count 1000 or 7 days); superseded rows deleted in 10k batches; 1M-row timings at concurrency 1 and 2; row problems keep all rows for download; a 1M-row fixture imports with flat memory (number in the review message); SA-25, IE-22 pass | done (e262c54..7333c9e; IE-22, SA-25 pass) |
| FE-30 | Recipients step UI: upload states | J3 items 1, 3, 5; `ux/mockups/recipients-step.html` (UX-23); UX-26 a11y spec; `apps/web/src/campaigns/` | `apps/web/src/recipients/`, Playwright | Upload card only (list card waits for S-043); "Choose file" button (drag optional, WCAG 2.5.7); size checked before upload; progress bar; "Checking rows… N checked so far" by polling, survives leaving and returning; the five J3 errors with the exact copy; sample CSV built from the message's fields; matches the mockup; e2e + axe green; screenshots in `apps/web/ux-review/` | done (efd5a0e..1862f9e; folded into the To view, FE-43) |
| FE-31 | S-041 recipient review | backlog S-041; J3 item 4; D-008, D-013, D-022; ADR-0003; mockup (UX-23); SA-23 (where "keep duplicates" is stored) | `packages/core/src/recipients/`, api route, `apps/web/src/recipients/` | Tiles: will receive, invalid (reasons), duplicates removed, unsubscribed (officer scope), won't be sent (blacklist), each with View or Download; invalid and problem rows download as CSV with a reason column; "Keep duplicates" toggle off by default and saved on the campaign; field check found/missing plus empty-value counts per field; first 5 rows plus "Find a recipient"; reads go to the writer right after the flip (arch §5.4); e2e + axe; SA-26 pass | done (6badf7a, 42a76f5; SA-26 pass; UX-27 UI fixes on hold for flow rethink) |
| FE-32 | Review-step blockers + import-rows read API | J5 blocker list (built in S-023), `apps/web/src/campaigns/` Review; FE-31 | api `GET` import rows (paged, by row number and by search), Review blockers | Review lists the blockers in `ux/mockups/test-send.html` (#r-*) with links: add recipients, still being checked, file failed, no one can receive (will-receive 0, D-086), message field missing from the file (D-083, D-086), send a test, message changed since the last test; the import-rows API is documented in `packages/contracts/src/recipients.ts` and announced to fullstack-engineer-2 (FE-38 uses it for the row picker); int tests incl. another officer gets 404 | done (aff2b18, 470ad24, 23a653f, d00e00f; SA-26 pass; UI may change with the new flow) |
| FE-33 | Review fixes + local guide | SA/IE/PM review messages | fix commits, `README.md` Local development | Every finding fixed or disputed in writing to the PM; README shows how to upload the sample CSV and see the review; commands verified by running them | server fixes done (470ad24, 7809011, 7230df9; SA pass); UX-27 UI fixes move to FE-43 |

## fullstack-engineer-2 (builds: delivery track)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-34 | S-014 api serves the built SPA | backlog S-014 AC; D-027; arch §4.2; infra.md §1 CSP note (IE-20); `apps/api/src/app.ts`, Dockerfile | `apps/api/src/`, Dockerfile, tests | All S-014 AC: static files + SPA fallback mounted after helmet; hashed assets long-cached, `index.html` no-cache; `/api/*` never falls through; header test covers `/`; `/editor` harness absent from the image; CSP `connect-src` allows the uploads bucket origin from config (IE-20); IE-23 and SA-27 pass | done (b2cb0bf, ad926ca, fixes 0a707ca; IE-23, SA-27 pass) |
| FE-35 | `template()` port for sending | arch §4.1 templating row (cheerio `1.0.0-rc.10`, `xss 1.0.13` pinned); `legacy/shared/src/templating/` | `packages/templating/src/`, tests | Byte-compatible `template()` with legacy on the legacy test cases (cited); missing field handling as legacy; params come from the stored body (arch §5.1); SA-26 pass | done (9f80f55; SA-26 pass) |
| FE-36 | S-034 citizen email theme | backlog S-034; D-072; `ux/mockups/email.html` (UX-25); `legacy/shared/src/theme/index.ts`; `ux/visual-design.md` §2-§5 | `packages/templating/src/theme/` (or a `theme` package per SA-23), snapshot tests | Postmark masthead, preheader, footer with unsubscribe link (placeholder href until S-070), system font stack with Inter/Fraunces only where loaded; table layout and inline styles; masthead rule as legacy (cited); HTML snapshot tests; renders in the fake SES sink; a checklist of email clients (Gmail web, Outlook desktop and web, Apple Mail, iOS Mail) for the human to check with screenshots; buildability of UX-25 confirmed to ux-designer and PM before building | done (045fbb9, fixes in FE-39; SA-27, UX-27 pass) |
| FE-37 | Mail builder + `rl:ses:other` | arch §5.1 `email_templates`, §6.2 `rl:ses:other`; D-066 ("<name> via Postman"), D-067; S-052a note on RFC 5322/2047 encoding; `packages/core/src/providers/index.ts` | `packages/core/src/providers/`, tests | One function builds the SES v2 message: From = one sender (`MAIL_FROM`) with display name "<from_name> via Postman" encoded per RFC 5322/2047 (`<`, `>`, `"`, non-ASCII tested); reply-to; themed HTML + text part; every non-campaign SES call (OTP and test sends) takes a token from the Redis bucket `rl:ses:other` (rate from config, 90/s default per arch §6.2); OTP moved behind it; SA-26, IE-23 pass | done (e683249, 5f88996; IE-23, SA-26 pass) |
| FE-38 | S-050 test send | backlog S-050; J4; D-022; arch §5.1 `last_test_sent_hash`, §8.3 audit; FE-32 import-rows API; `ux/mockups/test-send.html` (UX-24); legacy `legacy/frontend/src/components/dashboard/create/email/EmailCredentials.tsx` | api route in `apps/api/src/campaigns.ts`, `packages/core/src/campaigns/`, web panel, Playwright | Up to 5 addresses, prefilled with the officer's; "Fill fields using" row picker (default row 1, shows the address); sends the themed email via FE-37; success copy per J4; `last_test_sent_hash` over subject, from name, reply-to, body and the attachment set (empty this sprint); Review shows "You changed the message after your last test" when the hash differs; audit `campaign.test_sent` with the hash and addresses, never the body; per-officer limit on test sends (SA-23 sets the number); Playwright: test email visible in the sink, and the sink's To holds only the test addresses, never the chosen row's address (UX-27); e2e + axe; SA-27 pass | done (fa6bc3a, c320b83; UI in FE-44) |
| FE-39 | Review fixes | SA/IE/PM review messages | fix commits | Every finding fixed or disputed in writing to the PM | done (0a707ca, 5f88996, fc60b14, c749fc4, d3af587; SA pass) |
| FE-40 | Human ruling D-080: masthead content in the body column; sign-in page without vertical scroll | D-080; `apps/web/src/shell.tsx`, `auth/LoginPage.tsx`, `Footer.tsx` | `apps/web/` | Masthead bar and panel share the body's `max-w-[72rem]` column, background full width; no scroll at 1280×720, 1366×768, 1440×900, 1920×1080 on both sign-in steps with the masthead collapsed; Playwright checks for both; existing tests and budgets green; screenshots `apps/web/ux-review/fe-40-*.png` | done (e704d4e, b4cf4ef, 9b65b89, b86d915; PM checked screenshots; long-address and generic-error edge cases accepted in D-080) |
| FE-41 | Human ruling D-081: centre signed-out content vertically | D-081, D-080; `apps/web/src/shell.tsx` | `apps/web/` | Content centred between masthead and footer on sign-in, not-found and error pages; D-080 no-scroll checks still pass at 1280×720; screenshots at 1440×900 and 1920×1080 | done (52e8447; PM checked screenshots) |

## Flow change: checklist campaign page (D-090, human 2026-10-20)

The wizard (Message → Recipients → Test → Review and send) is replaced by one campaign page with sections and a live preview. Server work is unchanged. Human approved `ux/mockups/campaign-page.html` (D-093..D-095: four sections To, From, Message, Test; From accordion with Save/Cancel; subject + preview text + body in the Message view) on 2026-10-20: "build it". Order: fullstack-engineer lands the `blockers.ts` restructure first (standalone commit); then FE-42 (shell, owns `CampaignLayout`/routes) consumes it; FE-43 and FE-44 plug into its section slots. Same review protocol; screenshot at 1280×720 in every UI review.

| ID | Owner | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|---|
| UX-30 | ux-designer | Checklist campaign page, full screens | D-090; `ux/mockups/flow-directions.html` B; recipients-step.html, test-send.html; UX-26 a11y rules | `ux/mockups/campaign-page.html` | New/half/ready/changed-after-test states; Message section in C's compose look with optional preview text; recipients panel; test form placement; send confirmation; every D-083..D-088 blocker mapped to a section; focus order; 1280×720 and narrow widths | done (1087188, 9664ccf, 714dac9); human approved |
| FE-42 | fullstack-engineer-2 | Campaign page shell: four sections, From accordion, Message view (subject, preview text, body), sandboxed preview iframe on `preview.html` | UX-30; D-090, D-093..D-095; existing `apps/web/src/campaigns/` | web | Section list with status + summary + Edit, preview column, Send/Schedule header with reason when unavailable, Message section (compose look) with autosave, version conflict and lazy editor kept; stepper and Review page removed; section slots for FE-43/FE-44; existing behaviour tests ported; e2e + axe; budgets green; screenshots | done (4772de2..e6f6f4b, 22fb743, 4056af7; SA-29, UX-31 pass; home JS 145.0/150 kB) |
| FE-43 | fullstack-engineer | `blockers.ts` restructure (first, standalone) + To section and To view | UX-30; FE-30/31/32 components; UX-27 part 1 rulings; D-088 | web | Recipients panel reuses the upload and review components; `blockers.ts` drives section flags; UX-27 M1, M2, L1-L4 fixed; e2e + axe; screenshots | done (5a6f5f9..33af31c, 1e71179; SA-29, UX-31 pass) |
| FE-44 | fullstack-engineer-2 | Test form on the campaign page (FE-38 UI) | UX-30; test-send.html; D-084, D-086; FE-38 API, `lastTest` | web | Addresses (1-5), row picker on the rows API, result and rate-limit copy, Test section flag from `lastTest`; sink To assertion e2e; axe; screenshots | done (1e5918b, e6f6f4b; SA-29, UX-31 pass) |
| FE-45 | fullstack-engineer-2 | Optional preview text (server + theme) + server preview render endpoint (P-17) | D-090, D-091; D-087 (3); SA P-16, P-17 | core, api, contracts, templating | New nullable column, save route field, plain-text sanitising and cap, included in the test hash; theme uses it as the preheader, blank falls back to automatic | done (5bb2390, eaa1a34; SA-29 pass) |
| FE-46 | fullstack-engineer-2 | D-092: rename user-facing "Postwoman" to "Postman" | D-092; `apps/web/index.html`, `shell.tsx`, `Footer.tsx`, `auth/*`, `recipients/RecipientsStep.tsx`, `core/identity/otp.ts`, `core/providers/mail.ts`, `core/config.ts` defaults | web, core | No user-visible "Postwoman" left (wordmark, titles, sign-in, footer, error pages, OTP email subject/body/sign-off); code identifiers, package names, DB names untouched; tests updated; screenshots of sign-in and the OTP email | done (62f38f4, e5a8570; SA-29 S6 closed) |
| SA-29 | system-architect | Review FE-42..FE-45 | ranges | messages | Structure, no duplicated state between sections, hash includes preview text, autosave/version rules kept | done (565e319 last) |
| UX-31 | ux-designer | Review built campaign page | screenshots | findings to PM | Matches UX-30; focus, live regions, contrast | done |

## system-architect (reviews)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| SA-23 | Sprint 5 checklists before code lands | arch §4.1, §5.1, §6.1, §6.2, §8.3; ADR-0001, ADR-0003; backlog S-014, S-034, S-040, S-041, S-050 | `notes/system-architect-sprint5-checklists.md`, sent to both engineers and the PM | Testable items for: import job (job id, removal settings, advisory lock, chunked COPY, memory), where "keep duplicates" lives (proposed schema change if needed), how review counts relate to `eligible_recipients()` at send, test-send hash inputs and audit `details` (hash, not body), test-send per-officer limit, `rl:ses:other`, theme location, SPA fallback ordering | done (12080f4; Q-1..Q-6 ruled in D-084) |
| SA-24 | Cross-review IE-20 upload spec | `infra.md` §1 (IE-20) | message to infra-expert + PM | Agree or disagree per point (presign host, CORS, CSP, size cap, lifecycle) with reasons; disagreements go to the PM to settle | done (dispute settled in D-082) |
| SA-25 | Review FE-28, FE-29 | commit ranges, SA-23 | messages; log in checklist file | Pass/fail per item with file:line | done (136d6c2) |
| SA-26 | Review FE-31, FE-32, FE-35, FE-37 | commit ranges, SA-23 | same | Same; template parity and RFC 2047 encoding checked against tests | done (317a503, 3a5328b) |
| SA-27 | Review FE-34, FE-36, FE-38 (incl. security) | commit ranges, SA-23, arch §8 | same | Same; test send can't be used to mail arbitrary people at volume (limit, audit), CSP and fallback order correct | done except D-090 UI items (1f25737) |
| SA-28 | Keep architecture.md in step | sprint code | `architecture.md` | Matches the code at sprint end; deviations in the review log | done (62f323b, bf2ffde; architecture.md v4.9) |

## infra-expert (specs and reviews)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| IE-20 | Browser upload path spec, before code | infra.md §1, §12; arch §6.1 step 1; `docker-compose.yml` `s3` service (SeaweedFS `-s3.allowedOrigins`); S-014 CSP | `infra.md` §1 (+ §12 local) | States: uploads bucket CORS (methods, origins, headers, prod and local); CSP `connect-src` addition; which host the presigned URL is signed for locally and in AWS; how the 200 MB cap is enforced on a presigned PUT; object key layout; lifecycle/deletion of uploads (30-day redaction, D-022); KMS; sent to both engineers and the PM | done (3857538, e7d2459; SA-24 pass with D-082 rulings) |
| IE-21 | Cross-review SA-23 for ops | SA-23 checklist | message to system-architect + PM | Agree or disagree per item: Redis memory under `noeviction` for import jobs, COPY batch size, worker-jobs sizing for a 1M-row import, `rl:ses:other` key design | done (agrees with SA-23; FE-29 additions) |
| IE-22 | Review FE-28, FE-29 infra-facing changes | commit ranges | messages; `notes/infra-expert-sprint5-checklist.md` | Compose/S3/CORS/worker config match IE-20; `docker compose config` parses; pass/fail with file:line | done (08dd95e) |
| IE-23 | Review FE-34 and FE-37 | commit ranges | same | Image serves the SPA with correct cache headers behind the ALB; BuildKit secret rule kept; SES sender config and `rl:ses:other` match infra.md §6 | done (f11d44e) |
| IE-24 | Keep infra.md in step | sprint code | `infra.md` | Upload bucket, CORS, lifecycle, worker-jobs sizing and SES bucket match the code at sprint end | done (c733bf7, infra.md v0.13) |

## ux-designer (designs and reviews; no shell, PM commits `ux/`)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| UX-23 | Postmark mockup: Recipients step and review | J3; wireframe `ux/wireframes/02-choose-recipients.html`; `ux/visual-design.md`; `ux/mockups/postmark.css`, `message-step.html` | `ux/mockups/recipients-step.html` | Whole screens (not swatches): upload card (no list card this sprint), uploading, checking, each J3 error, review tiles, field check, first rows + find; copy final; sent to the PM | done (5d4b495; rulings D-083) |
| UX-24 | Postmark mockup: test send + Review blockers | J4, J5; wireframe 01; existing Review page | `ux/mockups/test-send.html` | Test-send panel (addresses, row picker, sending, success, errors incl. rate limit), the re-test blocker and the recipients blockers on Review; copy final; sent to the PM | done (rulings D-086) |
| UX-25 | Citizen email design (S-034) | D-072; `legacy/shared/src/theme/index.ts`; visual-design.md; email constraints (tables, inline styles, no web fonts guaranteed, dark-mode clients) | `ux/mockups/email.html` | Masthead, preheader, body area, footer with unsubscribe link, in Postmark; works at 320 px and 600 px; notes which parts degrade in Outlook; buildability check by fullstack-engineer-2 (via the PM) | done (b2fe492, e1332e3; rulings D-085) |
| UX-26 | A11y spec for upload, polling and test send | `ux/accessibility.md`, `ux/components.md`; WCAG 2.2 AA | `ux/components.md` (FileUpload, CountTile, RecipientPicker, TestSendPanel), `ux/accessibility.md` | Live region rules for progress and "Checking rows" (not chatty), error focus, drag optional (2.5.7), download links named; sent to the PM | done |
| UX-27 | Review built UI | FE-30, FE-31, FE-36, FE-38 screenshots in `apps/web/ux-review/` and the email in the sink | findings to the PM only | Matches mockups and tokens; focus visible; copy; contrast; no regressions; each finding with screenshot path | done (parts 1, 2a, 2b) |
| UX-29 | Three campaign-flow directions (human request 2026-10-20, flow rethink) | Mobbin refs in the brief; J1-J5; existing mockups | `ux/mockups/flow-directions.html` | A wizard, B checklist page, C compose-like-an-email; 1-2 whole screens each, real copy; where test send and blockers live; gain/lose line each | done (312c707); awaiting human choice |
| UX-28 | Keep ux/ in step | sprint outcome | `ux/` | Docs match what was built | done |

## Previous state (Sprint 4 done, 2026-10-19)

- **State:** Sprint 4 (Postmark restyle, S-009) built and reviewed on `build/sprint-4` (off `build/sprint-3`),
  not pushed. Code final at `6c6350e` (incl. human follow-ups D-076 single Sign out, D-077 one.gov.sg masthead/footer). Decisions this sprint: D-070..D-077. Sprint 2/3 notes still apply.
- **What changed:** SGDS dropped (D-070); shadcn/ui + Tailwind v4; Postmark look from `ux/visual-design.md`
  (D-071); editor keeps its own controls (D-074); home bundle budget 150 kB JS / 15 kB CSS / 150 kB fonts (D-075);
  CSP `font-src 'self'`; review screenshots in gitignored `apps/web/ux-review/`.
- **Docs in step:** `architecture.md` v4.7 (082d02e), `infra.md` (89b035d), `ux/` (420eaa9, 477a484).
- **Human to-dos:** editor screen-reader pass, 43 checks (`notes/fullstack-engineer-editor-s031a-checklist.md`);
  Q-027 sender address; Q-009 subdomain label; Google Docs/Outlook paste samples; push branches.
- **Must land before the first AWS deploy:** S-014 (api serves the SPA behind helmet), S-006 Pulumi (human).
- **Next sprint candidates:** recipients (S-040..S-043), test send (S-050), send pipeline (S-052a), S-014.
- **Team:** all Sprint 1-4 agents were stopped on 2026-10-19; the next session spawns a fresh team and briefs it
  from these docs. Lesson: only the PM gives layout rulings to engineers (crossed review messages caused D-077 churn).
  Uncommitted WIP left in the tree at stop: `apps/web/src/Footer.tsx`, deleted `OgpLogo.tsx`, new `apps/web/src/assets/ogp-logo.svg`
  (an unrequested CSS-mask logo attempt after the freeze); discard with `git restore apps/web/src && rm -r apps/web/src/assets`.
  Local: `.env` with `POSTGRES_HOST_PORT=5433`, `pnpm run setup`, `localhost:5173`, mail at `:8005`.

# Sprint 4 (build): Postmark restyle (S-009)

Human go-ahead 2026-10-19 (D-073): restyle only, no new features. Branch `build/sprint-4` off `build/sprint-3`.
Source of truth for the look: `ux/visual-design.md` (D-071) and `ux/mockups/`. Behaviour, copy and a11y stay
as built; every existing unit, Playwright and axe test must still pass. Order: FE-25 first (setup + shell);
FE-26 and FE-27 in parallel after it. Same review protocol (D-038) and git rule.

## fullstack-engineer-2 (builds)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-25 | Tailwind v4 + shadcn setup, tokens, fonts, app shell | backlog S-009; `ux/visual-design.md` §3-§6; D-070, D-071 | `apps/web` config, `globals.css`, `components/ui/*`, header/footer/masthead | Tokens exactly as §3; Inter and Fraunces self-hosted; masthead on signed-out pages only (V-6); top nav per V-7; plain CSS removed or reduced to what Tailwind can't do; bundle guard still passes or is raised with a reason; tell fullstack-engineer-editor the component paths | done (1bb3198..0464624; SA-22, IE-19, UX-22 pass) |
| FE-26 | Restyle sign-in, timeout dialogs, campaign list, create dialog, message step, Review, conflict banner | `ux/mockups/*.html`, §7 mapping | restyled pages | Match the mockups; shadcn components per §7 (alert-dialog for confirmations); all copy, focus and live-region behaviour unchanged; e2e:stack + axe green; screenshots of each page attached to the review message | done (4a435a3..0464624; UX-22 pass) |

## fullstack-engineer-editor (builds)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-27 | Restyle the editor toolbar, Table group, field picker, field tokens, link/image/table dialogs | `ux/visual-design.md` §7 (RichTextEditor, TableToolbar rows), mockups message-step, FE-25 components | `apps/web/src/editor/**` styling | Uses FE-25's tokens and components; roving focus, aria-pressed, tooltips, forced-colours styles unchanged; editor e2e (30) and axe green; screenshots in the review message | done (fef7c08, 553c986, c8b2a1d; UX-22 pass) |

## ux-designer-2 (reviews)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| UX-21 | ux/ follow-ups from visual-design.md | visual-design.md "Follow-ups" | `ux/components.md`, `ux/accessibility.md`, J13, wireframes | SGDS references replaced by the shadcn mapping; masthead scope V-6; alert-dialog; V-8 tagline | done |
| UX-22 | Visual + a11y review of FE-25/26/27 | ranges + screenshots, mockups | messages | Matches mockups and tokens; focus visible on every component; contrast per §4; no behaviour regressions | done |

## system-architect-2 and infra-expert-2 (light reviews)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| SA-22 | Review FE-25 structure | FE-25 range | message | shadcn components live in one place; no new runtime deps beyond Tailwind/shadcn/Radix; bundle guard sane | review done (2223c97, 81c7aa8); §4.1 line at sprint end |
| IE-19 | Review build changes | FE-25 range | message | Fonts self-hosted (no external font CDN, CSP-friendly); Docker build still works | done (5435112) |

# Sprint 3 (build): campaign shell

Human chose the campaign shell (2026-10-18): officers can sign in, create an email campaign, write the message
in the editor (with tables and Word paste) and come back to a saved draft. Infra is parked (human: focus on code),
so infra-expert only reviews compose/CI changes. Branch `build/sprint-3` off `build/sprint-2`; human go-ahead 2026-10-18 (D-063).
Order: FE-19 (S-013) first, because every campaign route depends on ownership checks; then FE-20, FE-21, FE-22;
FE-24 (S-031b) runs in parallel on the editor engineer. Same review protocol (D-038) and git rule.

## fullstack-engineer-2 (builds)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-19 | S-013 owner-only access | backlog S-013; arch §4.2 `route()` access policies, §5.1 campaigns/lists/api_keys (`team_id` reserved, D-014); legacy `legacy/backend/src/core/middlewares/campaign.middleware.ts` | `access` policy helpers in `apps/api`, tests | Every campaign/list/key route declares an owner policy; another officer gets 404 (not 403); the route-enforcement test fails if a route lacks one; int tests as `server_user` | done (974368c; SA-18 pass) |
| FE-20 | S-021 create campaign + S-020 campaign list | backlog S-020, S-021; `ux/journeys.md` J1, J8 and the UX-15 wireframe; arch §5.1 campaigns | api routes + contracts, web list and create pages, tests | Create: name required, type email or password-protected email, lands on Message step, audit row (S-004). List: paged, search by name, status filter, sort by created/sent; empty/loading/error states per UX-15; Playwright happy path on the compose stack | done (8ff5075..80f47f6; SA-19 part 1, UX-17 pass) |
| FE-21 | S-030 message fields + editor wired in | backlog S-030; D-052, D-057; J2; `ux/components.md`; legacy `legacy/backend/src/email/services/email-template.service.ts` | Message step page, api save route, tests | From name, fixed sender shown from `MAIL_FROM` (Q-027 open), subject, body (RichTextEditor), reply-to defaulting to the officer; validation matches legacy and is cited; body sanitised server-side with the same allowlist; `/editor` stand-in page removed or put behind login | done (c496074, c56dd8a, 80f47f6, f367502; SA-20, UX-18 pass) |
| FE-22 | S-023 auto-save + free step navigation | backlog S-023; J1, J2, J5; D-059 (autosave is not activity) | autosave hook, step nav, "Review and send" blocker list, tests | Saves without a modal (debounced, shows "Saved"/"Couldn't save" with retry); any step openable; Review lists every blocker with a link; autosave never extends the session; no lost edits on reload (test) | done (07aa090, f367502; SA-19, UX-18 pass) |
| FE-23 | Sprint 2 carry-over | backlog S-010 note | footer on the session-check failure screen | The "We couldn't load Postwoman" screen has the footer "Contact us" (D-058, D-061) | done (b2b3e02; UX-17) |

## fullstack-engineer-editor (builds)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-24 | S-031b tables, Word paste + S-031a deferrals | backlog S-031b; D-039, D-047, D-048, D-057; `ux/components.md` TableToolbar, wireframe 01 f8; `apps/web/src/editor/word-paste.ts`, fixtures | editor tables + paste under `apps/web/src/editor/`, tests | Backlog AC pass, including merge/split with keyboard and screen-reader support; sanitiser `th` span property test; Word fixtures pass; Google Docs/Outlook fixtures deferred (human, 2026-10-18: build without them; follow-up once samples are captured); the 24-check human SR checklist extended for tables | done except human SR pass (a8ab8f1..bfa37eb; UX-19, SA-20 pass) |

## system-architect-2 (reviews)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| SA-17 | Sprint 3 checklists before code lands | arch §4.2, §5.1, §8.3; backlog S-013, S-020, S-021, S-023, S-030 | `notes/system-architect-sprint3-checklists.md` | Testable items: owner policy on every route, 404 for others, list query plan uses an index, autosave write path (idempotent, last-write-wins or version check stated), server-side sanitising | done (458b7f1) |
| SA-18 | Review S-013 | FE-19 range | checklist log + messages | Pass/fail with file:line; no route without a policy | done |
| SA-19 | Review S-020/S-021/S-023 | FE-20, FE-22 ranges | same | Contracts match arch; audit on create; autosave concurrency handled | done (af1f9a2) |
| SA-20 | Review S-030 + S-031b save path | FE-21, FE-24 ranges | same | Validation cited to legacy; sanitiser on save matches the client allowlist | done (b0542df) |
| SA-21 | Keep architecture.md in step | sprint code | `architecture.md` | Matches code at sprint end | done (e287d1f) |

## infra-expert-2 (reviews, light: infra parked)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| IE-17 | Review any compose, Dockerfile or CI change | engineer ranges | checklist log + messages | Pass/fail with file:line; `docker compose config` parses | done (dbe3f3b) |
| IE-18 | Keep infra.md in step | sprint code | `infra.md` | New env keys and services listed; no AWS design work this sprint | done (dbe3f3b) |

## ux-designer-2 (designs and reviews)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| UX-15 | Campaign list wireframe (J8 has none) | J8, `ux/components.md`, legacy `legacy/frontend/src/components/dashboard/campaigns/` | `ux/wireframes/04-campaign-list.html` + J8 copy | Empty, loading, error, results, no-results states; columns, filters, sort, paging; copy final; sent to engineer before FE-20 starts | done |
| UX-16 | Buildability notes for create, message and autosave | J1, J2, J5, wireframe 01 | messages to both engineers | Exact copy for save states and the blocker list; focus after create; how errors on each field appear | done |
| UX-17 | Review S-020/S-021 UI | FE-20 range | messages + ux/ updates | Copy, states and focus per UX-15; WCAG 2.2 AA | done |
| UX-18 | Review S-023/S-030 UI | FE-21, FE-22 ranges | same | Save failures (and the first save after one) announced, routine saves visible only (D-067); blocker links move focus; field errors per accessibility.md | done |
| UX-19 | Review S-031b table toolbar + paste | FE-24 range | same + SR checklist additions | Merge/split keyboard and announcements per TableToolbar spec | done |
| UX-20 | Keep ux/ in step | sprint outcome | `ux/` | Docs match what was built | done |

# Sprint 2 (build): data layer, audit, login, editor core

Team (2026-10-17): branch `build/sprint-2`. Agents run as fullstack-engineer-2 (FE-13..FE-17), **fullstack-engineer-editor** (FE-18, second engineer so S-031a runs in parallel; writes only `apps/web/src/editor/**`), system-architect-2, infra-expert-2, ux-designer-2 (suffixes because Sprint 1 agents hold the plain names). Reviewer checklists first: `notes/system-architect-sprint2-checklists.md`, `notes/infra-expert-sprint2-checklist.md`.

Order: S-008 first (everything else builds on the schema and DB client), then S-007 and S-004, then
S-010 → S-011, with S-031a in parallel (no dependency on the others).

## fullstack-engineer (builds)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-13 | S-008 schema clean-up + two DB users + writer/read URLs | backlog S-008; arch §5, §5.2, §5.4, §8.2; D-046, D-050, D-051, D-052; SA proposals P1-P10 in `notes/system-architect-sprint1-checklists.md`; infra §3, §9, §12 | migration 0003, schema files, `core/config.ts`, `core/db/client.ts`, local init script, compose, testkit, int tests | AC pass; `drizzle-kit check` clean; int tests run migrations as `migrator_user`; config uses `DATABASE_URL`, `DATABASE_READ_URL`, `DB_OPTIONS`; reviewed by SA-12 and IE-13 | done (1947258, 0bbe68f, 4c4461c; SA-12, IE-13 pass) |
| FE-14 | S-007 AWS-ready DB/Redis clients | backlog S-007; arch §7.3, §8.2; infra §3, §5 | `core/db/client.ts`, Redis factory, tests | TLS verify-full with bundled CA, 25006 reconnect, Redis TLS + RBAC from URL, tested against TLS-enabled containers; tell infra-expert the final URL secret format | done (9867d60; SA-13, IE-14 pass) |
| FE-15 | S-004 audit log | backlog S-004; arch §8.3 | `core/admin`, migration grants, tests | `admin.audit(tx, …)` in the caller's transaction; `server_user` INSERT/SELECT only on `audit_log`, SELECT only on `suppression_policy`, proven by int tests | done (b4a978e; SA-14 pass) |
| FE-16 | S-010 email OTP login | backlog S-010; arch §4.2, §5.1, §8.1; D-052; `ux/journeys.md` J13 copy; legacy `legacy/backend/src/core/services/auth.service.ts`, `legacy/frontend/src/components/login/Login.tsx` | api routes, `core/identity`, web login pages, tests | 8-char OTP, 10 min, 4 tries, 30 s resend, per-IP and per-email limits in Redis; `.gov.sg` rule exact (`evilgov.sg` fails); OTP mail via fake SES visible in the sink; user row on first login; Playwright happy path | done (2301265..647967f; SA-15, UX-12, IE-15 pass) |
| FE-17 | S-011 sessions and logout | backlog S-011; arch §4.2 (SameSite=Lax + CSRF header), §5.1 Redis keys; D-034 | session middleware, `route()` `session` auth, web idle warning, tests | cookie flags; 30 min idle with 2 min warning + "Stay signed in"; 12 h absolute; 401 → login keeping intended page; logout everywhere; FE-12's "clone to logged-in local stack" now met | done (2301265..647967f; SA-15, UX-12, IE-15 pass) |
| FE-18 | S-031a editor core | backlog S-031a; D-042, D-047, D-048; `ux/components.md` RichTextEditor + TableToolbar, wireframe 01 f2/f8; `ux/accessibility.md`; spike code `apps/web/src/editor/` | editor component + toolbar under `apps/web`, tests | AC pass except the manual screen-reader pass, listed for the human; delete spike-only code per the engineer's own plan (keep word-paste, legacy-html, extensions, T3 property test) | done except human NVDA/VoiceOver pass (3aab0d0..c71d9e1; UX-13 pass) |

## system-architect (reviews)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| SA-12 | Checklist + review S-008 | arch v4.3, D-046..D-052 | `notes/system-architect-sprint2-checklists.md` + messages | Pass/fail with file:line; schema matches §5.1; reader routing per §5.4 | done |
| SA-13 | Review S-007 client | arch §7.3, §8.2 | same | 25006 handling, CA path, two pools verified | done |
| SA-14 | Review S-004 | arch §8.3 | same | tx-first audit, grants proven by tests | done |
| SA-15 | Review S-010/S-011 security | arch §4.2, §8.1; OWASP session basics | same | OTP brute-force limits, timing, cookie flags, CSRF, session fixation, logout-everywhere | done |
| SA-16 | Keep architecture.md in step | sprint code | `architecture.md` | Matches code at sprint end | done (8a5fca3) |

## infra-expert (reviews)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| IE-13 | Review S-008 compose/testkit/init script | infra §3, §9, §12 | checklist file + messages | Local users and pg_partman script mirror what the human runs; DB_OPTIONS per service | done |
| IE-14 | Review S-007 TLS setup | infra §3, §5 | same | URL secret format final; Redis TLS local test sound | done |
| IE-15 | Cross-review SA-15 findings for ops (rate-limit keys, Redis memory, WAF rules on OTP) | SA-15, infra §1 WAF | message | Agree/disagree per finding | done |
| IE-16 | Keep infra.md in step | sprint code | `infra.md` | Matches code and env names at sprint end | done (4328e50) |

## ux-designer (reviews)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| UX-12 | Review login + session-timeout UI (S-010/S-011) | J13, `accessibility.md`, engineer's web code | message + ux/ updates | Copy, errors, focus, timeout warning meet WCAG 2.2.1/2.2 AA | done |
| UX-13 | Review editor toolbar (S-031a) | `components.md`, wireframe 01 f2/f8 | same | Labels, aria-pressed, arrow keys, Tab-out; list for the human's screen-reader pass | done |
| UX-14 | Keep ux/ in step | sprint outcome | `ux/` | Docs match what was built | done |

# Sprint 1 (build): foundations

Branch `build/sprint-1`. Teammates report by message to the lead; the lead edits this file (D-002).
Review protocol (D-038): engineer commits small, messages the reviewer with `git log`/commit range;
reviewers review only that range, never edit `apps/`, `packages/`, compose or CI, and send findings
to the engineer and PM. Disagreements go to PM in writing with a proposed resolution.

## fullstack-engineer (builds)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-7 | S-001 monorepo + Express 5 skeleton + CI | FE-5 layout (`notes/fullstack-engineer-estimates.md`), `architecture.md` §3, §4.1, §4.2, ADR-0002 | root `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `eslint.config.js`, `.npmrc`, `apps/{api,worker,web}`, `packages/{core,contracts,templating,crypto-protected,testkit}` (stubs where empty), `.github/workflows/ci.yml` | `pnpm i && pnpm build && pnpm test` from clean clone; strict TS; `route()` helper with required `auth`/`access` + Zod schemas; a test fails if a route lacks schemas or access policy; central error handler (legacy celebrate shape on `/v1`); pino-http redacting authorization, cookie, bodies, citizen query strings; module-boundary lint rule; health endpoint; CI runs lint, typecheck, unit, integration; output pasted | done |
| FE-8 | S-002 docker-compose full local stack (MinIO replaced by SeaweedFS, D-041) | FE-5 compose list, `infra.md` §12 points 1-7, `architecture.md` §4.3 | `docker-compose.yml`, Dockerfile(s), `packages/testkit` fake SES, `scripts/smoke-email.*`, README section | `docker compose up` starts postgres:17+pg_partman, redis:7.2 noeviction, MinIO (+bucket init), ElasticMQ (`provider-events` + DLQ), fake SES, migrate, api, worker (`--role=all`, `split-workers` profile), web; image build uses BuildKit secret for the BullMQ Pro token (never a copied `.npmrc`); fake SES accepts SES v2 `SendEmail`, stores and lists messages; smoke script sends via AWS SDK SES v2 with endpoint override and the message appears in the sink. **Not in scope:** event emission to ElasticMQ and force-bounce hooks (S-060 prerequisite) | done (SeaweedFS per D-041) |
| FE-9 | S-003 migrations + seed | `architecture.md` §5, §5.1, §5.2, ADR-0001, ADR-0003, ADR-0004 | `packages/core/src/db/**` (Drizzle schema, SQL migrations), seed script, `*.int.test.ts` | Every §5.1 table; deliveries partitioned monthly by `queued_at` and delivery_events weekly via pg_partman; deliveries ≤ 3 indexes, `fillfactor=85`; sequences start at legacy max + 10,000,000 (configurable placeholder); `suppression_policy` seeded; migrations run forward from empty against Testcontainers Postgres 17; `drizzle-kit check` clean; seed creates a whitelisted officer for local login. Land as two commits: tables, then partitioning | done |
| FE-10 | S-031s TipTap 3 legacy-HTML import spike | `ux/editor-survey.md` (exit criteria), `notes/fullstack-engineer-editor-notes.md`, UX-7 checklist, `legacy/frontend/src/components/common/rich-text-editor/**` incl. `test-utils/htmlFromWord/` | spike code under `apps/web` (or `packages/*`), report `docs/rewrite/notes/fullstack-engineer-s031s-spike-report.md` | Every Word fixture + ≥ 20 bodies loaded into TipTap 3 and serialised back; report lists every diff per fixture, classified (cosmetic / meaning-changing / dropped); states plainly that real stored bodies were not available (Q-021) and how many synthetic bodies were used; recommendation accept/reject TipTap; reviewed by UX-8 | done (TipTap accepted, D-042) |
| FE-11 | Address review findings | SA/IE/UX review messages | fix commits | Every finding fixed, or disputed in writing to PM with reasons | done (deferrals listed in FE report) |
| FE-12 | Local run guide | all of the above | `README.md` (Local development section) | A new engineer can go from clone to logged-in local stack and see a test email; commands verified by running them | done (login waits for S-010) |

## system-architect (reviews code fit)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| SA-7 | Write review checklists before code lands | `architecture.md` §4.1, §4.2, §5, ADR-0001..0004 | `docs/rewrite/notes/system-architect-sprint1-checklists.md` | Checklist A (S-001: route() fields, enforcement test, error shapes, redaction paths, module boundaries, tx-first writes, one config schema); checklist B (S-003: table by table from §5.1, partitions, indexes, sequences, policy seed) | done |
| SA-8 | Review S-001 commit range | FE-7 commits, checklist A | message to engineer + PM; log in checklist file | Every checklist item pass/fail with file:line | done |
| SA-9 | Review S-003 commit range | FE-9 commits, checklist B | same | Same; mismatches with §5 resolved by code fix or by an architecture.md edit you make | done |
| SA-10 | Cross-review infra-expert's compose/CI findings | IE-8/IE-9 findings | message to infra-expert + PM | Agree or disagree per finding with reasons | done |
| SA-11 | Keep architecture.md in step | anything the build changed | `architecture.md` + review log | Docs match the code at sprint end; deviations logged | done |

## infra-expert (reviews compose/CI parity)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| IE-7 | Write parity checklist before code lands | `infra.md` §4.2, §5, §12, FE-5 compose list | `docs/rewrite/notes/infra-expert-sprint1-checklist.md` | §12 points 1-7; CI (no static AWS keys, OIDC later, token as secret, `drizzle-kit check`, Testcontainers); Dockerfile (BuildKit secret, non-root, one image for api+worker) | done |
| IE-8 | Review docker-compose + Dockerfile range | FE-8 commits | message to engineer + PM; log in checklist | Pass/fail per item with file:line; run `docker compose config` to check it parses | done |
| IE-9 | Review CI workflow range | FE-7 CI commits | same | Same | done |
| IE-10 | Cross-review architect's S-003 findings for RDS ops fit | SA-9 findings, migrations | message to system-architect + PM | Partitions, pg_partman maintenance, `ALTER ROLE` timeouts, IAM-auth readiness checked | done |
| IE-11 | Keep infra.md §12 in step | final compose | `infra.md` §12 + review log | Matches the built compose | done |

## ux-designer (reviews the editor spike)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| UX-7 | Editor acceptance checklist, before the spike report | `ux/editor-survey.md` §2, §3 exit criteria, D-030, `ux/accessibility.md`, `ux/components.md` | `docs/rewrite/ux/editor-spike-checklist.md` | Numbered, testable items the report must answer (what an officer must see preserved, what may change, what triggers the D-030 read-only fallback); sent to engineer | done |
| UX-8 | Review S-031s report | FE-10 report + diff listing | message to engineer + PM; verdict appended to checklist file | Each checklist item pass/fail; accept/reject recommendation with reasons | done |
| UX-9 | Buildability of the D-030 fallback | FE-10 findings | `ux/` updates if needed | Read-only preview + "what was dropped" list wireframed or confirmed against spike reality | superseded by D-043 |
| UX-10 | Web skeleton a11y baseline check | FE-7 `apps/web` | message to engineer + PM | `lang`, page title, skip link, focus outline, error page per `accessibility.md`; findings or pass | done |
| UX-11 | Keep ux/ docs in step | spike outcome | `ux/editor-survey.md` | Survey reflects the spike verdict | done |

---

# Rewrite Plan v1 (done)

## product-manager (PM)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| PM-1 | Build legacy feature inventory | `legacy/frontend/src/**`, `legacy/backend/src/**`, SA-1 notes | `docs/rewrite/legacy-inventory.md` | Every user-facing feature listed with `legacy/` code path, channel, officer weight (H/M/L), and proposed disposition (rebuild/change/drop-pending-human) | done |
| PM-2 | Decision log | all | `docs/rewrite/decisions.md` | Every product/cross-cutting decision dated, with why and who was consulted | done (D-001..D-035) |
| PM-3 | Ask human: drops + stack lock (stack partly answered: BullMQ Pro, pnpm, Pulumi by human, email-only; ORM + editor pending D-019/D-020) | PM-1, SA-2, SA-3 | decisions.md | Human answers recorded | done (drops + stack decided; see D-010..D-021) |
| PM-4 | Backlog with MVP cut line | PM-1, all phase 2 docs, FE-4 | `docs/rewrite/backlog.md` | Epics + stories with acceptance criteria, priority, owner, status, FE effort estimates, MVP cut line | done (v1.0) |
| PM-5 | Final consistency check + human summary | all docs | decisions.md + chat summary | No contradictions across the 7 deliverables; open questions listed | done |

## system-architect (SA)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| SA-1 | Legacy backend/worker/serverless survey | `legacy/backend/`, `legacy/worker/`, `legacy/sst/`, `legacy/shared/`, `legacy/docs/` | `docs/rewrite/notes/system-architect-legacy-survey.md` | Lists every backend-exposed capability (routes, jobs, callbacks, crons, lambdas) with file paths; sending pipeline; data model summary; flags user-facing features PM may miss. Message PM when done | done |
| SA-2 | Target architecture | PM-1, SA-1 | `docs/rewrite/architecture.md` | Mermaid context + component diagrams; target stack (marked PROPOSED until human locks it); service boundaries; data model; sending at scale per channel; failure handling + idempotency; security + audit logging; legacy citations | done (v3.1) |
| SA-3 | ADRs (at least 3) | SA-2 | `docs/rewrite/adr/NNNN-title.md` | ≥3 ADRs, each with context, decision, alternatives considered, consequences | done (4 ADRs) |
| SA-4 | Review infra-expert's `infra.md` | IE-2, IE-3 | message to infra-expert; record outcome in "Review log" section of `architecture.md` | Concrete concerns sent; disagreements you can't settle escalated to PM | done |
| SA-5 | Migration and cutover plan | SA-1, SA-2, IE-2 | `docs/rewrite/migration.md` | Data migration (users, campaigns, credentials, stats, unsubscribes, API keys), side-by-side running, cutover + rollback, legacy citations | done (v3) |
| SA-6 | Consistency pass | all docs | your docs | Your docs agree with infra, ux, backlog, decisions; mismatches messaged to owners | done |

## infra-expert (IE)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| IE-1 | Legacy deployment survey | `legacy/sst/`, `legacy/amplify.yml`, `legacy/docker-compose*.yml`, `legacy/README.md` (Deployment, ECS, Serverless sections), `legacy/backend/src/core/config.ts`, `legacy/worker/src/core/config.ts`, `.github` if present | `docs/rewrite/notes/infra-expert-legacy-survey.md` | Current hosting, DBs, queues, workers, providers, secrets handling, with file paths | done |
| IE-2 | AWS mapping, networking, IAM, environments | SA-2, IE-1 | `docs/rewrite/infra.md` | Every architecture component mapped to an AWS service; VPC layout; IAM least privilege; secrets; dev/staging/prod; ap-southeast-1 residency assumptions flagged | done |
| IE-3 | Ops, scale and cost | IE-2 | `docs/rewrite/infra.md` | Observability, backup/DR, scaling for large campaigns, rough monthly cost per env with stated assumptions | done (Singapore prices to verify in AWS calculator) |
| IE-4 | Review system-architect's architecture + ADRs | SA-2, SA-3 | message to system-architect; record outcome in "Review log" section of `infra.md` | AWS fit, cost, operability concerns sent with alternatives | done |
| IE-5 | Review `migration.md` for infra feasibility | SA-5 | message to system-architect; Review log in `infra.md` | DB/S3/DNS/cutover steps feasible on AWS | done |
| IE-6 | Consistency pass | all docs | `infra.md` | No contradictions with architecture, migration, backlog | done |

## ux-designer (UX)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| UX-1 | Legacy screen audit | `legacy/frontend/src/components/**`, `legacy/frontend/src/locales/`, PM-1 | `docs/rewrite/ux/legacy-screen-audit.md` | Every legacy screen, field and state, with file paths and pain points | done |
| UX-2 | Officer journeys | UX-1, PM-1 | `docs/rewrite/ux/journeys.md` | Create campaign, upload recipients, personalise, test send, schedule/send, track delivery, manage credentials and teams; legacy pain points + fixes; top 3 journeys named with rationale | done |
| UX-3 | Wireframes for top 3 journeys | UX-2 | `docs/rewrite/ux/wireframes/*.html` | Self-contained low-fi HTML; empty, loading, error, success states | done |
| UX-4 | Component inventory | UX-3 | `docs/rewrite/ux/components.md` | Components + interaction patterns, aligned with SGDS where useful | done |
| UX-5 | Accessibility note | UX-3 | `docs/rewrite/ux/accessibility.md` | How the design meets WCAG 2.2 AA | done |
| UX-6 | Buildability round with fullstack-engineer | FE-3 feedback | updated `docs/rewrite/ux/` | All FE-3 issues resolved or escalated to PM | done |

## fullstack-engineer (FE)

| ID | Task | Inputs | Output | Definition of done | Status |
|---|---|---|---|---|---|
| FE-1 | Legacy code read + technical risk list | `legacy/frontend/`, `legacy/backend/`, `legacy/worker/`, `legacy/shared/`, PM-1 | `docs/rewrite/notes/fullstack-engineer-risks.md` | Top risks/tricky behaviours to keep parity on (templating, CSV parsing, rate limits, callbacks), with file paths | done |
| FE-2 | Buildability review of architecture + ADRs | SA-2, SA-3 | message to system-architect; summary in `docs/rewrite/notes/fullstack-engineer-reviews.md` | Concerns sent; outcomes recorded | done (all 5 blockers fixed) |
| FE-3 | Buildability review of UX wireframes | UX-3, UX-4 | message to ux-designer; confirmation in `docs/rewrite/notes/fullstack-engineer-reviews.md` | Each wireframe marked buildable / buildable-with-changes, with reasons | done (buildable with changes) |
| FE-4 | Effort estimates for draft backlog | PM-4 draft | `docs/rewrite/notes/fullstack-engineer-estimates.md` | Every story estimated (S/M/L + engineer-days), assumptions stated | done |
| FE-5 | Proposed repo layout (no code) | SA-2, SA-3 | `docs/rewrite/notes/fullstack-engineer-estimates.md` (section) | npm workspaces layout for `apps/`, `packages/`; no files created under `apps/` or `packages/` | done |
| FE-6 | Re-estimate after MVP cut changes | PM-4 final | same estimates file | Estimates match final backlog | done |
