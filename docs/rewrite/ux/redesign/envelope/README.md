# Envelope: every state of the campaign journey (UX-43)

Owner: ux-designer. Direction: Envelope (D-114). System: `apps/web/DESIGN.md` (UX-42). Round-3 record:
`../round-3/envelope/`. State map: `docs/rewrite/notes/fullstack-engineer-2-redesign-states.md` (FE-66).

Each file is one screen. Its states switch by URL hash (`confirm.html#8j`), and the list of states is in each file's
`<meta name="states">`. Renders are in `shots/`, named `<screen>-<state>-1280.jpg` (1280×720, first screen) and
`<screen>-<state>-320.jpg` (320 wide, full page; dialogs are drawn whole). The renders are JPEG because the
rough-paper texture made PNGs 70 MB. The mockups are generated from `_gen/` (`python3 _gen/<screen>.py`, then
`node _gen/shoot2.mjs <screen>.html`), so edit there, not in the HTML.

Hallmark `sloplint --scope app --render`: 0 FAIL, 0 WARN across all eight files, with one waiver: 49b, campaign names
and one help link wrap at 320 px rather than truncate. Its render tier checks default states only. The hash states
were checked by eye.

## States

| Screen | File | States |
|---|---|---|
| Campaign list | `list.html` | `full` (10 rows, Draft, Sending, Sent with problems, Sent; search, status filter, sort), `loading`, `error`, `empty` (first use), `nomatch`, `create`, `create-error` ("Enter a campaign name."), `create-busy`. Rename is on the campaign page only |
| Campaign page (D-118) | `campaign.html` | `loading` (title, parts and Send on skeletons), `load-error`, `new`, `nofile`, `uploading`, `checking` (with Upload a different file), `to-error-rows`, `to-error-malformed`, `to-error-utf8`, `to-error-empty`, `to-error-network`, `to-error-server` (errors found after the file was chosen, announced on the To row), `partial`, `from-edit`, `from-error`, `leave`, `flagged`, `nobody`, `ready`, `tested`, `stale`, `newer-checking`, `newer-failed` (the failed file's own error, with Keep flu-oct.csv and Upload a different file), `conflict` (read-only: the part buttons and Send unavailable, "Load the latest version first."), `timeout`, `upload-leave` ("Leave and cancel the upload?"), `autosave-failed` |
| Recipients (D-118) | `recipients.html` | Upload dialog (`#upload`): `upload` (fresh draft), `upload-replace` (Upload a different file), and the browser-side errors `err-excel`, `err-type`, `err-size`, `err-column`. Review panel (`#review`): `review`, `review-invalid`, `review-zero`, `review-missing`, `review-keep-error`, `review-kept` (Keep repeated addresses ticked: 4,860, "Repeated addresses kept"), `review-find` (Find results with each row's status) |
| Test dialog | `test.html` | `loading-row` ("Loading the first recipient…"), `idle`, `multi`, `max` (5 addresses), `invalid`, `refused` (server), `matches` ("2 recipients match" and the Use row buttons), `find` (row chosen), `nomatch`, `nofields`, `sending`, `success` (Done primary; editing an address brings Send back), `partial` (Send stays primary, Done secondary), `rate`, `rate-none`, `server`. At 320 the body scrolls under a pinned footer |
| Send confirmation | `confirm.html` | `8a` to `8m` and `8d-save` (every row of FE-66 §2) |
| Status | `status.html` | `loading`, `firstfail` (the envelope with no postmark, headline or Started row, and the error line), `9a`, `9a-slow`, `9b`, `9c`, `9d`, `9e` (below the D-110 (3a) threshold: Sent postmark, problem sentence), `9e-problems` ("Sent with problems"), `9f` |

The Message view (the editor) is not redrawn. It keeps its layout from `../../mockups/campaign-page.html`, restyled
with the DESIGN.md tokens.

## Copy that is new or changed (for the PM to rule)

Everything else is the existing copy from `../../mockups/campaign-page.html`, `recipients-step.html`, the app and
FE-66.

- **Envelope part buttons:** "Edit sender", "Add sender", "Review recipients", "Upload recipients", "Write message",
  "See progress" (checking). These replace the checklist's per-section buttons.
- **Empty envelope:**
  - "No sender name yet. Citizens see it as "Name via Postman"."
  - "Nobody yet" / "Upload a CSV file with a column named recipient. We check every address before anything is
    sent."
  - "No subject or message yet. Type {{ in either to add a field from your file, like {{name}}."
- **Checking on the envelope:** "Checking…" / "You can keep working. We'll show the count when it's done." The
  letter adds "Fields show as {{name}} until your recipients are checked."
- **Test part:**
  - "No test sent yet. It goes to officer@example.gov.sg, filled in with row 2."
  - The "It goes to …" line shows only when a test can be sent. Otherwise "Send a test" is unavailable, with the
    app's existing `testReason()` wording (D-117, A7).
  - "Recommended" is now a tag beside the heading.
- **Letter:** "As row 2 of 4,812 will see it, tan.ah.kow@example.com". The labelled "Subject" line.
- **Recipients review:** "Will receive this email" as the count's label, and "Left out (390)" as a heading.
- **Punctuation only:** "Row 2 · email" becomes "Row 2, email", and "flu-oct.csv · nobody left to send to" becomes
  "flu-oct.csv, nobody left to send to". The design system has no middot-joined strings.

## Behaviour notes for the engineers

- PM rulings applied (FE-61 part 2, FE-67):
  - The list has Sort; the status filter offers All, Needs attention, Draft, Sending and Sent; 10 rows per page.
  - At 320 the list and table rows stack but keep ARIA table roles and show "Created" and "Sent" prefixes.
  - The file size shows only while the browser knows it (uploading, and checking in the same session); otherwise
    "flu-oct.csv, uploaded".
  - The back link is "Back to campaigns".
  - The confirm sheet's To is a dt/dd styled as the address block.
  - The status page keeps the "What you sent" preview for a named row.
  - After 8g, "Go back to the campaign" focuses the flagged part's note (`tabindex="-1"`).
- SA-39 rulings (D-117):
  - Every unavailable Send and Send a test is described by one paragraph with an id (`#send-why`, `#test-why`).
  - Each envelope part is a `tabindex="-1"` landing with its `sec-*` id.
  - The sr-only "Tick the box to continue." exists only in 8j, 8l and 8m.
  - The test dialog's `refused` line is D-102 (10)'s text.
  - Status has one sr-only `role="status"` paragraph in every state.
  - 9f's postmark time matches its Finished time.
  - In the list filter, "Needs attention" means campaigns sent with problems, until Stopped and Halted exist (S-055,
    S-057). The list's "Sent with problems" chip needs a server-computed flag (D-117 (1)).
- New copy in UX-43b, for the PM: the newer-file failed note "flu-oct-v2.csv couldn't be used, so this campaign
  keeps using flu-oct.csv (4,812 recipients)."; and the 9f announcement "Sending finished. Nobody was left to send
  to." Everything else in UX-43b is the app's existing copy.

- The stamp and postmark are text, never controls. Screen readers hear "Status: …".
- The send sheet's "Starts now" stamp is decorative (`aria-hidden`). Starts is still a row in the facts list, which
  stays the `aria-describedby` target with the D-106 note (FE-69, `send.spec.ts:285`).
- At 320 the sheet's footer stacks in this order: the irreversibility line, then Send, then Go back. Primary on top
  as today, so `send.spec.ts:348-351` geometry holds.
- `#run-h` is the status headline in every run state. The mockup puts the id on one h2 only.
- List chips are one shared component (FE-70): Draft, Sending, Sent, Sent with problems.

## UX-43c: two variants of the campaign page (for the human's pick)

Ian found the campaign page confusing and non-directed, and the envelope and letter hard to see as such. Both
variants draw the states `new`, `nofile`, `partial`, `ready` and `tested` at 1280 and 320
(`shots/campaign-v2a-*`, `shots/campaign-v2b-*`). Both share the same envelope cues, all CSS only:
- a V flap;
- ruled address lines, dashed while blank, so they invite filling;
- an "Unsigned" return address while empty;
- the letter as a sheet of paper tucked under the envelope's lip, tilted slightly, with a fold crease (a blank
  letter is ruled writing paper).

Behaviour and copy follow D-117: Send is the one primary, the reasons and focus landings are unchanged, and a
blocked "Send a test" keeps its reason.

- **`campaign-v2a.html`, the literal envelope.** The flap is a filled V, so the shape reads as an envelope before any
  word does. Direction is quiet: the next part's own button gets a navy outline (Upload recipients, then Add sender,
  then Send a test), and the Send reason gives the order.
- **`campaign-v2b.html`, the sequence.** The flap is only a seam. A single "Next: …" line under the title says the one
  next thing (address it, sign it, test it, send it). The leading part carries a navy "Next" tag and ring. Finished
  parts are quietly marked "Addressed", "Signed", "Written" and "Tested".

New copy for the PM:
- v2a and v2b: "Unsigned. Citizens see the sender as "Name via Postman"." and "Blank. Write the subject and the
  email. …".
- v2b only: "Next: address it. Upload the file of people who should get this email." / "Next: sign it. Add the
  sender name citizens will see." / "Next: test it. Send yourself a test to see it as citizens will. It's
  recommended, not required." / "Next: send it. You'll see a summary before anything is sent." and the markers
  "Addressed", "Signed", "Written" and "Tested".

## UX-43d: campaign-v3, the safe layout

Ian found the v2 call-to-actions in odd places and asked for something safer that keeps the theme.
`campaign-v3.html` (states `new`, `nofile`, `partial`, `ready` and `tested`; renders `shots/campaign-v3-*`):
- **Parts:** one column, To, From, Message, Test, on a cream card. Every row has the same anatomy: a marker (number,
  navy for Next, tick for Done), the label and a status word, a one-line summary, and one button of the same size in
  the same right-hand spot.
- **Send:** fixed at the header's right, the one filled button, unavailable with its reason until ready.
- **Theme:** carried by materials only (rough paper, palette, Bricolage, the perforated stamp as the status badge
  beside the title, and the email preview as a folded sheet on the right, or below it at 320).
- **Behaviour:** D-117 is kept (reason ids, `sec-*` landings, blocked test).

Critique: `apps/web/.impeccable/critique/2026-10-30T08-51-11Z__campaign-v3.md`, 34/40.


## UX-43e: the journey on v3 (D-118)

`campaign.html` and `recipients.html` are now the v3 design. `campaign-v2a.html`, `campaign-v2b.html` and
`campaign-v3.html` stay as the record of the rounds.
- **From** is edited in its row: Sender name and Replies go to, with Save and Cancel, plus the error and the
  leave-without-saving dialog. There is no From view.
- **To:** Upload recipients and Upload a different file open the upload dialog (URL `/campaigns/:id#upload`), which
  holds every file error. Once a file is chosen the dialog closes and the To row shows Uploading, then Checking, then
  the result or the error. Review recipients opens the review panel (URL `/campaigns/:id#review`), a right-hand
  drawer at 1280 and full screen at 320, holding the whole review with Done at its foot.
- **Message** keeps its full-width editor view.
- The send confirmation and test dialog are unchanged, now drawn over the v3 page. The status page is unchanged.
- Focus management for the dialog and the panel is in `apps/web/DESIGN.md` (Components, "Upload dialog" and "Review
  panel").

- **FE-61 part 3 and the P2s:**
  - While checking, the To row's button is "Upload a different file".
  - Errors found after the file is chosen, and an upload that stops, show on the To row. They are announced, and take
    focus only if focus is still in the row.
  - At 320 the review panel's first-5 table is collapsed behind "View the first 5 recipients".
  - New copy: "The upload of flu-oct.csv stopped. Check your connection, then upload it again." (replaces "…is still
    selected.", which can't be true once the dialog has closed).
- **SA-39b:**
  - `#newer-failed` shows the failed file's own error, with Keep flu-oct.csv and Upload a different file (D-087 (9)).
  - Every To flag note (`flagged`, `nobody`, the `to-error-*` states, `newer-failed`) has an id (`to-flag-<state>`)
    and `tabindex="-1"`, so 8g can focus it.
  - Also drawn: conflict as read-only, autosave failure, the upload leave guard, Keep repeated ticked, and Find
    results.
  - New copy: "Load the latest version first." (why the buttons are unavailable during a conflict).

## UX-43f: campaign-v4, the compose window as a letter (for the human's pick)

Ian asked for "an email editor but letter UI". `campaign-v4.html` (states `new`, `partial`, `ready`, `tested` and
`ready-preview`; renders `shots/campaign-v4-*`) is a standard compose window on one sheet of card paper:
- **Title bar:** the name, the stamp as status, and "Preview as a recipient".
- **Header fields:** From, To and Subject, each with its label on the left and its actions on the right. From and
  Subject edit in place; To keeps D-118's upload dialog and review panel.
- **Body:** the formatting toolbar and the editor in place of the Message view.
- **Actions bar:** sticky at the foot of the sheet, with Send a test and its line on the left and Send with its reason on
  the right. Send is bottom right because that's where Gmail and Apple Mail compose put it, at the end of what you
  wrote. The sticky bar keeps it on screen at 1280×720.
- **Preview:** opens as a side panel (`ready-preview`).

Critique: `apps/web/.impeccable/critique/2026-10-30T14-04-21Z__campaign-v4.md`, 35/40. The one P1 is that the visible
order of v3 is gone.

## UX-43g: Preview and test in one dialog, Send top right (D-119)

- **`campaign-v4.html`** (states `new`, `partial`, `ready` and `tested`):
  - The title bar holds "Preview and test", with its one-line status ("Test recommended" or "Tested 10:53 am SGT,
    row 2"), and Send at the top right.
  - When Send is unavailable, its reason sits as one line under it (`#send-why`).
  - The footer bar, the side preview (`ready-preview`) and the separate Send a test button are gone.
  - "Next" stays beside an empty To.
- **`preview-test.html`** (hash `#preview`; renders `shots/preview-test-*`). The states:
  - `loading`, `ready`, `multi`, `find` (matches, using row 3), `nomatch`, `invalid`;
  - `sending`, `sent`, `partial`, `failed`, `rate`, `rate-none`;
  - `nofields` (D-084 (3): picker hidden, test allowed), `nofile` (fields, no file), `missing` (D-083 (1)) and
    `nobody` (D-086 (3)).

  The letter preview with the row picker sits on the left, and "Send a test to me" on the right; they stack at 320.
  `test.html` stays as the record of the old dialog.

Critique: `apps/web/.impeccable/critique/2026-10-30T23-53-57Z__campaign-v4-preview-test.md`. It scores the page 36/40
and the dialog 35/40.

## UX-46 and UX-47: every campaign-page state on v4, and the message on the sheet (D-120)

`campaign-v4.html` is now the campaign page spec. `campaign.html` stays as the record of v3. Renders:
`shots/campaign-v4-<state>-{1280,320}.jpg`. The spec text is in `apps/web/DESIGN.md` ("Compose window" and "Message on
the sheet").

- **UX-46.** All 27 states of `campaign.html` are drawn on the v4 sheet with the same names: `loading`, `load-error`,
  `new`, `nofile`, `uploading`, `checking`, the six `to-error-*`, `partial`, `from-edit`, `from-error`, `leave`,
  `flagged`, `nobody`, `ready`, `tested`, `stale`, `newer-checking`, `newer-failed`, `conflict`, `timeout`,
  `upload-leave` and `autosave-failed`. The Test part's states become the test line under "Preview and test"; its
  blocked states live in the dialog (D-119 (5)). Send's reasons are `sendReason()` verbatim.
- **UX-47.** New states: `saving`, `field-menu` (Insert field open with the file's columns), `field-unavailable` (no
  checked file: Insert field unavailable with its reason as a visible tooltip), `message-malformed` (a field that
  doesn't parse, flagged on the field it names) and `body-empty`. The unknown-field chip is drawn in `flagged`; the
  read-only editor in `conflict`.
- **Changed from the first v4 drawing:** the toolbar is the built one (text style, B/I/U, colour, four aligns, lists,
  indents, link, image, table, Insert field); Subject is a plain input, as built; Preview text (optional) is back as a
  header field (D-095 kept it); the sheet is 60rem wide so the toolbar fits
  on one line at 1280.
- `preview-test.html` is regenerated over the new page, and its `nofile`, `missing` and `nobody` states now sit over
  the matching page state.

Hallmark `sloplint --scope app`: 0 FAIL, 0 WARN on `campaign-v4.html` and `preview-test.html`. The render tier didn't
run (no puppeteer-core on this machine), so every hash state was checked by eye at 1280 and 320.

## UX-46/47 follow-up: D-121, D-122, D-123

- **campaign-v4.html:** new `editor-idle` (the saved message, read-only until first use, with the quiet toolbar) and
  `editor-loading` ("Loading editor…" under the toolbar's end, no spinner) per D-121. The test line has the three
  D-123 forms: "No test sent yet. Recommended.", "Changed since your last test (10:42 am SGT)" (`stale`) and "Tested
  10:53 am SGT, row 2". The live Send keeps the sr-only "You'll see a summary before anything is sent."; `#sec-message`
  holds Subject, Preview text, the toolbar and the body; Subject is a labelled `<input>`. A sent campaign is the
  status page, never the compose window.
- **preview-test.html:** the row line is "Row 2, tan.ah.kow@example.com" with "4,812 recipients" in the subtitle
  (D-122 (1)). New states: `saving` and `save-failed` (D-123 R5), `max`, `refused`, `blocked` ("Add a subject", D-122
  (3)). `sent` keeps Close and a secondary "Send another test" (D-122 (5)); `partial` names ops-team@ as sent; `nofile`
  adds "Fields show as {{name}} until you add recipients."; info notes are plain text. Under 52rem the order is picker,
  test, letter (the DOM is in that order). The backdrop is the current v4 page and is illustrative only (D-123 (4)).
