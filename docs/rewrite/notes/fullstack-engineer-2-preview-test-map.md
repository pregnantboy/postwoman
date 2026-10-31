# FE-77: state map of the Preview and test dialog (no code)

fullstack-engineer-2, 2026-10-31, branch `build/redesign` at fc61be6. Sources: `docs/rewrite/ux/redesign/envelope/preview-test.html`
(16 states in `<meta name="states">`), its README section UX-43g, `apps/web/DESIGN.md` (campaign page v4, Test dialog),
`apps/web/src/campaigns/TestDialog.tsx`, `Preview.tsx`, `packages/core/src/campaigns/test-send.ts`, `packages/contracts/src/{test-send,email,recipients}.ts`,
and the old dialog's map (`fullstack-engineer-2-redesign-states.md` §1). Decisions: D-083, D-084, D-086, D-102 (10), D-106, D-110 (3c), D-117 (4)(8), D-119.

**Shape of the build (FE-78).** One Radix Dialog, opened by hash `#preview`. Left: the row picker over the letter preview, which is
`Preview.tsx`'s sandboxed iframe (`/preview.html?rowNo=`, S4), never HTML drawn in the page as the mockup does. Right: "Send a test to me",
TestDialog's address form and result notes. The first row comes from `GET /preview` (its `row`), as `Preview.tsx:40` already does; the
rows API is only for Previous, Next and Find.

**APIs used.** `GET /api/campaigns/:id/preview?rowNo=` (`EmailPreview`, 409 `template_invalid`, 404 `row_not_found`);
`GET …/preview.html?rowNo=`; `GET …/recipients/rows?after|before=<rowNo>&limit=1` and `?q=&limit=20` (`RecipientRowsPage`);
`POST …/test-send` (`TestSendResult`; 400 `invalid_email` / `not_allowlisted` with `fields`; 409 `version_conflict`, `test_blocked`,
`not_editable`; 429 `rate_limited`). Page state from `useDraft()`: `recipients.state.ready`, `recipients.review.counts.willReceive`,
`draft.lastTest`, `draft.officerEmail`, and `blockersFor()` for the gating.

## 1. The 16 mockup states

| State | Trigger | Backing (API response or client state) | Existing code | Test today |
|---|---|---|---|---|
| loading | Dialog opens with a ready file | `GET /preview` in flight; client `preview === null`. "Loading the first recipient…", skeleton sheet, Next hidden, Send test aria-disabled with "Loading the first recipient." | `Preview.tsx:78` (blank box); `TestDialog.tsx:387` (copy) | none |
| ready | `GET /preview` 200 with `row` | `EmailPreview.row` = first receiving row; total = `review.counts.willReceive`. "Row 2 of 4,812, tan.ah.kow@example.com"; Previous aria-disabled at the first; "Send test of row 2"; address 1 from storage, else `draft.officerEmail` | `Preview.tsx:35-47,80-105`; `TestDialog.tsx:46,62` | stack `test-send.spec.ts:55-62` |
| multi | "Add another address" | client: `addresses[]`, up to 5; "Remove" per extra; primary "Send test of row 2 to 3 addresses" | `TestDialog.tsx:154-207` | stack `test-send.spec.ts:65-66` |
| find | Find with matches | `GET rows?q=` 200, filtered to `receives`; **new behaviour:** the first match is used at once ("2 recipients match "q". Using row 3."), each match a toggle button `aria-pressed` ("Row 3, lim.mei@example.com"); Previous enabled. Match is exact address (case-insensitive, `recipient_normalised`) or row number | `TestDialog.tsx:330-345` (list of "Use row" buttons, no auto-pick) | stack `test-send.spec.ts:74-79` (changes by design) |
| nomatch | Find, no receiving match | `GET rows?q=` 200 with no `receives` rows. "No recipient matches "q". Check the spelling, or enter a row number." | `TestDialog.tsx:430` | none |
| invalid | Submit with a bad or empty address | client check (`isEmail`). Error above the field, aria-invalid, focus to first | `TestDialog.tsx:71-78` | stack `test-send.spec.ts:67-70` |
| sending | Submit passes the check | `POST test-send` in flight. "Sending test…" with spinner, aria-disabled; Add hidden | `TestDialog.tsx:223-226` | none |
| sent | 2xx, `failed` empty | `TestSendResult`; ok note "Test sent to … at 10:53 am SGT, using row 2 (…)." + junk-folder line, takes focus; button becomes secondary "Send another test"; `setLastTest()` updates the page | `TestDialog.tsx:87-89,240-255` | stack `test-send.spec.ts:81-89` |
| partial | 2xx, `failed` non-empty | as sent, plus "We couldn't send it to X. Check the address and try again."; primary stays "Send test of row 2 to 3 addresses" | `TestDialog.tsx:247-251` | none |
| failed | 5xx, network, any other error | client `result.kind = 'error'`. "We couldn't send the test" / "Nothing was sent. Try again…contact us." | `TestDialog.tsx:136-146` | none |
| rate | 429 `rate_limited`, `used < 20` | `TestRateLimitedBody.used`, `retryAt`; "Remove K address(es), or send this test at 11:05 am SGT." | `TestDialog.tsx:258-277` | none |
| rate-none | 429, `used = 20` | same body; "You can send this test at 11:05 am SGT." | same | none |
| nofields | No ready file, message has no fields | `state.ready === null` and `messageFields` empty (D-084 (3)). Picker hidden; note "Your message has no fields to fill…"; primary "Send test"; `POST` without `rowNo` | `TestDialog.tsx:210-214` | none |
| nofile | No ready file, message has fields | `blockersFor()` "Add recipients" with fields present (server `recipients_needed`). Picker hidden, chips in the preview (`previewEmail` with no file); note "Add recipients first. Your message uses fields, so the test fills them from a recipient."; Send test aria-disabled, described by `#test-block` | page side today (`CampaignPage.tsx` test reason) | none in the dialog |
| missing | A message field isn't a column | `recipientBlockers()` "Message uses {{clinic}}, which isn't in your recipients" (server `field_missing`). Picker shown; Send test aria-disabled | page side today | none in the dialog |
| nobody | Ready file, `willReceive === 0` | `recipientBlockers()` "Upload a different file: no one in flu-oct.csv can receive this email" (server `no_receiving_rows`). Picker hidden; `GET /preview` returns `row: null`, so chips | page side today | none in the dialog |

States the old dialog had that stay, not drawn in `preview-test.html` (D-117 (4) keeps them):

| State | Backing | Existing code |
|---|---|---|
| Server refuses an address | 400 `not_allowlisted` / `invalid_email` with `fields[body.to.N]`; text under each matching field, focus first (D-102 (10)) | `TestDialog.tsx:29-37,92-99` |
| At 5 addresses | client; "You've added 5 addresses, the most for one test." | `TestDialog.tsx:206` |
| Version conflict | 409 `version_conflict`; dialog closes, the page's banner takes over | `TestDialog.tsx:91` |
| Last recipient | `rows?after=` returns none; Next becomes aria-disabled with "This is the last recipient." | `Preview.tsx:49-56` |

## 2. No backing, or not in the mockup (sent to team-lead)

1. **"Row 3 of 4,812" after Find.** The rows API returns rows, not a position. `Preview.tsx` counts position by stepping from the
   first row, which breaks once Find jumps to row 2,940; and the mockup's number is the spreadsheet row, so "Row 2,940 of 4,812"
   or even "Row 5,200 of 4,812" can appear (row numbers count left-out rows and the header). Options: (a) "Row 2,940, lim.mei@…"
   with the total said once elsewhere ("4,812 recipients"); (b) system-architect adds a position to the rows API. FE-78 builds (a)
   unless ruled otherwise.
2. **`missing` preview shows `{{clinic}}` as a chip.** `previewEmail` renders a missing field empty with a row; chips appear only with
   no file. Either `previewEmail` chips missing columns (core change, small, system-architect's review) or the preview shows a blank.
3. **States the dialog can now reach that no mockup draws.** The old dialog only opened when a test could be sent; this one is also the
   preview, so it opens with: an empty message (no subject and body; `Preview.tsx:58-67` blank sheet); a field that doesn't parse
   (409 `template_invalid`, `Preview.tsx:69-76`); a preview that failed to load; a newer file still checking (`recipients_checking`);
   a sender name missing or invalid, subject or body missing, reply-to invalid (server test blockers). Proposed: the same disabled
   Send test with the `blockersFor()` text as its `#test-block` reason and one note, as nofile/missing/nobody do; the preview shows
   the existing empty or problem copy on the sheet. Or "Preview and test" itself is unavailable with an empty message.
4. **409 `test_blocked` from the server** (a race, e.g. another tab removed the file): today it lands in "We couldn't send the test",
   which is wrong ("Try again in a few minutes"). Proposed: show its blockers in the same note as (3) and reload the draft.
5. **After success: Done or "Send another test"?** D-117 (8) and DESIGN.md "Test dialog" say Done becomes primary after success; the
   mockup has a header Close and a secondary "Send another test", no footer. Also unclear: does "Send another test" send again at
   once, or return to the ready state? FE-78 builds the mockup: Close stays in the header, "Send another test" sends again to the
   same addresses and row, and editing an address or changing the row brings back the primary "Send test of row N".
6. **Focus on open** is `#row-now`, but the picker is hidden in nofields, nofile and nobody. Proposed: the dialog title then.
7. **Test status in the dialog (D-119 (4)).** The mockup shows only "Test recommended. It's sent only to the addresses below." No
   wording for a current test ("Tested 10:53 am SGT, row 2", as the page line?) or a changed one.
8. **File present, message has no fields.** `nofields` hides the picker and assumes no file. With a file, FE-78 keeps the picker (the
   letter is the same for every row, but the test still sends with `rowNo`). Say if it should be hidden.
9. **Remembered addresses, cleared on sign-out (D-110 (3c)).** Client only: `localStorage` keyed by the officer's email, written on a
   successful send, read on open. Clearing needs a call in `shell.tsx:125` and `auth/RequireSession.tsx:138` (fullstack-engineer's
   files); FE-78 exports `forgetTestAddresses()` for them. Question: does a session timeout clear them too? Proposed: yes, any
   sign-out path, so a shared PC doesn't show the last officer's addresses.
10. **Times end in "SGT"** in the mockup ("10:53 am SGT", "11:05 am SGT"); `clock()` (`apps/web/src/api.ts:91`) gives "10:53 am".
    FE-78 appends " SGT" in this dialog, as the mockup and the page's test line.

## 3. Props proposed to fullstack-engineer (mount in `CampaignPage.tsx`)

`<PreviewTestDialog open={hash === '#preview'} onClose={() => /* clear the hash, focus "Preview and test" */} fields={fields} />`, the
same shape as today's `TestDialog` (`CampaignPage.tsx:213`). The page owns the hash and the opener's focus; the dialog reads the rest
from `useDraft()`. The side `<Preview />` (`CampaignPage.tsx:209`) goes away.

## 4. Tests that change by design

`test-send.spec.ts`: the row dl (`:175-199`, the letter replaces it), "Use row" list and its copy (`:74-79`), "Close" → per item 5
(`:86`), "Send test to 1 address" label → "Send test of row 2", Address 1 = officer only on a fresh browser (`:59`, `send.spec.ts:43`),
`form > div.overflow-y-auto` (`:207`). New tests: each of the 16 states plus §1's second table, axe, 1280 and 320.
