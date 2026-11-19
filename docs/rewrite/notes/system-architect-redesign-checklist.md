# Redesign safety checklist (SA-37)

system-architect, 2026-10-30, on `build/redesign` at b106de5. Input to UX-42/UX-43, FE-61/FE-67, SA-39 and the review log for
SA-40/SA-41 (bottom of this file).

The redesign (D-108) changes the look only. Every row below is a behaviour the officer can observe, from a safety decision
(D-008, D-009, D-086, D-100, D-101, D-102, D-106, D-108), with the web test that pins it today. A restyle that turns a row red has
changed behaviour, not just markup: fix the code, not the assertion. The only planned changes are D-110 (3a)-(3c) (section F).

Why these matter: legacy's confirm was generic and swallowed send errors
(`legacy/frontend/src/components/dashboard/create/email/EmailSend.tsx:58-78`), and its recipient check came after sending (D-008).

**Status.** `covered`: a test fails if the behaviour breaks. `no test`: engineers add the test **before** restyling that surface
(FE-62..FE-64 for fullstack-engineer, FE-68..FE-70 for fullstack-engineer-2). `unit only`: logic is pinned but the rendered state isn't;
add an e2e before restyling. `D-110`: the test must change by that ruling, in the same commit as the behaviour.

Server backstops (D-102 (1) route order, D-106 (3) `sendWithoutTest`, D-101 (2) allowlist refusal, D-101 (6) test-send allowlist)
are pinned in `apps/api/src/send.int.test.ts` and `apps/api/src/test-send.int.test.ts`; the redesign doesn't touch them.

Paths below are under `apps/web/`.

## A. Campaign page (fullstack-engineer, FE-64)

| # | Decision | Invariant (observable) | Test today | Status |
|---|---|---|---|---|
| A1 | D-090, D-093 | Send is unavailable (`aria-disabled`, still focusable) with a one-sentence reason until To, From and Message are done; pressing it moves focus to the first section left to do | `e2e-stack/draft.spec.ts:43-55`; reason wording and flag/reason agreement `src/campaigns/blockers.test.ts:112-186` | covered |
| A2 | D-106 (1) | No test or an outdated test never blocks Send; Test shows "Recommended" (never "Fix this" or "To do") | `blockers.test.ts:105`, `:153-186`; `e2e-stack/send.spec.ts:272-276`; `e2e-stack/test-send.spec.ts:108-113` | covered |
| A3 | D-009, J5 | Live Send says a summary comes first (accessible description "You'll see a summary before anything is sent.") | `send.spec.ts:58` | covered |
| A4 | D-108 | Send is the primary (filled) button on the page even with no test; "Send a test" is never styled primary | no test | no test: add an e2e/visual hook, or SA-40 and UX-45 check it by screenshot |
| A5 | FE-64 DoD | Send never shows unavailable while the campaign is still loading (no flash) | no test | no test |
| A6 | D-086 (1) | With no file, "Send a test" is available only when the message has no fields; otherwise its reason says recipients come first | `src/campaigns/CampaignPage.test.ts:18-21`; `draft.spec.ts:100` | covered |
| A7 | D-086 (2), D-083 (1) | A message field missing from the file flags To with "Message uses {{clinic}}, which isn't in your recipients" and blocks test and send; removing the field clears it without a reload | `test-send.spec.ts:116-146`; `e2e-stack/recipients.spec.ts:218-226` | covered |
| A8 | D-086 (3) | A file with nobody sendable flags To: "Upload a different file: no one in <file> can receive this email" | `recipients.spec.ts:228-235`; `blockers.test.ts:42` | covered |
| A9 | D-093 | A file still checking or failed blocks Send with its reason | `recipients.spec.ts:236-254` | covered |
| A10 | arch §5.1 | Another tab saved first: banner, nothing overwritten, unsaved edits shown to copy, "Load the latest version" | `draft.spec.ts:130-181`; `e2e-stack/screenshots.spec.ts:137-146` | covered |
| A11 | errors shown | A failed autosave says "We couldn't save your changes. Check your connection." and keeps the edit; 4xx waits for Try again | `draft.spec.ts:167`; `src/campaigns/useDraftSave.test.tsx:56` | covered |
| A12 | D-102 (5) etc. | A sent campaign's page is read-only (no Rename, Send, Schedule) and never restores stale local edits | `e2e-stack/run-status.spec.ts:62-75` | covered |

## B. Recipients review (fullstack-engineer, To view)

| # | Decision | Invariant | Test today | Status |
|---|---|---|---|---|
| B1 | D-008 | Counts at upload: will receive, invalid, repeated removed, unsubscribed, each with its number | `recipients.spec.ts:166-172` | covered |
| B2 | D-008 | Repeated addresses removed by default; "Keep repeated addresses" opt-out persists over a reload | `recipients.spec.ts:187-192` | covered |
| B3 | D-008 | Invalid rows listed with the reason and downloadable (formula-escaped) | `recipients.spec.ts:175-184` | covered |

## C. Send dialog (fullstack-engineer-2, FE-69)

| # | Decision | Invariant | Test today | Status |
|---|---|---|---|---|
| C1 | D-009 | Confirm names campaign, From (with "via Postman"), subject, count **and** file ("3 from flu-oct.csv"), and Starts "Now" | `send.spec.ts:71` (asserts the `definition` list in order) | covered (see PM note P1 on "channel") |
| C2 | J5 | Opens with focus on Go back (the safe choice); Escape returns to Send with focus on Send | `send.spec.ts:70`, `:75-77` | covered |
| C3 | D-009, D-148 | "Emails already sent can't be taken back. You can stop the rest." is shown beside the buttons (changed from "…you can't stop it…" once Stop exists, 4b95bcb) | `e2e-stack/send.spec.ts:66` | covered |
| C4 | D-106 (2), (5) | No current test: a note ("No test sent yet." / "Message changed since your last test.") and an unticked "Send without a test" box; the dialog's description includes the note | `send.spec.ts:281-290`, `:328-343` | covered |
| C5 | D-106 (5) | Unticked, Send is `aria-disabled` and described "Tick the box to continue."; pressing it **makes no request**, shows the reason and focuses the box (`aria-invalid`) | `send.spec.ts:294-305` (counts POSTs = 0) | covered |
| C6 | D-106 (3) | Ticked, the request carries `sendWithoutTest: true`; the box is unticked again on every open | `send.spec.ts:307-320` | covered |
| C7 | D-106 backstop (8m) | Server says the test isn't current: the note with " Nothing was sent.", the box unticked, not an error; the page behind reloads to Recommended | `send.spec.ts:128-144` (test_changed); test_needed `SendDialog.test.ts:14` only | partly: test_needed variant unit only (FE-66, 9d35169) |
| C8 | J5 (8c) | While starting: both buttons unavailable, spinner, Escape ignored | `send.spec.ts:191-204` | covered |
| C9 | D-009 (8d) | Busy/500: "We couldn't start sending. Nothing was sent." with Try again; focus moves to the alert | `send.spec.ts:210-219`; `src/campaigns/SendDialog.test.ts:18-19` | covered |
| C10 | D-100 (1) (8e) | No reply/timeout: "We didn't hear back, so we don't know if sending started." and **never** "Nothing was sent"; Try again; Go back reloads and lands on status if it did start | text `send.spec.ts:221-229`, mapping `SendDialog.test.ts:20-21` | partly: add `expect(dialog.getByText(/Nothing was sent/)).toHaveCount(0)` in 8e, and a test that Try again after no reply lands on 8h through the real route (today 8h is set up by SQL, `send.spec.ts:165-180`) |
| C11 | D-102 (11) | Save fails just before Send: dialog stays open in 8d's layout with "We couldn't save your latest changes, so nothing was sent." and Try again (not the busy text); no send request is made | `SendDialog.test.ts:22` (mapping only) | unit only: add an e2e that fails the message PUT, presses Send, asserts the text, Try again and zero POSTs to `/send` |
| C12 | D-009 (8f) | Changed in another tab: "...Nothing was sent.", one button "Load the latest version", focus to the h1 after | `send.spec.ts:115-126` | covered |
| C13 | D-009 (8g) | Blocked: every blocker listed in section-flag wording; Escape = the one button; focus to the first flagged section | `send.spec.ts:146-162`; `SendDialog.test.ts:15`, `:27-33` | covered |
| C14 | D-009 (8h) | Already sending: info state, "See sending status", focus to the status heading | `send.spec.ts:165-180` | covered |
| C15 | D-101 (2), D-102 (3) (8i) | Allowlist refusal shows alone (no list) with the count and "Nothing was sent."; only Go back | `send.spec.ts:231-245`; `SendDialog.test.ts:17` | covered |
| C16 | D-102 (4) (8b) | Outside production, the Test environment notice is in the dialog | `send.spec.ts:247-262` | covered |
| C17 | D-009 | Every send answer shows in the dialog; unknown errors fall to 8d, never a silent close | `SendDialog.test.ts:7-25` (`failureOf` is exhaustive) | covered |
| C18 | UX-39 L2b | Under 640 px the buttons stack full width, Send on top | `send.spec.ts:346-352` | covered |

## D. Test dialog (fullstack-engineer-2, FE-68)

| # | Decision | Invariant | Test today | Status |
|---|---|---|---|---|
| D1 | D-086 (4) | Up to 5 address fields, first prefilled with the officer and focused; a bad address stops the send and takes focus with the format message | `test-send.spec.ts:57-71` | covered (5-field cap: no test) |
| D2 | D-086 (4), D-088 | Row picker: Previous/Next, find by address or row number, only rows that receive the email | `test-send.spec.ts:60-80` | covered |
| D3 | UX-27 | Only the test addresses get the test, never the row's own address | `test-send.spec.ts:92-101` | covered |
| D4 | D-084 | Result names the addresses, time and row, in the dialog's own status region | `test-send.spec.ts:81-85` | covered |
| D5 | D-086 (4), D-084 | Rate limit: all or nothing, "Nothing was sent this time." with the retry time (`TestDialog.tsx:258-276`) | no test | no test |
| D6 | D-101 (6), D-102 (10) | Address outside the allowlist: server message under every field holding it (matched after de-duplication), focus on the first | `src/campaigns/TestDialog.test.ts:3-10` (`addressErrors` only) | unit only: add an e2e with a routed 400 `fields` answer |
| D7 | errors shown | Any other failure: "We couldn't send the test" / "Nothing was sent. Try again in a few minutes." (`TestDialog.tsx:136-146`) | no test | no test |
| D8 | arch §5.1 | `version_conflict` on test send closes the dialog and the page's conflict banner shows (`TestDialog.tsx:91`) | no test | no test: assert the banner appears, so the close is never silent |

## E. Status page, badge, list (fullstack-engineer-2 FE-70; list fullstack-engineer FE-63)

| # | Decision | Invariant | Test today | Status |
|---|---|---|---|---|
| E1 | D-100 (2) | "Sending: N of M done" then "Sent to N of M"; the number never drops at the switch | `run-status.spec.ts:77-97`; `src/campaigns/RunStatus.test.ts:13-20` | covered |
| E2 | D-102 (7) | Rows fold as ruled and add up to Total; "Not sent yet" drops once Sent | `RunStatus.test.ts:13-25`; `run-status.spec.ts:88-100` | covered |
| E3 | D-102 (8) | Failed row copy "Postman couldn't send it, or the email service refused it. It didn't reach the recipient." | no test (string at `RunStatus.tsx:42`) | no test |
| E4 | UX-34 | Live region speaks on state changes only | `RunStatus.test.ts:38-45`; `run-status.spec.ts:82-86` | covered |
| E5 | D-101 (5) (9f) | Nobody left: says so plainly, no table, no error state | `run-status.spec.ts:111-121`; `RunStatus.test.ts:44` | covered |
| E6 | errors shown (9c) | A failed poll keeps the numbers and says "Couldn't refresh ... Retrying…", with Refresh now | `run-status.spec.ts:135-152` | covered |
| E7 | D-102 (6) | Polls every 5 s while sending, 60 s for 24 h after Sent, and on tab visibility (constants `RunStatus.tsx:19-21`, `:92-93`) | no test | no test (low risk for a restyle; keep the hook untouched) |
| E8 | D-009, D-100 (4) | "Tell us how this went" appears only after a confirmed send, with the configured URL | positive `run-status.spec.ts:102`, `:118` | partly: add the negative (absent on a draft page and in the send dialog) |
| E9 | D-100 (3) | List shows Starting as "Sending" | `run-status.spec.ts:123-129` | covered |
| E10 | D-100 (3) as amended by D-110 (3a) | Finished run: "Sent", or warning-toned "Sent with problems" when failed + unconfirmed > 0, bounced ≥ 2% of recipients, or any complaint; same badge in the list and on the page; headline names complaints | `run-status.spec.ts:108` asserts "Sent" for a run with 1 bounce in 3 (33%), which becomes "Sent with problems" | D-110: change `:108`; add unit tests for each threshold edge (0 problems, bounced just under and at 2%, 1 complaint, 1 unconfirmed) and an e2e for the list badge |

## F. Changes by ruling (D-110 (3)) and create dialog

| # | Ruling | Invariant after the change | Tests that assert the old behaviour | Status |
|---|---|---|---|---|
| F1 | D-110 (3b) | Schedule is absent on the campaign page (not unavailable) | `send.spec.ts:59-61`; `test-send.spec.ts:216-219` (stacking measured against Schedule); `screenshots.spec.ts:106` | D-110: assert `toHaveCount(0)`; re-anchor the 320 px stacking check |
| F2 | D-110 (3b) | "Password-protected email" absent in the create dialog; existing protected campaigns still listed as such | `e2e-stack/campaigns.spec.ts:30-40`; `screenshots.spec.ts:99`, `:124` | D-110: assert the radio is absent; seed a protected row by SQL for the list label |
| F3 | D-110 (3c) | The test dialog opens on the row the preview shows | `test-send.spec.ts:60` asserts Row 2, which is also the first row, so it can't tell | D-110: new test with the preview moved off row 2 |
| F4 | D-110 (3c) | Test addresses remembered per browser for the signed-in officer, cleared on sign-out (and not shared between officers on one browser) | none | D-110: new test, incl. sign out then sign in as another officer |
| F5 | D-110 (3d) | Stop, duplicate, help link, bounce guide stay out | n/a | review check only |

## G. Tests coupled to markup (keep the behaviour if the selector changes)

These pass or fail on structure, not role or text. If a restyle breaks them, replace the selector with one that asserts the
same thing; never drop the assertion.

| Selector | Where | What it actually pins |
|---|---|---|
| `dialog.locator('[tabindex="-1"]').first()` | `send.spec.ts:121`, `:135`, `:215` | Focus moves to the error alert / the 8m note, so screen readers read it (D-009: errors never silent). Better: give the alert a role or label and assert focus on that |
| `#run-h` | `send.spec.ts:83`, `:178`, `:321` | Focus lands on the status heading after Send / See sending status |
| `#sec-test`, `#sec-message` | `send.spec.ts:141`; `test-send.spec.ts:224` | The page behind the dialog reloaded to Recommended (D-106) |
| `p[role="status"]` | `run-status.spec.ts:42` | The status page's live region (UX-34) |
| `[data-slot="alert"]` | `test-send.spec.ts:85` | The test result is shown, not only announced |
| `dl[aria-labelledby="row-now"]`, `form > div.overflow-y-auto` | `test-send.spec.ts:175`, `:207` | Row picker field order; dialog body starts at the top at 320 px |
| `span.inline-flex.items-baseline`, `.field-token` | `test-send.spec.ts:222`; `draft.spec.ts:95-96` | Field tokens don't orphan punctuation; `{{name}}` reads as a field |
| `td.pw-body` | several | The preview iframe's email body (email theme, not app markup; unaffected) |
| `.notice` | `draft.spec.ts:141`; `screenshots.spec.ts:145` | Focus moves to the conflict banner (arch §5.1); keep it focused |
| `#campaign-search`, `#campaign-status` | `screenshots.spec.ts:131-132` | Screenshot harness only; update freely |

## H. Delivery and ops (infra-expert, IE-32; infra.md §1.2)

Rows from infra-expert's IE-32, with SA-38's additions (H4, H11, H12). Paths are repo-relative. PM: H2-H4, H6 and H9 land as
test-only commits in FE-62 before any surface is restyled; H5, H7 and H10 are review checks for SA-40 and IE-34.

| # | Decision | Invariant | Test today | Status |
|---|---|---|---|---|
| H1 | D-075, D-111 (2) | Home JS < 150 kB gzip, CSS < 15 kB gzip on `/`; fonts < 150 kB raw on `/login` (and H12) | `apps/web/e2e/editor.spec.ts:282-285` | covered on `/` today; point the font check at `/login` in FE-62 (D-111 (2)); run after FE-62 and every surface commit (headroom about 11 kB JS, 37 kB fonts) |
| H2 | D-111 (2) | No display-family `latin-ext`/`vietnamese` woff2 in `dist`, no `@font-face` for them; the body family keeps its extended subsets so recipient names render | no test | no test: bundle test lists `dist/assets/*.woff2` (FE-62) |
| H3 | FE-25, infra §1.2 | CSP unchanged: `font-src 'self'`, `img-src 'self' data:`, `connect-src 'self'` + upload origin, `style-src` not widened | font-src `apps/api/src/app.test.ts:108`, `apps/api/src/spa.test.ts:39` | partly: add `img-src` and "no new `style-src` host" assertions (FE-62) |
| H4 | infra §1.2 | Every request on `/` and on a campaign page goes to our origin or the S3 upload origin: no font CDN, no remote stylesheet, no remote image, no analytics. `style-src` still allows `https:`, so the CSP alone won't catch a remote stylesheet (SA-38) | no test | no test: collect `page.on('request')` hosts in the bundle test (FE-62) |
| H5 | `apps/api/src/spa.ts` | Hashed `/assets/*` immutable; index.html and other files `no-cache`; nothing new in `apps/web/public/` except `email/` | `apps/api/src/spa.test.ts:37-51` | covered + review check |
| H6 | D-111 (3) | `/email/*` sends `public, max-age=86400` (not `immutable`: names aren't hashes) and `Cross-Origin-Resource-Policy: cross-origin` | CORP in `spa.test.ts`; max-age none | change in FE-62 with its `spa.test.ts` assertion in the same commit |
| H7 | D-111 (3) | Files under `apps/web/public/email/` are only added, never changed or removed; `sg-crest-red-32.png` stays served for good (every sent email links to it) | theme crest URL `packages/templating/src/theme/index.test.ts:113` | review check: `git diff --diff-filter=MD <range> -- apps/web/public/email/` is empty |
| H8 | infra §1.2 (5) | The citizen email has no `@font-face`, `@import`, CSS variables or non-PNG images | no test | no test; add only if the redesign touches the theme (needs a PM ruling) |
| H9 | WCAG 2.2 AA | With `prefers-reduced-motion: reduce`, transitions are none or a fade, and the send dialog still opens, focuses Go back (C2) and closes | no test | no test: e2e with `emulateMedia({ reducedMotion: 'reduce' })` (FE-62) |
| H10 | D-108, D-102 | Polling causes no layout shift; the send count is never animated (true number at once); enter/exit animation never delays the focus moves in C2, C7, C9, C14 | no test | review check (SA-41, UX-45) |
| H11 | infra §1.2 (4) | With web fonts blocked, the send dialog title, count and buttons don't clip at 1280 and 320 | no test | no test: stack e2e aborting `**/*.woff2` (SA-38; replaces IE-32's review check) |
| H12 | D-111 (2) | Fonts on `/login` and on `/campaigns/:id` with the send dialog open (latin fixture) also stay < 150 kB, so a display cut loaded only there is measured | no test | no test: extend the bundle test (FE-62); subsets loaded only for extended-Latin recipient data are outside the budget |

## Notes for the PM

- **P1 (D-009 "channel"). Ruled (D-111 (4)):** no "Email" line. D-015 made Postman email-only, so the dialog being the email send meets
  D-009's "channel" (`src/campaigns/SendDialog.tsx:229-244`, pinned at `send.spec.ts:71`).
- **P2. Ruled (D-111 (5)):** gap tests (C10, C11, D5-D8, E3, E8, E10, F3 for fullstack-engineer-2; A4, A5 for fullstack-engineer) land as
  test-only commits before any restyle commit to those files.

## SA-39 Envelope (behaviour drift, 2026-10-30, mockups at d002299)

Reviewed `docs/rewrite/ux/redesign/envelope/*.html` (every hash state; 8j at 320 by shot) against the rows above, the old
`ux/mockups/campaign-page.html` and the README's new copy. **pass**: the mockup shows the behaviour. **fail**: it shows
something contrary or drops a required thing. **not drawn**: a static mockup can't show it (focus, polling, requests) or the
state isn't drawn; the build keeps today's behaviour and SA-40/SA-41 check it there. Envelope paths below are under
`envelope/`.

| # | Result | Where | Fix (fails) / note |
|---|---|---|---|
| A1 | fail | `campaign.html#partial` `#checking` `#flagged` `#from-edit` | Only `#new`'s reason has an id (`send-why`); the other reasons aren't the unavailable Send's description. Give each state's reason the `aria-describedby` target. Only To has a `tabindex="-1"` landing (`#to-flag`), so pressing Send in `#partial` has no From part to focus: add one per envelope part |
| A2 | pass | `campaign.html#ready` `#stale` | "Recommended" tag, navy, never Fix this |
| A3 | pass | `campaign.html#ready` | |
| A4 | pass | `campaign.html` | Send `btn--primary`, Send a test secondary |
| A5 | not drawn | | No campaign-page loading state; check the build |
| A6 | fail | `campaign.html` (no state) | Old `half` (message with fields, no file) is gone: "Add recipients first. Your message uses fields, so the test fills them from a recipient." and "Fields show as {{name}} until you add recipients." (both pinned at `e2e-stack/draft.spec.ts:100-104`) have no home. Add `#nofile`: Test part unavailable with that reason, Send reason "To send: add recipients." |
| A7 | fail | `campaign.html#flagged` (also `#checking`, `#partial`, `#from-edit`, `#from-error`) | The Test part's live "Send a test" and "It goes to …, filled in with row 2." show in states the server refuses (`field_missing`, `recipients_checking`, `sender_name_missing`, `packages/contracts/src/test-send.ts`). Old flagged said "Fix the To section first." with the button unavailable. Make it `aria-disabled`, described by the reason, as Send is |
| A8 | not drawn | | "Upload a different file: no one in <file> can receive this email" on the To part |
| A9 | partly drawn | `campaign.html#checking` | Checking blocks Send (pass); a failed file on the To part isn't drawn |
| A10, A11 | not drawn | | Conflict banner and autosave failure: app copy carries over (README) |
| A12 | pass | `status.html` | No Rename, Send or Schedule |
| B1 | pass | `recipients.html#review` | All four left-out counts and Will receive |
| B2 | fail | `recipients.html#review` | "Keep repeated addresses" (D-008 opt-out) and its hint are gone; no ruling drops them. Restore under Left out |
| B3 | partly drawn | `recipients.html#review` | "View 312 invalid addresses" present; the expanded list with reasons and "Download 312 invalid rows (CSV)" isn't drawn |
| B4 (new) | fail | `recipients.html#review` | "Check a few recipients" (first five rows, "Find a recipient", "Searches every row in your file.") is gone. D-105 dropped Find from the preview *because* this view has it (D-087 (7), D-088). Also gone: "Other columns in your file, not used in the message", the bottom Done (UX-31 L7). Restore, or PM rules the removal |
| C1 | pass | `confirm.html#8a` | Campaign, From "via Postman", Replies go to, Subject, "4,812 recipients from flu-oct.csv", Last test, Starts "Now". Order changed: `send.spec.ts:71` (definition list in order) needs role/name queries, and the count is no longer a `dd` |
| C2 | pass (spec) | `apps/web/DESIGN.md` Send sheet | Go back gets focus on open; Escape not drawable |
| C3 | pass | `confirm.html` all | |
| C4 | pass | `confirm.html#8j` `#8k` | `aria-describedby="send-summary send-note"` |
| C5 | fail (a11y) | `confirm.html` all states | The sr-only `#tick` "Tick the box to continue." has no `data-show`, so it's read in every state (8a, 8d, 8e…). Scope it to `8j 8l 8m`. 8l itself passes |
| C6 | pass | `confirm.html#8k` | Re-unticking on open not drawable |
| C7 | pass | `confirm.html#8m` | Only the `test_changed` variant drawn; `test_needed` ("No test sent yet. Nothing was sent.") not drawn |
| C8 | pass | `confirm.html#8c` | |
| C9 | pass | `confirm.html#8d` | Alert `role="alert"`, `tabindex="-1"` |
| C10 | pass | `confirm.html#8e` | No "Nothing was sent" anywhere in 8e |
| C11 | pass | `confirm.html#8d-save` | D-102 (11) copy exact |
| C12-C16 | pass | `confirm.html#8f` `#8g` `#8h` `#8i` `#8b` | 8i alone with count, only Go back |
| C17 | not drawn | | Mapping is code |
| C18 | pass, docs disagree | `confirm.html` 320 shots | Send is the top button. But `app.css` and README put the irreversibility line above Send; `apps/web/DESIGN.md:297-298` puts Send first, then the line. Sent to the PM |
| D1-D5, D7 | pass | `test.html#idle` `#max` `#invalid` `#find` `#success` `#rate` `#server` | Result names addresses, SGT time, row |
| D6 | pass, copy | `test.html#refused` | Placeholder "This address isn't allowed to receive test emails." differs from D-102 (10)'s text; use the ruled text so stories and tests don't copy the placeholder |
| D8 | not drawn | | `version_conflict` on test send |
| E1, E2 | pass | `status.html#9b` `#9d` `#9e` `#9e-problems` | Every tbody sums to 4,812; headlines = accepted + delivered + complained |
| E3 | pass | `status.html` | |
| E4 | fail | `status.html` all run states | The only `role="status"` is the loading line, hidden after load; the UX-34 live region ("Sending started.", "Sending finished. Sent to N of M.") has no home. Keep one sr-only status paragraph in every state |
| E5 | pass, one slip | `status.html#9f` | No table, no error. But the postmark shows "11:04 am SGT" (shared with 9d/9e) while Finished says 10:56 am SGT: give 9f its own postmark time |
| E6 | pass | `status.html#9c` `#firstfail` | |
| E7 | not drawn | | |
| E8 | pass | `status.html#9d` `#9e` `#9e-problems` `#9f` only | Absent from `campaign.html` and `confirm.html` |
| E9 | pass | `list.html#full` | |
| E10 | pass (mockup), API gap | `status.html#9e` `#9e-problems`, `list.html#full` | 12 of 4,812 (0.25%) stays Sent with the sentence; 9e-problems names the complaint. The list chip needs data the list API lacks (below) |
| F1 | pass | `campaign.html` | No Schedule |
| F2 | pass | `list.html#create` | No protected option; protected label in the list not drawn |
| F3 | pass | `test.html#idle` | Row 2 = preview row 2 |
| F4 | not drawn | | |
| F5 | pass | all | No Stop, duplicate, help link or bounce guide |
| G | note | | `#sec-test`, `#sec-message` don't exist in Envelope; `send.spec.ts:141` and `test-send.spec.ts:224` re-anchor on the Test part (its Recommended tag) and the letter |
| H1-H12 | not drawn | | Build checks (H10: counts never animate is in DESIGN.md Motion) |
| SGT | pass | all | Every officer-facing time says SGT; the only bare times are the citizen email body and recipient data |

**Old copy removed without a decision** (besides B2, B4): the status page's email preview (`status.html`; built today,
`apps/web/src/campaigns/RunStatus.tsx:313-317`). Restore it or PM rules it out.

**New copy (README list):** keeps the old meaning, with two notes. "Starts now, when you send." replaces nothing (Schedule is
hidden by D-110 (3b)) and is fine. The Test part's "It goes to officer@example.gov.sg, filled in with row 2." is wrong in
states where the test is blocked (A7) and while checking (the row isn't known yet).

**What the API can't support:**
1. List chip "Sent with problems" (`list.html#full`, E10): list items are `{id, name, kind, status, createdAt, sentAt,
   scheduledAt, finishedAt}` (`apps/api/src/campaigns.int.test.ts:133`), with no run counts, so the D-110 (3a) threshold can't be
   computed client-side. Needs a server-computed flag on each list item (from the run's stats shards), and a PM call on
   whether the Status filter gets "Sent with problems" (today "Needs attention" means halted + stopped,
   `packages/contracts/src/index.ts:23`).
2. "flu-oct.csv, 2.1 MB, uploaded" (`campaign.html#checking`, `recipients.html#checking`): `ImportSummary` has no size
   (`packages/contracts/src/recipients.ts`), and the built page shows "flu-oct.csv, uploaded"
   (`apps/web/src/recipients/RecipientsPanel.tsx:183`). Drop the size or add it to the import.

**Ruled:** every fail and both API gaps in D-117 (d4ce2c1). The 320 footer order is the mockup's (irreversibility line,
Send, Go back), D-117 (6).

**Added SA-40 checks (D-117 (1), (2)):**
- **P1 cost:** the list query's `problemsSql` over the 16 stats shards. Check with `EXPLAIN ANALYZE` on a seeded page of 10
  rows that it uses the shard index (one aggregate per listed run, never a scan of all runs), that it is only evaluated for
  done runs (null otherwise), and that "Needs attention" (`problems = true`) still pages correctly.
- **P2 parity:** `problemsSql` and `runHasProblems()`/`failedCount()` in `packages/core` share their constants (2%, the
  D-102 (7) fold), and one unit test runs both on the same edge cases: 0 problems, bounced just under and at 2%, 1
  complaint, 1 unconfirmed, 1 rejected, not done. List chip and status postmark agree on each.

## SA-39b D-118 campaign page and recipients (2026-10-30, mockups at bde2c45)

Only `envelope/campaign.html` (all 21 states) and `envelope/recipients.html` (upload dialog, review panel). Same result words
as SA-39.

| # | Result | Where | Fix (fails) / note |
|---|---|---|---|
| A1 | pass | `campaign.html` every unavailable state | One `#send-why` with a reason per state; `#sec-to`, `#sec-from`, `#sec-message`, `#sec-test` all `tabindex="-1"` |
| A2 | pass | `#ready` `#stale` `#newer-failed` | Recommended, never Fix this; no test never blocks Send |
| A3 | pass | `#ready` | |
| A5 | pass | `#loading` | Send on a skeleton, never shown unavailable |
| A6 | pass | `#nofile` `#uploading` | "Add recipients first. Your message uses fields, …" and "Fields show as {{name}} until you add recipients." |
| A7 | pass | `#flagged`, `recipients.html#review-missing` | Flag on To; Send a test and Send both unavailable with "Fix the To section first." / "Fix the flagged section first: To."; the review says "You can't send until this is fixed." |
| A7/A8 focus (D-117 (5)) | fail | `#flagged` `#nobody` `#to-error` | The flag note (`.row-err`) has no id or `tabindex="-1"`, so 8g can't focus "the flagged part's note" (the old `#to-flag`). Fix: give each flag note an id and `tabindex="-1"` |
| A8 | pass | `#nobody` | "Upload a different file: no one in flu-oct.csv can receive this email." blocks test and Send |
| A9 | pass | `#checking` `#newer-checking` `#to-error` | Checking and a failed file block test and Send with reasons |
| A10 (D-064) | pass | `#conflict` | Banner focusable, says nothing was overwritten, shows the unsaved changes to copy, "Load the latest version". The parts' Edit buttons are drawn live; as built the page is read-only in a conflict (`apps/web/src/campaigns/CampaignLayout.tsx:147`), and the build must keep that |
| A11 | not drawn | | Autosave failure |
| B1 | pass | `recipients.html#review` | |
| B2 | pass | `recipients.html#review` `#review-keep-error` | Checkbox, hint, and a failed save shown. The ticked state (D-087 (8) "Valid addresses. N repeated rows get their own email.") isn't drawn |
| B3 | pass | `recipients.html#review-invalid` | Reasons as D-087 (6), first 5, "Download 312 invalid rows (CSV)" |
| B4 | pass | `recipients.html#review` | "Check a few recipients", Find, first 5, unused columns, footer Done. A find result with each row's status (D-088, D-105) isn't drawn: SA-40 checks it |
| D-087 keep old file | fail | `campaign.html#newer-failed` | The To row says "flu-oct-v2.csv couldn't be used, so this campaign keeps using flu-oct.csv" but gives neither the reason (the failed import's own copy, as `ServerFailure` shows today) nor "Keep flu-oct.csv". Without Keep, the dismiss call (D-087 (9), `apps/web/src/recipients/RecipientsPanel.tsx:101-104`) is never made, so the note comes back on every load. Fix: show the failure copy with "Keep flu-oct.csv" and "Upload a different file" in the row |
| D-087 replace | pass | `recipients.html#upload-replace`, `campaign.html#newer-checking` | Old file stays in use while the new one is checked and if it fails |
| Upload leave guard | not drawn | `campaign.html#uploading` | Leaving mid-upload still asks "Leave and cancel the upload?" (the PUT dies with the page) |
| From in place | pass | `#from-edit` `#from-error` `#leave` | Errors above the field; Send and test reason "Save or cancel your changes to From first."; leave dialog |
| SGT | pass | both files | Conflict 10:49 am, timeout 3:42 pm, all SGT |

## SA-42 v4 drift check (D-119, D-120; 2026-10-31, mockups at c449b6e)

`envelope/campaign-v4.html` (states `new partial ready tested`) and `envelope/preview-test.html` (16 states) against the rows
above and SA-39b. Result words as SA-39, plus **UX-46**: the state isn't drawn in v4 yet; UX-46/UX-47 must draw it and
SA-43 checks the build against `campaign.html`'s version meanwhile. **ruling**: sent to the PM. Paths under `envelope/`.

### Campaign page (`campaign-v4.html`)

| # | Result | Where | Fix (fails) / note |
|---|---|---|---|
| A1 | pass | `:99`, `:103` | Unavailable Send `aria-disabled`, described by `#send-why`, one line per state (D-119 (3)); `#sec-from`, `#sec-to`, `#sec-message` keep `tabindex="-1"` |
| A1 order | ruling | `:109-128` | v4 draws From above To; `apps/web/src/campaigns/blockers.ts:9` and D-118 (1) order To, From, Message, and the reason sentence and "Next" marker follow that. Pressing Send in `#new` focuses To, the second row. Either keep blocker order (recommended: the reason sentence already reads that way) or reorder the rows |
| A2 | ruling | `:102` | "Test recommended" replaces D-106 (5)'s summary line: "No test sent yet" and "Changed since your last test (10:42 am)" are pinned at `e2e-stack/send.spec.ts:274`, `:336` and `e2e-stack/test-send.spec.ts:111`. D-119 (4) names "Recommended" and "Tested at … using row N" but not the changed-since state; v4 has no `stale` state. Recommend "Test recommended: changed since your last test (10:42 am SGT)" |
| A3 | fail | `:100` | Live Send has no `aria-describedby`; `#send-why` is hidden in `ready tested`. "You'll see a summary before anything is sent." (D-009, J5; `send.spec.ts:58`; `campaign.html:116` `#send-hint`) has no home. D-119 (3) covers only the unavailable reason. Add the hint as Send's description when live (visible or sr-only) |
| A4 | pass | `:98-100` | Send `btn--primary` with paper-plane icon, label "Send" (D-120 (2)); Preview and test secondary |
| A5 | UX-46 | | No loading state |
| A6 | fail | page and `preview-test.html#nofile` | "Fields show as {{name}} until you add recipients." (`e2e-stack/draft.spec.ts:100-104`) lived on the side preview D-119 (1) removed. Put it in the dialog's `nofile` note, or PM rules it out |
| A7, A8, A9 | UX-46 | | No flagged, nobody, checking or file-failed state on the To row |
| A10, A11 | UX-46/47 | `:105`, `:158` | No conflict banner or autosave failure; "Saved at" and "Changes save as you type." only |
| A12 | UX-46 | | No sent state. New risk: the message is now `contenteditable` on the page (D-120 (1)), so sent and conflict states must render the subject and body read-only, not only hide buttons (`apps/web/src/campaigns/CampaignLayout.tsx:147` today) |
| Message landing | fail (a11y) | `:129-148` | `#sec-message` wraps only the Subject row; the toolbar and body sit outside it, so a body blocker focuses the subject. And `<label for="subj">` points at a `div`, which a label can't name: the subject has no accessible name in `partial ready tested`. Use `aria-labelledby`, and make the landing hold subject and body |
| G | note | | `#sec-test` is gone (no Test part). `send.spec.ts:141` and `test-send.spec.ts:224` re-anchor on `#test-line` |
| Delivery | D-121 (1); IE-36 verifies | | Editor loads on first focus, click or keypress (preload on hover or idle): no modulepreload of the tiptap chunk in `dist/index.html`, no static import from `CampaignLayout` or the sheet, chunk not requested before first input with idle stubbed (IE-38) |
| Editor first input (new) | SA-43 check | | e2e: focus the read-only body, type at once, assert the text after the editor mounts (D-121 (1)) |
| Read-only body (new) | SA-43 check | | The first paint renders the stored, server-sanitised `bodyHtml` (`packages/contracts/src/index.ts:91-92`), the same output the preview and test use; never a client-side path from unsanitised input. Remote stylesheets in a pasted body stay caught by H4's request-host check, now run on a campaign page with a body (IE-38) |

### Preview and test dialog (`preview-test.html`)

| # | Result | Where | Fix (fails) / note |
|---|---|---|---|
| Backdrop | fail | `:137-147` | The page behind the dialog is pre-D-120: "Send to 4,812 recipients" (`:144`), no icon, a different tools layout. Engineers build the header from `campaign-v4.html` only; redraw or mark the backdrop as not a spec |
| D1 | fail | `:8`, `:254-261` | No `max` state: "You've added 5 addresses, the most for one test." and the hidden Add button (`test.html:500`) are gone. Prefill with the officer: pass |
| D2 | pass, copy fail | `:216-231` | Previous/Next, find by row or address, multi-match "Using row 3" with row buttons. But "Row 2 of 4,812" (`:220`) mixes a spreadsheet row number (D-083 (2)) with a recipient count; built `apps/web/src/campaigns/Preview.tsx:91-92` reads "Row 2 · 1 of 4,812". "Row 2,940" in a list of 4,812 then reads as impossible. Keep the built form. Find in the preview is new: D-119 (1) allows it, so D-105 is amended |
| D3 | pass | `:252` | "It's sent only to the addresses below." |
| D4 | pass, data slip | `:253` `#sent` `#partial` | Names address, SGT time, row and its address, in the dialog's own note. In `#partial`, three addresses were tried but the note names one sent and one failed; ops-team@ is missing |
| D5 | pass | `#rate` `#rate-none` | "Nothing was sent this time." with the SGT retry time |
| D6 | fail | `:8` | No `refused` state. D-102 (10)'s text under each matching field (`test.html:496`; D-117 (9)) must be drawn |
| D7 | pass | `#failed` | Copy exact |
| D8 | not drawn | | `version_conflict` closes the dialog and the page's banner shows (`apps/web/src/campaigns/TestDialog.tsx:91`); keep it |
| Gating | fail | `:263-269`; `campaign-v4.html:98` | "Preview and test" is a live link in every state, but the dialog only draws `nofile`, `missing`, `nobody`, `loading`. The server also refuses a test for `sender_name_missing`, `sender_name_invalid`, `subject_missing`, `body_missing`, `reply_to_invalid`, `template_invalid`, `recipients_checking` (`packages/contracts/src/test-send.ts:20-30`). In `#new`/`#partial` the dialog would offer a live "Send test of row 2" the server refuses. Draw one blocked state listing the reason ("Add a sender name first.", "Your file is still being checked." …) with the button `aria-disabled` (D-117 (5)). D-119 (5) names only D-084 (3), D-083 (1), D-086 (3) |
| A6/D-084 (3) | pass | `#nofile` `#nofields` | No file with fields: blocked, picker hidden. No fields: picker hidden, "Send test" live |
| A7, A8 | pass | `#missing` `#nobody` | Blocked with the To flag wording; "You can't send a test until this is fixed." |
| F3 | pass | `:263` | One dialog, so the test row is the shown row ("Send test of row 3" after find). F3's test becomes: move to row 3, send, assert the result names row 3 |
| F4 | pass (copy) | `:256` | "We remember them on this browser." Sign-out clearing not drawable. SA-44: a test for the expiry/401 path too (D-122 (9)), not only Sign out: after a session ends without sign-out, another officer signing in never sees the previous addresses (IE-38) |
| Success | ruling | `:268` | After success the only action is secondary "Send another test"; D-117 (8) and `apps/web/DESIGN.md:477-479` make Done primary. In a preview dialog Done may be wrong (the officer may keep previewing); PM to rule, then DESIGN.md "Test dialog" updated |
| Footer | ruling | `:85`, `:112-113` | D-117 (8) "body scrolls with a pinned footer at every width" and `DESIGN.md:319-320`: the dialog has no footer; at 320 the test button sits below the whole preview. PM to confirm D-119 replaced this |
| Status in dialog | note | `:252` | Always "Test recommended."; D-119 (4) wants the tested/changed status in the dialog too |
| Notes role | fail (a11y) | `:253` `#nofile` `#nofields` | Info notes carry `role="alert"`, so they're announced as errors on open. Plain text, `aria-describedby` on the blocked button covers it |
| New: save before test | not drawn | | A test send flushes the draft first (`TestDialog.tsx:84` `withSavedVersion`). With the editor on the sheet behind the dialog, edits are more often pending when it opens. A failed flush has no drawn state (the send dialog has D-102 (11)). Also the preview must show the flushed version, not the last saved one. SA-44 checks both; PM to say if it needs its own copy |

### Decision log

- D-120 (1) says it "amends D-118 (5)"; the message-view clause is D-118 (4).
- D-119 should record that it amends D-105 (find in the preview), D-117 (5) (the `sec-test` landing) and, if ruled, D-117 (8).

**Ruled:** D-123 (4cb90da), with D-122. Fails 1-5, 7, 8 go to UX-46/47; the row line stays "Row 2,940, lim.mei@…" (D-122 (1)); R1 three status forms; R2 sheet From then To, blockers and focus To first; R3 D-122 (5); R4 no pinned footer, 320 order picker, test form, letter; R5 the dialog flushes on open, a failed flush blocks with D-102 (11) copy. Re-check after UX-46/47 land; SA-43/SA-44 check these in the build.

## SA-42b re-check after UX-46/47 (d0dc18b, 24c57c6)

`campaign-v4.html` (31 states) and `preview-test.html` against SA-42, D-121, D-122 and D-123. Paths under `envelope/`.

| # | Result | Where | Note |
|---|---|---|---|
| A1 | pass | `campaign-v4.html` `#send-why` | Every reason matches `sendReason()` (`apps/web/src/campaigns/blockers.ts:113-126`); landings `#sec-from`, `#sec-to`, `#sec-message` (group holding subject, preview text, toolbar and body); flag notes `to-flag-*`, `msg-flag-subject`, `msg-flag-body` with `tabindex="-1"` |
| A2 / R1 | fail | `#test-line` | No-test form reads "Test recommended"; D-123 R1 rules "No test sent yet. Recommended." The stale and tested forms match |
| A3 | pass | `#send-hint` | sr-only on the live Send |
| A4, A5 | pass | header; `#loading` | Send primary with icon; skeletons, Send never live or unavailable while loading |
| A6 (page) | pass | `#nofile` `#field-unavailable` | "To send: add recipients."; Insert field unavailable with its reason |
| A7, A8, A9 | pass | `#flagged` `#nobody` `#checking` `#to-error-*` `#newer-checking` | Unknown chip has sr-only ", not in your recipients" |
| D-087 newer-failed | pass | `#newer-failed` | Reason copy plus "Keep flu-oct.csv" (SA-39b fail fixed) |
| A10 | pass | `#conflict` | Banner, unsaved changes, sheet read-only (inputs `readonly`, body `aria-readonly`, toolbar gone), both header buttons unavailable with "Load the latest version first." |
| A11 | pass | `#autosave-failed` | Copy exact, Try again, Send stays live |
| R2 | pass | `#new` `#partial` | Sheet shows From then To; Next and the reason keep To first |
| Message a11y | pass | `#sec-message` | Subject is a real `<input>` with a label (SA-42 fail 3 fixed) |
| D-121 (1) | fail | `apps/web/DESIGN.md` "Message on the sheet", Loading | Says the toolbar and body are skeletons until the editor chunk is ready. D-121 (1) rules the saved HTML shown read-only with the toolbar drawn but inert, the editor loading on first focus, click or key, and an optional "Loading editor…". That first-paint state isn't drawn |
| body-empty copy | ruling | `#body-empty`, `#msg-flag-body` | "Your message has no text we can send. Add some text." is new copy, not in the README new-copy list, and a flag note on a `todo` blocker ("Write your message"). Approve it or use the blocker text |
| A12 | n/a | | A sent campaign opens the status page (`status.html`); no sent state on this page, as before |
| Dialog | open | `preview-test.html` 24c57c6 | Only the backdrop was regenerated. Still to draw: D-123 (2) "Fields show as {{name}}…" in `#nofile`; (5) `max` and `refused`; (8) `#nofile`/`#nofields` notes still `role="alert"`; D-122 (1) row line still "Row 2 of 4,812"; D-122 (3) blocked state; R5 "Saving your changes…" and the failed-flush blocker; R1 status in the dialog |

## SA-42c re-check at e22063e (fixes in 7d52fe5)

Every SA-42b fail and open item is fixed. Paths under `envelope/`.

| # | Result | Where | Note |
|---|---|---|---|
| R1 | pass | `campaign-v4.html#test-line`; `preview-test.html` `.pt__test` | Page: all three D-123 forms. Dialog: "No test sent yet. Recommended." and "Tested 10:53 am SGT, row 2"; the stale form isn't drawn in the dialog, but D-122 (7) reuses the page line, so the build shows it |
| D-121 (1) | pass | `campaign-v4.html#editor-idle` `#editor-loading`; `apps/web/DESIGN.md` "Before the editor loads" | Saved, sanitised HTML as a focusable textbox, toolbar inert (never the unavailable look), first input kept; "Loading editor…" `role="status"` after 300 ms; skeletons only in `#loading` |
| D-123 (2) | pass | `#nofile` | "Fields show as {{name}} until you add recipients." in the note |
| D-123 (5) | pass | `#max` `#refused` | Cap copy and Add hidden; D-102 (10) text under the field, `aria-invalid` |
| D-123 (8) | pass | `#nofile` `#nofields` `#blocked` | No role on info notes; errors (`missing`, `nobody`, `failed`, `rate`, `save-failed`) stay `role="alert"` |
| D-122 (1) | pass | `#row-now`, `.pt__count` | "Row 2, tan.ah.kow@…"; "4,812 recipients" in the header, hidden with no file or nobody |
| D-122 (3) | pass | `#blocked` | `blockersFor()` text ("Add a subject"), button `aria-disabled` described by it |
| R5 | pass | `#saving` `#save-failed` | "Saving your changes…" in the live row line; failed flush: D-102 (11) copy, "The preview shows your last saved version.", Try again, test blocked |
| D4 | pass | `#partial` | Names officer@ and ops-team@ as sent, lim.mei@ as failed |
| R4 | pass | `.pt__picker`, `.pt__test`, `.pt__letter` | DOM order picker, test, letter |

## Review log (SA-40, SA-41)

Filled in as commit ranges arrive: range, row #, pass/fail, file:line.

### SA-44, fullstack-engineer-2, 1bae8eb^..c143a3b (FE-79 server part, D-117 (1))

| Item | Result | Where | Note |
|---|---|---|---|
| Rule matches D-117 (1) | pass | `packages/core/src/delivery/run-status.ts` `runHasProblems` | Null until done; failedCount + unconfirmed > 0, bounced ≥ 2% with at least one bounce (whole numbers, `BOUNCE_ONE_IN = 50`), any complaint. Skipped rows count as failed, as D-117 (1) folds them |
| One fold | pass | `packages/contracts/src/run.ts` `FAILED_STATUSES`, `failedCount` | TS rule and `problemsSql` both read it |
| P2 parity | pass | `packages/core/src/delivery/run-status.int.test.ts` CASES | no run, not done, clean, 1/51 and 1/50 bounced, complaint, unconfirmed, rejected, skipped, nobody left; list, status page and rule agree, shards summed across two rows. Int run not seen by me |
| Needs attention | pass | `packages/core/src/campaigns/index.ts` `listCampaigns` | problems OR halted/stopped; the parity test checks it lists exactly the problem cases; the old halted/stopped test is unchanged (`apps/api/src/campaigns.int.test.ts:147-151`) |
| P1 cost | open | `listCampaigns` | EXPLAIN ANALYZE not run. Needed: a seeded owner (e.g. 200 campaigns, done runs, 16 shards each). Default list: the problems SubPlan runs 10 times (not once per owned campaign under `count(*) OVER ()`), index scans on `campaign_runs_campaign_idx` and the shard PK. Attention: one SubPlan per owned campaign, accepted by the ponytail ceiling |
| RunStatus rows reuse failedCount | open (UI commit) | `apps/web/src/campaigns/RunStatus.tsx:32` | Still its own sum; switch in the FE-79 UI commit |
| Typecheck, lint | pass | | `tsc --noEmit -p packages/core`, web typecheck and eslint on the changed files clean (my run) |
| Import cycle | note | `campaigns/index.ts` → `delivery/index.js` → `delivery/send.ts` → `campaigns/index.js` | Safe today (namespace imports used only inside functions); keep it that way |

### SA-44, fullstack-engineer-2, 324beb9 (FE-78, D-122 (2))

| Item | Result | Where | Note |
|---|---|---|---|
| Chip only in the preview | pass | `packages/core/src/campaigns/test-send.ts` `previewParams`, `previewEmail` | Only `previewEmail` calls it; `sendTest` and `delivery/send.ts:150` pass the row as is |
| Missing vs empty | pass | `test-send.test.ts` "missing fields" | Missing column chips, empty-but-present stays empty, test/send has no `{{` and no chip colour |
| Case of names | pass | `recipients/import.ts:71` `normaliseHeader`; templating lower-cases fields | `f in row.params` compares lower-case to lower-case |
| Own keys | minor fix | `previewParams` | `f in row.params` is true for `constructor`, `toString`…; templating reads own entries only (`template-client.ts:37`), so such a field previews blank, not chipped. Use `Object.hasOwn(row.params, f)` |
| Output still sanitised | pass | `templating/src/template.ts:41` | Chip HTML passes through the same `filterXSS` as before (the no-file path already did this) |

### SA-44 follow-up: P1 plans and c7649a4

| Item | Result | Where | Note |
|---|---|---|---|
| P1 (a) default list | pass | author's EXPLAIN ANALYZE, 2 owners × 200 campaigns | Problems SubPlan loops = 10 (above the top-N Sort), 0.22 ms |
| P1 (b) latest-run lookup | fail, fix agreed | `packages/core/src/delivery/schema.ts:40`; `problemsSql`, `runStatus` | `ORDER BY r.id DESC LIMIT 1` walks `campaign_runs_pkey` backward with a campaign_id filter (204 rows removed per lookup), growing with every later run in the table; also hits the status poll since FE-56. Fix: replace `campaign_runs_campaign_idx (campaign_id)` with `(campaign_id, id)`; plain CREATE INDEX is fine (one row per send, small table). Not `id + 0` |
| P1 (c) attention | pass | | 200 loops, 3.0 ms, within the ponytail ceiling |
| Int run | pass (author's output) | | `pnpm test:int`: 207 passed, 5 skipped. The plans file the author pointed to was empty when I read it; plans to be pasted in the index commit |
| c7649a4 | pass | `test-send.ts` `previewParams` | `Object.hasOwn`, with a `{{constructor}}` test |
| P1 (b) fix f5cfdc6 | pass | `packages/core/src/delivery/schema.ts:40-42`; migration `0009_campaign_runs_latest_idx.sql` | `(campaign_id, id)`, same name; plan test in `run-status.int.test.ts` "latest-run lookup" fails on the old index (author checked both ways); before/after plans in the commit message; test:int 208 passed |

### SA-44, fullstack-engineer-2, de40cda (shared StatusBadge)

| Item | Result | Where | Note |
|---|---|---|---|
| E10 badge from the server flag | pass | `apps/web/src/campaigns/StatusBadge.tsx` | "Sent with problems" only for `sent` + `problems === true`; no client rule; null and false read "Sent"; unit tests per branch |
| E9 | pass | same | No `starting` campaign status exists; a starting run is campaign `sending` |
| 1.4.1 | pass | same | Icons `aria-hidden`, word always present |
| One badge | open (FE-74) | `CampaignsPage.tsx:28`, `:49-75` | fullstack-engineer's stand-in `StatusBadge` and `STATUS_LABEL` must be replaced by this one; the status page (E10 "same badge in the list and on the page") mounts it too. SA-43/SA-44 check both |
| RunStatus reuses failedCount (9fc28e9) | pass | `apps/web/src/campaigns/RunStatus.tsx:32` | `failedCount(c)` from contracts (`run.ts`, no Node imports, safe in the web bundle); fold test `RunStatus.test.ts` unchanged and green. Open: the status page's outcome (postmark or badge, team-lead to rule) must read the same server `problems` flag with the same words as the list chip; SA-44 checks agreement, not the component |

**D-124 (a683335, da1f56b):** (9) skipped rows (blacklisted or unsubscribed after review) alone no longer make "Sent with problems"; they still count in Failed. SA-44 reviews the rule, SQL and parity change: parity CASES must flip "one skipped" to false and keep failed/rejected/unsent/invalid true. (8) the status page shows the postmark; E10 is checked as "same outcome from the same flag". (10) migration 0009 accepted.
| D-124 (9) e9630ec | pass, one test gap | `packages/core/src/delivery/run-status.ts:14`, `int.test.ts` CASES | `PROBLEM_STATUSES` = FAILED_STATUSES less both skipped, shared by TS and SQL; `failedCount` and the Failed row unchanged; "only skipped" false, invalid/unsent/rejected true. Gap: no done-run case with `failed: 1` (failed appears only in "not done"); add "one failed" → true |

### SA-44, fullstack-engineer-2, 6ba71ea (FE-80 logic) and ad84173 (status outcome)

| Item | Result | Where | Note |
|---|---|---|---|
| E10 same outcome (D-124 (8)) | pass | `apps/web/src/campaigns/RunStatus.tsx` `lookOf` | Reads `run.problems`, the flag behind the list chip; no client rule; tests per branch. Page/list agreement e2e to follow FE-72/FE-74 |
| D-083 (5) browser checks first | pass | `UploadDialog.tsx:44-47` | `checkFile` before any request; the server checks again |
| One upload per campaign | pass | `recipients/upload.ts` `startUpload`, `mine` | A replaced upload can't write over its successor; `uploadStore.test.ts` "a new file replaces…" |
| Cancel after the PUT | minor fail | `upload.ts` `startUpload` | `cancelled` is checked after signing but not before `POST …/imports`: Cancel upload or "Leave and cancel the upload" during that POST still registers the import, and the file starts checking. Add `if (cancelled) throw new DOMException('cancelled', 'AbortError')` after `await running.done`, with a test |
| Error copy | note | `upload.ts` `rowError`, catch | Any `ApiError` from signing or registering (incl. a 401 or a 4xx refusal) reads "Something went wrong on our side, not in your file". Rare after `checkFile`; fine unless the server adds 4xx codes here |
| D-087 Keep | pass, note | `UploadDialog.tsx:279` | Posts the existing dismiss. A failed dismiss is swallowed: the note just stays, with no message |
| Late error focus | pass | `upload.ts` `focusIfInTo`; `UploadDialog.tsx:131-142` | Focus only while inside `#sec-to`; alert with id `to-flag-upload`, `tabindex="-1"` |
| Leave guard | pass | `UploadDialog.tsx:295-318` | `useBlocker` on route change plus `beforeunload`; leaving cancels the upload |
| Gates | pass (author) | | lint, typecheck, unit 659, mocked e2e 36, stack `run-status.spec.ts` 4/4 |
| "one failed" case (232815a) | pass | `run-status.int.test.ts` CASES | Done run with `failed: 1` → true on list, page and rule; closes the e9630ec gap |
| Cancel after the PUT (ef2151b) | pass | `upload.ts` `startUpload` | `cancelled` checked before `POST …/imports`; test cancels in the PUT's settle tick, asserts no /imports POST, fails without the line. Notes (a), (b) left as is with reasons (401 redirects in `api()`; Keep stays pressable); accepted |

### SA-43, fullstack-engineer, FE-72 (aaadb3b, 7f9b2d8), FE-73 (b46d5eb, 09765c9), FE-74 (1298b20)

My run at HEAD: `pnpm run typecheck` and `pnpm run lint` clean. e2e results are the author's.

| Row | Result | Where | Note |
|---|---|---|---|
| H1, H12 | pass | `apps/web/e2e/editor.spec.ts` (fonts on `/login`); `e2e-stack/send.spec.ts` fonts test | Sign-in to open send dialog < 150 kB |
| H2 | pass | `editor.spec.ts` (09765c9) | Bricolage opsz in latin, latin-ext, vietnamese only; Inter and Fraunces gone (D-115 (2)) |
| H3 | pass | `apps/api/src/app.test.ts:108-112` | `style-src` exactly helmet's; `img-src 'self' data:` |
| H4 | pass | `editor.spec.ts` origins; `send.spec.ts` fonts test | `/`, `/login`: our origin only; campaign page: ours, the upload bucket, `/email` |
| H6 | pass | `apps/api/src/spa.ts`, `spa.test.ts` | `/email/*` `public, max-age=86400`, CORP cross-origin kept |
| H9 | pass (accepted) | stack config | Every stack test runs with reduced motion, so C2's focus test covers it |
| H11 | pass | `send.spec.ts` fonts test | woff2 aborted, no clip at 1280 and 320 |
| A4 | pass | `send.spec.ts` | Send `data-variant="default"`, both "Send a test" not |
| A5 | deferred | | Fails on today's UI; lands with its fix in FE-75 (SA-43 checks it there) |
| C7 test_needed | pass | `send.spec.ts` | Hash cleared by SQL; "No test sent yet. Nothing was sent.", box unticked, Send unavailable |
| C10 | pass | `send.spec.ts` | `r.fetch()` then abort: really started, 8e has no "Nothing was sent", Try again lands on 8h, focus on `#run-h` |
| C11 | pass | `send.spec.ts` | PUT 503; D-102 (11) text, not 8d; Try again; 0 POSTs to /send |
| D1, D5, D7, D8 | pass | `test-send.spec.ts` | 5-field cap and copy; 429 copy with retry time; 500 copy; version bump closes the dialog and shows the banner |
| D6 | pass, gap | `test-send.spec.ts` | Field error and focus on Address 3. Not covered: the same address in two fields (matched after de-duplication). Add when FE-78 rebuilds the dialog |
| E3, E8 | pass | `run-status.spec.ts`; `send.spec.ts` | Failed row copy; no feedback link on the draft or in the dialog |
| E10 list | pass | `run-status.spec.ts:108` | 1 bounce in 3 reads "Sent with problems" in the list |
| F1-F2 | pass | `campaigns.spec.ts:30-61` | No radio, no protected text in create; SQL-seeded protected row still labelled |
| D-117 (2) | pass | `CampaignsPage.tsx:27-31`, `:231-277` | Filters All, Needs attention, Draft, Sending, Sent; table roles kept at 320 with "Created " prefix |
| One badge | pass | `CampaignsPage.tsx:22`, `:271` | Shared `StatusBadge`; stand-in removed |
| Restyle behaviour | pass | 09765c9 `dialog.tsx`, `alert-dialog.tsx` | Only change: footers stack `flex-col-reverse` under 640, so the last (primary) button is on top (C18). `expect` → `expect.poll` for the 320 reflow is a timing fix, not a looser assertion |
| Storybook dev-only | pass | `Dockerfile`, `.dockerignore`, `editor.spec.ts` | Build fails if "storybook" is in `dist` |
| G selectors | pass | | Only `run-status.spec.ts:108` changed, by E10 |
| eslint ignores `docs/` | note | `eslint.config.js` | Keeps mockup scripts out of lint; fine |
| E10 page/list agreement (adb7d9f) | pass | `apps/web/e2e-stack/run-status.spec.ts` | 9e run: page and list chip both "Sent with problems"; clean 3-of-3 run: both "Sent", page has no "Sent with problems". Stack 5/5 (author's run) |

### SA-44, fullstack-engineer-2, f7f148a (FE-78 Preview and test dialog, not mounted yet)

| Item | Result | Where | Note |
|---|---|---|---|
| Gating mirrors the server | pass | `TestDialog.tsx` `testBlockers`; `packages/core/src/campaigns/blockers.ts:52-55`, `test-send.ts:187` | `rec` never blocks (D-106); To blocks only with fields, checking always; matches `draftBlockers('test')` + `no_receiving_rows`; `PreviewTest.test.ts` pins each |
| Flush on open (D-123 R5) | pass | `PreviewTestDialog` `saveFirst` | `withSavedVersion` before preview or test; failed flush blocks the test with the D-102 (11) reason, preview loads the last saved version |
| Test request | pass | `send` | Through `withSavedVersion` with `version` and `rowNo`; server reads the row |
| 409 handling | pass, note | `send` catch | `version_conflict` closes for the page banner; `test_blocked` reloads draft and recipients so the note names it. If both reloads fail, nothing is shown (rare) |
| D6 by address | pass | `addressErrors` | Every field holding the refused address, after lower-case de-dup. The duplicate-field e2e is still owed (SA-43 gap) |
| F4 storage | pass | `STORE` `pw:test-to:<userId>` | Keyed per officer, so another officer never sees them; only saved after a successful test |
| F4 clearing | open (FE-75) | `forgetTestAddresses` | Not called anywhere yet. Wire it to Sign out (`shell.tsx`), the timeout dialog's sign-out and the 401 redirect in `api()`, with the IE-38 e2e (expiry without sign-out) |
| Stack e2e | open (FE-75 mount) | | All 16+ dialog states, D6 duplicate, F3 (send row 3 after Next) |
| ReviewPanel 96a772e (B1-B4) | pass | `apps/web/src/campaigns/ReviewPanel.tsx:29-40`; `recipients/Review.tsx` `leftOutCount` | Same server counts; Keep repeated addresses PUTs the absolute value, box falls back to the server value with an alert on failure; one `leftOutCount` for panel and To row, unit-tested; tables keep ARIA roles at 320; "edit the message" closes and focuses `#sec-message`. Stack e2e with the FE-75 mount |

### SA-44, fullstack-engineer-2, 11c39fb (FE-79 send sheet and status page restyle)

| Item | Result | Where | Note |
|---|---|---|---|
| C1, C4 | pass | `SendDialog.tsx:214`, `:241-260`; `send.spec.ts:70` | Description `send-summary [send-note]`, not in `AlertDialogDescription`; 7 definitions in order, To "N recipients from <file>" (D-117 (6)); "Last test" row via `lastTestLine` (unit-tested) |
| C2, C8 | pass | `:215`, `:220` | Go back focused on open; Escape ignored while starting |
| C3, C18 | pass | `:297-317` | Irreversibility line beside the buttons; under 640 the line, Send, Go back |
| C5, C6 | pass | `:116`, `:270-290` | Checkbox logic unchanged; `sendWithoutTest` only when the note shows |
| C9-C17 | pass | | Mapping and states unchanged; stack send + run-status 17/17 (author's run) |
| E1-E6, E8 | pass | `RunStatus.tsx` | `#run-h` kept; live region still `announce` via `useDraft`; polling hook (`useRun`) untouched; rows keep `th` headers; Failed via `failedCount`; feedback link only after a send, now says it opens a new tab |
| E10 | pass | `RunStatus.tsx` `lookOf`; `Envelope.tsx` `Postmark` | Postmark reads `run.problems`, sr-only "Status: " prefix; headline names complaints (`problemSentence`, unit-tested; `send.spec.ts:98`) |
| D-117 (7) "What you sent" | minor fail | `RunStatus.tsx:393-420` | A failed preview load is swallowed (`() => undefined`): the officer sees a blank box for good, no message, no retry (D-009 errors shown). Show "We couldn't load the preview." with Try again |
| Test copy changes | pass | `run-status.spec.ts`, `send.spec.ts:70`, `:98` | Each follows the mockup or D-110 (3a); none drops an assertion |
| Upload leave guard moved (18c9b4f) | pass | `UploadDialog.tsx` (guard deleted); `CampaignLayout.tsx:185-199`, `:271-280` at 2841539 | The layout's one `useBlocker` asks "Leave and cancel the upload?" and calls `cancelUpload`; `beforeunload` while uploading kept. 2841539 lands first, so no commit is without a guard. `next` on RecipientsActions is styling only |
| "What you sent" failure (192bf78) | pass | `RunStatus.tsx` `WhatYouSent`; `run-status.spec.ts` | "We couldn't load the preview." with Try again; e2e fails /preview with 503, then Try again renders the letter |
| UX-49 fixes (401cb67) | pass | `Envelope.tsx` `FieldText`; `Preview.tsx:123-127`; `RunStatus.tsx`; `SendDialog.tsx` | Display only: subject fields as chips (text unchanged, C1 still matches), preheader kept on its own line, feedback link still a link with the same href and still only after a send (E8). The failing old row-picker 320 test fails on clean HEAD too and goes with the old TestDialog in the swap commit |

### SA-43, fullstack-engineer, FE-75 so far: 2841539 (A), e143ac7 (B), b3b7388, 8577baa

My run at 8577baa: typecheck and lint clean. e2e results are the author's. Interim per D-125 (3): "Preview and test" opens the old dialog with today's gating; `#review` opens the To view.

| Row | Result | Where | Note |
|---|---|---|---|
| A1 To first | pass | `e2e-stack/draft.spec.ts:61-64` | Unavailable Send + Enter focuses `#sec-to` (D-123 R2) |
| A1 message landing | gap | `MessageView.tsx` `msg-flag-*` | D-123 (3): a body blocker focuses the body, a malformed field its `msg-flag-*` note. No e2e presses Send with only a message blocker left. Add one (empty body → body focused; `{{name}` in subject → `#msg-flag-subject`) |
| A2 | pass | `draft.spec.ts:42`, `send.spec.ts`, `test-send.spec.ts` | `#test-line` three D-123 forms, SGT |
| A3 | pass | `send.spec.ts:55` | Description kept on the live "Send" |
| A4 | pass | `send.spec.ts` | Send `default`, "Preview and test" `outline` |
| A5 | pass | `draft.spec.ts:47-55`; `send.spec.ts` ready case | Recipients held: no Send at all until known; then unavailable (blocked) or live (ready), never the other first |
| A6 | pass (interim) | `draft.spec.ts:57`, `:106-109` | Old gating and copy kept until the swap. At the swap "Preview and test" must become always available (D-122 (3)) with the dialog's `nofile` note; the `:57` assertion changes then |
| A7-A9 | pass | `recipients.spec.ts`, `test-send.spec.ts` | Flags are notes on the To row; failed file is an alert with "Fix the flagged section first: To." |
| A10 | pass | `draft.spec.ts:143-154` | Banner focused (`.notice`), Subject `readonly` in conflict and editable after load |
| A11 | pass | `draft.spec.ts:171` | Autosave failure copy |
| A12 | pass | `run-status.spec.ts` unchanged | |
| D-121 (1) | pass | `MessageView.tsx:56-90`, `:229-262` | Idle body is a focusable textbox; first focus, pointer or key wakes it; printable keys typed meanwhile are replayed at the end (`typeAtEnd`); preload on idle and pointer-enter; "Loading editor…" after 300 ms. `draft.spec.ts:97-109` types straight into the idle body and the preview shows the whole "Dear {{name}}" |
| Read-only body (IE-38) | pass, minor | `MessageView.tsx` `drawn` | Renders the stored, server-sanitised `bodyHtml`, parsed inert and stripped again client-side. Minor: also strip `link`, `meta`, `base` (style-src allows `https:`); the comment cites D-030, which is superseded and about legacy import — cite the server sanitiser instead |
| F1 | pass | `draft.spec.ts:43`, `send.spec.ts` | Schedule `toHaveCount(0)`; 320 check re-anchored on "Preview and test" beside Send |
| F4 clearing | pass | `testAddresses.ts`; `shell.tsx`, `RequireSession.tsx`, `api.ts`, `LoginPage.tsx`; `e2e-stack/forget.spec.ts` | Sign out, timeout, 401, every sign-in; e2e: cookies cleared (no Sign out) then a new sign-in finds none; Sign out clears too |
| Leave guards | pass | `CampaignLayout.tsx:185-199` | One blocker for unsaved From/message and mid-upload; `beforeunload` while uploading |
| G re-anchors | pass | | `#sec-test` → `#test-line` (8m), `#sec-to` (8g); removed: the Message summary's `wbr` and comma-orphan checks, whose UI is gone (no Message summary in v4) |
| A1 message landing (2ef1a91) | pass, note | `CampaignPage.tsx` `focusOpen`; `e2e-stack/send-focus.spec.ts` | `{{name}` in Subject: `#msg-flag-subject` focused, Subject `aria-invalid`; empty body: body focused. Note: a body field that doesn't parse looks up `msg-flag-bodyHtml`, which doesn't exist (the note is `msg-flag-message`), so it falls back to focusing the body; the body is described by the note, so it's still read. Fine as is |
| Idle body strip (2ef1a91) | pass | `MessageView.tsx` `drawn` | `link`, `meta`, `base` removed; comment cites `saveMessage` |
| D-127 img-src (afad8c9) | pass, e2e pending image | `packages/contracts/src/index.ts` `IMAGE_HOSTS`; `apps/api/src/app.ts` `imgSrc`; `app.test.ts` | One constant for the CSP and `MessageView`; `img-src` pinned exactly to 'self' data: + 5 https hosts (H3 updated). `EditorPage.tsx:8`'s own list with staging/localhost is the test-only `/editor` harness, not in the production build (J9) and not in the CSP. `compose.spec.ts` image-under-CSP test waits for the api image rebuild (human). Server host check is S-033 |
| Editor handoff (afad8c9, IE-36) | pass | `MessageView.tsx` `useLayoutEffect`; `compose.spec.ts:15-36` | Editor chunk delayed 600 ms, fast typing through the handoff keeps every key, saved |
| abf1812 | pass | `CampaignPage.tsx` focus; `EditorPage.tsx` | A body field flag now focuses `#msg-flag-message`; the harness spreads `IMAGE_HOSTS` and adds its two test hosts. Home JS 147.0 kB gzip of 150 (author's measure; IE-39 tracks headroom) |

### SA-44, fullstack-engineer-2, 243998d (dialog and panel swap; old test dialog and To view removed)

| Item | Result | Where | Note |
|---|---|---|---|
| Removed tests replaced | pass | `recipients.spec.ts:40-249`, `test-send.spec.ts:51-289`, `draft.spec.ts` | Every dropped assertion (browser errors focus, progress and Cancel, checking survives reload, keep old file, review tiles, invalid rows, find, A6 copy and preview) has a counterpart in the dialog, To row or panel |
| A6 / D-124 (3) | pass | `draft.spec.ts` (was `:57`) | "Preview and test" live on a new draft; the dialog shows "Add a subject", then the no-file note, "Fields show as {{name}}…" and the `{{name}}` preview |
| D1, D5, D7, D8 | pass | `test-send.spec.ts:152-212` | |
| D6 duplicate | pass | `test-send.spec.ts:183-196` | Same address in fields 3 and 4 (case differs): message under both, focus on 3 |
| F3 | pass | `test-send.spec.ts:51-151` | Next to row 3: letter and result name row 3 |
| F4 | pass | `forget.spec.ts` against the mounted dialog | |
| R4, R5 | pass | `test-send.spec.ts:243-320` | Save failure blocks with Try again; 320 order picker, test, letter |
| B1, B3, B4 | pass | `recipients.spec.ts:152-226` | Left out, invalid rows with download, field check, unused columns, Find with row status |
| B2 | pass, minor gap | `recipients.spec.ts:190-193`; `apps/api/src/recipients.int.test.ts:312-324` | Ticking announces the new count in the panel's own region and the row reads "kept". Persistence is pinned only on the server; the old e2e reloaded and checked the box. Add `reload` + `toBeChecked()` |
| Panel status region | pass | `ReviewPanel.tsx` | Own `role="status"`, since the page's is hidden under the panel |
| A10 conflict | note | | No assertion that "Preview and test" is unavailable in a conflict (DESIGN.md); add to `draft.spec.ts`'s conflict test |
| B2, A10 tests (6755740) | pass | `recipients.spec.ts`; `draft.spec.ts` conflict test | Reload with `#review` keeps the box ticked; "Preview and test" `aria-disabled`, described "Load the latest version first." in a conflict. SA-44 complete |

### SA-44, fullstack-engineer-2, 4613827 and d440d58 (UX-49 fixes)

| Item | Result | Where | Note |
|---|---|---|---|
| "Recipients checked" said for a quick file | pass | `recipients/upload.ts` `takeImported`; `UploadDialog.tsx`; `uploadStore.test.ts` | The row announces the import this browser registered even if it never saw it checking; said once; unit test |
| "Nobody yet." after a first upload | minor fail | `upload.ts` `startUpload` (`mine(null)` before the caller's `recipients.refresh()`); `e2e-stack/campaign.ts` `upload()` | The helper now waits past it, but the officer still sees the To row drop back to "Nobody yet." with Upload recipients (and Send's "To send: add recipients.") between registering the import and the next recipients load. Keep the row in its uploading/checking look until that refresh lands (e.g. clear the store after the refresh), and assert in the e2e that "Nobody yet." never shows after the choice |
| Visual changes, `ux-states.spec.ts` | pass | | Styling and state shots only; no assertion dropped (`test-send.spec.ts` change is the helper) |
| "Nobody yet." flash (d4c5429) | pass | `upload.ts` `startUpload(…, onImported)`; `uploadStore.test.ts`; `recipients.spec.ts` | The recipients reload runs before the store clears (guarded by `mine`, so a replacing upload is safe); a failed reload doesn't fail the upload. Stack test observes `#sec-to` from the choice on and fails on any "Nobody yet." (author checked it fails without the fix) |

### PM-3 Codex findings to verify (D-128, 778c166)

Three of these went past my reviews: 3 (I passed f7f148a without checking that a preview error is a test blocker; D-122 (3) lists it), 4 (I accepted the silent test_blocked path as rare; the blockers in the 409 body were discarded, and an unchanged import doesn't refresh counts), 5 (ef2151b fixed only the pre-POST boundary; cancel stays offered during POST /imports, which can't be undone). Checks per fix range:

| # | Owner | Pass when |
|---|---|---|
| 1 | fullstack-engineer | Delayed-chunk e2e: Backspace and Enter edit the buffer in order (`ab⌫c` → `ac`), paste is kept, a toolbar wake (Bold or Insert field) runs once ready; IME waits behind "Loading editor…" |
| 2 | fullstack-engineer | Ready editor takes focus only if focus is still on the idle body or toolbar; e2e: Shift+Tab to Preview text during load, focus stays there and typing lands there |
| 3 | fullstack-engineer-2 | Preview error is a described test blocker with Try again; Send test released only when the selected row's preview is ready; stale preview cleared on row change; POST always carries the shown `rowNo`; e2e with a 503 on /preview asserts no POST |
| 4 | fullstack-engineer-2 | 409 `test_blocked` renders the response's blockers at once, even if both reloads fail; review counts refreshed explicitly; e2e with failing reloads |
| 5 | fullstack-engineer-2 | From POST /imports on, no Cancel upload and the leave prompt isn't "cancel the upload"; To row shows "Checking…"; test delays /imports and asserts no Cancel |
| 6 | fullstack-engineer-2 | Saving addresses can't change the result: `setItem` guarded; unit test with a throwing storage shows success |

### SA-45 cross-review of IE-36 and IE-39 (infra.md §1.2 (7), (8); 4fcaa3d..032130d)

| Point | Verdict | Note |
|---|---|---|
| D-075 budgets on every route at d440d58 | agree | Home JS 146.2 kB, CSS 10.2 kB, fonts 75.1 kB on every page, all < budget; measured where D-111 (2) says |
| Measured at d440d58 is final | disagree | D-128 (1)-(6) and FE-76/FE-81 land after it; the editor-buffer work may touch the entry chunk with 3.8 kB of headroom. Re-run the bundle test on the final HEAD before IE-39 closes |
| Home headroom 3.8 kB with `CampaignLayout` in the entry chunk | agree, option to PM | The page now has a loading skeleton (A5), so D-111 (7)'s lazy `CampaignLayout` no longer risks a flash; it is the cheap lever if any fix crosses 150 kB |
| Idle-preloaded editor (142.4 kB) on every draft page; none on sent | agree | D-121's ruled trade-off; dropping the idle preload (keep hover and first use) is the right lever if VDI users report lag |
| One font file, no off-origin requests | agree | With a fixture holding no images; D-127 hosts load only for a body with an image |
| IE-36 first-keys pass at afad8c9 | partly | 8/8 runs kept printable keys, but D-128 (1) (Backspace, Enter, paste, toolbar wake) reopens D-121 (1); IE-36's pass covers printable keys only |
| D-127 pinned; allowed image loads under the real header | agree | `compose.spec.ts` image test still to run on the stack: SA-46 |

**SA-45 ruled (team-lead):** both disagreements upheld. infra-expert re-runs the budgets on the final HEAD and tests every D-128 (1) input type; lazy `CampaignLayout` only if the budget breaks.
| UX-49 last items (791acd6) | pass | `TestDialog.tsx`, `Review.tsx`, `Envelope.tsx`; three specs | Layout and chips only; specs add a wait for dialog opacity before shots; no assertion removed |

### D-128 (1), (2): fullstack-engineer, 488e3c2

| # | Result | Where | Note |
|---|---|---|---|
| 1 text, paste, Enter, Backspace, shortcuts, toolbar wake | pass | `MessageView.tsx:58-118`; `RichTextEditor.tsx` `replay`; `e2e-stack/compose.spec.ts` | Buffered in order and replayed at the end once ready; a toolbar press clicks the editor's own button; delayed-chunk e2e covers Enter, Backspace, paste and a Bold press |
| 1 IME composition | ruling | `MessageView.tsx` `keep` (`isComposing` → return) | The idle body isn't editable, so composed text (Chinese, Tamil IMEs) goes nowhere: it is dropped, not "waiting behind Loading editor…" as D-128 (1) says. Options: accept (the officer sees "Loading editor…" and retypes), or make the idle body take composition (e.g. buffer `compositionend` data) |
| 1 toolbar wake then moving away | note | `replay` | A command that opens a menu or dialog (Image, Insert field) still runs after the officer has moved focus elsewhere; rare |
| 2 no focus theft | pass | `MessageView.tsx:189-190`, `replay(early, inside)` | Focus moves only if still in the idle body or toolbar; e2e keeps focus in Preview text |
| 1 IME, ruled D-129 (9e7651e) | to verify | | Option (b): buffer composed text; fall back to (a) only if a test proves the idle surface can't get composition events. Check: a composition e2e (Playwright `Input.imeSetComposition` via CDP, or dispatched `compositionstart`/`compositionend` on an editable proxy) replays the composed text in order |
| 1 keys on the idle toolbar (ab9c7e4) | pass, note | `MessageView.tsx` idle toolbar `onKeyDown` | Printable keys typed with focus on the idle toolbar are buffered as text; Enter and Space still press the button; infra-expert's production-build harness 5/5 cases, 2 runs each. Note: Backspace on a toolbar button is buffered too, so it deletes a character of the message. No repo e2e for the toolbar-typing case (only infra-expert's script). IME (D-129) still to come |
| 1 IME, D-129 (86a6b8b) | pass | `MessageView.tsx` idle body `contentEditable`, `onCompositionEnd`; `compose.spec.ts` (CDP `imeSetComposition` + `insertText`) | Composed text buffered whole and replayed; DOM restored; test fails with contentEditable off |
| 1 other edits on the now-editable idle body | minor fail | `MessageView.tsx` `onBeforeInput` | React's `onBeforeInput` is synthesised from `compositionend`, `keypress`, `textInput` and `paste` (react-dom 19.3.1 `registerTwoPhaseEvent("onBeforeInput", …)`), not the native `beforeinput`. So Delete, Ctrl/Cmd+X, Ctrl/Cmd+Z, drag-and-drop and spell-check replacements still edit the idle DOM; the editor then loads the saved HTML and the edit silently reverts (D-128 (1): no lost edits). Fix: a native `beforeinput` listener on the element (refuse unless `isComposing`) plus `onDrop` preventDefault; e2e: select a word, press Delete and Cmd+X during a held load, assert the text after load matches what the officer saw |
| Toolbar notes (86a6b8b) | pass | idle toolbar `onKeyDown`; `compose.spec.ts` | Backspace on a button deletes nothing; toolbar typing pinned in the repo |
| D-130 header order | pass | `CampaignPage.tsx`, `sections.tsx` | Send reason above the test line; `aria-describedby` unchanged |

### D-128 (3)-(6), D-130 (3): fullstack-engineer-2, 3fdad83

| # | Result | Where | Note |
|---|---|---|---|
| 3 | pass | `TestDialog.tsx:151-212` | Preview error and any preview not for the selected row block the test (`previewReady`); preview cleared on row change; with a file there is always a `rowNo`; e2e 503 → note, unavailable → Try again → live |
| 4 | pass | `TestDialog.tsx:238-242` | The 409's blockers render at once via `blockerLine` and block until reopened; reload, recipients and review refreshed, each failure caught; e2e with failing reloads still names the blocker. Fallback line "Something on the campaign changed. Check it and try again" is new copy (only when the 409 has no blockers) |
| 5 | pass | `upload.ts:85-165`; `UploadDialog.tsx` | Cancel dropped before `POST /imports`; `registering` shows "Checking… <file>, uploaded." with no Cancel; leave prompt keys on `uploading` only; owner token separate from cancel, so a replacement can't be overwritten; unit and stack tests |
| 6 | pass | `TestDialog.tsx:62`, `:226-229` | `rememberAddresses` guarded, after the result; unit and stack tests with a throwing `setItem` still show "Test sent" |
| D-130 (3) | pass | `SendDialog.tsx`, `RunStatus.tsx`, `ReviewPanel.tsx` | Type tokens only |
| 1 native edits refused (fcc689d) | pass | `MessageView.tsx` `IdleBody` native `beforeinput` listener, `onDrop` | Every native edit except a composing IME is refused; drops blocked; e2e selects text and presses Delete, Cut, Undo during a held load: unchanged during and after (fails without the listener); IME test still green. D-128 (1)-(6) all pass |

**D-128 (4) fallback copy approved (team-lead):** "Something on the campaign changed. Check it and try again." (with a full stop); lands in the last FE-81 commit with the preview-failed row line. SA-46 runs on the final HEAD team-lead names.
| Failed preview picker (617dc08) | pass | `TestDialog.tsx` `stopped` | With the preview failed and no row: no "Loading the first recipient…", Find `aria-disabled` and inert; test gate unchanged. Still to land: `TestDialog.tsx:242` fallback lacks the approved full stop (`SendDialog.tsx:46` has it) |

## SA-46 final invariants sweep (2026-11-01, main tree at 9a840f3 = de4d079 + docs; no code change after de4d079)

**Runs (mine):** stack e2e serially against the vite on :3000 (main tree, proxy to api :3002; S3 CORS allows only :5173 and :3000): **50 passed, 1 skipped** (`screenshots.spec.ts`, opt-in by `SCREENSHOTS`), 3.2 min. Unit 672/672; mocked web e2e 36/36 (bundle test: home JS 146.3 kB gzip, CSS 10.2 kB, fonts 75.1 kB); typecheck and lint clean. Int suite not re-run by me (it starts its own containers): no api/core/contracts change since the last green int run reported in SA-44 (208 passed). A first run against my own vite on :5199 was void (S3 CORS refused the uploads, then the sign-in limit tripped); team-lead cleared `rl:*` (117 keys) and the second run hit no limit.

**Stack state:** api container rebuilt for D-127; worker on an older image (no worker change this phase); migration 0009 (index only) not applied to the stack DB, so nothing here depends on it (its plan test is in the int suite).

| Rows | Shown by (all passed in the runs above) |
|---|---|
| A1 (To first; message landing) | `draft.spec.ts:31` (Send + Enter → `#sec-to`); `send-focus.spec.ts` (`#msg-flag-subject`, body) |
| A2, A3, A4 | `draft.spec.ts:31` (`#test-line` forms); `send.spec.ts:40` (summary description, Send `default` vs Preview and test `outline`); `send.spec.ts:360` (Changed since … SGT) |
| A5 | `draft.spec.ts:31` (blocked) and `send.spec.ts:283` (ready): no Send until recipients are known |
| A6 | `draft.spec.ts:31` (Preview and test live; dialog nofile note, "Fields show as {{name}}…", `{{name}}` preview); `test-send.spec.ts:279` |
| A7, A8, A9 | `recipients.spec.ts:255`; `test-send.spec.ts:249`; `ux-states.spec.ts:108`, `:158` |
| A10, A11 | `draft.spec.ts:140`, `:175` (conflict, read-only sheet, Preview and test unavailable); `draft.spec.ts:128`, `message.spec.ts:18`, `send.spec.ts:384` (save failure copy) |
| A12 | `run-status.spec.ts:59`, `:156` |
| B1-B4 | `recipients.spec.ts:42`, `:177` (counts, keep repeated survives a reload, invalid rows and download, field check, Find) |
| C1-C18 | `send.spec.ts:40`, `:100`, `:184`, `:266`, `:283`, `:360`, `:384`, `:409` |
| D1-D8, F3 | `test-send.spec.ts:53`, `:155` (5-address cap, rate limit, refused address in two fields, other failure, conflict, row 3) |
| E1-E6, E8-E10 | `run-status.spec.ts:59`, `:118`, `:132`, `:144`, `:156`; E10 page/list agreement both ways |
| E7 | no test (polling hook untouched since Sprint 6; accepted at SA-37) |
| F1, F2 | `draft.spec.ts:31`; `campaigns.spec.ts:22` |
| F4 | `forget.spec.ts:10` |
| F5 | review check: no Stop, duplicate, help link or bounce guide in the build |
| H1, H2, H4 (home) | mocked `e2e/editor.spec.ts` bundle test |
| H3, H6 | `apps/api/src/app.test.ts`, `spa.test.ts` (unit, 672 green) |
| H4 (campaign page), H11, H12 | `send.spec.ts:409` (fonts 75.1 kB in 1 file, own origins only) |
| H5, H7, H8 | review checks at 9a840f3: `git diff --diff-filter=MD b106de5 HEAD -- apps/web/public/email/` empty; email theme untouched; `public/` changes are font licence files only |
| H9 | every stack test runs with reduced motion (config) |
| H10 | review check (SA-44 11c39fb): counts not animated, focus moves not delayed |
| D-121, D-128 (1), (2), D-129 | `compose.spec.ts:15`, `:50`, `:72`, `:91`, `:113`, `:125`, `:137` |
| D-127 | `compose.spec.ts:151` (image under the real CSP); `app.test.ts` img-src pin |
| D-128 (3)-(6) | `test-send.spec.ts:155`, `:279`; `recipients.spec.ts:132`; unit `PreviewTest.test.ts`, `uploadStore.test.ts` |
| Upload, sign-in | `upload.spec.ts:7`; `login.spec.ts:9`, `:76` |
| D-128 (4) copy | `TestDialog.tsx:242` and `SendDialog.tsx:46` both read "Something on the campaign changed. Check it and try again." (unit `SendDialog.test.ts:32`) |

**Open:** none for the build. Outside it: S-033 server-side image-host check (P0, next sprint); migration 0009 to apply on the stack DB when the human next rebuilds.

## I. Citizen email (S-132 UX-53, SA-50, 2026-11-01, mockups at 7a16483)

Theme: `packages/templating/src/theme/index.ts` `renderEmail()`. Builder: fullstack-engineer-2 (FE-92). Mockups: `envelope/email.html`
(A), `envelope/email-letterhead.html` (B), diffed against `envelope/email-current.html`. The only drift from today's theme in A is visual:
radius, heading scale, cell `<p>` margins, and table border colour and header fill set in `<style>` (the stored HTML is untouched).

| # | Decision | Invariant | Test today | SA-50 |
|---|---|---|---|---|
| I1 | D-085 | Masthead first and always on, text "Singapore Government emails are sent from .gov.sg addresses", crest from `${assetOrigin}/email/sg-crest-red-32.png` | `theme/index.test.ts:113` + snapshot | pass (A, B) |
| I2 | P-16, D-091 | Preheader = preview text if set, else the body's text cut at 200 characters on a space (`preheaderOf`); then the zero-width spacer | snapshot | pass. The mockup hard-codes its preheader (`_gen/email.py:8`); FE-92 keeps `preheaderOf`, not the mock's text |
| I3 | S-034, D-148 | Footer: `sentBy()`, then "Don't want emails like this? Unsubscribe" to the per-recipient `unsubLink` (moved before the notice, 9a427cd), `FOOTER_NOTICE`, `BUILT_BY`, all verbatim; the text part carries the same lines | snapshot | pass |
| I4 | theme test | `fromName` is escaped wherever it's shown (footer, and B's letterhead if chosen) | `theme/index.test.ts:103-106` | B: FE-92 adds the letterhead to that test, and leaves the row out when `fromName` is blank, as drawn |
| I5 | H8, D-085 (3) | No `@font-face`, `@import`, CSS variables or non-PNG images; no web font loaded | none | pass (grep of both files: 0). Add a theme unit assertion in FE-92, since this phase touches the theme (H8's condition) |
| I6 | D-127, S-033 | The theme adds no image but the crest; officer images are only what S-033 allows | S-033 tests (FE-88) | pass |
| I7 | rendering | The stored body is inserted as is; the theme's `<style>` may restyle it (`!important` border colour only), never rewrite it, so preview, test and send stay byte-identical for one row | `test-send.ts` `themedFor` one chain | pass. The `!important` override changes colour only; cells with no inline border get the theme's 1 px border, as before FE-92 (`theme/index.ts` keeps it; the mockup dropped it) |
| I8 | a11y | `role="article"`, `lang`, layout tables `role="presentation"`, `color-scheme: light` | snapshot | pass |

**For the PM (B only):** the letterhead shows the sender name a third time and adds "via Postman" text; whether the text part gets a
letterhead line is unruled (today's text part has none).

## J. Sign-in, editor dialogs, S-033 states (S-132 UX-52, SA-50, 2026-11-01, mockups at ae3ba64)

Mockups `envelope/signin.html`, `editor.html`, `errors.html`. Sign-in tests: `apps/web/e2e/signin.spec.ts` (FE-83, 6f631a1);
editor dialogs: `apps/web/e2e/editor.spec.ts:255-337`; lazy editor: `apps/web/e2e-stack/sheet.spec.ts` (d5330d0).

| # | Decision | Invariant | Test today | SA-50 |
|---|---|---|---|---|
| J1 | J13, D-058 | Every sign-in answer keeps its meaning and its place (field error above the input, `role="alert"`, focus, `aria-invalid`); "contact us" is the configured contact URL | `signin.spec.ts:58-206` | pass: every pinned sentence is in `signin.html` |
| J2 | J13 | Busy buttons stay focusable with `aria-disabled` and send one request; no auto-submit; no `maxlength` on the code | `signin.spec.ts:113,144` | pass |
| J3 | J13 | Resend wait comes from the server, is the button's description, and its end is announced; an expiry the server didn't send isn't guessed | `signin.spec.ts:206,241` | pass |
| J4 | D-135 (1), D-136 (2) | Times on sign-in and in the session dialogs say SGT | `signin.spec.ts:152`, `session-timeout.spec.ts:55,93` | ruled: FE-84 changes copy and specs in one commit |
| J5 | PM change 2 | Resent and already-sent lines are visible and still announced once (one live region, not a visible copy plus an sr-only one) | `signin.spec.ts:234` | build check |
| J6 | PM change 3 | Code input not forced to capitals; the client still upper-cases before sending (`apps/web/src/auth/LoginPage.tsx:171`) | `signin.spec.ts:144` | pass |
| J7 | D-128, `RichTextEditor.tsx:585` | Link and image dialogs stay native modal `<dialog>`, Cancel/Escape return focus (text after a click, button after a key), nothing inserted | `editor.spec.ts:255-337` | pass (the static mock uses `role="dialog"` + inert `main`; the build keeps `<dialog>`) |
| J8 | D-121 (1), D-141 | Editor not fetched before first use; idle toolbar = live toolbar's labels and order, one Tab stop, same boxes (no shift); no `aria-pressed` or `aria-disabled` on the idle toolbar **except Insert field**, which shows its real state (unavailable with its reason when there's no checked file) with the same ARIA as the live button (D-141) | `sheet.spec.ts` | pass at c6120a6; re-check Insert field in FE-86 |
| J9 | SA-47 I3 | The client flags an image with the shared `isAllowedImageSrc` (https, exact host, no `data:`), not a host-only check, so it flags exactly what the server blocks; the dialog refuses `http:` (D-134 (4)) | FE-88, FE-85 | build check |
| J10 | D-067, D-134 (1) | A draft with a foreign image saves normally (saved line unchanged); the message is flagged with the D-134 (4) copy naming the host, and Send's reason is "Fix the flagged section first: Message." | FE-88 int test (save accepts and blocks), FE-85 e2e | build check (mockup's rejected-save redrawn per D-134 (4)) |

## SA-52 final invariants sweep (2026-11-03, S-132 + S-033; code at 634c01a, main tree at af36ae9 = 634c01a + docs only)

**Runs (mine, one at a time, announced to both engineers, nothing else running, all under `caffeinate -dims`; no retries configured, so
every pass is a first-run pass):**
- Stack e2e, `--workers=1`, vite on :3000 (proxy to api :3002) after clearing only `rl:*`: **57 passed, 0 failed, 2 skipped**
  (`s132-shots.spec.ts`, `screenshots.spec.ts`: opt-in screenshots), 3.6 min.
- Mocked web e2e: **62 passed, 5 skipped** (opt-in screenshots). Bundle: home JS 147.2 kB gzip, CSS 10.1 kB, fonts 75.1 kB; editor chunk 142.5 kB.
- Unit **712/712**; int **241 passed, 5 skipped** (own testkit containers, not the stack); lint and typecheck clean.

**Stack state:** api and worker images built 2026-11-01 23:46; checked inside both containers that they hold the latest server code
(FE-92 theme override, `every(keep)` from 501a08a, the `images_dropped` metric). Server code unchanged since (35078f9 is a comment).

| Rows | Shown by (all passed in the runs above) |
|---|---|
| A1-A12, B1-B4, C1-C18, D1-D8, E1-E6, E8-E10, F1-F4, D-121, D-127, D-128, D-129 | as SA-46, same specs and lines, all re-run here: `draft.spec.ts:31,128,140,175`; `send-focus.spec.ts:10`; `send.spec.ts:40,100,184,266,283,360,384,409`; `recipients.spec.ts:42,177,255`; `test-send.spec.ts:53,155,249,279`; `run-status.spec.ts:59,118,132,144,156`; `campaigns.spec.ts:22`; `forget.spec.ts:10`; `compose.spec.ts:15-151`; `ux-states.spec.ts:108,158` |
| B (S-132 review parts) | `review-parts.spec.ts:17` (1280 table, 320 stacked, no link fallback, axe); keep choice `recipients.spec.ts:177`, `ux-states.spec.ts:128` |
| E7, F5, H5, H10 | review checks, unchanged from SA-46 |
| H1, H2, H4 (home) | mocked bundle test (`e2e/editor.spec.ts:368`): home JS 147.2 kB < 150, editor chunk < 150 kB cap (D-133 (8)) |
| H3, H6 | `apps/api/src/app.test.ts`, `spa.test.ts` (unit) |
| H4 (campaign page), H11, H12 | `send.spec.ts:409` |
| H7 | `git diff --diff-filter=MD b106de5 HEAD -- apps/web/public/email/` empty at af36ae9 |
| H8, I5 | the full-document HTML snapshots (`packages/templating/src/theme/index.test.ts:24,30`): any `@font-face`, `@import`, `var(` or new image changes them |
| H9 | stack config runs every test with reduced motion |
| I1, I8 | `theme/index.test.ts:111` (masthead, crest, article label) and the snapshots `:24,30` (roles, `lang`, `color-scheme`) |
| I2 | `theme/index.test.ts:75,85,95` (preheader rules) and snapshots |
| I3 | `theme/index.test.ts:36,53,132` (text part, footer, "Sent via Postman") and snapshots |
| I4 | `theme/index.test.ts:101` (everything but the body escaped); B not chosen (D-136), so no letterhead |
| I6, I7 | `theme/index.test.ts:121` (stored table byte for byte, colour override only); S-033 rows below; `themedFor` is the one chain (`test-send.int.test.ts` row R test) |
| J1-J3 | `e2e/signin.spec.ts:58,85,113,149,186,211,249,259,271` |
| J4 | `signin.spec.ts:90,157,191`; `session-timeout.spec.ts:42,87`; stack `login.spec.ts:76` (SGT from the real server); `draft.spec.ts:140` (conflict banner and "Loaded the version saved at … SGT.") |
| J5 | `signin.spec.ts:242` (one `role=status`, lines visible) |
| J6 | `signin.spec.ts:149,179`; stack `login.spec.ts:9` (lower case with a space, accepted); `apps/api/src/auth.int.test.ts:90` |
| J7 | `e2e/editor.spec.ts:211,236,265,285,303` |
| J8 | stack `sheet.spec.ts:28,41,59,93,120` (idle Insert field the only `aria-disabled`, its description before and after wake, D-141; no shift) |
| J9 | `apps/web/src/editor/RichTextEditor.test.ts:16-26`; `e2e/editor.spec.ts:236` (http: refused); `packages/contracts/src/images.test.ts` |
| J10 | `apps/api/src/campaigns.int.test.ts:321-383` (saves, then blocks); stack `sheet.spec.ts:140` (flagged box idle and awake, flag, Send held, no request); `e2e/editor.spec.ts:348` |
| Errors (D-133 (2), (6), D-135 (3)) | `e2e/errors.spec.ts:15-69`; `session-timeout.spec.ts:112` |
| Session dialogs | `session-timeout.spec.ts:42-102` |

**S-033 (note `system-architect-s033.md` §8):**

| # | Shown by |
|---|---|
| I1 (no foreign `src` in any email) | `packages/templating/src/template.test.ts:137-159` (field value, whole `<img>` in a value, entities, repeated `src` both orders, self-closing); `test-send.int.test.ts:426` (test and preview); `packages/core/src/delivery/send.int.test.ts:125` (worker send) |
| I2 (saves, never tested or sent) | `campaigns.int.test.ts:336-383`; `test-send.int.test.ts:405,413`; `send.int.test.ts:298,306` |
| I3 (one predicate) | `packages/contracts/src/images.ts` used by core `blockers.ts`, `template.ts`, web `blockers.ts`, `RichTextEditor.tsx`, `flagged-image.ts` (review at SA-48/SA-51); `contracts/src/images.test.ts` |
| I4 (read as the browser does) | `packages/templating/src/images.test.ts:5,13`; `template.test.ts:143` |
| I5 (logs: host for T/N, count only for R) | `apps/worker/src/send.int.test.ts:150` (one count per chunk, no host or URL); T/N `logImageBlocker` (`apps/api/src/metrics.ts`) review check only |
| I6 (a new URL-loading tag extends the check) | review check: `XSS_EMAIL_OPTION` unchanged in this phase |
| Preview CSP (D-134 (6)) | `test-send.int.test.ts:330` (whole `img-src`) |

**Open:** none for S-132 or S-033. Two invariants stay review checks rather than tests: S-033 I5 for test/send logging and I6.

## K. P0 wave 1: unsubscribe, footer, run control (SA-56, 2026-11-03; UX-57 mockups at c14068b; SA-53/SA-54 as ruled in D-147)

Builders: fullstack-engineer-2 (K1-K12, FE-101/102/104), fullstack-engineer (K13-K22, FE-95/96/98). Notes:
`system-architect-wave1-suppression.md`, `system-architect-wave1-engine.md`. Main's pending ruling makes the page plain api-served HTML
with no JS (SA-53 answer to main); the rows below assume it.

**UX-57 drift (`unsubscribe.html`, `email.html` footer).** These pass on meaning, apart from four items:
- (a) The `invalid` card says "It may be out of date". Links never expire (SA-53 §3), so the sentence suggests something false. Suggest
  "It may be incomplete, or only part of it was copied." README row `invalid` also says "expired". Copy is ux-designer's and the PM's.
- (b) The masthead's "How to identify" is a `<button aria-expanded>`, which does nothing without JS. Build it as `<details><summary>`.
- (c) Form actions `/u/7kQ2xVb9[/reason|/resubscribe]` and the footer's `postman.gov.sg/u/…` are illustrative. The build uses
  `${APP_ORIGIN}/unsubscribe?t=…` for everything, and the forms carry `action=unsubscribe|reason|resubscribe`.
- (d) The `busy` and `resubscribing` states need JS. With plain HTML, the browser's own loading replaces them, and the focus moves
  (`h1 tabindex=-1`) become per-state `<title>`s, which UX-57 already has.

**Wave 2 note:** the scope sentence ("won't get more emails through Postman from the … team that sent this one") holds for the officer
scope only. When lists land (S-042/S-043), a list unsubscribe has list scope and scopes don't cross (ADR 0003 §6), so this copy must be
re-checked.

| # | Decision | Invariant | Test |
|---|---|---|---|
| K1 | SA-53 §4, RFC 8058 | A GET of `/unsubscribe?t=` never writes. Link scanners can open it safely | none yet (FE-102) |
| K2 | SA-53 §4, IE-47 | A POST of `/unsubscribe?t=` with `List-Unsubscribe=One-Click` (or any body without `action`) unsubscribes with no cookie, no CSRF header and no JS. 200, never a redirect; a repeat is 200 | none yet (FE-102) |
| K3 | SA-53 §4 | Every campaign email carries `List-Unsubscribe: <…/unsubscribe?t=…>` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`, with the same URL as the HTML and text footers. Test and OTP mail carry neither | none yet (FE-102; fake SES stores headers) |
| K4 | SA-53 §3 | The token holds no readable address. It decrypts only with a listed key id. A tampered or truncated token is `invalid`, and nothing logs its plaintext | none yet (`suppression/token.test.ts`) |
| K5 | SA-53 §5, ADR 0003 | Unsubscribe writes one active `('officer', owner)` suppression. Again is a no-op, with no second audit row | none yet |
| K6 | SA-53 §5 | Subscribe me back sets `lifted_at`; unsubscribing again makes a new row. Only the citizen can lift it | none yet |
| K7 | SA-53 §5, D-022 | The reason is optional and comes after unsubscribing. Codes are a closed set; `reason_detail` ≤ 500 characters and `other` only | none yet |
| K8 | SA-53 §6 | `rl:unsub:ip` limits page actions at 300/15 min. Invalid tokens are limited at 30/15 min. A valid one-click POST is never per-IP limited | none yet |
| K9 | SA-53 §5, §8.3 | Audit rows (`citizen.*`) hold no address | none yet |
| K10 | SA-53 §7, D-146 (c) | A test send refuses a blacklisted address per address before SES (400 `blacklisted`) | none yet (FE-100/101) |
| K11 | SA-53 §8, S-053 | Materialise writes blacklisted and unsubscribed rows as `skipped_*` with `chunk_no = -1`, counted on the shards. `chunk_count` = ceil(`queued_count`/C) | none yet (FE-101) |
| K12 | SA-53 §4, I4 | The page escapes `senderName` (the officer's free text) and never shows the recipient's address | none yet (FE-104) |
| K13 | SA-54 §3.2, S-055 | No SES call for a run later than 5 s after `stopped_at` (p95 over 20 stack cycles, none > 15 s) | none yet (FE-95 `stop` stack spec). Today: `send.int.test.ts` "a run %s mid-chunk" (FE-94) |
| K14 | SA-54 §3.2 | Once the run isn't `running`, every row the result write would put back to `queued` becomes `unsent`. No `queued` row survives a finished stop | FE-94's mid-chunk test changes from `queued` to `unsent` by design |
| K15 | SA-54 §3.3 | The stop job sets `finished_at` only when nothing is `queued` or `sending`. Expired leases become `unconfirmed`. The reconciler re-adds a lost stop job. A stopped run never becomes `done` | `reconcile.int.test.ts` "is left alone" and `send.int.test.ts` "is never finished" (FE-94) change by design |
| K16 | SA-54 §4, D-022 | Resume makes a retry run over `unsent` + `failed` only, never `unconfirmed`, and re-checks the blacklist and suppressions. It is refused while stopping and after redaction | none yet |
| K17 | SA-54 §4 | A stopped or halted run never resumes unasked: only the resume route creates a retry run | none yet |
| K18 | SA-54 §5, D-146 | Halt at H > 10 and H × 20 > S since the run's baseline (5%, D-147 (5)). `OnAccountSuppressionList` bounces are left out of H | none yet |
| K19 | SA-54 §3.1, Q-E1 | Stop while materialising is 409. Stop and Resume are owner-only and CSRF-checked, and audited | none yet |
| K20 | SA-54 §6 | The report streams from the reader in keyset pages and includes `skipped_*` rows. Every cell goes through `csvCell`. After redaction it's 410 | none yet (FE-96) |
| K21 | SA-54 §7 | Redaction deletes `deliveries` and `import_rows` only, 30 days after the latest run's `finished_at` (stopped included). Never `suppressions` or `email_blacklist` | none yet |
| K22 | SA-54 §2 | The status page shows each run state as the SA-54 table says (Starting, Sending, Stopping, Stopped, Halted, Sent). `phaseOf` no longer maps stopped or halted to Sending | `run-status.spec.ts` (FE-98) |
| K23 | D-148, FE-104 | The page has no script and no inline style (CSP `default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`). "Tell us more" is hidden by CSS `:has()` inside `@supports`, so a browser without `:has()` always shows it: it fails open and needs no JS | `unsubscribe.int.test.ts` (greps for inline style and script) |
| K24 | FE-104 | A Redis or DB failure never shows the citizen JSON. Each action fails to its own page (`error`, `reason-failed` keeping the text, `back-failed`); one-click gets a 500 in text; logs carry no error object | `unsubscribe.int.test.ts` "Redis down", "database down" |

## SA-58 sweep at 063a81d (P0 wave 1 closing run, 2026-11-17)

**Runs (fullstack-engineer's, `docs/rewrite/notes/fullstack-engineer-wave1-closing-run.md`, all at 063a81d, images rebuilt at it):**
lint and typecheck clean; unit **736/736**; int **295 passed, 5 skipped**; mocked web e2e **91 passed, 5 skipped**; stack e2e
`--workers=1` **59 passed, 0 failed, 2 skipped**; D-075 budgets pass (home JS 147.2 kB, CSS 10.2 kB, fonts 75.1 kB, editor chunk
142.5 kB). Skips are opt-in only (`MATERIALISE_1M`, `SPIKE`, `SCREENSHOTS`). No retries are configured (`apps/web/playwright.config.ts`,
`playwright.stack.config.ts`, vitest), so every pass below is a first-run pass in that run. I ran nothing.

**Before the gate run:** a mis-invoked 7-worker run at 752e0ed (void) found a real bug: Stop could 500 with `deadlock detected`
(`stop.spec.ts:52`). Fixed in 063a81d (campaign lock `FOR NO KEY UPDATE` in `lockLatest`, `haltIfOver`, `redact`; lock order unchanged;
I read the diff: it still serialises Stop, halt, Resume and redaction). New test `control.int.test.ts:92` reproduces the cycle (40P01
before). The void run's other three failures (`send.spec.ts:40`, `sheet.spec.ts:120`, `test-send.spec.ts:53`) passed at 1 worker; their
cause wasn't confirmed from traces (overwritten). Stop latencies weren't recorded in the results file; the test's own asserts (19 of 20
≤ 5 s, none > 15 s, no duplicates) passed. FE-96's 1M report export was not run.

**Old rows (A-J, S-033).** Same specs and lines as SA-52, re-checked at HEAD: the cited stack and mocked specs changed since af36ae9
only in `send.spec.ts:66` (C3 copy, D-148) and `run-status.spec.ts` (Waiting to send); their line anchors are unchanged. Changes in standing:
- **E7** was "no test": now `apps/web/e2e/run-status.spec.ts:62,82,91` (5 s while Sending, 60 s after Sent, none after 24 h, hidden tab,
  Stopping 5 s then 60 s).
- **F5** is superseded for Stop (D-146, D-148 put Stop in); duplicate, help link and bounce guide stay out (review check).
- **C3** `send.spec.ts:66` "Emails already sent can't be taken back. You can stop the rest."; **I3** footer order `theme/index.test.ts:36,53`.
- `apps/api/src/test-send.int.test.ts` grew by 35 lines: preview CSP `:353` (was `:330`); S-033 I2 `:440,448` (was `:405,413`); S-033 I1
  test and preview `:461` (was `:426`). Worker row R is now `packages/core/src/delivery/send.int.test.ts:153`.

| Row | Shown by | Result |
|---|---|---|
| A1-A12, B1-B4, C1-C18, D1-D8, E1-E6, E8-E10, F1-F4, D-121, D-127..D-129 | as SA-52 | pass |
| E7 | mocked `e2e/run-status.spec.ts:62,82,91` | pass |
| H1-H12, I1-I8, J1-J10, S-033 I1-I4, preview CSP | as SA-52 (H5, H7, H10, F5, S-033 I5/I6 review checks) | pass |
| K1 GET never writes | `apps/api/src/unsubscribe.int.test.ts:62` (GET twice with a scanner query, `active()` empty) | pass |
| K2 one-click, no cookie/CSRF/JS, 200, repeat 200 | `unsubscribe.int.test.ts:77`; mocked `e2e/unsubscribe.spec.ts:49` (JS off) | pass |
| K3 headers on campaign mail, same URL as footers | `packages/core/src/delivery/send.int.test.ts:124`; `providers/mail.test.ts:86` | pass; negative half is a gap (G1) |
| K4 opaque token, key ids, tampered is invalid | `packages/core/src/suppression/token.test.ts:11,20,26,41`; `unsubscribe.int.test.ts:108` | pass; "nothing logs plaintext" review check (R1) |
| K5 one active officer row, repeat no audit | `packages/core/src/suppression/index.int.test.ts:38` | pass |
| K6 lift, unsubscribe again = new row | `suppression/index.int.test.ts:66`; `unsubscribe.int.test.ts:90` | pass; "only the citizen lifts" review check (no officer route) |
| K7 reason after, closed codes, ≤ 500, `other` only | `suppression/index.int.test.ts:53` (DB checks); `unsubscribe.int.test.ts:90,163`; mocked `unsubscribe.spec.ts:63` | pass |
| K8 300/15 min page actions, 30 invalid, one-click never limited | `unsubscribe.int.test.ts:108,124` (300 seeded in the counter, not sent) | pass |
| K9 audit rows hold no address | `suppression/index.int.test.ts:38,66` (exact `details`) | pass |
| K10 blacklisted test address refused before SES | `apps/api/src/test-send.int.test.ts:187,203` | pass |
| K11 `skipped_*`, `chunk_no = -1`, shards, `chunk_count` | `packages/core/src/delivery/materialise.int.test.ts:151,175`; `packages/core/src/recipients/skip.int.test.ts:27` | pass |
| K12 sender escaped, no address | `unsubscribe.int.test.ts:136` | pass |
| K13 no SES call > 5 s after Stop (19/20, none > 15 s) | stack `apps/web/e2e-stack/stop.spec.ts:52` (20 cycles × 5,000), `:69` (2 s SES); no deadlock `control.int.test.ts:92` | pass |
| K14 not running → `unsent`, no `queued` survives | `delivery/send.int.test.ts:185,200`; `control.int.test.ts:111` | pass |
| K15 `finished_at` only when empty; leases `unconfirmed`; lost stop job re-added; never `done` | `control.int.test.ts:111,134`; `reconcile.int.test.ts:101`; `delivery/send.int.test.ts:215` | pass |
| K16 Resume: `unsent` + `failed` only, re-checks suppression; refused while stopping and after redaction | `control.int.test.ts:173,196,235`; `apps/api/src/run.int.test.ts:142`; `apps/worker/src/send.int.test.ts:239` (exactly one email each) | pass |
| K17 never resumes unasked | `reconcile.int.test.ts:101` (never probed, re-chunked or finished); `apps/worker/src/send.int.test.ts:220` | pass |
| K18 halt at H > 10 and 20H > S from baseline; account-list bounces out | `control.int.test.ts:142,155`; `delivery/events.int.test.ts:190`; `reconcile.int.test.ts:120`; `apps/worker/src/events.int.test.ts:96` | pass |
| K19 Stop 409 while materialising; owner-only; CSRF; audited | `control.int.test.ts:72,82,173`; `run.int.test.ts:132`; CSRF by the shared middleware `apps/api/src/app.test.ts:158` | pass |
| K20 report: keyset pages, `skipped_*`, `csvCell`, 410 | `run.int.test.ts:157` (4 rows, skipped row, `'=cmd` escaped, 410); `delivery/report.test.ts:26` | pass; paging past `PAGE` (G2) |
| K21 redaction: rows only, 30 days after `finished_at`, keeps suppressions and blacklist | `packages/core/src/delivery/retention.int.test.ts:56,82,97`; schedule `apps/worker/src/jobs.int.test.ts:104` | pass; keep-half is a gap (G3) |
| K22 status page run states | `apps/web/src/campaigns/RunStatus.test.ts:82,92,103`; mocked `e2e/run-control.spec.ts:97-280` | pass |
| K23 no script or inline style; strict CSP; `:has()` fails open | `unsubscribe.int.test.ts:62` (`default-src 'none'`, no `script-src`), `:136`; mocked `unsubscribe.spec.ts:33` (14 states, no CSP errors under the ruled CSP), `:63` | pass; full header string not pinned server-side (G4) |
| K24 Redis or DB down: pages, never JSON | `unsubscribe.int.test.ts:194,208` | pass; "logs carry no error object" review check (R2) |
| S-063 blacklist from hard bounce and complaint | `delivery/events.int.test.ts:145`; `delivery/events.test.ts:30,36,41` | pass |
| S-062 weekly digest | `packages/core/src/delivery/digest.int.test.ts:54,81` | pass |

**Gaps (no test):**
- G1 (K3): nothing asserts test or OTP mail carry no `List-Unsubscribe`. `test-send.int.test.ts:128-129` checks only the
  `/unsubscribe/test` link; today it holds because `packages/core/src/delivery/send.ts:189` is the only caller of
  `listUnsubscribeHeaders`. Fix: assert no headers on the test mail and on an OTP mail.
- G2 (K20): `run.int.test.ts:157` has 4 rows; `PAGE = 10_000` (`packages/core/src/delivery/report.ts:12`) is never crossed, so the
  keyset step (`report.ts:125`) is untested. `csvCell` is shown on one cell (`'=cmd`). Fix: a report over > 1 page (or a test-only
  page size) asserting every row once, in order.
- G3 (K21): `retention.int.test.ts:56` doesn't count `suppressions` or `email_blacklist` after redaction (only the comment at
  `retention.ts:28`). Fix: two asserts that both are unchanged.
- G4 (K23): the server's full CSP header isn't compared with the ruled string; the mocked spec copies it (`unsubscribe.spec.ts:13`).
  Fix: `toBe(CSP)` in `unsubscribe.int.test.ts:62`.

**Review checks (not testable as written, both int suites log silently):**
- R1 (K4): no log line takes the token or address: the only log in `apps/api/src/unsubscribe.ts:43` logs `errName` and `errCode`.
- R2 (K24): same line, no error object.

**Result at 063a81d:** fail 0. Gaps 4 (G1-G4), each the untested half of a row whose main behaviour passes (K3, K20, K21, K23).
Every other row above passes. Review checks, not tests: F5, H5, H7, H10, S-033 I5 and I6 (as SA-52), plus R1, R2 and K6's "only the
citizen lifts". E7 is no longer a review check. Gaps sent to fullstack-engineer and `main`; whether they block wave 1 is the PM's call.

### SA-58 add-on: 063a81d lock review and the void run's UI failures

| Item | Result | Where | Note |
|---|---|---|---|
| Stop, halt, Resume, redaction still exclusive | pass | `control.ts:34`, `:79`; `retention.ts:41`; send-start `campaigns/send.ts:31` (FOR UPDATE) | FOR NO KEY UPDATE conflicts with itself and FOR UPDATE, only lets KEY SHARE (FK checks) through. D-149 (6): redaction marks `redacted_at` under the lock (`retention.ts:41-45`), Resume reads it under the same lock and refuses (`control.int.test.ts:173`). Minor: `retention.int.test.ts:87` stands in for Resume with FOR UPDATE, not the lock Resume takes now |
| No path in the old (run, then campaign) order | fail, minor, predates 063a81d | `delivery/send.ts:283-290` `finishRun`; `materialise.ts:126-130` (nobody left) | Both lock the run, then update the campaign; Stop and halt lock the campaign, then the run. A deadlock at the moment a run finishes aborts one side: Stop 500 then 409 on Try again; halt re-done by the reconciler; finish or materialise retried. Nothing lost or sent twice. Fix: lock the campaign first in both. Scope sent to `main` |
| `send.spec.ts:52` (From reason) on the void run | contention | `FromSection.tsx:78-80`; helper `send.spec.ts:30` | From stays open, with its own alert, when a save fails: correct. The helper never checks From closed, so a slow or failed save showed 22 lines later. Hardening only |
| `sheet.spec.ts:120` (toolbar moved 20 px) | contention, likely | `sheet.spec.ts:127-132` | Idle boxes measured right after `body.waitFor()`, before the page has settled; a line arriving above the sheet shifts it, not the wake. Hardening: wait for the page to settle before measuring |
| `test-send.spec.ts:70` (empty preview) | contention | | Empty = still loading; a failed preview shows the D-128 (3) note, and no row change precedes it |

### SA-58 re-check: D-152 batch (27f5499, 362d0a4, d2359fc; results 37c3cde)

Author's runs at d2359fc: lint, typecheck, unit 736, int **298 passed, 5 skipped**; stack `send.spec.ts` + `sheet.spec.ts` 14 passed,
`sheet.spec.ts --repeat-each=10` 60 passed; `MATERIALISE_1M` 13.9 s; `REPORT_1M` 1M rows, 47.9 s, api RSS +10.2 MB. I read the diffs.

| Item | Result | Where | Note |
|---|---|---|---|
| Lock order (27f5499) | pass | `delivery/send.ts` `finishRun`; `materialise.ts` last transaction; `control.int.test.ts` "D-152: campaign before run" (two) | Both take the campaign FOR NO KEY UPDATE before the run. Every path is now campaign, run, deliveries. The tests hold Stop's locks on one connection against the real `finishRun` and `materialise`; they failed with 40P01 before the fix (author) |
| G1 (K3) | pass | `apps/api/src/auth.int.test.ts` sign-in code; `test-send.int.test.ts` every test mail | `buildEmail` of the captured mail has no `Headers`. A fair proxy: `buildEmail` adds headers only when the mail carries them |
| G2 (K20) | pass | `apps/api/src/run.int.test.ts` "report.csv past one page"; on demand `e2e-stack/report-1m.spec.ts` (3f3eb7e) | Routine: 20,001 rows numbered 2..40,002 step 2, exact sequence, so the keyset (not an offset) crosses two page boundaries. 1M: every row once, in order, first byte 18-115 ms |
| G3 (K21) | pass | `packages/core/src/delivery/retention.int.test.ts` first test | The redacted campaign's suppression and a blacklist row are unchanged after redaction |
| G4 (K23) | pass | `apps/api/src/unsubscribe.int.test.ts` first test | Whole CSP `toBe` the ruled string |
| Resume stand-in | pass | `retention.int.test.ts` "a Resume racing the night" | Takes FOR NO KEY UPDATE, the lock Resume takes |
| Hardening (d2359fc) | pass | `send.spec.ts` `readyCampaign`; `sheet.spec.ts` toolbar test | From closed before moving on; Send visible and fonts ready before the idle measure |
| Full stack run at the final code | pass (49849e0) | | 27f5499 changes `packages/core` (every run's finish, materialise's end), which `stop.spec.ts`, `run-status.spec.ts` and `send.spec.ts` go through. D-144 (4) and the sweep need one clean full stack run; the last was at 063a81d. Requested from fullstack-engineer at d2359fc |

**Gaps G1-G4: closed.**

**SA-58 closed at d2359fc (code; docs since).** Final full stack run (fullstack-engineer, 49849e0, approved by the PM): images carry
27f5499; stack **59 passed, 0 failed, 3 skipped** (opt-in `screenshots`, `s132-shots`, `report-1m`), 1 worker, first run, no
retries; mocked e2e **91 passed, 5 skipped**; int 298 passed, 5 skipped; unit 736; budgets unchanged. Stop (K13) `stop.spec.ts:52`:
p95 192 ms, max 209 ms over 20 cycles; `:69` with a 2 s SES 1,693 ms. Every invariant in A-K passes; fail 0, gap 0. Review checks,
not tests: F5, H5, H7, H10, S-033 I5 and I6, R1, R2 and K6's "only the citizen lifts".

**After closing (9650540, test only):** `apps/web/e2e-stack/unsubscribe.spec.ts` adds an end-to-end proof through the real send route,
worker and fake SES of K2 (one-click POST, no cookie, 200), K3 (both headers, footer link the same URL) and K11 with S-053 (the same
officer's next campaign skips the address, report "Skipped: unsubscribed", the other recipient still mailed). Author's run with
`send.spec.ts`, 1 worker: 9 passed, first run. Reviewed: pass. The local link is http because compose leaves `APP_ORIGIN` at its
default; production requires https (`packages/core/src/config.ts:117`). The SA-58 result above is unchanged.

## L. P0 wave 2: lists, schedule, progress, API keys, transactional (SA-63, 2026-11-19; SA-59..SA-61 as ruled in D-155)

Builders: fullstack-engineer-2 (L1-L10, FE-114/116), fullstack-engineer (L11-L18b, FE-107/110), fullstack-engineer-3 (L19-L27,
FE-108; migration `0014`, D-154). Notes: `system-architect-wave2-lists.md` (4affc0b), `system-architect-wave2-schedule.md`
(bfce478), `system-architect-wave2-api.md` (cc43c77). One lock order on every path: flip lock `(4002, campaign)`, campaign, list,
run, deliveries (D-155 (2)).

**Mockup drift (UX-62 at 7e50e11, UX-63 at b708439 + 7e50e11, UX-64 at 585fd02 + 7e50e11).** All sent to ux-designer and `main`
and applied in 7e50e11: remove mode drawn; repeated rows keep the first; `list-changed`, `delete-list-busy`, reload-safe
`applying`; new and dropped columns; `reschedule-too-late`; `not_scheduled` lands on the draft (README); Starting by itself once the
time passes (README); "Contacts" label; "Never" for Last used; label and contact limits. **K's wave 2 note is closed:** D-155 Q-L1
keeps the D-148 (2) sentence for both scopes.

| # | Decision | Invariant | Test |
|---|---|---|---|
| L1 | SA-59 §6 | A list upload never inserts, updates or lifts a `suppressions` row; an unsubscribed member re-added by add or replace is still `skipped_unsubscribed` at the next send | none yet (FE-114) |
| L2 | SA-59 §8 | A list campaign's link writes `('list', mailing_list_id)`; a CSV campaign's writes `('officer', owner)` | CSV half: `delivery/send.int.test.ts:141`; list half none yet |
| L3 | SA-59 §7, ADR 0003 §6 | Review, materialise and Resume of a list campaign skip the same addresses; scopes don't cross either way | list-scope-doesn't-skip-CSV half: f1d8b15; rest none yet |
| L4 | SA-59 §6 | A snapshot is wholly before or after a concurrent apply; a Send during a long apply doesn't wait; delete behind an apply past the lock timeout is 409 `list_busy` | none yet (two-connection) |
| L5 | SA-59 §7, D-155 Q-L3 | Members changed after the start don't change who the run sends to or who Resume retries | none yet |
| L6 | SA-59 §8 | Delete is 409 while a campaign using the list is scheduled or sending; a delete racing a send never leaves a sending campaign on a deleted list; deleting keeps the list's suppressions | `lists/lists.int.test.ts` (send race, two connections; 753ac14), `lists/campaign.int.test.ts` (scheduled start race; 5842ea2) |
| L7 | SA-59 §6 | Apply refuses a diff computed against an older list version (`list_changed`) | none yet |
| L8 | SA-59 §5 | Another officer's list is 404 on every route, including `target` and Review | none yet |
| L9 | SA-59 §6-§7 | A 1M replace and a 1M snapshot finish inside worker-jobs' timeouts; Review and will-receive over 1M members inside the api's 30 s | none yet (FE-114 measures) |
| L10 | SA-59 §6, D-155 Q-L4 | The diff's result count equals the member count after that mode; add merges (a paste blanks nothing), replace is exact; an unchanged member is not rewritten | none yet |
| L11 | SA-60 §3 | A scheduled campaign starts within 15 s of its time, also after a Redis flush plus worker restart | none yet (FE-107) |
| L12 | SA-60 §4 | Cancel or reschedule racing the start ends in one state, never a deadlock | none yet (two-connection) |
| L13 | SA-60 §4 | Cancel returns the campaign to `draft`, `scheduled_at` NULL, version unchanged | none yet |
| L14 | SA-60 §5 | A time in the past (database clock), without an offset, or over 1 year ahead is refused | none yet |
| L15 | SA-60 §4, D-153 (c) | An unsubscribe or blacklisting after scheduling and before the start skips the recipient | send-started half: a57377a; scheduled half none yet |
| L16 | SA-60 §4 | No run exists while scheduled; the run's `created_at` is the start; `scheduled_at` stays after the start | none yet |
| L17 | SA-60 §7 | The status page never shows a sent count or "Sent" before a run response says so | none yet |
| L18 | SA-60 §7, D-155 (3) | The run status read never touches `deliveries`; Failed = failed + rejected; Total = recipient_count − skipped | none yet |
| L18a | SA-60 §3 | Overlapping poll ticks start a campaign once; a lock-timeout start is retried next tick; re-upserting cron schedulers doesn't fire them | none yet |
| L18b | SA-60 §3 | With `SEND_STARTS_PAUSED` on, the poller starts nothing and the reconciler re-adds no send chunks | none yet |
| L19 | SA-61 §3 | A key is shown once; only its SHA-256 is stored; no log, audit row, cache or later response holds it | none yet (FE-108) |
| L20 | SA-61 §3.1 | A deleted, expired or wrong key, or a disabled officer's, is 401 on the next request | none yet |
| L21 | SA-61 §3.2, §4.4 | Another officer's key is 404; another officer's email is 404 and absent from the list | none yet |
| L22 | SA-61 §4.8 | Every legacy fixture passes (status, code, pinned messages, stored row); attachments are 403 (D-155 Q-A1) | none yet |
| L23 | SA-61 §4.2 | A blacklisted main recipient is never sent to; a blacklisted cc/bcc is dropped and not returned | none yet |
| L24 | SA-61 §4.5 | One idempotency key never produces two accepted SES calls, including across a Redis failover and concurrent replays | none yet |
| L25 | SA-61 §4.6 | Over the officer's per-second limit is 429 with no row | none yet |
| L26 | SA-61 §4.7 | Transactional mail takes 1 + cc + bcc tokens from `rl:ses:other` only, never campaign capacity, and carries no `List-Unsubscribe` | none yet |
| L26a | SA-61 §4.5 | A send that dies mid-way never wedges its key (Unconfirmed after 60 s); a late real result replaces Unconfirmed | none yet |
| L26b | SA-61 §4.1 | A file part is refused without being buffered | none yet |
| L26c | SA-61 §4.7 | An api `SendEmail` hitting the 10 s request timeout is `ambiguous` | none yet |
| L27 | SA-61 §4.10 | Subject and body are gone from rows older than 30 days; addresses stay (D-155 Q-A3) | none yet |

## SA-64 sweep (P0 wave 2 closing run, 2026-11-20; code at 0a377a7; result: pass)

Stack rebuilt from 0a377a7 (`pnpm run setup`; api image checked for 85a1fd2's `MAX_FILE_BYTES`, worker for `scheduled_overdue`);
0bbc707 landed during the run and is docs only. Only `rl:*` keys cleared. Everything under `caffeinate -dims`, one worker,
the built app served by the api (`WEB_URL=http://localhost:3000`).

| Gate | Result |
|---|---|
| Lint, typecheck | pass |
| Unit | 852/852 |
| Integration | 439 passed, 6 skipped (opt-in: `SPIKE` ×4, `MATERIALISE_1M`, `LISTS_1M`) |
| Mocked e2e | 116 passed, 5 skipped (opt-in shots) |
| Stack e2e | 60 passed, 3 skipped (opt-in shots), 2 failed; both test-only, causes below. After the fixes (bba8846, bc5834a), both specs rerun alone: 5/5 passed (review-parts and all of ux-states) |
| `LISTS_1M` alone (L9) | pass, 28.7 s: diff 1M×1M 1.6 s, replace apply 12.7 s, snapshot 2.8 s, Review count 1.5 s, will-receive 0.19 s, test-send next row 0.54 s |

Failures, with causes named before any rerun counts:
1. `e2e-stack/review-parts.spec.ts:59` expects "clinic missing."; ReviewPanel says "clinic not in your file. …" since
   1e68c99/c99ed4f (UX-65/66 copy). Stale spec. Fixed in bba8846 (fullstack-engineer-2).
2. `e2e-stack/ux-states.spec.ts:72` "Saving your changes…": the spec fills the Subject, then installs the PUT hold; the
   1 s autosave (`useDraftSave` `DEBOUNCE_MS`) went out unheld late in the loaded run, so nothing was pending when the
   dialog opened. Passed alone (diagnostic, 5.7 s). Test race. Fixed in bc5834a: hold before the fill (fullstack-engineer-3).

Every invariant shown by a passing test in this sweep:

| # | Passing test |
|---|---|
| L1 | `core/lists/lists.int` "uploads never resubscribe … (L1)" |
| L2 | `core/delivery/send.int` "S-070: every campaign email has its own unsubscribe link …" (officer) and "S-043: a list campaign's links unsubscribe from the list … (L2)" |
| L3 | `core/lists/campaign.int` "Review, the send, materialise and Resume skip the list's unsubscribes, not the officer's … (L3, L5)"; `core/suppression/index.int` "a list-scope unsubscribe is its own row …" and `core/recipients/skip.int` (f1d8b15) |
| L4 | `core/lists/lists.int` "a delete waiting on an apply past the lock timeout is list_busy; a send during the apply does not wait (L4)" |
| L5 | `core/lists/campaign.int` (as L3) |
| L6 | `core/lists/lists.int` "a delete racing a send … (L6, two connections)"; `core/lists/campaign.int` "a delete racing the scheduled start … (L6, scheduled)" |
| L7 | `core/lists/lists.int` "apply refuses a diff computed against an older list (L7) …" |
| L8 | `api/lists.int` "another officer's list is the same 404 … (L8)" |
| L9 | `core/lists/lists.int` "1M members: timed" (`LISTS_1M`, above) |
| L10 | `core/lists/lists.int` "the diff counts each mode … (L10)" and "add merges …" |
| L11 | `web/e2e-stack/schedule.spec` "schedule for the next minute … (L11)" (real worker); `api/send.int` "the poller starts a due campaign once … (L11, L16)" |
| L12 | `api/send.int` "cancel / reschedule racing the start ends in exactly one state, no deadlock (L12)" |
| L13 | `api/send.int` "reschedule and cancel: only while scheduled … (L13)" |
| L14 | `api/send.int` "schedule: every Send-now check first, then the time … (L14, L16)" (offset required, past, over a year) |
| L15 | `api/send.int` "an unsubscribe after scheduling and before the start skips that recipient (L15)"; a57377a's send-start pin |
| L16 | `api/send.int` (as L11, L14) |
| L17 | `web/campaigns/RunStatus.test` "Starting while materialising … Sending with nothing done yet" (052d7d1) |
| L18 | `api/run.int` "the read never touches deliveries (E15)"; `web/campaigns/RunStatus.test` "Failed is failed + rejected; skipped rows are out of the table and the Total …" |
| L18a | `api/send.int` "overlapping ticks start a campaign once (L18a)" and "a start held by a lock past 5 s is skipped and taken next tick (L18a)"; `worker/jobs.int` (schedulers keep their next run across re-upserts) |
| L18b | `api/send.int` "SEND_STARTS_PAUSED starts nothing … (L18b)"; `core/delivery/reconcile.int` "SEND_STARTS_PAUSED: … no send chunk is re-added" |
| L19 | `api/api-keys.int` "create returns the key once … (L19)"; `web/e2e/api-keys.spec` "the key shown once … (L19)" |
| L20 | `api/api-keys.int` "delete is soft … (L20)" and "malformed, unknown, wrong-secret, expired and disabled-officer keys are the same 401 (L20)"; `api/transactional.int` #20 |
| L21 | `api/api-keys.int` "another officer's key is 404 … (L21)"; `api/transactional.int` "another officer's rows are not listed (L21)", "404 for another officer's message (L21)" |
| L22 | `api/transactional.int`, fixtures #1-#20 from the legacy test file, all passing |
| L23 | `api/transactional.int` "#12 a blacklisted recipient is 400 …" and "#12b L23 …" |
| L24 | `api/transactional.int` "Idempotency-Key (…; L24, L26a)"; `core/transactional/index.int` "many concurrent first requests with one key: one row, one send (L24)" |
| L25 | `api/transactional.int` "#17 over the per-officer limit is 429 with no row … (L25)" |
| L26 | `api/transactional.int` "#20 L26: no List-Unsubscribe header …"; `core/providers/mail.int` "takes n tokens from both buckets at once" and "sends cc and bcc …" (3 tokens a send) |
| L26a | `api/transactional.int` "a send stuck over 60 s reads as Unconfirmed (500); its late result still wins (L26a)" |
| L26b | `api/transactional.int` "#11/#13/#14 any attachment is 403 …" and "#14 one file of 10 MB or more is legacy's 413 …" |
| L26c | `core/providers/mail.int` "L26c: the default client gives up on a hung SendEmail after 10 s, classified ambiguous" |
| L27 | `core/transactional/index.int` "redactBodies (…; L27)" |
