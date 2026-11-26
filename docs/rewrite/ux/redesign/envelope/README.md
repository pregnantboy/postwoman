# Envelope: every state of the campaign journey (UX-43)

Owner: ux-designer. Direction: Envelope (D-114). System: `apps/web/DESIGN.md` (UX-42). Round-3 record:
`../round-3/envelope/`. State map: `docs/rewrite/notes/fullstack-engineer-2-redesign-states.md` (FE-66).

Each file is one screen. Its states switch by URL hash (`confirm.html#8j`), and the list of states is in each file's
`<meta name="states">`. Renders are in `shots/`, named `<screen>-<state>-1280.jpg` (1280×720, first screen) and
`<screen>-<state>-320.jpg` (320 wide, full page; dialogs are drawn whole). The renders are JPEG because the
rough-paper texture made PNGs 70 MB. The mockups are generated from `_gen/` (`python3 _gen/<screen>.py`, then
`node _gen/shoot2.mjs <screen>.html`), so edit there, not in the HTML.

**Wave 2 (UX-62..UX-64):** `lists.html`, `api-keys.html`, the list choice in `recipients.html`, scheduling in
`confirm.html`, the scheduled states in `status.html` and `list.html` are described in the "UX-62", "UX-63" and "UX-64"
sections at the end, which supersede the rows below for those files. Each has its own sloplint result there.

Hallmark `sloplint --scope app --render` (UX-43): 0 FAIL, 0 WARN across all eight files, with one waiver: 49b, campaign names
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

## UX-53: the citizen email (S-034, D-115 (4), D-132 (6))

Real email HTML, not `app.css`: the same skeleton as `packages/templating/src/theme/index.ts` `renderEmail()` (tables,
inline styles, one `<style>`, the `mso` 600 px wrapper), so FE-92 ports it line by line. Generated by
`python3 _gen/email.py`; shots by `node _gen/shoot-email.mjs email.html email-letterhead.html email-current.html`
(`shots/<file>-{light,dark}-{600,320}.jpg`, full page). Audit: `s132-audit.md` §4.

| File | What |
|---|---|
| `email-current.html` | Before: today's theme output (the snapshot test's email, `theme/__snapshots__/flu-row-2.html`) |
| `email.html` | **A, Quiet (recommended).** Today's email with the Envelope corrections only |
| `email-letterhead.html` | **B, Letterhead.** A, plus the sender name as a letterhead under the masthead, ruled off in kraft |

**Kept (S-034, D-085):** the gov.sg masthead first, with the crest from `/email/` and "Singapore Government emails are
sent from .gov.sg addresses"; the hidden preheader and its zero-width spacer; the footer: "Sent by <sender> via
Postman, …", legacy's confidentiality sentence, Unsubscribe (navy 600), "Built by Open Government Products"; text
only, no logos; `role="article"`, `lang`, every layout table `role="presentation"`; `color-scheme: light`. **Font
stacks unchanged (D-115 (4)):** body `Inter, -apple-system, … Arial`, headings `Fraunces, Georgia, …`. Neither web
font is loaded (D-085 (3)), so citizens see the system sans and **Georgia headings**, as today.

**Changed in A (and B):**
- Card radius 6 px (was 11), the system's card radius.
- Headings on the 1.2 scale: 28/34, 23/30, 19/26 px (was 28/36, 22/30, 18/26); 28 px above, 12 below.
- **Tables:** every table an officer inserts is stored with legacy's inline `#b5c4ff` blue borders
  (`apps/web/src/editor/table.ts` `newTable`, `word-paste.ts:13-15`), which clash with the warm paper. The theme's
  `<style>` now sets `border-color: #e2d8c6 !important` on body tables and puts header cells on paper deep, 600.
  The stored HTML is untouched (legacy round trip and the editor stay as they are). Where a client drops `<style>`
  the inline blue shows, as today.
- Cell paragraphs have no margin, so cells don't get 16 px of empty space under each line.

**B adds:** a letterhead row between the masthead and the body: the sender name (`fromName`) in 19 px 600 ink, "via
Postman" under it in 13 px muted, and a 3 px kraft-rule (`#dfc9a4`) line under it, the compose sheet's kraft edge.
It is text, so it survives blocked images, and it repeats what the inbox's From line says, which helps citizens tell
a real agency email from a phish. Without a sender name the row is left out. **Copy for the PM:** B shows the sender
name a third time (From line, letterhead, footer); the letterhead's "via Postman" is new text.

**My recommendation: A.** The citizen email should look like an official letter, not like the officer app; A fixes
what's off-system and nothing else. B is there because the human prefers to see whole options, and because a
named sender at the top is the one trust cue logos used to give (D-052 moved agency logos below the cut).

**Size (IE-44, infra.md §1.2 (9)):** `email.html` is 7.4 kB for this typical body (B 7.8 kB). The theme around the
body is about 6.0 kB (B 6.4 kB), which leaves about 95 kB for a body before Gmail's 102 kB clip. Two things reach the
clip sooner than length suggests. Text outside basic Latin (Chinese, Tamil) takes 3 bytes per character. Each stored
table cell carries about 75 bytes of inline style before any text.

**Build notes (FE-90, SA-50):**
- The preheader is the theme's `preheaderOf` (the officer's preview text, or else the body's text cut at the last
  space within 200 characters); `_gen/email.py` computes it the same way. Nothing about it changes.
- Cell padding stays the stored inline `0.5rem` on editor tables: the theme's `6px 10px` reaches only cells without
  inline padding. There is no `!important` on padding, so an officer's own padding is kept.
- B: `fromName` is escaped like the footer, and the row is left out when it is null or blank after trimming. The
  plain-text part gets no letterhead line, because the From line already carries the name (proposed, for the PM).

**Dark shots are simulated:** the email declares `color-scheme: light`, so Chrome renders it light. The `dark` shots
apply a full invert and hue rotation with images inverted back, which is roughly what Gmail iOS and Outlook.com do.
Apple Mail keeps the light version. Real clients differ; the checklist below is the real check.

### Email-client checklist for the human

Send a test of a campaign with this body (a heading, a list, a link, a table, a field) from the local stack to real
inboxes, once FE-92 is built. For each client, check: the masthead and crest; the inbox preview line (the preheader,
no masthead text after it); the From line "Ministry of Health via Postman"; heading, list, link and table; the
table's borders (warm, not blue); the footer; Unsubscribe opens the unsubscribe page; nothing scrolls sideways on a
phone.

| Client | Mode | Expect | Risk to look for |
|---|---|---|---|
| Gmail web (Chrome) | light | as `email-light-600` | Clips at 102 kB ("View entire message" hides the footer and Unsubscribe); `<style>` is kept, so warm table borders |
| Gmail iOS / Android | light and dark | as `email-light-320`; dark roughly as `email-dark-320` | iOS fully inverts, Android partly; the masthead grey turns dark grey. With a non-Gmail account in the Gmail app, `<style>` is dropped: blue table borders, heading sizes from the client |
| Outlook desktop (Windows) | light | square corners, Arial everywhere (forced by the `mso` style), fixed 600 px | Wide officer images can overflow (Word ignores the stored `width="100%"`); heading margins differ; Word may prefer the stored inline blue table borders over the `!important` rule, so tables stay blue as today |
| Outlook web and new Outlook | light and dark | as `email-light-600` | Dark mode partly inverts; the officer's own text colours can lose contrast |
| Apple Mail (macOS) | light and dark | as `email-light-600` in both | none expected: it honours `color-scheme: light` |
| iOS Mail | light and dark | as `email-light-320` in both | Phone numbers become links (format-detection is a hint only) |
| Gmail web, a long Chinese or Tamil letter | light | the footer and Unsubscribe are visible, not behind "View entire message" | 3 bytes per character reach the 102 kB clip sooner |
| Any client, images blocked | light | the crest is gone; the masthead sentence stays | Officer images show their alt text |

## UX-52: sign-in, the message editor and the error pages (D-133)

Generated by `python3 _gen/signin.py`, `_gen/editor.py` and `_gen/errors.py` (the signed-out shell is
`_gen/signedout.py`), shot with `node _gen/shoot2.mjs <file>`. Hallmark `sloplint --scope app`: 0 FAIL, 0 WARN on all
three. Audit and the reasons for each change: `s132-audit.md`. There is no `review-parts.html` (D-133 (4)).

| Screen | File | States |
|---|---|---|
| Sign-in | `signin.html` | Email step: `email`, `email-empty`, `email-format`, `email-not-gov`, `sending`, `send-failed`, the notices `notice-idle`, `notice-absolute`, `notice-other`, `signed-out`. Code step: `code` (resend wait), `code-ready`, `code-empty`, `code-format`, `code-wrong`, `code-expired`, `rate-limited`, `signin-failed`, `signing-in`, `resent`, `already-sent` |
| Message editor | `editor.html` | Toolbar: `toolbar` (Bold pressed, its focus tip), `toolbar-table` (the Table group row; Merge and Split unavailable), `unavailable-tip` (the reason shown on Increase indent), `menu-style`, `menu-colour`, `editor-loading`. Dialogs: `link-add`, `link-edit`, `link-error`, `image-add`, `image-host` (host outside the allow-list), `image-format`, `image-alt`, `image-decorative`, `table-add`, `table-error`. S-033: `image-flagged` (D-134) |
| Errors | `errors.html` | `notfound-in` (signed-in shell, D-133 (2)), `notfound-out` (masthead shell), `error`, `campaign-missing`, `load-error`, `session-error` |

**Sign-in.** The signed-out shell is unchanged: the masthead, the wordmark, one 28rem column and the compact footer.
The card is card paper with a 1 px rule and the compose sheet's 6 px kraft top edge. It has no flap and no shadow
(D-133 (1)). The h1 is the sheet title size (1.728rem). The page's one primary button is Get code or Sign in, full
width at 48 px; while busy it stays navy with a spinner and `aria-disabled`. Field errors sit above the input
(`role="alert"`). Resend code is a small secondary button; during the wait it's unavailable, with its countdown
beside it. Use a different email is a link. The code input is 600, spaced 0.2em, and no longer forced to capitals.

**Editor.**
- **Toolbar:** live and idle are now drawn at the same sizes: 16 px icons, weight 400, and Insert field in navy.
  So nothing moves when the editor wakes, which fixes the audit's shift (FE-85).
- **Pressed buttons:** navy soft fill with navy text.
- **Tooltips:** ink fill with card text, 0.75rem at weight 400, 4 px radius. An unavailable button's tooltip shows
  its reason.
- **Menus:** card paper, a 1 px rule-strong border, 6 px radius and the letter shadow. The checked item is navy 600
  with a tick. The colour swatches are the officer palette from `RichTextEditor.tsx:44`.
- **Table group:** a second row inside the toolbar, labelled "Table:".
- **Link, image and table dialogs:** they stay a native `<dialog>`, for caret return (`RichTextEditor.tsx:585`),
  but are drawn as the app's sheet:
  - 34rem wide, 6 px radius, `--shadow-sheet`, the transparent forced-colours border and the sheet-in motion;
  - the title at sheet size (1.728rem);
  - fields with the error above the input;
  - the 20 px checkbox in a 44 px row;
  - a footer on card with Cancel, then the primary. At 320 the footer stacks, with the primary on top.
- **S-033, `image-flagged` (D-134):** save never rejects. A body with an image from outside the allow-list saves
  like any draft ("Saved at 10:51 am SGT") and becomes a message problem that blocks test and send.
  - D-134 (4)'s flag sits above the body, naming the host: "Replace the image from evil.example. Images can only come
    from …, at an address starting with https://." It is built as `#msg-flag-message`, the body's
    `aria-describedby`, so 8g's focus works. `#msg-flag-body` stays the empty-body flag (FE-82). The mockup draws one
    flag per state; the build has one element whose text changes (SA-50).
  - The image is drawn as a dashed danger box, "Image from evil.example", with the accessible name ", not allowed".
    This also stops the browser fetching it. The client finds it with the shared `isAllowedImageSrc` (SA-50 J9).
  - Send: "Fix the flagged section first: Message.".
  - The same state covers a body stored before S-033.

**Errors.** Signed in: the top bar, then the h1 at title size and the sentence. Campaign not found adds a secondary
"Go to campaigns" button. The load error is `campaign-v4.html#load-error`'s danger note with Try again; its
h1 "Campaign" is visually hidden. Signed out and crash: the masthead shell with the sign-in card. The session check
failure has no bar and no masthead, because the session is unknown.

**Copy and behaviour changes for the PM:**
1. Times on sign-in say SGT: "It works until 3:42 pm SGT." and "Too many tries. Try again after 4:12 pm SGT."
   (DESIGN.md: every time says SGT; `clock()` drops it today).
2. "We sent a new code to … The earlier code no longer works." and "We already sent a code to … Use that code, or ask
   for a new one when the wait ends." are shown, not only announced (today they are sr-only, so a sighted officer
   gets no sign the resend worked).
3. The code input isn't forced to capitals (the server ignores case, `LoginPage.tsx:172`).
4. The image dialog's host error: "This image is on evil.example. Images can only come from file.go.gov.sg,
   file.for.sg, file.for.edu.sg, postman.gov.sg or api.postman.gov.sg." It replaces "Use an image from …, …." and
   matches SA-47's wording.
5. The "Image from <host>" placeholder (the flag copy is D-134 (4)'s).
6. "Something went wrong" gains Try again (it reloads the page). Campaign not found's inline link becomes a
   button below the sentence.

Ruled in D-135: all six accepted (item 3 provided codes compare case-insensitively, FE-84 checks); the toolbars keep
lucide icons at 16 px.

## UX-57: the citizen unsubscribe page and the email footer (S-070, D-146)

`unsubscribe.html` is generated by `python3 _gen/unsubscribe.py`, shot with `node _gen/shoot2.mjs unsubscribe.html`
(`shots/unsubscribe-<state>-{1280,320}.jpg`). The email footer is in `_gen/email.py` (`email.html`,
`email-letterhead.html`; `shots/email-*`). Hallmark `sloplint --scope app`: 0 FAIL, 0 WARN on `unsubscribe.html`.
`email.html` keeps its 19 FAILs from before, all inline email px that the app rules don't fit. The render tier didn't
run (no puppeteer-core), so every state was checked by eye at 1280 and 320.

Legacy (`legacy/frontend/src/components/unsubscribe/Unsubscribe.tsx`) asks for a reason first and only then
unsubscribes ("Proceed to unsubscribe"). It shows a hero image, "Excellent choice!" on subscribe back, and one error,
"Invalid unsubscribe request", for every failure. The new page unsubscribes first and asks for a reason after (D-022).

| State | What the citizen sees |
|---|---|
| `landing` | "Unsubscribe from these emails?", the scope sentence, one primary Unsubscribe, "Nothing changes until you press Unsubscribe." |
| `identify` | `landing` with the masthead's "How to identify" open (a `<details>`, legacy `Banner.tsx` copy) |
| `unsubscribed` | Tick and h1 "You're unsubscribed", the scope sentence, then the optional reason (four options and "Another reason"; Send reason is the one primary), then "Unsubscribed by mistake?" with Subscribe me back (small secondary) |
| `reason` | "Another reason" chosen, its "Tell us more" box filled |
| `reason-error` | "Another reason" chosen and the box empty: "Write your reason, or choose another option." above the box |
| `reason-none` | Send reason with nothing chosen: "Choose a reason, or leave this. You're already unsubscribed." above the options |
| `reason-thanks` | The reason form is replaced by "Thanks for telling us."; Subscribe me back stays |
| `reason-failed` | Danger note above the reason: "We couldn't send your reason. You're still unsubscribed. Try again, or leave it." |
| `subscribed` | Tick and "You're subscribed again", "You'll keep getting emails from the … team that sent you this one.", and a small Unsubscribe |
| `back-failed` | Danger note: "We couldn't subscribe you back. You're still unsubscribed. Try again in a few minutes." |
| `already` | A second visit after unsubscribing: "You're already unsubscribed", same as `unsubscribed` |
| `invalid` | A bad or cut-off token (tokens never expire, SA-53): "This link doesn't work", no sender name (the token didn't resolve), what to do instead |
| `rate-limited` | 429: "Too many tries", danger note ("Wait a few minutes, then try again."), Try again (reloads the link) |
| `error` | The unsubscribe POST failed: "We couldn't unsubscribe you. Try again in a few minutes.", Try again (POSTs again) |
| `load-failed` | FE-105 (main's ruling): the GET itself failed, before anything was pressed: "We couldn't load this page", danger note "Try again in a few minutes.", Try again is a link (a GET) back to the same URL, never a form. `error` is now only a failed unsubscribe POST |
| `test` | `/unsubscribe/test`, the fixed page test emails link to (no token, no write): "This is a test email", info note; no button |

**Build notes (for FE-103):**
- **Plain HTML from the api, no JS (D-147).** GET never unsubscribes, because link scanners follow links. Unsubscribe,
  Send reason, Subscribe me back and Try again are each a plain `<form method="post" action="/unsubscribe?t=…">` with a
  hidden `action` of `unsubscribe`, `reason` or `resubscribe`, and the answer is the next state as a full page: the h1
  says the outcome. There are no busy states; the browser's own loading shows. The mail client's RFC 8058 one-click
  POST skips the page entirely. The mockup's hash switch is its only script.
- **URLs:** `${APP_ORIGIN}/unsubscribe?t=<token>` everywhere, the token in the query so logs drop it (SA-53, IE-50).
  Test emails link to `/unsubscribe/test`.
- **Masthead:** "How to identify" is a `<details>`/`<summary>`, so it opens with no JS (SA-56 (b)). The panel copy is
  legacy's (`legacy/frontend/src/components/landing/banner/Banner.tsx`).
- **Fonts: system fonts, no web font.** The app's Bricolage Grotesque latin file is 77 kB, about five times this
  page; a glyph subset can't cover free-text sender names. The page sets `--font-display` to
  `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`. The email uses system fonts too.
- **Weight (measured, one `<style>` holding every rule the page's states use, 10.3 kB, 3.1 kB gzip):** 13.4 to 16.1 kB
  per state, 4.4 to 5.1 kB gzip, plus the 1 kB crest PNG. The paper texture is two `data:` SVGs (0.7 kB).
- **CSP:** the inline `<style>` needs its hash (or a nonce) in `style-src`; the texture is served as a same-origin file under
  `/unsubscribe/` rather than `data:` (PM), so `img-src` stays `self`; the wordmark and icons are inline SVG; no `script-src` at all.
- **Each outcome sets its own `<title>`** ("You're unsubscribed - Postman", "This link doesn't work - Postman", …). On a
  full page load no live region fires, so the title and the h1 are what a screen reader hears first. The mockup has
  one title for all states.
- **The citizen's address is never shown,** masked or not. The page shows only the sender name the token resolves to.
- The wordmark is text, not a link: on this host its target would be the officer sign-in.
- One primary per state. The tick beside the outcome h1 is decorative; the h1's words carry the outcome.
- FE-103: the build has one "Tell us more" `<textarea name="other" id="other">` in every state, with `aria-invalid` and the
  error in its `aria-describedby` only in `reason-error`. The mockup draws two (one per look); both carry `name="other"`.
- "Tell us more" shows only once "Another reason" is checked (CSS `:has()`, FE-104). Browsers without `:has()` always
  show it; nothing breaks (progressive enhancement, ruled by main).
- FE-103: a reason POST after the citizen resubscribed in another tab (409 `not_unsubscribed`, SA-53 §5) renders
  `subscribed` with no extra note: the page states the truth (they're subscribed), and the lost reason doesn't matter
  to them.
- FE-103: when the campaign's sender name is blank (as `sentBy()` allows), the sentences drop it: "You'll stop getting
  emails from the team that sent you this one.", "You won't get more emails through Postman from the team that sent
  this one.", "It helps the sender send better emails.", "You'll keep getting emails from the team that sent you this
  one." (copy for the PM). Not drawn as its own state.
- FE-103: the plain-text email part uses the curly apostrophe, as the HTML: "Don’t want emails like this? Unsubscribe:
  <link>".
- The radios are 20 px in 44 px rows (`.check`). The "Tell us more" box is a 500-character `<textarea>`, with the
  error above it as on every input.
- Under the card, in muted: "Postman is how Singapore government agencies email the public." It replaces sign-in's
  officer tagline.

**Email footer.** The Unsubscribe link moves up from below the confidentiality sentence. It now sits right after
"Sent by …", as "Don't want emails like this? Unsubscribe", so citizens don't have to read past the legal text to find
it. The link has 12 px of padding above and below (a 44 px tap area on phones), offset by a -12 px margin. Outlook
desktop (Word) ignores both on an inline link, so there it is a plain link; Outlook.com may drop the margin, making the
line 24 px taller (IE-50: harmless). Check Gmail's tap area and the muted footer text in dark mode in the client check.
The link is `${APP_ORIGIN}/unsubscribe?t=<token>` (SA-53). The
plain-text part (`theme/index.ts:118`) should match: `Don't want emails like this? Unsubscribe: <link>`. `email.html`
grows by 62 bytes (7.46 kB). The List-Unsubscribe headers aren't visual; IE-50 reviews them with SA-53's ruling.

**Assumptions, now answered by SA-53:** all hold. Scope is the one officer account that created the campaign; tokens
and subscribe-back never expire, so only `invalid` exists; the GET knows `already`; test emails use `/unsubscribe/test`;
the 429 keeps "a few minutes" (it carries Retry-After, but the PM ruled to keep the plain wording); a failed POST writes nothing (one
transaction per action). The original list:
1. Scope: officer scope in wave 1 (D-146 (4)). So the page doesn't promise "no more emails from Ministry of Health":
   another officer at the same agency can still send. Drawn: "the Ministry of Health team that sent this one". Officer
   scope is one account, not a team, so even this is slightly wide; the narrowest true form is "whoever sent you this
   one" or "the sender of this email" (for the PM).
2. An expired link gets the same page as an invalid one.
3. The page can tell on GET that the token has already been used to unsubscribe (`already`).
4. Test-send links carry a test token that changes nothing (`test`), as legacy's `version === 'test'` does.
5. The 429 page doesn't know the retry time, so it says "a few minutes".
6. A failed unsubscribe POST wrote no suppression, so `error` can say "We couldn't unsubscribe you". If SA-53 can't
   promise that, the line becomes "Something went wrong. Try again in a few minutes." (the retry is idempotent).

**New copy for the PM** (all of it is new; legacy's strings are listed above):
1. Landing: "Unsubscribe from these emails?" / "You'll stop getting emails from the Ministry of Health team that sent
   you this one. Other government emails aren't affected." / "Changed your mind? Close this page. Nothing changes until
   you press Unsubscribe."
2. "You're unsubscribed" / "You're already unsubscribed" / "You won't get more emails through Postman from the
   Ministry of Health team that sent this one."
3. Reason: "Tell us why (optional)" / "It helps Ministry of Health send better emails. You don't have to answer." The
   empty-submit error "Choose a reason, or leave this. You're already unsubscribed." The options, in plain words: "I don't want these emails any more", "I never signed up for these emails", "The emails
   are inappropriate", "The emails look like spam" (legacy: "…are spam and should be reported"; nothing reports
   them, so "and should be reported" is dropped) and "Another reason" with "Tell us more", "Up to 500 characters.
   Don't include personal details." and the error "Write your reason, or choose another option." Button "Send
   reason"; then "Thanks for telling us."
4. "Unsubscribed by mistake?" / "Subscribe me back" (kept from legacy) / "You're subscribed again" / "You'll keep
   getting emails from the Ministry of Health team that sent you this one." (replaces "Excellent choice!").
5. Errors: "This link doesn't work" / "It may be incomplete, or only part of it was copied. Nothing was changed." /
   "To unsubscribe, use the Unsubscribe link in the latest email you got. Or reply to that email and ask the sender to
   stop emailing you."; "Too many tries" / "Too many requests came from your network. Wait a few minutes, then try
   again."; "Something went wrong" / "We couldn't unsubscribe you. Try again in a few minutes."; "We couldn't send your
   reason. You're still unsubscribed. Try again, or leave it."; "We couldn't subscribe you back. You're still
   unsubscribed. Try again in a few minutes."
6. Test: "This is a test email" / "Unsubscribe links in test emails don't change anything. People who get the real
   email can unsubscribe from it."
7. Tagline: "Postman is how Singapore government agencies email the public."
8. Email footer: "Don't want emails like this? Unsubscribe", moved above the confidentiality sentence.

## UX-58: stop, resume, halt and the report on the status page (S-055, S-057, S-062)

Drawn on `status.html` from `_gen/status.py` (shots `shots/status-<state>-{1280,320}.jpg`), following SA-54
(`docs/rewrite/notes/system-architect-wave1-engine.md`) and the PM's provisional rulings. Hallmark `sloplint --scope app`:
0 FAIL, 0 WARN on `status.html`, `confirm.html` and `preview-test.html`. Each dialog is drawn over the page state it
opens from (`EXPAND` in the generator).

| State | What the officer sees |
|---|---|
| `9b`, `9c` | Sending gains a secondary "Stop sending" (square icon) under the progress line. Not shown while Starting (SA-54 Q-E1 (a): 409 `not_stoppable_yet`) |
| `stop-confirm` | "Stop sending?" sheet: Campaign, "Sent so far 1,250 of 4,812", what Stop does, that Resume exists. Keep sending, then the primary Stop sending |
| `stop-failed` | Danger note: "We couldn't stop sending. Sending carries on." Primary Try again |
| `stopping` | Postmark "Stopping", h2 "Stopping…", in-flight emails finishing; counts show the Not sent row filling. No Resume (409 `still_stopping`) |
| `stopped` | Postmark "Stopped", h2 "Stopped: sent to 1,262 of 4,812", "3,550 emails weren't sent." Primary Resume sending, secondary Download report |
| `resume-confirm` | "Resume sending?" sheet, the send sheet's envelope: To "3,550 recipients", "Everyone not sent yet, and emails that failed" (D-147 (6)); Left out (already sent, unconfirmed, D-022); Skipped "Anyone who unsubscribed, bounced or reported spam since sending started"; "Send to 3,550 recipients" |
| `resume-failed` | Danger note: "We couldn't resume sending. Nothing was sent." Try again |
| `halting` | Halted at once (SA-54 §2), counts settling: "What to do next" warning note; Download report primary; Resume unavailable with "You can resume in a few seconds, once the last emails finish." |
| `halted` | As `halting` with Resume available (secondary). The halt is on the status page only (Q-E2 (a)) |
| `report-downloading` | After clicking Download report: "Downloading <file>.csv. A large file can take a minute." (`role="status"`) |
| `stop-noreply` | FE-97 (2): Stop got no reply (timeout or network). The sheet closes, the run is refetched and the page shows its real state (here Stopping), with the info note "We didn't hear back. Check the status below before trying again." focused. The same note and behaviour apply to Resume with no reply. The failed sheets (`stop-failed`, `resume-failed`) are for a real error answer only |
| `report-deleted` | 30 days after sending: no Download; "The report and every recipient's details were deleted on 29 Nov 2026, 30 days after sending. The counts below stay."; the preview loses its row line and the envelope its "390 left out" line (FE-97 (6)); side "Report: Deleted 29 Nov 2026" |

Sent, Stopped and Halted all carry Download report (a plain `<a href download>`, no JS, streamed; no "preparing"
state, Q-E5) with "The report is a CSV file of every recipient and what happened to their email. Available until 29 Nov
2026." The side facts gain Stopped or Halted times and "Report: Until 29 Nov 2026". The counts table gains a "Not
sent" row ("Held when sending stopped. Resume sends these.", the report's word for `unsent`); in Stopped and Halted the Failed
row adds "Resume tries these again." The "Until <date>" is the latest run's finished_at + 30 days: it moves after a
Resume, and there is no date while a run is sending (SA-56).

`preview-test.html` gains `refused-blocked`: a test address on the blacklist, with "Postman can't email this address. It
bounced or was marked as spam before." above the field, as `refused`. The file is regenerated from `_gen/preview.py`, so
its inert backdrop now matches the current `campaign-v4.html` (the toolbar lost stray `aria-pressed`/`aria-disabled`
attributes); nothing in the dialog changed except the new state.

**Build notes:**
- One primary per state: Resume sending when Stopped; Download report when Halted, because checking the bounces comes
  first. Stop sending is secondary; the dialog's primary is the Stop.
- Stop, Resume and their failures are `alertdialog` sheets as the send confirmation, with the same 320 footer order.
- The status line's announcements gain "Stopping.", "Sending stopped. Sent to 1,262 of 4,812.", "Sending halted: too
  many emails bounced.", "You can resume sending now." and "Downloading the report.".
- A halted campaign's Resume uses the same Resume sheet (count 4,572); not drawn separately.
- FE-97 (3): a 409 race (Stop just as the run finishes, `already_finished`; Resume after another tab resumed,
  `not_resumable`) closes the sheet and refetches, with no error: the page's new state says what happened.
- No reply (ruled by main): the sheet closes and the page refetches its real state; the failed sheets show only for a
  real error answer. `stop-noreply` adds one note so the case where the Stop didn't land isn't silent: without it the
  sheet closes onto a page still saying "Sending", with nothing telling the officer why.
- "Not sent" is a status-page row only; the list's "Sent with problems" rule is unchanged (main, FE-97 (5)).
- FE-97 (4): a report download that fails (429, 410) shows only the browser's own failed download; accepted.
- UX-60 rulings: the queued row reads "Waiting to send" (was "Not sent yet"), matching the report CSV; "Not sent"
  stays for rows held by Stop. Halted step 2 gains the corrected-file road.
- As built (FE-98, accepted): "Stopped: sent to N" uses the same count as "Sent to N" (accepted, delivered, complained),
  so the mockup's 1,262 reads 1,254 in the app; the side "Report" reads "Available" while halting (the date exists
  once the stop job finishes); Starting after a Resume has no count.
- Not drawn: Stopped and Halted chips on the list (FE-70's shared chip, words pinned in FE-94); the 409
  `report_deleted` Resume after 30 days (Resume hides once the report is deleted).

**Copy for the PM:**
1. "Stop sending", "Stop sending?", "Sent so far", "Postman holds every email it hasn't handed over yet. Emails already
   sent can't be taken back.", "You can resume later. Resume sends to everyone not sent yet.", "Keep sending", "We
   couldn't stop sending. Sending carries on. Check your connection, then try again."
2. "Stopping…", "You stopped sending at 10:58 am SGT. No new emails go out. Emails already handed over are finishing,
   which takes a few seconds."
3. "Stopped: sent to 1,262 of 4,812", "You stopped sending at 10:58 am SGT. 3,550 emails weren't sent. Resume sending
   to send them.", "Resume sending".
4. "Resume sending?", "not sent yet, from flu-oct.csv", "Left out: 1,262 already sent, and 2 unconfirmed (they may have
   arrived)", "Skipped: Anyone who unsubscribed or bounced since you stopped", "Emails already sent can't be taken back.
   You can stop again.", "We couldn't resume sending. Nothing was sent." The count on the button can be a little higher
   than what goes out (SA-54 §4); the Skipped line says why.
5. "Halted: too many emails bounced", "Postman stopped sending at 10:59 am SGT because 14 of the 240 emails sent so far
   bounced. More than 1 in 20 bouncing usually means the addresses in your file are old or mistyped." "What to do
   next": "Download the report and filter the Status column for Bounced, to see which addresses bounced." / "If the
   rest of your file is right, resume sending to the other 4,572 recipients. Postman won't email the bounced addresses
   again, so they're skipped. If not, leave this campaign stopped and send a new campaign with a corrected file." (UX-60,
   ruled) / "You can resume in a few seconds, once the last emails finish."
6. Report: "Download report", the availability line, "Downloading <file>. A large file can take a minute.", the
   deleted line, "Recipient details were deleted 30 days after sending.", and the "Not sent" row.
7. **Send sheet (`confirm.html`, all states):** "Once sending starts, you can't stop it or take emails back." becomes
   "Emails already sent can't be taken back. You can stop the rest." The old line is untrue once Stop exists; the app
   has it at `SendDialog.tsx:305,315`. `PRODUCT.md` also says sending can't be stopped (D-098).
8. Test dialog: "Postman can't email this address. It bounced or was marked as spam before." (given by the PM).

## UX-62: mailing lists and the recipients choice (S-042, S-043, M-01, J10)

New scope: legacy's "lists" were saved CSV files with no members or unsubscribe (`legacy/frontend/src/classes/List.ts`),
dropped in `legacy/backend/src/database/migrations/20230710095720-remove-managed-list.js`. Drawn before SA-59 existed, so
every behaviour below that the note may rule differently is listed under "Questions". Generators: `_gen/lists.py` (new),
`_gen/recipients.py`, `_gen/v4.py`, `_gen/common.py` (the top bar). Hallmark `sloplint --scope app`: 0 FAIL, 0 REFLEX,
1 WARN (F4, two filled button recipes: the danger Delete list and the navy primary never share a screen; waived).

**Top bar.** Campaigns, Mailing lists, API keys (`common.NAV`; `page(current=...)` marks the current one). Under 40rem
the links wrap to a second row under the wordmark and Sign out (the app's bar already wraps, `shell.tsx`). Screens not
regenerated in this round still show one link in their shots.

| Screen | File | States |
|---|---|---|
| Lists index | `lists.html` | `full` (6 lists: Name, Recipients, Unsubscribed, Last updated, Used by: scheduled, sending and draft campaigns, SA-59 e5d26be), `loading`, `error`, `empty` (first use), `nomatch`, `create`, `create-error` ("Enter a list name."), `create-busy` |
| A list | `lists.html` | `detail` (count, Columns, Used by, Recent campaigns, Created/Updated, Recipients tab with Find and pages), `detail-loading`, `detail-empty` (just created), `detail-unsub` (Unsubscribed tab: address, when, from which campaign, reason), `saved` ("Added 120 recipients. The list now has 4,932.") |
| Add or replace | `lists.html` | `add` (upload), `add-paste`, `add-checking`, `add-error` (no recipient column), `diff-add`, `diff-replace`, `diff-saving` |
| Delete | `lists.html` | `delete` (names the list, the count and the draft that loses its recipients), `delete-busy`, `delete-blocked` (a scheduled campaign uses it) |
| Choose recipients | `recipients.html` | `choose-list` (default when the officer has lists), `choose-loading`, `choose-error`, `choose-nolists` (CSV preselected, a link to create a list); the CSV states `upload`, `upload-replace`, `err-*` now sit under the same choice with "A CSV file" selected |
| List review | `recipients.html` | `review-list`: 4,782 will receive from the list (4,812 people); Left out (30) is only "Unsubscribed from this list" and "Bounced or reported as spam before"; no Invalid, Repeated or "Keep repeated addresses" (a list is already checked and de-duplicated); the snapshot note |
| Campaign page | `campaign-v4.html` | `list-ready`: To reads "4,782 recipients from the list Flu jab reminders", with Review and Change recipients |

**Design choices.**
- Create asks only for a name, then lands on the empty list, so creating and adding share one Add flow.
- Add and Replace are two buttons on the list, one dialog. The file is checked first and nothing changes until the
  officer saves from a counted summary (the S-042 diff). The save button states the change: "Add 120 recipients",
  "Remove 192 and add 350", with "192 people will be removed from the list." beside it. Removed and invalid rows are
  amber and downloadable.
- Paste is one address per line; pasted people have no fields. Checking a paste uses the same summary.
- The unsubscribed count is part of the list's count ("27 of them unsubscribed from this list"), and an upload that
  includes them says "stay unsubscribed. An upload can't subscribe someone again." Only the citizen can lift it (ADR-0003 §8).
- The list picker inside the campaign is 4 columns (choice, List, Recipients, Columns) and flags lists that lack a
  field the message uses ("No name, clinic or date column"); choosing one is allowed and the To row then shows the
  existing missing-field flag. FE-115 decides whether the picker loads with the campaign chunk or lazily.
- Scheduled and sending campaigns block delete, with a button to the campaign. A draft doesn't block; the confirm
  names it.

**Copy for the PM (new or changed).**
1. Nav "Mailing lists", "API keys". Index lede: "Lists keep the people you email often. Each list has its own
   unsubscribe: someone who unsubscribes from a list gets no more emails sent to it." Empty: "Keep a list of people you
   email often" / "Upload your recipients once, then pick the list when you send a campaign. Each list has its own
   unsubscribe, so people who unsubscribe from a list don't get its next email." "Create a list". Used by values:
   "Scheduled: <campaign>", "Sending: <campaign>", "1 draft", "Not in use".
2. Create: "List name", "Only you see this. For example "Flu jab reminders".", "You add recipients next.", "Enter a list name."
3. List page: "On this list", "27 of them unsubscribed from this list, so campaigns to it skip them.", "Nobody yet",
   "Columns", "Campaigns to this list can use these as fields, like {{name}}.", "None yet. They come from your first
   upload.", "Used by", "Recent campaigns", "Sent <date> to 4,785", tabs "Recipients (4,812)" / "Unsubscribed (27)",
   the Unsubscribed tab's intro ("These people used the unsubscribe link in an email sent to this list. Campaigns to
   this list skip them, even if a later upload includes them. Only they can subscribe again, from the link in their
   email."), "No reason given", "Delete list".
4. Add/Replace: "Add recipients", "Replace all recipients", "To Flu jab reminders. Nothing on the list changes until
   you check and save.", "Upload a CSV file" / "Paste email addresses", "One address per line. You can copy a column
   from a spreadsheet. Pasted recipients have no fields, so {{name}} shows blank for them.", "Check 3 addresses",
   "Checking rows… 100 checked so far. Nothing on the list changes until you save.", the summary rows (New recipients,
   Already on the list, Staying on the list, Unsubscribed from this list, Removed from the list, Invalid addresses,
   Repeated in your file) with their lines, "After this, the list has 4,932 recipients. Columns stay the same:",
   "Campaigns already scheduled to this list send to whoever is on it when sending starts."
5. Delete: "Delete Flu jab reminders?", "This deletes the list and its 4,812 recipients. You can't undo this.",
   "1 draft uses this list: <name>. It will have no recipients until you choose some.", "Reports of campaigns already
   sent to this list are kept.", "Keep the list"; blocked: "You can't delete this list yet", "<campaign> is scheduled to
   send to this list on <time>.", "Cancel its schedule first, or wait until it has finished sending.", "Go to <campaign>".
6. Campaign: "Choose recipients" replaces "Upload recipients" (dialog title and the To button); "Change recipients"
   replaces "Upload a different file" on the To row and in the review (the file-error fixes keep "Upload a different
   file"); To's empty line "Nobody yet. Choose one of your mailing lists, or upload a CSV file with a column named
   recipient."; the two choices "A mailing list" / "A CSV file, for this campaign only" and their lines; "Use <list>";
   "Search your lists"; "To reuse recipients across campaigns, create a mailing list first."; review "from the mailing
   list <name>, 4,812 people", "Unsubscribed from this list", and the snapshot note "This campaign sends to whoever is
   on the list when sending starts. If you add or remove people before then, the count changes. We check unsubscribes
   and bounces again at that moment too."

**Questions (drawn as the simplest option until SA-59 or `main` rules).**
1. Add: does a member already on the list get their fields updated from the file (drawn) or kept?
2. Add with different columns: drawn only the same-columns case. Options: refuse a file missing a list column, or add
   it blank; ignore extra columns, or add them.
3. Replace: removed members who had unsubscribed. Their list-scope suppression must survive (drawn: it does, the
   summary doesn't mention them).
4. Delete: what happens to the list's unsubscribes? If they go with the list, a re-created list emails them again.
   Drawn copy is silent; it needs a rule before build.
5. Delete with a draft using the list: drawn as allowed; the confirm names the draft (SA-59 `list_missing` blocker).
6. Removing one member, and downloading the list as CSV (ADR-0003 §1 mentions both): not drawn, not in S-042's AC.
7. Default source in "Choose recipients": the mailing list when the officer has any (drawn), or the last one used.
8. Confirm sheet and status envelope for a list campaign: "from flu-oct.csv" becomes "from the list Flu jab
   reminders". Not redrawn; same component.

## UX-63: schedule, reschedule, cancel, and progress counts (S-054, S-061, SA-60)

Follows `docs/rewrite/notes/system-architect-wave2-schedule.md` (SA-60). Legacy: a separate "Schedule your campaign"
modal with bare date and time inputs, no time zone, and a page reload on error
(`legacy/frontend/src/components/dashboard/create/scheduling-modal/SchedulingModal.tsx`); a scheduled campaign shows
"Your campaign has been scheduled!" with "Cancel scheduling" and "Reschedule Campaign"
(`legacy/frontend/src/components/common/CampaignScheduledInfo/CampaignScheduledInfo.tsx`), and cancel says "Your campaign
will be saved as a draft" (`.../cancel-scheduling-modal/CancelSchedulingModal.tsx`). Generators: `_gen/confirm.py`,
`_gen/status.py`, `_gen/list.py`. sloplint `--scope app`: 0 FAIL, 1 WARN on `status.html` (69: "9:00" printed in several
places, counted across hidden states; one state shows it in the postmark, the headline and the Starts fact, as Sending
already does for Started; waived).

| Screen | States |
|---|---|
| `confirm.html` (all states reshot; the backdrop is now the v4 page) | Every 8x state gains "When to send": Now (default) or At a time I choose. `when-later` (date and time inputs read as SGT, a live "Starts Fri 20 Nov 2026, 9:00 am SGT, in 22 hours.", the stamp reads "Starts 20 Nov 9:00 am", primary "Schedule for 4,812 recipients", "You can change the time or cancel until it starts."), `when-past` ("Choose a time after 10:52 am SGT today.", also the server's 400 `schedule_in_past`), `when-empty` ("Enter a date and a time."), `scheduling`, `schedule-error` ("We couldn't schedule this campaign. Nothing was scheduled.") |
| `status.html` | `scheduled` (postmark Scheduled, "Scheduled for Fri 20 Nov 2026, 9:00 am SGT", Change time, Cancel schedule, "What you're sending" preview, side "Starts"; no counts, no run), `scheduled-list` (To "4,782 recipients now, from the list Flu jab reminders, Counted again when sending starts"), `reschedule`, `reschedule-past`, `cancel-confirm`, `cancel-failed`, `cancel-too-late` (409 `already_started`: the sheet closes onto Starting with "Sending started before your cancel reached us, so the schedule wasn't cancelled. You can stop sending once it's under way.") |
| `status.html` S-061 | Every state with counts gains "Not sent to, decided when sending started": Invalid addresses 312 (the import's `invalid_count`; 0 and hidden for a list), Unsubscribed or bounced before 30 (`skippedUnsubscribed + skippedBlacklisted`). Starting still shows no number (L17) |
| `list.html` | `full` has a Scheduled row (clock chip, "Starts Fri 20 Nov, 9:00 am SGT" in the Sent column); the status filter gains Scheduled. All list shots reshot (new top bar) |

**Choices.**
- Scheduling lives in the send sheet, so a scheduled send passes every check Send now does (SA-60 §4) and shows the same
  summary. One Send button on the page, no separate Schedule button.
- The page's minimum is the next whole minute in SGT; the error names the current time so the fix is obvious.
- A scheduled campaign is the status page (as legacy, `EmailDetail.tsx:38`): read-only, with Change time and Cancel
  schedule, both secondary (neither is the safe default). Editing means cancelling, which the page says.
- After Cancel, the page becomes the compose window in draft (not drawn: it is `campaign-v4.html#ready`), with focus on
  the title and the status region announcing "Schedule cancelled. This campaign is a draft again."

**Copy for the PM (new or changed).**
1. Send sheet title "Send this campaign now?" becomes "Send this campaign?". "When to send", "Now", "At a time I
   choose", "Singapore time (SGT). Postman can't send in the past.", "Date", "Time (SGT)", "Starts <date, time> SGT,
   in 22 hours.", "Schedule for 4,812 recipients", "Scheduling…", "You can change the time or cancel until it starts.",
   "Choose a time after <now> SGT today.", "Enter a date and a time.", "We couldn't schedule this campaign. Nothing was
   scheduled." / "Postman is busy or had a problem. Try again in a minute. If it keeps happening, contact us."
2. Status: "Scheduled", "Scheduled for <date, time> SGT", "Postman starts sending then, in 22 hours. You don't need to
   keep this page open.", "It sends to whoever is on <list> at that moment, minus anyone who unsubscribed or bounced.",
   "Until it starts, you can change the time or cancel. To edit the email, cancel the schedule: the campaign goes back to
   draft.", "Change time", "Cancel schedule", "What you're sending", "As row 2 will see it", "Starts" (side),
   "recipients now", "Counted again when sending starts".
3. Change time: "Change the send time", "<campaign>. Now <date, time> SGT.", "Save new time".
4. Cancel: "Cancel the schedule?", "<campaign> won't send on <time>. It goes back to draft, so you can edit it, then
   send it or schedule it again.", "Keep the schedule", "We couldn't cancel the schedule. It still sends on <time>.",
   the too-late note, and the announcement "Schedule cancelled. This campaign is a draft again."
5. Counts: "Not sent to, decided when sending started", "Invalid addresses" / "Not valid email addresses in
   <file>.", "Unsubscribed or bounced before" / "They unsubscribed, or an earlier email bounced or was reported as spam."
6. List: chip "Scheduled", "Starts <date, time> SGT", filter option "Scheduled".

**Questions.** SA-60's Q-S1 to Q-S3 are the PM's. Q-S4 (Send now on a scheduled campaign): drawn as Cancel, then the
normal Send; no one-click "Send now". The furthest date is the input's `max` (one year, Q-S3); its error copy, if the
PM keeps a limit: "Choose a date before <date>."

## UX-64: API keys (S-080, F-70, J12, SA-61 §3)

`api-keys.html` from `_gen/api_keys.py`, shots `shots/api-keys-<state>-{1280,320}.jpg`. Follows SA-61 §3 (key
`pw_<16 hex>_<64 hex>`, shown once, `last_five`, 6-month `valid_until`, contacts 1-10, no rename, expired keys listed until
deleted). Legacy: `legacy/frontend/src/components/dashboard/settings/api-key/ApiKey.tsx` (table: Key Label, Last 5 Digits,
Contacts, Expires At; "Confirm delete"), `CreateUpdateModal.tsx` ("Create a new API key", Key Label, Contact Emails),
`CopyModal.tsx` ("Your API key has been successfully created", Copy, "only be shown once"). sloplint `--scope app`:
0 FAIL, 1 WARN (F4, the danger Delete key; waived as in UX-62).

| States | What the officer sees |
|---|---|
| `full` | Lede (no guide link until S-103, D-155); an amber note naming any key that expires within 30 days, with the rotation steps; table Label, Key (`pw_…3b6d2`), Expiry badge ("Expires in 12 days" amber, "Expires 14 Apr 2027" plain, "Expired 3 Oct 2026" danger), Last used (SA-61 Q-A5, drawn), Expiry reminders to, Edit and Delete |
| `loading`, `error`, `empty` | Skeleton rows; "We couldn't load your API keys…" with Try again; first use explains what a key is for and "You only need one if a developer or vendor has asked for it." |
| `create`, `create-error`, `create-busy` | Label and "Expiry reminders to" (one address per line, up to 10); errors "Enter a label." and the invalid-address line naming the address |
| `created`, `created-copied`, `created-unticked`, `created-ticked` | `alertdialog`, no close button; Escape and the backdrop do nothing. The whole key in a wrapping read-only box with "Copy key" ("Copied", and "Copied to your clipboard." in a status line). Done is unavailable (`aria-disabled`, described "Tick the box to continue.") until "I've saved this key somewhere safe" is ticked; pressing it unticked shows "Tick the box to show you've saved the key." and moves focus to the box, as the send sheet's 8l |
| `edit`, `edit-error` | "Edit expiry reminders" for one key (the only editable thing, as legacy) |
| `delete`, `delete-busy` | Names the key and when it was last used; "A system using this key stops being able to send email as soon as you delete it. You can't undo this."; the rotation advice; "Keep the key" / "Delete key" |

**Copy for the PM.** Nav "API keys"; "Create an API key"; the lede; the 30-day note ("1 key expires in 12 days: <label>.
Create a new key, switch your system to it, then delete the old one."); column names (Label, Key, Expiry, Last used,
Expiry reminders to); the badges; "Postman shows only the last 5 characters of a key. Keep the whole key in your
system's secrets store."; empty state ("Send email from your agency's systems", its two paragraphs); create ("Label",
its hint, "Expiry reminders to", its hint, "Create key"); copy-once ("Copy your new API key", "<label>. Works until
<date>.", "This is the only time you'll see this key. Put it in your system's secrets store now, or give it to your
developer through a safe channel. Don't send it by email or chat. If you lose it, create a new key and delete this
one.", "Copy key", "Copied", "I've saved this key somewhere safe", "Done"); edit ("Edit expiry reminders", "Save");
delete (above). "Contacts" is renamed "Expiry reminders to" because that is all they're used for (SA-61 §5, S-081).

**Questions.** (1) Q-A5: Last used is drawn; drop the column if the PM says no. (2) Q-A4: the contacts hint doesn't
restrict domains (any address, as legacy). (3) The 30-day note threshold matches S-081's first reminder; S-081 isn't
scheduled, so until then the note and badge are the only warning. (4) Where the API guide lives (docs link target) is
open.

## Review round: FE-115, FE-109, SA-63 on UX-62..UX-64

Changes made (no ruling needed; they follow SA-59 bb67086/e5d26be, SA-60 bfce478, SA-61 e7fc5e0 or buildability):

- **lists.html**
  - "Repeated in your file" keeps the first row, as the import does (`packages/core/src/recipients/import.ts`).
  - Members and Unsubscribed tabs page with Previous and Next only ("1 to 5 of 4,812"); page numbers need OFFSET, slow at 1M.
  - New **Remove recipients** (SA-59's third mode, how one member or a halt's bounced addresses come off a list):
    `remove` (paste, or upload a CSV; only addresses used), `diff-remove` (On the list 3, Not on the list 2, Unsubscribed
    1 "stay unsubscribed"), "Remove 3 recipients".
  - `diff-replace` shows the column change: "New column: ward. No longer on the list: date. Campaigns to this list that
    use {{date}} will be flagged." Add keeps missing columns and adds new ones (blank for existing members); a paste
    blanks nothing (SA-59 Q-L4 as revised).
  - `list-changed` (409 `list_changed`): "This list changed after your file was checked. Nothing was saved." with "Check
    the file again".
  - `applying`: saving is a background job, so after Save the dialog closes and the list shows "Saving your changes to
    this list… A large list can take a minute. You can leave this page; the list shows the changes when it's done." Add,
    Replace and Remove are hidden while it runs; the page shows the same note after a reload while the import is `applying`.
  - `delete-list-busy` (409 `list_busy`): "This list is being updated, so it wasn't deleted. Try again in a minute, once
    the changes are saved."
  - Drafts are back in Used by and the delete confirm (SA-59 e5d26be), reverting part of 8afa566.
- **status.html**
  - `reschedule-too-late` (409 `already_started` on Change time): Starting with "Sending started before your new time
    reached us, so it's sending now. You can stop sending once it's under way."
  - Not drawn, behaviour: 409 `not_scheduled` on Cancel or Change time (another tab cancelled) closes the sheet and
    reloads onto the draft compose window with "This schedule was already cancelled, so the campaign is a draft again."
    (never `cancel-failed`).
  - Once the scheduled time passes, the page shows Starting by itself and polls every 5 s until the campaign leaves
    `scheduled` (SA-60 §6); if Postman was down past the time, Starting stays until it recovers (Q-S1).
- **list.html:** the Scheduled chip has no clock icon (colour and the word carry it; saves ~0.3 kB on `/`).
- **api-keys.html**
  - `copy-failed`: "Couldn't copy. The key is selected: press Ctrl+C (⌘C on a Mac)." with the key selected.
  - The key box has `spellcheck`, `autocomplete` and `autocorrect` off and no form (cloud spell checkers, form restore).
  - "Expiry reminders to" is back to **Contacts**: S-081 isn't scheduled, so nothing emails them in wave 2. Hint: "Who looks
    after the system that uses this key: one email address per line, up to 10. Postman contacts them about this key."
    The empty state no longer promises reminders. Add "and reminds them before it expires" when S-081 lands.
  - Label has `maxlength="255"`. An 11th contact: "Enter up to 10 email addresses." (copy only, the `create-error` layout).
  - Last used "Never" is drawn (Vaccination receipts); times are minute-grained ("2 minutes ago"), never seconds.
  - No `beforeunload` prompt: the dialog says to create a new key if this one is lost.

Open for the PM: FE-109's count clash (D-102 (7) folds skipped rows into Failed, while S-061's "Not sent to" table shows
them separately); the "Removed from the list" download (needs a new route); Remove mode in or out.

## PM rulings (D-155)

Remove recipients kept; D-102 (7) amended (Failed is only emails Postman tried; skipped rows are in "Not sent to");
"Removed from the list (CSV)" dropped and no whole-list download; changed/unchanged split out; "Contacts" stays (S-081
out); Q-L2 accepted; Choose recipients defaults to a mailing list when the officer has one; no redraw for "from the list"
on confirm and status; "Send this campaign?" approved; Q-S1 send on recovery, Q-S2 Sent to 0, Q-S3 one year ("Choose a
date before <date>."), Q-S4 cancel then send; no "Read the API guide" link until the docs site (S-103).

## Copy cut (UX-68, D-156)

The human found the screens wordy. Every current screen was cut to D-156's rules. SA-65's 26 must-keep sentences stay,
some in tighter words with the same meaning. Word count: visible words in the default state at 1280, without the top
bar and footer; dialog screens include the page behind them.

| Screen (default state) | Before | After |
|---|---|---|
| `status.html` (`9e-problems`) | 359 | 178 |
| `recipients.html` (`choose-list`, over the page) | 252 | 158 |
| `preview-test.html` (`ready`, over the page) | 266 | 205 |
| `confirm.html` (`8a`, over the page) | 202 | 167 |
| `api-keys.html` (`full`) | 177 | 146 |
| `campaign-v4.html` (`ready`) | 131 | 101 |
| `lists.html` (`full`) | 137 | 111 |
| `signin.html` (`email`) | 31 | 21 |
| `list.html` (`full`) | 232 | 232 (table data; the empty state and create dialog were cut) |
| `editor.html` (`toolbar`) | 135 | 105 |
| `errors.html`, `unsubscribe.html` | 12, 55 | 12, 55 (already short; unsubscribe is citizen copy, mostly SA-65 24-25; its `test` state lost one sentence) |

Not cut: `email.html` (the officer's message and the legal footer, SA-65 26); `test.html`, `campaign.html` and the
v2/v3 variants (records, superseded by `preview-test.html` and `campaign-v4.html`).

**What changed, by rule.**
- **Once per screen (1, 5):** status drops the envelope's "390 left out", the side's Subject, Last test and Finished
  (the postmark has it), Updated except while live, and the "12 bounced, 3 failed…" sentence the table repeats. The
  campaign page drops "390 rows left out", "Saved at 10:51 am" (now "Saved"), "Draft created at…" and "Changes save
  as you type." The review drops the row count and "Other columns in your file". Test results drop the time and row.
- **Label and value (2):** status and review tables are label, action, number; the "What it means" columns are gone.
- **On demand (3):** one "What each status means" disclosure under the status counts, one "What these mean" under
  the review's Left out. Subject's "Type {{ to add a field" hint is gone (Insert field does it).
- **Errors (6):** one sentence with the fix, for example "Save flu-oct.csv as CSV UTF-8 (in Excel: File > Save As), then
  upload it again." and "Nothing was sent. Try again in a few minutes."
- **Empty (7):** "No campaigns yet", "Save people you email often as a list", "No API keys yet", To "Nobody yet.",
  From "No sender yet.", each with its button.
- **Kept (4, SA-65):** send, schedule, stop, resume, halt step 2, cancel schedule, replace, remove, delete list,
  delete key, the key shown once, report availability and deletion dates, "Stay unsubscribed. An upload can't
  subscribe someone again.", "Pasted recipients have no fields.", the list snapshot line on the list review, the
  blacklist refusal, and the citizen unsubscribe page's scope sentence, buttons and "Nothing changes until you press
  Unsubscribe". The send sheet's new `when-list` state draws a list campaign: "from the list Flu jab reminders"
  and SA-65 4's line, "Sends to whoever is on the list when sending starts." Every SA-65 sentence is visible beside its
  action, never inside a disclosure.

**Where a rule bends (for the PM).** Rule 3 says help text shows only on focus or error. Format and limit hints stay
visible but short: "Up to 5", "One per line, up to 10", "Time (SGT)", "CSV, up to 1,000,000 rows and 200 MB", "Only
you see this.", "Shown after the subject in the inbox." The officer needs them before typing (WCAG 3.3.2). A hint that
appears only on focus is missed by screen-magnifier users and makes the layout jump. "No test sent yet. Recommended."
stays (D-123). Ruled by the PM: format and limit hints stay visible (D-156 rule 3 amended). sloplint `--scope app`
across all 12 screens: 0 FAIL, 2 WARN waived as before (69 on `status.html`, F4).

D-156 addendum: sign-in `send-failed` and `signin-failed` keep "If it keeps happening, contact us." with the link: a
locked-out officer has no other way forward.

## UX-70: sending animation and auto-update (S-064, S-065)

`status.html`, generated by `_gen/status.py`. The animation is a working CSS prototype in the page: open `status.html#9b`
or `#9a` to watch it. New states: `refreshing` (Refresh pressed) and `reduced` (Sending as `prefers-reduced-motion` shows
it). Changed: `9a`, `9b`, `9c`, `firstfail`, `9d`, `9e`, `9e-problems`, `stopping`, `stopped`, `halting`, `halted`.
Shots: `shots/status-<state>-1280.jpg` and `-320.jpg`.

**Auto-update (S-065).** One sync line sits under the run and above the counts it describes. The side panel's "Updated"
row is gone, so the time appears once.
- Starting, Sending, Stopping, Halting: "Updates every 5 seconds. Updated 10:58:05 am SGT" and a small Refresh button.
- Sent, Stopped, Halted (the 24 h of 60 s polls): "Updates every minute. Updated 11:20:14 am SGT" and Refresh, with "Results can take a few hours to arrive." first after Sent (D-161). After those
  24 hours, or once the report is deleted, the line goes away.
- Refresh fetches at once. While the fetch runs the button reads "Refreshing…" with a spinner and is `aria-disabled`.
  Focus stays on it.
- 9c and firstfail fold into the same slot: the existing "Couldn't refresh at … Retrying…" text in the error note, and the
  button is the same "Refresh" (it was "Refresh now").
- The line is not a live region. The status paragraph still announces state changes only (D-102). A successful manual
  refresh is silent; a failed one announces "Couldn't refresh. Retrying." as today.
- Cadences come from `apps/web/src/campaigns/RunStatus.tsx:23-25`.

**Sending animation (S-064).** CSS only, decorative (`aria-hidden`), no JS beyond a `moving` class the app sets.
- Starting and Sending: the Sending postmark's cancellation lines turn dashed and flow toward it (1.2 s loop).
- Sending: three small letters ride above the filled part of the progress bar, from its start to the leading edge, fading in
  and out (3.6 s each, staggered). `--p` on `.run` is the progress percentage, so they always end where the count does.
- It pauses on 9c and firstfail: while we can't refresh, we can't say sending is moving. It's also off for Stopping,
  Scheduled and every finished state.
- Sent: when a run turns Sent while the page is open, the Sent postmark lands once (scale 1.15 to 1, 260 ms). A page loaded
  already Sent shows it still. `#9d` plays it on load as the prototype.
- `prefers-reduced-motion: reduce`: nothing moves. The letters are hidden and the lines are solid (state `reduced`).
- Counts and the bar never animate (DESIGN.md Motion). There is no home JS cost; the CSS adds under 1 kB.

Ruled (D-161): after Sent the sync line reads "Results can take a few hours to arrive. Updates every minute. Updated
11:20:14 am SGT" with Refresh; the separate "numbers may still change" sentence is gone.

## UX-72 (part): fallback values (S-038, D-160)

`editor.html` states `fallback`, `link-fallback`, `image-fallback`, `fallback-flagged`; `recipients.html` states
`review-fallback`, `review-fallback-missing`. Shots `shots/editor-<state>-*.jpg`, `shots/recipients-<state>-*.jpg`.

- **(a) The chip.** `{{name|there}}` is one field chip, drawn exactly as typed: `{{name` and `}}` in the chip's navy 600,
  `|there` in the same chip at weight 400. One look in the editor, the subject, the campaign page and the review, so the
  officer always sees the fallback where they wrote it. A fallback field is never drawn as unknown (dashed danger), because a
  missing column is met (D-160 (1)). If the same field is also used without a fallback, it's required, and plain
  `{{name}}` chips follow the existing rules.
- **(b) Review: yes, list it.** The field check shows a fallback-only field so the officer sees what those rows get:
  - Column present, some rows empty: check mark, "`{{name|there}}` **120 rows empty**. They see “there”." plus Download (CSV).
    Not a warning, because nothing is wrong.
  - Column present and full: check mark and the chip, as any field.
  - Column missing: info mark, "`{{name|there}}` Not in your file, so everyone sees “there”."
  - A column used this way is listed here, so it doesn't appear again under "other columns".
- **(c) Blocker copy.** In the link and image dialogs, the field error above Web address or Image address reads:
  "Fallbacks work in text only. Remove “|https://go.gov.sg/flu” from the address." Insert is held until it's fixed. In
  saved content (paste, legacy HTML: save never strips, D-160 (2)), the link is drawn in danger with a wavy underline, and the
  message flag reads "Fallbacks work in text only. Remove “|https://go.gov.sg/flu” from the link “Book your slot”." For an
  image: "… from the image “<alt text>”." Send and test are held with the existing "Fix the flagged section first: Message."

S-065 as built (b144a482, reviewed 2026-11-26): the after-Sent sync line stays visible while "Downloading <file>…" runs
(the mock hid it in `report-downloading`); the refresh time is still worth showing during a download. Accepted.

UX-70 follow-up (FE-125): both Sent and Sent with problems land when a run finishes on the open page. Stopped and Halted
don't, because they're interruptions. 9f (nobody left) has no sync line.

## UX-71: password-protected email (S-037, S-044, S-072)

> **Superseded by UX-73 (D-177, 2026-11-24).** Password-protected email is dropped. `protected.html`, `unlock.html`, their
> generators and shots stay as they are for history; they are not regenerated. Other places that still show the password type,
> also superseded: `list.html`'s duplicate-protected state, the mascot model sheet's "hold a locked letter" (`protect`) pose, and
> journey J6 in `../../journeys.md` (now marked).

Designed to system-architect's SA-66 draft (`docs/rewrite/notes/system-architect-wave3-protected.md`) and its recommended
answers Q-P1 to Q-P5, not yet ruled. Legacy: `legacy/frontend/src/components/dashboard/create/email/ProtectedEmailRecipients.tsx`,
`legacy/frontend/src/components/protected/Protected.tsx`. Generated by `_gen/protected.py` and `_gen/unlock.py`.

**Officer, `protected.html`.**

| State | What it shows |
|---|---|
| `create`, `create-protected` | The create dialog gains Type: Standard email or Password-protected email, with "Can't be changed later." (Q-P1) |
| `draft` | The campaign page with a "Password-protected" tag by the title. To says "Nobody yet." with Write protected message. The inbox email (Message A) carries `{{recipient}}` and `{{protectedlink}}`, and a hint names the only two fields |
| `a-missing`, `a-field` | Message blockers: "Add {{protectedlink}} to the message. It's the link recipients open with their password." and "{{name}} can't be used here, only {{recipient}} and {{protectedlink}}. Put {{name}} in the protected message." |
| `b-write` | The Protected message and recipients sheet. The protected message (Message B) has the full editor, and a warning that Postman doesn't store it. Mailing list is shown unavailable, with why (D-024). Columns needed are worked out from Message B. Lock and upload is unavailable until a file is chosen |
| `b-errors` | The browser's file check, first problems with row numbers: an empty password, an invalid recipient, a field the message uses that isn't a column |
| `b-big` | More than 10,000 rows (Q-P2): "Split it into 2 campaigns." |
| `b-ready` | File checked: "4,812 recipients, each with a password". The short-password warning gives a count and doesn't block (Q-P3). "Lock and upload 4,812 messages" |
| `b-locking` | "Locking messages: 1,240 of 4,812", a bar, "About 6 minutes left. Keep this tab open." Stop and discard |
| `b-leave` | Leaving with an unsent protected message: "Leave and lose the protected message?" Stay is the primary button |
| `b-uploading` | Upload after locking |
| `done` | To: "4,812 recipients from staff-payslips.csv" with "Locked. The protected message isn't stored: to change it, write it again." Review and Start again |
| `b-format` | The import's `protected_format`: "This file couldn't be read. Upload it again from this page." |
| `test` | The test dialog adds: "To see the protected message, open the link in the test and type row 2's password from your file. Each try counts toward that recipient's 5." |

Trimming spaces around passwords (Q-P4) happens silently in the browser; it gets no copy.

**After SA-70 and FE-133 (D-164).**
- **Lock held for problems in Message B.** The browser checks Message B as the server checks Message A, because the server
  never sees it (M13a). In each state below, Lock and upload is unavailable, with the reason under it in the footer:
  - `b-image-checking`: an image placeholder; "Wait for the virus check on payslip-header.png."
  - `b-image-failed`: the flagged image, the flag "payslip-header.png has a virus. It was deleted. Remove or replace it.", and
    "Fix the protected message first."
  - `b-flag`: a Message B problem in the editor's own flag line (here a fallback in a link). Host and field problems use the
    same line.
- **More file errors.** `b-errors` adds "Row 9: the message is too long for this row, over 256 KB once filled in.", and
  `b-nocol` reads "staff-payslips.csv has no password column." A missing recipient column reads the same, naming recipient.
- **The server's check.** `b-checking` sits between uploading and done: the campaign page's "Checking… You can keep working."
- **After Start again and a new upload** (`done-changed`), the test line reads the campaign page's "Changed since your last test
  (10:42 am SGT)", never current (SA-66 §8).
- **Message B's fields before a file is chosen** are plain field chips, as on the campaign page before recipients are checked.
  They aren't drawn unknown: there's no file to be missing from yet. Missing columns show in the file check.

**Citizen, `unlock.html`.** A small page of its own: the masthead, the wordmark, one card. Same page for any id.

| State | What it shows |
|---|---|
| `form` | "This message is password-protected". Password, with "The email you got says what it is." and Show. Open message |
| `opening` | "Opening…" while the key is derived in a Worker |
| `wrong` | "That password didn't work. You have 3 more tries." |
| `locked` | "Too many wrong tries. Try again after 4:27 pm SGT." Open message is unavailable (Q-P5: a flat 15 minutes) |
| `rate` | "Too many tries from your network. Wait a few minutes, then try again." |
| `failed` | Offline or a server fault: "The message couldn't be opened. Check your connection, then try again." The password isn't marked wrong and no try is counted (fullstack-engineer-2's words, built in 272f64d) |
| `notfound` | "This link doesn't work". Check the whole link, or contact the agency that sent it |
| `message` | The S-072 notice, "Only trust links that end in .gov.sg. Don't share the link to this page.", over the message in the citizen email's own look (a sandboxed frame in the build) |

sloplint `--scope app`: 0 FAIL, 0 REFLEX, 0 WARN on both files.

## UX-73: Singpass-verified email (S-144, S-146; D-177 to D-182; ADR 0006)

Replaces UX-71. Designed to ADR 0006 (`docs/rewrite/adr/0006-singpass-verified-email.md`) and infra.md §1.6, with D-180 (no NRIC
or FIN after import, not even masked) and D-182's product answers. The human approved these screens, including the expiry choices (D-186). The "No Singpass?" line is final (D-187). Legacy:
`legacy/frontend/src/components/dashboard/create/email/ProtectedEmailRecipients.tsx` (Message B filled in the browser),
`legacy/frontend/src/components/protected/Protected.tsx` (the citizen page). Generated by `_gen/singpass.py` and
`_gen/singpass_open.py`. Shots: `shots/singpass-<state>-{1280,320}.jpg` and `shots/singpass-open-<state>-{1280,320}.jpg`.

Names on screen:
- Message A is "the email in the inbox".
- Message B is "the private message".
- The type is "Singpass-verified email", with an ID-card icon rather than a padlock: nothing is locked with a password any more.

**Officer, `singpass.html`** (the app's own look per `apps/web/DESIGN.md`; no mascot in working screens, D-118):

| State | What it shows |
|---|---|
| `create`, `create-singpass` | Type: Standard email or Singpass-verified email ("For payslips, results and other private details. The email holds a link, and only the person you name can open the message, after logging in with Singpass."), "Can't be changed later." Choosing Singpass shows **People can open it for**: 30 days, 90 days, 1 year (selected), 2 years. Hint: counted from when sending starts, then each message is deleted and the person sees it expired; changeable until you send (asked of the architect) |
| `draft` | "Singpass-verified" tag. To: "Nobody yet. Write the private message, then upload recipients with their NRIC or FIN." A new **Can be opened for** row: "1 year after sending starts", with Change until sending starts (then fixed). The inbox email uses `{{recipient}}` and `{{protectedlink}}` only, and the hint adds "Everything personal goes in the private message." |
| `a-missing`, `a-field` | "Add {{protectedlink}} to the message. It's the link people open to log in with Singpass and see their message." and "{{name}} can't be used here, only {{recipient}} and {{protectedlink}}. Put {{name}} in the private message." |
| `b-write` | Sheet "Private message and recipients". Info note: "Postman stores each person's message encrypted and shows it only to them. **Nothing here is saved until you upload.** If you leave this page first, it's gone." Mailing list unavailable ("each row needs the person's NRIC or FIN, and Postman doesn't keep lists of them", D-024's rule). Columns needed, worked out from the private message. Hint: name the column `nric` or `fin`, use each person's current number (a new PR's old FIN won't match, ADR §4). "It stays on this computer until you upload." |
| `b-errors` | The browser's check, by **row number, email and reason, never the NRIC or FIN**: "the message is over 256 KB once filled in.", "the NRIC or FIN isn't in the right format. Check it for a typo." (format only, D-192), "the NRIC or FIN is empty", not an email address, a field not in the file. Then: "We don't show NRICs or FINs here. Find each row in your file by its number." |
| `b-nocol`, `b-big` | No `nric` or `fin` column; over 10,000 rows (Q-S6 keeps the cap) |
| `b-image-checking`, `b-image-failed`, `b-flag` | Upload is held while an image in the private message is checking or failed, or the message has a problem (SA-70 M13a, kept) |
| `b-ready` | "4,812 recipients, each with an NRIC or FIN in the right format". Shared inboxes (Q-S5): "6 email addresses are on more than one row with a different NRIC or FIN, such as a shared family inbox. Each person gets their own email and can open only their own message." **Check the private message**: a row picker and Preview |
| `b-preview` | The filled message for one row, in the citizen email's look, headed "Shown only to the person in row 2, after they log in with Singpass", with Previous row and Next row. The note says: "After you upload, you can't look at it again: only the person it's for can open it." This is the officer's only look at the filled message (ADR §1, §8) |
| `b-leave` | "Leave and lose the private message? It isn't saved until you upload." Stay is the primary button |
| `b-size` | The file as built (each row filled in) is over the 200 MB upload cap (D-185): the existing file-size message from `recipients.html`, "staff-payslips.csv is 240 MB. The limit is 200 MB. Delete unused columns, or split it into 2 files." No new copy. A single message over 256 KiB is a problem row (`message_too_large`) in `b-errors` |
| `b-preparing` | Before the upload: "Preparing 4,812 messages…", a bar, "Filling in each person's message on this computer: 2,100 of 4,812. Keep this tab open. The upload starts next." Stop |
| `b-uploading` | "Uploading 4,812 messages…", a bar, "Keep this tab open until it's done. Then Postman checks each row again and stores each message encrypted." No locking step: the server encrypts |
| `b-checking` | To: "Checking and encrypting… You can keep working." |
| `b-format` | `singpass_format`: "This file couldn't be read. Upload it again from this page." |
| `done`, `done-changed` | To: "4,812 recipients from staff-payslips.csv" and "Stored encrypted. Each person can open only their own message, after logging in with Singpass. To change the message, upload again." Review and Upload again. After a new upload, the test line reads "Changed since your last test" (`stale:import` kept) |
| `done-problems`, `review` | "4,800 recipients", "12 rows won't be sent. See which". **No link column anywhere** (D-184 (1)): officers never see a person's private link, in the review, any list, any download or the report. The review dialog lists Row, Email, Why: repeated (same email and NRIC or FIN), unsubscribed, earlier bounce, "The NRIC or FIN isn't in the right format" (the server's re-check, `invalid_nric`). One combined download: "Row number, email and reason only. No NRICs, FINs or messages." (D-184 (1); the engineer confirmed it: one download kind for every row not sent, columns `row, recipient, reason`; standard campaigns keep their per-reason downloads). On phones each row stacks |
| `test` | "The link in the test opens a sample page, postman.gov.sg/p/test, not a real message: only the person named in a row can open theirs. You checked the private message row by row before you uploaded." (Q-S3) |
| `sent` | Sent stamp, "Sent to 4,800 people", Can be opened for "Until 24 Nov 2027, 1 year after sending started. Then each message is deleted." The date is the last full day: "Until the end of 24 Nov 2027" (D-184 (3)). To adds "412 of 4,800 opened. See who opened", linking to `singpass-opens.html`, and "Emails are removed 30 days after sending, on 24 Dec 2026." (UX-74, D-188 replaces Q-S10's "doesn't show who opened") |
| `sent-later` | After the 30-day redaction (D-191): "1,950 of 4,800 opened", no link, and "Emails are removed 30 days after sending, so the list of who opened is gone. The count keeps updating." |

Never on any officer screen: an NRIC or FIN (whole or masked), a password, a lock step, or a claim that Postman's operators
can't read the message (D-178 trusts the operator). The sample data holds no NRIC-shaped string.

**Citizen, `singpass-open.html`** (`/p?id=` and `/p/test`, served by `unlock`; the pop-up postie stands on the card's kraft
edge, as on its pop-up tab, as a still pose file with `alt=""`):

| State | Postie | What it shows |
|---|---|---|
| `login` | wave | "Log in with Singpass to open your message". "Only the person this message was sent to can open it." **Log in with Singpass** (POST `/p/login`). "You'll confirm it in the Singpass app on your phone." (true on a computer, where it's a QR code, and on a phone, where it opens the app; architect's note, D-184 (4)). "No Singpass? Contact the agency that sent you the email." (final, D-187) |
| `test` | wave | `/p/test`: a band, "This is a test page. In the real email, this link opens a page like this one…", over the same card with the button unavailable ("Not available on the test page.") |
| `returning` | none | The message page's first view after the callback, with "You're logged in. For the next 15 minutes you can open other messages sent to you without logging in again." (first view only: the sealed session carries a `welcomed` flag, re-sealed after the first page) |
| `message` | none | "Logged in with Singpass" and Log out (POST `/p/logout`), the S-072 trust note, the message in the citizen email's look (the sandboxed frame), "You can open this message until the end of 24 Nov 2027." |
| `notsent` | puzzled | One page for unknown id, malformed id and a mismatch (N3): "This message wasn't sent to this Singpass account". Check it's the link from your own email; log out if someone else is logged in on this device. Log out. "Think it's yours? Contact the agency that sent the email. They may have a different NRIC or FIN for you." Names no agency, campaign or recipient |
| `delegated` | puzzled | `act` present (Q-S4): "Log in with your own Singpass account. … It can't be opened by someone acting for them." Try again |
| `expired` | rest | "This message has expired. It can't be opened any more. Contact the agency that sent it if you still need it." Shown only to the matching person (N7) |
| `unfinished` | puzzled | Every unfinished login (any callback error but unavailable, a missing or used state, a missing binding cookie, so also a cancel): "You didn't finish logging in. Nothing was opened." Try again restarts with the same id. "If you opened the link inside an email app, try your phone's browser instead." It never says they cancelled, since the server can't tell |
| `down` | rest | 503: "Singpass isn't available right now. Your message is safe. Try again in a few minutes." Try again |
| `rate` | rest | 429, from the per-IP or the per-session limit: "Too many tries. Wait a few minutes, then try again." No button (D-184 (4)) |
| `timeout` | rest | "You were logged out. To keep your messages safe, you're logged out 15 minutes after you log in." Log in with Singpass. Shown when the seal opens but has expired; a seal that won't open (tampered, rotated key) gets the plain `login` page. Neither says anything about the message |
| `cantopen` | puzzled | A KMS failure: "We can't open messages right now. Your message is safe. Try again later." Try again reloads |

**Build notes:**
- No page needs script. Every action is a form button. The mock's state switcher is only for these mock pages.
- The Singpass button here is a plain labelled button. The build uses Singpass's own login button asset and its rules. No
  Singpass logo, QR code or screen is drawn here.
- The postie is decoration and never the only sign of a state. The heading always says it.

**Buildability (fullstack-engineer, 2026-11-24, on 6867170): every state can be built.**
1. **Row preview:** the browser reuses `letter()`, `sanitiseUnlocked` and `frameCsp` (`@postwoman/templating/unlock`).
   - It fills only the row on screen, into a sandboxed `srcdoc` frame.
   - It builds the upload file in chunks (or a worker) that yield to the UI, which is why there's a `b-preparing` step.
   - It checks each message against 256 KiB (a problem row) and the built file against the 200 MiB cap (`b-size`, the existing
     file-size message), per ADR §2 (93ee4b3) and D-185.
2. **Upload bar:** the existing XHR `upload.onprogress` drives it. It measures bytes; the message count beside it is static
   text, and small files jump straight to full. `b-checking` polls like today's "N checked so far".
3. **Problem rows:** no NRIC or message is anywhere, since `import_rows` never holds them.
   - The build drops `protectedlink` from the review table, review lists, problem-row download and report export for
     Singpass campaigns (ADR §2, D-184 (1)).
   - It adds reason texts for `invalid_nric` and `message_too_large`.
   - The combined download is confirmed: columns `row, recipient, reason`, in the review's own words.
4. **Expiry:**
   - Before sending, the row comes from `singpass_retention_days`.
   - After sending, the date is the first run's start plus those days, and it is fixed.
   - `unlock` computes the citizen's date with one join.
   - The nightly job expires messages the night after the date (SGT), so the date is the last full day.
5. **Citizen pages:** server-rendered forms with no script, except the message page's frame-sizing script. Pose files and
   the Singpass button asset are served from the same image under `/p/assets/`, so `img-src 'self'` covers them.
6. **First view and timeout:** as ADR §6 specifies. Every `/p` response is `Cache-Control: no-store`. **Consistency (system-architect, 2026-11-24): passed against ADR 0006 at 6c588d4.** Its two copy notes, the login hint and
the rate-limit heading, are applied above. Showing the expiry date to the matched person is fine, and so is the message page
showing no name (no name scope). Its answers:
- One "didn't finish logging in" page, since Singpass documents no cancel error.
- `returning` is first view only, via a `welcomed` flag in the sealed session.
- `timeout` is shown only for an opened, expired seal.
- Expiry can be changed until sending starts, then is fixed. It counts from the first send; the durations were approved in D-186.
- Nobody can view the private message in the app after upload.
- "Postman doesn't show who has opened their message" is accurate under Q-S10. An aggregate opens count would be a new
  product ask.

The PM agreed the first three and the expiry placement on the same day.

## UX-74: who opened a Singpass-verified message (S-151, D-188)

The human allowed officers to see, by email, who opened their Singpass message (D-188). That replaces the UX-73 line "Postman
doesn't show who has opened their message". It's designed to the PM's brief while system-architect updates ADR 0006.
Generated by `_gen/singpass_opens.py`; the campaign page's `sent` state is in `_gen/singpass.py`. Shots:
`shots/singpass-opens-<state>-{1280,320}.jpg`. App look, no mascot.

**Where it shows:**
- **Campaign page:** the `sent` state's To row adds "412 of 4,800 opened" and **See who opened**.
- **Status page:** `singpass-opens.html` is the status page of a sent Singpass campaign, with an **Opened** section beside
  the delivery report.

**The Opened section:**
- **The count:** for example "412 of 4,800 opened". The second number is the people the email was sent to.
- **What counts as opened:** "Opened means the person logged in with Singpass and saw their message. Each person counts once,
  at their first open. Opening the email in their inbox doesn't count." Nothing here counts email opens or pixels.
- **The list:**
  - Columns: Email, Opened (an "Opened" chip or "Not opened") and First opened (date and time, SGT).
  - Filters: Everyone, Opened and Not opened, each with its count. Find an email address. Pages.
  - On phones each row stacks.
- **Download this list (CSV):** "Email, opened or not, and first-opened time only. No NRICs, FINs, links or messages."
  No NRIC or FIN (D-180) and no private link (D-184 (1)) appear anywhere here.

Stages (D-190, D-191; ADR 0006 §6a at 5704510):
1. **Up to 30 days after the last run:** the list and the count. The list carries a note: "Emails are removed 30 days after
   sending, on 24 Dec 2026. After that you'll see the count only. Download the list before then if you need it."
2. **After that, the count only.** Emails are deleted with the rest of the delivery report (D-022), and Postman stores no
   address on the message. The count keeps updating while the messages can be opened.
3. **After the messages expire:** the count stays on the campaign for its life.

The status page and the campaign page show the count in every stage. First-opened times are exact, to the minute in SGT
(D-188; no rounding).

| State | The count | The line under it |
|---|---|---|
| `opened` | 412 of 4,800 opened | "People can open their message until the end of 24 Nov 2027." Then the 30-day note, the list and the download |
| `none` | 0 of 4,800 opened | "Nobody has opened theirs yet. This updates as people do." Everyone listed as Not opened |
| `sending` | 38 opened so far, of 1,240 sent so far | "It updates as sending goes on and as people open." The status page's 5-second update line shows |
| `stopped` | 96 of 1,254 opened | "Sending stopped at 10:58 am SGT on 24 Nov 2026. People who got the email can still open their message until the end of 24 Nov 2027. 3 opened after you stopped." The list shows those opens with their later times |
| `removed` | 1,950 of 4,800 opened | "Emails are removed 30 days after sending, so the list of who opened is gone. People can still open their message until the end of 24 Nov 2027, and this count keeps updating." Note: "Postman removes recipients' emails 30 days after sending, with the rest of the delivery report. The count of who opened stays with the campaign." |
| `expired` | 2,310 of 4,800 opened before the messages expired | "The messages expired at the end of 24 Nov 2027. Nobody can open them now. Emails are removed 30 days after sending, so the list of who opened is gone." The same note |

**Consistency (system-architect, 2026-11-24, ADR 0006 §6a at 5704510):** checked.
- These hold:
  - An open is recorded once, at the first match and decrypt.
  - The second number is the run's sent count, which survives redaction.
  - The list and its download hold email, opened and first-opened time only.
  - Opens after a stop count.
  - Times are exact.
- One point differed and is now redrawn: the list goes with the 30-day redaction, not at expiry or a year after it, and the
  final count is kept for the campaign's life. The old `cleared` state is gone.

**Buildability (fullstack-engineer, 2026-11-24): every state as drawn at 7ae8fba can be built.**
- **The list and count:** nothing new to store beyond `singpass_messages.first_opened_at` (ADR §6a).
  - The list joins messages to `import_rows`/`deliveries` on `(import_id, row_no)` for the email.
  - Filters, counts, find and pages reuse the recipients review's keyset paging and search.
  - The count is one filtered count over at most 10,000 messages. "Of 4,800" comes from `campaign_stats_shards`.
- **The download:** it streams like the problem-row download and the report export: email, opened, first opened (SGT).
  - ADR §6a also puts first opened as a column in the delivery report. A separate file is kept here, since it is the list
    the officer is looking at.
- **sending:** the count refreshes on the 5-second poll, at one indexed count per poll.
- **stopped:** "3 opened after you stopped" counts `first_opened_at > campaign_runs.stopped_at`.
- **After expiry:** the nightly job writes `campaigns.singpass_opened_count` before the last tombstones go, so the count stays
  for the campaign's life.
  - The engineer's check of 50b2526 held an `expired` state that kept the per-email list, because emails go with delivery
    data after 30 days.
  - That state is now count-only (D-191, 7ae8fba), which they confirmed as buildable.
- **Re-checked on 7ae8fba:** all four questions are buildable as drawn. The download goes with the delivery data at 30 days, so
  its link is hidden once the list is gone, as it is in `removed` and `expired`.


## UX-75: the sending animation as the cycling postie (S-064, D-198)

Replaces UX-70's letters along the progress bar. Everything else on the status page is unchanged, including UX-70's
auto-update line and Refresh (S-065). Page: `status-ride.html`, generated by `_gen/status_ride.py` from `status.py`'s page.
Art: `mascot/round-2/c/poses/ride-loop.svg` and `ride-loop-still.svg`. Shots: `shots/status-ride-<state>-{1280,320}.jpg`.

**The animation.** The pop-up postie rides in place at the bar's leading edge, using the bar as its road. The wheels and
crank turn, the legs pedal with feet on the pedals (the D-198 pedalling), and envelopes stream from the satchel and fade.
- It's an `<img>` of a looping SVG (one 0.8 s crank turn; the envelopes cycle every 2 s), decorative and `aria-hidden`.
- It's 128 px wide (100 px on phones) and moves along with the bar as the numbers update.

| State | What it shows |
|---|---|
| `9b` Sending | Moving. Under the bar, right-aligned: **Pause animation** (a toggle, `aria-pressed="false"`) |
| `paused` | The officer pressed Pause: the still twin, and the button reads **Play animation** (`aria-pressed="true"`). The rest of the page is Sending as usual; only the drawing is still |
| `9c` Couldn't refresh | The still twin, so it never shows motion for progress it can't see. No button. UX-70's error line ("Couldn't refresh at … Retrying…") is unchanged |
| Refreshing…, and dialogs | A manual Refresh in progress keeps it moving, as UX-70 did, since the last refresh worked. A dialog over the page (Stop sending's confirm, or its failure) shows the still |
| `reduced` | `prefers-reduced-motion`: the still twin through `<picture>`. No button, since nothing moves |
| `9d` Sent | The postie stopped at the end of the full bar (the still), with no button. The Sent postmark lands as in UX-70 |

**Rules:**
- **Motion only while it's true:** the page shows the moving file only while the run is starting or sending and the last
  refresh worked, the same condition as UX-70's `moving`.
- **WCAG 2.2.2:** the loop can run past 5 s, so Pause is always there while it moves. Pausing is the page's own action;
  nothing is sent or changed.
- **Filters:** none in the moving file (baked shadows).
- **Size:** root width and height (290 × 200). The image is absolutely placed in a fixed-height track, so there's no layout
  shift.
- **First load:** sizes are 5.1 kB gzip moving and 4.1 kB still. The legs are on both sides of the frame (D-199). They're the status page's own hashed images, fetched when
  that page opens, so they add nothing to what officers load first. The page's UX-70 `.flight` letters and their CSS go.

**How Pause works.** An `<img>`'s inner animation can't be paused from the page, so Pause swaps the image to the still twin
and Play swaps it back. Because the loop is seamless, restarting it isn't noticeable. Whether to inline it instead, so it
can freeze in place, is fullstack-engineer's call: see below.

**Buildability (fullstack-engineer, 2026-11-25): (a), the `<img>` with a still swap.**
- **Why not inline:** inlining would put the SVG text in the status chunk and lose caching, just to freeze mid-frame.
- **(a) keeps the loop a cached `/assets` image,** so neither the home chunk nor the status chunk grows.
- **How the swap works:** React renders the still when Pause is pressed, during 9c, or when motion isn't wanted, and the loop
  otherwise. Under reduced motion the `<picture>` media source shows the still before any script runs.
- **Restart:** restarting the loop on Play is invisible.
- **Two asks for the long-running loop, both met as drawn:**
  - `ride-loop.svg` has no filters (baked shadows).
  - It's drawn small: 128 px wide, 100 px on phones, within the bar area.

  Hidden tabs stop animating anyway.
- **The toggle in the build:** **one** button whose label ("Pause animation" or "Play animation") and `aria-pressed` flip,
  so focus stays on it and the change is announced through `aria-pressed`. The mock draws the two labels as two states of
  that one button.
- **Re-checked on ffce8e0: both parts can be built as drawn.**
  - **Sizes (gzip 9):** `ride-loop.svg` is 4.74 kB (no filters, 290 × 200, infinite, reduced-motion stop inside);
    `ride-loop-still.svg` is 3.76 kB.
  - **First load:** nothing added. The status page is its own lazy chunk, and it gets slightly smaller once the `.flight`
    letters go.
  - **Running for minutes on a phone:** fine at this size.
  - **Moving with the bar:** in the build `.rider` moves with a transform rather than `left`, so a 5-second refresh never
    re-lays out the track.
  - **Pause remembered:** for the tab's session in sessionStorage, read when the status page mounts. Reduced motion always
    wins.


## UX-72: uploads, campaign actions, BCC me, retry, system emails (S-022, S-035, S-036, S-056, S-058, S-081, S-138)

Designed to system-architect's SA-67 and SA-68 drafts (`docs/rewrite/notes/system-architect-wave3-uploads.md`, `-actions.md`)
and their recommended Q-U1..Q-U4 and Q-A1..Q-A6, not yet ruled. The fallback part (S-038) is in the section above.

**Editor (`editor.html`, S-138, S-036).**
- **Toolbar:** Attach file (paperclip) after Image. At 1280 this wraps Insert field onto a second toolbar row, as the toolbar
  already does at narrower widths.
- **Image dialog:** upload first ("Drag an image here, or Choose image", "PNG, JPEG or GIF, up to 5 MB"). "Use an image address
  instead" is a disclosure that keeps the S-033 address path.
- **States:**
  - `image-chosen`: file chosen, alt text filled.
  - `image-big`: "flu-poster.png is 7.2 MB. Images can be up to 5 MB."
  - `image-type`: "flu-poster.webp isn't a PNG, JPEG or GIF."
  - `image-limit`: "You've uploaded 100 images today, the most for one day. Try again tomorrow, or use an image address."
- **In the message:**
  - `drop`: an overlay reading "Drop to upload". The build can't name the file: a browser doesn't expose a dragged file's
    name until it's dropped (fullstack-engineer-wave3, d02fe441). A dropped image opens Add image with the file chosen, so
    alt text is still asked for; a dropped non-image file is attached.
  - `uploading`, `checking`: a placeholder the image's size, reading "Uploading flu-poster.png…" with a bar, then "Checking
    flu-poster.png for viruses…". Send waits with "Wait for the virus check on flu-poster.png."
  - `infected`: "flu-poster.png has a virus. It was deleted. Remove it from the message."
  - `scan-failed`: "… couldn't be checked for viruses. Remove it and upload it again."
  - `removed` (D-205): the Postman team took the file down after upload. "flu-poster.png was removed by Postman and can't be
    used. Remove it from the message." It's flagged the same way as `infected`, and Send waits on "Fix the flagged section
    first: Message."
  - In these two, the image shows as the flagged box and Send says "Fix the flagged section first: Message."
- **Attachments:** an inline link at the cursor, `clinic-map.pdf (1.2 MB)`, as legacy's `InlineAttachmentControl`.
  - `attach-checking`
  - `attach-ready`
  - `attach-unsupported`: "payslip-guide.pdf couldn't be checked for viruses, so it can't be used. Password-protected files
    can't be checked. Remove it from the message." (Q-U4: refused)
  - Refused in the browser: `attach-type` ("clinic-map.zip can't be attached. Attach a PDF, Office, image, CSV or text file.")
    and `attach-big` ("site-video.mp4 is 64 MB. Attachments can be up to 50 MB.").
- **BCC me (S-035):** a checkbox on the From row, "Email me a copy when sending starts". That's Q-A1 (B), one copy. If the PM
  picks (A), the label becomes "Send me a copy of every email" and needs a cost note.

**Campaign list (`list.html`, S-022).**
- Each row has an Actions button (⋯) with Duplicate and Delete. Rename stays on the campaign page and, now, the status page
  (every state, Q-A6), so there's one path for it.
- **Duplicate:** `dup` and `dup-singpass` open a dialog named "Copy of …" with what's copied and what isn't, as S-022's AC
  asks. For a Singpass-verified campaign (D-204), Copied adds "and that it's Singpass-verified" and Not copied reads
  "Recipients and the private message. Write the private message again in the copy, and upload the file again."
  (`dup-protected` was the password version, superseded by D-177.)
- **Delete:**
  - `menu-locked`: Delete is unavailable on a sending row, with "Stop sending first." A scheduled row reads "Cancel the
    schedule first."
  - Confirms: `delete` (a draft, "You can't undo this."); `delete-sent` (the status page and report go, links in sent emails
    keep working); `delete-stopped` (can't be resumed; Q-A4).
  - `delete-failed`, then `deleted`: "Deleted Flu jab reminder, Oct 2026."

**Status (`status.html`, S-056).**
- After Sent with problems: "Retry 3 failed emails" next to Download report.
- `retry-confirm` is the Resume sheet's shape: To 3 recipients, "Emails that failed", and "Not sent again: Delivered,
  bounced and reported as spam".
- `retry-unconfirmed`: the opt-in "Also retry 2 unconfirmed emails. They may have arrived, so these people could get it
  twice." The count and the button become 5 (Q-A5: offered at once).
- `retry-failed`
- On Stopped and Halted, Resume sending stays the only button, even though the server's `canRetry` is true there too.
- Rename beside the title.

**System emails (`system-emails.html`, S-058, S-081).** Plain, like the digest and the OTP email. No recipient data or message
content. Sent from the OTP sender (`MAIL_FROM`).
- `sent`, `problems`, `halted`: name, time in SGT, the counts as the status page gives them, a link.
- `nobody` (fullstack-engineer, FE-125): a run with nobody left to send to: "Nothing sent: <name>", with the status page's
  sentence.
- `not-started`: a scheduled send not started 15 minutes after its time (Q-A3): "Nothing was sent."
- `key-28`: label, last five characters, expiry in SGT, links to the API keys page and the guide's rotation page, and the
  owner. `key-1` adds "This is the last reminder." No email on the officer's own Stop (Q-A2).

sloplint `--scope app` on `editor.html`, `list.html` and `status.html`: 0 FAIL, 2 WARN carried over (69 on `status.html`, and
F4, the danger button as `lists.html`).

**After SA-70 (system-architect, pass, D-164).**
- **Editor, new states:**
  - `attach-limit`: "You've reached today's limit of 20 attachments or 1 GB. Try again tomorrow."
  - `wrong-type`: contents don't match the type after the scan: "flu-poster.png isn't really a PNG. Remove it and upload the
    real file."
  - `not-yours`: `file_unusable` or `not_found`: "clinic-map.pdf isn't a file you uploaded. Remove it and upload your own copy."
    The server never names another officer's file, so the name comes from the link text or alt text in the body. With
    neither, it reads "This file isn't one you uploaded. Remove it and upload your own copy."
  - `attach-type` now reads "clinic-map.zip can't be attached." with a "See the file types you can attach" link (S-103), not
    a partial list.
- **Image placeholders:** they never load the image URL until the file is `ready` (SA-67 §6). They show only the file name.
- **After FE-139 (fullstack-engineer-3):**
  - The paperclip is editor-only. Citizens get the plain "clinic-map.pdf (1.2 MB)" link, as legacy.
  - The preview pane shows the same placeholder ("Checking … for viruses…") while a file is pending, never a broken image.
  - Until the docs site URL exists (S-103), `attach-type` shows its first sentence only.
- **List, `menu-stopping`:** Delete is unavailable on a row still stopping (`still_stopping`), with "Stopping. Try again in a
  moment."
- **Status:**
  - The Retry button's count is the server's `retryable` (failed + not sent), not the Failed row. "Not sent again" now
    includes "refused by the email service".
  - When only unconfirmed emails are left (`unconf-only`), the button reads "Retry 2 unconfirmed emails". It opens the sheet
    with the warning stated, not as a checkbox (`retry-unconf-only`): "These emails may have arrived, so some people could get
    it twice."
- **System emails, `bcc`:** the BCC me copy (B) comes from "<agency> via Postman" with the campaign's subject, and a line above
  the body: "Your copy of Flu jab reminder, Oct 2026: the email sent to its first recipient when sending started." The wording
  goes to fullstack-engineer, who builds it (`kind=bcc_copy`).
