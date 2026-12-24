# Officer journeys (UX-2)

Owner: ux-designer. Status: draft for FE-3 review.
Inputs: `legacy-screen-audit.md` (UX-1), `legacy-inventory.md` (PM-1, feature IDs `F-NN`, `M-01`,
`G-NN`), `decisions.md` (D-001 to D-032), `backlog.md` v1.0 (story IDs `S-NNN`, mapped in §7),
`architecture.md` v3, `reference/usesend/apps/web` (design reference only, D-021).

**Product name (D-092):** users see "Postman" everywhere (app, titles, sign-in, footer, emails);
"Postwoman" is only the internal codename, used in this doc for the rewrite itself.

Pain-point references like **#13** point to the numbered list in `legacy-screen-audit.md` §4.
Legacy paths are relative to `legacy/frontend/src/` unless written in full.

Scope: **email only, via Amazon SES** (D-015). SMS, Telegram, GovSG WhatsApp and demo campaigns
are dropped (D-010 to D-012, D-015). Mailing lists (M-01) are new MVP scope. Stop sending (G-03) is
in MVP (D-022). Teams (G-01) are post-MVP: one short future journey, no wireframes (D-014).

---

> **Envelope (D-114, 2026-10-30).** The redesign replaces the Postmark composition. Components, tokens and states are in
> `apps/web/DESIGN.md`. Every screen state of the campaign journey is drawn in `redesign/envelope/` (UX-43). Where
> this file describes a layout or a look, the Envelope files win. Behaviour and copy here still hold unless
> `redesign/envelope/README.md` lists a change.

## 0. Design principles

These come from the costliest legacy mistakes (UX-1 §4) and apply to every journey.

1. **Say exactly what will happen before it happens.** Every irreversible action names its object
   and size, for example "Send 'Flu jab reminder' to 4,812 recipients". There is no generic
   "Are you sure?" (#1, D-009).
2. **Show the real state, never an optimistic one.** No screen says "sent" until the backend says
   so. Errors are always shown (#13, #14).
3. **Catch mistakes at the earliest step.** Recipients are checked when they are uploaded. Missing
   personalisation fields show up while writing, not after sending (#3, #12, D-008).
4. **Nothing is lost by accident.** Drafts save themselves (F-14). Where content can't be stored
   (protected email Message B), the app blocks accidental navigation and says why (#7).
5. **A way back from every mistake that is still in progress.** A sending campaign can be stopped
   (D-022). A scheduled one can be cancelled.
6. **Plain language, Singapore time.** All times are shown in SGT and labelled (#19). No jargon
   like "credentials have been validated" (#8).

---

## 1. Top 3 journeys (wireframed)

Chosen by the lead, agreeing with the UX-1 guess and adjusted for mailing lists:

| # | Journey | Why it is top 3 | Wireframe |
|---|---|---|---|
| 1 | Create and send an email campaign | Email is the default channel and needs no setup (`components/dashboard/create/create-modal/CreateModal.tsx:21`, `Campaigns.tsx:565`), and now the only channel. It ends at the most consequential click in the product. | `wireframes/01-create-and-send.html` |
| 2 | Choose recipients: CSV or mailing list, review, fix errors | Every campaign passes through it. It is where wrong-recipient mistakes start (#1 to #6), and mailing lists (M-01) are new here. | `wireframes/02-choose-recipients.html` |
| 3 | Track delivery and export the report | Officers come back to it after every send. Legacy shows false and dead-end states here (#13, #16, #17, #20). | `wireframes/03-track-delivery.html` |

---

## 2. Campaign flow at a glance

**Checklist campaign page (D-090, D-093; `mockups/campaign-page.html`).** The four-step wizard
(legacy `components/dashboard/create/email/EmailCreate.tsx:18-23`, and our stepper up to Sprint 5)
is replaced by one page per campaign: a checklist on the left, a live preview on the right, and
Schedule and Send top right.

| Section | Summary on the page | Opens |
|---|---|---|
| To | "flu-oct.csv · 4,812 will receive", what was left out | To view (full width): upload, checking, review (J3) |
| From | "Ministry of Health via Postman · replies to ian@open.gov.sg" | "Edit" expands an accordion in place: Sender name (live "Recipients see: …" hint), Replies go to, **Save** and Cancel (D-095) |
| Message | Subject and first line, fields used | Message view (full width; Subject, optional Preview text, body; J2) via "Edit message" |
| Test | "Last test 10:42 am to ian@open.gov.sg, using row 2" | "Send a test email" dialog (J4) |

Create (J1) stays a dialog: name + type.

Rules that hold whatever order the officer works in:

- **Free navigation.** Every section opens at any time; each view has "Done" and "Back to
  <campaign>", and its own URL. Legacy locks steps ahead of `progress`
  (`components/common/progress-pane/ProgressPane.tsx:55`). Drafts save themselves, so nothing is lost.
- **The sections are the gate.** Each section shows Done, To do (grey dashed circle) or Fix this
  (red bar, with the problem as a link). Red is only for something wrong (D-093). Test is the
  exception: without a current test it shows "Recommended" and never blocks (D-106). Send and
  Schedule stay unavailable, with a reason naming what's left ("Fix the 2 flagged sections first:
  To, From."), until To, From and Message are Done. Activating the unavailable Send moves focus to
  the first flagged or To-do section heading and opens nothing (D-093, D-095).
- **One explicit Save.** Only the From accordion has Save and Cancel (D-095). Save validates (errors
  above each field, focus to the first), then saves, collapses, returns focus to Edit and announces
  "Sender saved."; Cancel discards and returns focus to Edit. While it's open with changes, Send is
  unavailable ("Save or cancel your changes to From first.") and leaving the page asks "Leave without
  saving?". Everything else autosaves. The blocker-to-section map is in campaign-page.html's notes.
- **Field matching is checked in two places** (#12). In the Message view, "Insert field" lists the
  recipients' columns and flags any `{{field}}` they don't have. In the To view, the review shows
  which message fields were found and which are missing. A missing field flags the To section and
  blocks test and send (D-083).
- **Auto-save** (F-14) saves 1 s after typing stops and on leaving a field. The indicator ("Saving… /
  Saved at 10:42 am / We couldn't save…") sits under the campaign name, and next to the title in the
  Message view. No save-draft modal (`create/save-draft-modal/SaveDraftModal.tsx` goes away).

The step-by-step text in J1 to J5 below describes the content of each section; where it says
"step", read "section view".

---

## 3. Journeys

Each journey lists the legacy behaviour, the pain points it fixes, the new design, and the features
and decisions it implements.

### J1. Create a campaign (wireframed in 01)

**Legacy:** a modal asks for name and an irreversible channel choice
(`create/create-modal/CreateModal.tsx`). Five radios including Telegram and WhatsApp. No loading
state; it opens from the nav bar even mid-draft (#25).

**New:**
- Dialog: Campaign name (required, 1 to 100 characters after trimming spaces, D-065; legacy
  allowed 255, `legacy/backend/src/core/routes/campaign.routes.ts:31`; inline error) and Type radio cards:
  Email, Password-protected email. The note "You can't change this later" stays for the type.
- While creating, the button reads "Creating…" and is `aria-disabled` (not `disabled`, which
  drops focus; same rule as J13). Server errors show inside the dialog and keep what was typed.
- Copy: dialog title "Create a campaign". Name hint "Only you see this. For example "Flu jab
  reminder, Oct 2026"." Errors under the field (`aria-invalid`, `aria-describedby`, focus to the
  field): "Enter a campaign name." / "Campaign names can be up to 100 characters." Server failure
  (`role="alert"`): "We couldn't create the campaign. Try again in a few minutes. If it keeps
  happening, contact us."
- After creating, the dialog closes and the officer lands on the campaign page (D-090): title
  "<campaign name> · Postman", focus on the `h1` campaign name (`accessibility.md` 2.4.3); every
  section shows "To do". (Before D-090 this landed on the Message step.)
  Cancel or Escape closes the dialog and returns focus to the "Create campaign" button.
- If the officer opens Create from the nav while on a draft, nothing is lost (auto-save), so no
  warning is needed.

**Fixes:** #22, #25, #26. **Implements:** F-11, D-010, D-011, D-015.

### J2. Write and personalise the message (wireframed in 01)

**Where (D-090, D-095):** sender name and reply-to are edited in the From accordion on the campaign
page, with Save and Cancel (`mockups/campaign-page.html` #from-edit). Subject, **Preview text**
(optional, fields allowed, D-091; hint "Shown after the subject in most inboxes. Leave blank to use
the start of your message.") and the body are edited in the Message view, full width, in the compose
look: a read-only From line, then the Subject and Preview text lines, then the editor (#compose). It
autosaves. "Done" returns to the campaign page. Full width because the editor needs about 54 rem.

**Legacy:** `create/email/EmailTemplate.tsx`. Keywords are typed by hand in `{{ }}` and only
checked against the CSV after upload. "BCC to me" saves instantly while everything else saves on
Next (#11).

**New:**
- Fields: sender name, subject, rich-text body (F-21; editor choice in `editor-survey.md`),
  reply-to (validated as an email address), BCC me (F-25).
- **Sender name only** (D-052): every campaign is sent from one Postwoman sender address. The
  officer types the display name ("Ministry of Health"; letters, numbers, spaces, dashes and
  underscores, checked on blur, as legacy does in
  `settings/update-custom-from-address-modal/UpdateCustomFromAddressModal.tsx:74-83`).
  The address is shown beside it as fixed text: "Emails are sent from [sender address]. Replies go to the reply-to address." **Post-MVP
  (D-052):** the from-address dropdown of verified agency addresses (F-80) and the agency logo
  toggle (F-24).
- **Insert field** button in the editor toolbar and subject field. It lists the fields available
  from the chosen recipients, plus `recipient`. Typing `{{` opens the same list. Fields render as
  highlighted tokens. (Same idea as useSend, which scopes the variable list to the chosen contact
  book: `reference/usesend/apps/web/src/app/(dashboard)/campaigns/[campaignId]/edit/page.tsx:168-177`.)
- **Fallback for empty values** (borrowed from useSend's variable node,
  `reference/usesend/packages/email-editor/src/nodes/variable.tsx:169-240`): selecting a field token
  lets the officer set text to use when a recipient's value is empty, for example "Dear
  {{name|there}}". This answers the "41 rows have an empty `date`" warning in J3. It is new
  syntax (the legacy parser rejects `|`, `legacy/shared/src/templating/template-client.ts:91-97`),
  so no old template contains it. **P1 (D-025; story S-038), agreed with fullstack-engineer:** built as a
  pre-pass after the F-23 parity port so the parity fixtures stay untouched. The editor's field
  node carries a fallback attribute from the start. In MVP the empty-value warning still shows.
- **Unknown fields** (a `{{field}}` the recipients don't have) show an inline warning under the
  editor: "`{{clinic}}` isn't a column in 'Oct flu list'. Add the column or remove the field." If
  no recipients have been chosen yet, the hint is neutral: "We'll check these fields when you add
  recipients."
- One save model: everything auto-saves, including BCC me.

Copy and behaviour for S-030/S-023 (UX-18 reviews against this):

| Where | Copy |
|---|---|
| Sender name | Label "Sender name". Hint, updating as the officer types: "Recipients see: Ministry of Health via Postman. Emails are sent from <sender address>. Replies go to the reply-to address below." (" via Postman" is added to every sender name, D-066, as legacy `legacy/backend/src/email/services/email-template.service.ts:186-207`) Error: "Sender name can only use letters, numbers, spaces, dashes (-) and underscores (_)." |
| Subject | Label "Subject". Hint "Keep it short. Type {{field}} to personalise." |
| Message | Label "Message" (the editor). Empty after cleaning: "Your message has no text we can send. Add some text." (legacy rejects it, `legacy/backend/src/email/services/email-template.service.ts:178-184`) |
| Replies go to | Label "Replies go to". Hint "Leave blank to get replies at you@agency.gov.sg." Error: "Enter an email address in the format name@example.com." |
| Save indicator, next to the campaign name | "Saving…" / "Saved at 10:42 am" / "We couldn't save your changes. Check your connection." with "Try again" / on a version conflict, the banner in Behaviour below |
| Leaving with unsaved changes | Dialog "Leave without saving?" "Your latest changes haven't been saved." Buttons "Stay on this page" (focused) and "Leave anyway" |

Behaviour:
- Drafts save what the officer typed, even if a field is empty or has a format problem, so nothing
  is lost. Problems block sending, not saving. The server still sanitises the body on save.
- Format errors show when the officer leaves a field: under it, with `aria-invalid` and
  `aria-describedby`. They aren't announced on blur. The Review step's error summary is the
  announced gate (J5).
- Auto-save runs 1 s after typing stops and when a field loses focus. Routine "Saving…" and
  "Saved" aren't announced, because they would interrupt typing every second. A failure is
  announced once (`role="alert"`), and so is the first "Saved at …" after a failure (polite). A
  failed save retries by itself and keeps showing "Try again". Auto-save never extends the session
  (D-059).
- **Version conflict (409, D-064).** Someone saved the draft first, in another tab, window or
  device. Nothing is overwritten in either direction:
  - Auto-save stops. Every field on the step becomes read-only (`readonly`; the editor is set not
    editable), so no more edits pile up unsaved.
  - A banner at the top of the step content, below the title bar, replaces the save indicator's
    text. Heading "This draft was changed somewhere else". Text: "A newer version was saved at
    10:45 am, in another tab, window or device. Your latest changes weren't saved, so nothing was
    overwritten. Copy anything you want to keep, then load the latest version." Primary button
    "Load the latest version".
  - Focus moves to the banner (`tabindex="-1"`, labelled by its heading), so it is read at once.
    Typing can't continue anyway, so the move doesn't cost the officer anything.
  - Under the banner, a "Your unsaved changes" panel lists only the fields that differ from the
    last successful save. Each one shows the officer's text (the body rendered read-only, as in
    the editor) with a button "Copy subject" / "Copy message" / … Copy puts rich text and plain
    text on the clipboard, and a polite status says "Copied."
  - "Load the latest version" fetches the server's draft, makes the fields editable again and
    restarts auto-save. Focus goes to the step heading, and a polite status says "Loaded the
    version saved at 10:45 am." The panel stays, titled "Your earlier changes (not saved)", with
    a "Close" button, so the officer can paste text back in. Pasting it back is a normal edit and
    saves as usual.
  - If loading fails, the banner stays with "We couldn't load the latest version. Check your
    connection and try again." (`role="alert"`) and the button stays.
- Changing step waits for a save in progress. If saving has failed, the "Leave without saving?"
  dialog appears. Closing the tab with unsaved changes uses the browser's own warning.
- Step changes (step links, "Next: Recipients", "Edit message") move focus to the step `h1`.
  Review's blocker links put focus in the field instead.
- A version conflict sets the editor's own read-only mode (toolbar hidden, `aria-readonly`). The
  "Your unsaved changes" panel shows the body after the same sanitiser as saving.

**As of Sprint 3 (712d689), not built yet:** Insert field in the subject (typing `{{name}}` works),
BCC me (S-035), the unknown-field warning under the editor (needs recipient columns: S-040, S-032;
only `recipient` is known now), and the fallback popover (S-038).

**Fixes:** #11, #12. **Implements:** F-20, F-21, F-23, F-24, F-25, F-14.

### J3. Choose recipients (wireframed in 02)

**Where (D-090):** the To view, full width, opened from the To section of the campaign page
(`mockups/campaign-page.html` #to-upload, #to-checking, #to-review); its states are those of
`mockups/recipients-step.html`. "Done" (at the top, and at the end of the review) returns to the
campaign page with focus on the To heading. Leaving mid-upload asks "Leave and cancel the upload?"
with "Stay on this page" first (as built, FE-43). "Find a recipient" searches every row and shows
each row's status (D-088).

**Legacy:** CSV upload only (`common/csv-upload/CsvUpload.tsx`, `create/email/EmailRecipients.tsx`).
Duplicates are kept and the warning disappears after the first upload (#2). The summary is just
"{n} recipients" (#3). The preview shows row 1 only, unlabelled (#4). Excel files must be converted
by hand (#6).

**New:**
1. **Pick a source.** Two radio cards: "Use a mailing list" and "Upload a file for this campaign
   only". If the officer has no lists, the list card explains how to make one and the upload card
   is pre-selected.
2. **Mailing list.** Searchable table of the officer's lists: name, number of recipients, columns,
   last updated. States: loading (skeleton rows), empty, no search match, error with Retry.
3. **Upload.** Drop zone plus a "Choose file" button (dragging is optional, WCAG 2.5.7). Accepts
   `.csv` only in MVP; `.xlsx` is a fast follow (D-022, S-121). Up to **1,000,000 rows and
   200 MB per file** (D-022, `architecture.md` §5). The sample file download stays (`common/sample-csv/SampleCsv.tsx`) and uses the
   message's fields.
   - Uploading: progress bar with file name and percentage.
   - Checking: "Checking rows… 7,100 checked so far" (polling, F-30). No percentage, because the
     total isn't known while the file streams (FE-3). The officer can leave; the step shows the
     same state on return.
   - "Save these recipients as a new mailing list" checkbox with a list name field (M-01).
4. **Review** (D-008). Count tiles, each with a plain description and a "View" or "Download"
   action:
   - **Will receive:** valid, de-duplicated, not suppressed.
   - **Invalid:** "312 rows have an email address we can't send to." Download the rows with a
     reason column, fix them and re-upload, or continue without them.
   - **Duplicates removed:** "48 repeated addresses were removed. Each person gets one message."
     Toggle: "Keep duplicates (send more than one message to the same person)", off by default.
   - **Unsubscribed:** for a list campaign, "Unsubscribed from this list"; for a one-off file,
     "Unsubscribed from your earlier campaigns" (officer scope, enforced). The two scopes don't
     cross (D-013, D-022, ADR-0003).
   - **Won't be sent (bounced before):** global blacklist (F-54).
   - Field check: "Fields in your message: `name` found, `clinic` missing." Plus empty-value
     counts per field ("41 rows have an empty `date`"), with a link to set a fallback (J2).
   - First 5 rows as a table, plus a search box: "Find a recipient".
5. **Errors**, each with the fix in the message itself:
   - Not a CSV: "This is an Excel file. In Excel choose File > Save As > CSV UTF-8, then upload
     again."
   - No `recipient` column: "We couldn't find a `recipient` column. Your columns are: Email, Name,
     Clinic. Rename the email column to `recipient`."
   - Too large: "This file has more than 1,000,000 rows. That's the limit for one file." (The
     server stops reading at the cap, so the exact total isn't known; FE-3.) Or, checked before
     upload: "This file is 240 MB. The limit is 200 MB."
   - Row problems (for example a row with too many columns): list the first 20 problem rows and
     offer a download of all of them, not only the first error (FE-3).
   - Upload failed (network): Retry, file kept selected.

**Sprint 5 (UX-23, final copy in `mockups/recipients-step.html`):**
- Upload card only until S-043; no "Save as mailing list" until S-042 (D-079).
- **Row numbers are spreadsheet rows** (D-083): the header is row 1, so the first recipient is
  row 2. The same number is used in the first-rows table, "Find a recipient" (email address or
  row number), problem-row and invalid-row downloads, and the test-send row picker. Tables say so
  in their caption.
- Tiles: "Will receive this email", "Invalid addresses", "Repeated addresses removed" (or "kept"),
  "Unsubscribed", "Bounced or reported as spam before" (the blacklist includes complaints, D-006).
  **Zero tiles stay visible** ("0", "None in your file.") so the officer sees the check ran (D-083).
  Under them: "Each row is counted once. We check unsubscribes and bounces again when you send, so
  these numbers can go down a little."
- The toggle reads "Keep repeated addresses" and saves like any draft field.
- **A message field missing from the file doesn't fail the import** (D-083). The field check
  shows "`clinic` missing … You can't send until this is fixed", and it blocks test send and send.
- Extra errors beyond item 5, all in the mockup: no rows (legacy
  `legacy/backend/src/core/services/parse-csv.service.ts:116-120`), not a CSV (non-Excel), and
  checking failed on our side. Headers match case-insensitively, as legacy (`parse-csv.service.ts:40-46`).
- "Upload a different file": the checked file stays in use until the new one is checked; a failed
  new file leaves it in use (architecture.md §6.1 step 1). Sending is blocked while the new file is checked.

**Fixes:** #2, #3, #4, #5 (demo truncation gone with D-012), #6 (partly), #12.
**Implements:** F-30, F-31, F-32, M-01, D-008, D-013, D-022.

### J4. Test send (wireframed in 01)

**Legacy:** required, and worded as credential validation (#8,
`create/email/EmailCredentials.tsx:84-85`). The officer can't tell which recipient's data filled
the test.

**New** (final copy and states in `mockups/test-send.html`, UX-24):
- **Where (D-090):** a "Send a test email" form dialog, opened from "Send a test" above the preview
  and from the Test section (`mockups/campaign-page.html` #test). When a test isn't possible yet, the
  button is unavailable with the reason under it ("Add recipients first…"). Focus starts in
  Address 1 and returns to the opener on close. The result shows in the dialog and the Test section
  updates to "Last test 10:42 am to …, using row 2".
- "Send the test to": one field per address, up to 5, the first prefilled with the officer's
  email. Any address is allowed (D-084).
- "Fill fields using": a row picker, not a dropdown (RecipientPicker, `components.md`). It
  defaults to the first recipient who will receive the email (row 2, spreadsheet numbering,
  D-083), shows that recipient's address and the value of each message field, and has
  Previous/Next and a search by email address or row number.
- Success: "Test sent to you@agency.gov.sg at 10:42 am, using row 2 (tan.ah.kow@example.com). It
  can take a minute to arrive. If you can't find it, check your junk folder."
- **Recipients needed** (D-084, D-086): if the message has fields, the test needs a checked
  recipients file ("Add recipients first"). With no file and no fields, the test sends without
  the row picker. A message field missing from the file blocks the test (D-083).
- **Limit** (D-084): 20 test emails per officer per rolling hour; each address counts as one; a
  test that would go over sends nothing. Copy: "You've reached the limit of 20 test emails an
  hour. Each address counts as one test email. Nothing was sent this time. You can send this test
  at 11:05 am."
- A test is **recommended, not required** (D-106, amending D-022; legacy required one). A test is
  current until the subject, sender name, reply-to, body or attachments change (`architecture.md`
  §5.1). Without a current test the Test section shows "Recommended" (navy info icon, not red):
  "No test sent yet" with "Send a test", or "Changed since your last test (10:42 am)" with "Send another
  test"; no explanatory sentence. Sending without one needs the acknowledgement in the confirm
  dialog (J5); the server refuses a send without it, and the audit row records whether the test was
  current, missing or out of date.

**Fixes:** #8. **Implements:** F-40, D-022, D-106.

### J5. Review, send now or schedule (wireframed in 01)

**Legacy:** the send step shows a bare recipient count and the row 1 preview
(`create/email/EmailSend.tsx`). The confirm is generic (#1). Errors are swallowed (#14). A feedback
iframe takes over the modal (#15). Scheduling has no timezone and reloads the page on error (#19).

**New (D-090: there's no separate Review page; the campaign page is the review):**
- **Checklist:** the four sections (To, From, Message, Test; D-095) with their status and key
  facts: file, will-receive count, left-out counts, sender, subject, test status. Problems flag
  their section in red with the fix as a link (D-093); see §2.
- **Send and Schedule** top right: unavailable with the reason until To, From and Message are Done
  (Test may be "Recommended", D-106); then
  Send is live as "Send to 4,812 recipients", with "You'll see a summary before anything is sent."
  under it. Schedule stays unavailable with "Scheduling arrives in a later release." until S-054
  (D-098 (1); built in Sprint 6, replacing D-096's "Sending arrives in a later release.").
- **Preview with recipient switcher:** "Row 2 · 1 of 4,812" with Previous / Next, in the right
  column. The preview shows the themed email as citizens see it.
- **Confirm send dialog** (D-009): title "Send this campaign now?" and a definition list: Campaign,
  From, Subject, Recipients ("4,812 from flu-oct.csv"), Starts ("Now"). The primary button
  repeats the action and size: "Send to 4,812 recipients". The cancel button says "Go back" and
  gets initial focus. Under the summary: "Once sending starts, you can't stop it or take emails
  back." (no Stop this sprint, D-098 (3)). Built in Sprint 6 (FE-55) as `mockups/campaign-page.html`
  states 8a-8m (8j-8m added for D-106):
  - **Test environment** (8b): wherever a recipient allowlist is set (every non-production
    environment, D-101 (1), D-102 (4)), a notice: "Postman only sends to addresses on this
    environment's allowlist. If any recipient isn't on it, sending won't start."
  - **In flight** (8c): the button shows "Starting…", both buttons are unavailable and Escape is
    ignored.
  - **Errors** stay in the dialog, above the summary, and take focus. Each says what did and
    didn't happen (D-100, D-102):
    - Busy or server error (8d): "We couldn't start sending. Nothing was sent." / "Postman is busy
      or had a problem. Try again in a minute. If it keeps happening, contact us." with Try again.
    - Saving the latest edits failed just before Send (8d's layout, D-102 (11)): "We couldn't
      save your latest changes, so nothing was sent." with Try again.
    - No reply (8e): "We didn't hear back, so we don't know if sending started." / "Check your
      internet connection, then try again. If sending already started, we'll show you its status
      instead. Nobody gets the email twice." Try again is safe: the route is one-shot, so a retry
      that finds the run started lands on 8h (D-100 (1), D-102 (1)).
    - Changed in another tab (8f): "This campaign was changed in another tab or window. Nothing was
      sent." with only "Load the latest version".
    - Something needs fixing (8g): "Something needs fixing before you can send. Nothing was sent."
      with the blockers in section-flag wording and "This changed after you opened this summary,
      for example in another tab."; only "Go back to the campaign" (focus to the first flagged
      section).
    - Not on the allowlist (8i, non-production): "312 recipients aren't on this test environment's
      allowlist. Nothing was sent." / "Upload a file with only test addresses, for example ones
      ending in @simulator.amazonses.com." Go back only; shown on its own even with other blockers
      (D-101 (2), D-102 (3)).
    - Already sending (8h): "This campaign has already started sending." / "It was started from
      another tab or window, or your earlier click went through. Nobody gets the email twice."
      with only "See sending status".
  - **No current test** (8j-8m, D-106; short and calm per the human): after the summary, a navy
    info note, "No test sent yet." or "Message changed since your last test.", with a required
    checkbox "Send without a test", unticked on every open. No link to the test dialog: Go back, then
    "Send a test" on the page. Send stays focusable but unavailable until it's ticked; pressed
    unticked, nothing is sent, "Tick the box to continue." appears above the box and focus moves to
    it (8l). If the server refuses for the test after the dialog opened (8m), the note reads "Message
    changed since your last test. Nothing was sent." (`test_changed`) or "No test sent yet. Nothing
    was sent." (`test_needed`), the box is unticked and the note takes focus. With a current test the dialog is unchanged.
  - On success: the dialog closes and the page becomes the **Starting** status (J7), with focus on
    its heading. Feedback is a "Tell us how this went" link on that page once it's Sent, never a
    modal and never in the dialog (F-93).
- **Schedule dialog** (F-46): date and time inputs labelled "Singapore time (SGT)". A live
  sentence under them: "Sends on Tue 20 Oct 2026, 9:00 am SGT, in 4 days." (useSend shows a
  similar readout, `reference/usesend/apps/web/src/app/(dashboard)/campaigns/schedule-campaign.tsx:243-251`,
  but without a timezone.) Past times show an inline error. Then the same confirm summary, with
  "Starts: Tue 20 Oct 2026, 9:00 am SGT". Errors keep the dialog open with the reason (no reload).
- **Scheduled campaign:** shows the time in SGT, "Reschedule" and "Cancel schedule (goes back to
  draft)". Cancel uses a confirm that names the campaign and the time.

**Blocker list** (error summary, S-023; wireframe 01 frame 4). **Superseded by D-090/D-093:** the
blockers below keep their wording but now show as section flags on the campaign page, not as an
error summary on a Review page; the summary-specific rules (heading, focus on the summary, "Fix the
3 items above first.") no longer apply. Kept for the wording and the history:
- Heading "3 things to fix before you can send" (singular: "1 thing to fix before you can send").
  When the Review step opens with blockers, focus goes to the summary (`tabindex="-1"`, labelled
  by its heading), so it is read first. No `role="alert"` is needed, because focus moves.
- One link per blocker, worded as the fix. Following a link opens the right step and puts focus
  in the field. The field shows its own error with the same words.
  - "Add a sender name" / "Fix the sender name: use only letters, numbers, spaces, dashes and
    underscores"
  - "Add a subject"
  - "Write your message"
  - "Fix the reply-to address: it isn't a valid email address"
  - Arriving from a blocker on an empty field, the field's error is "Add a sender name." / "Add a
    subject." / "Write your message."
  - Until S-040 and S-050 land, the Recipients and Test steps say "Choosing recipients arrives in
    a later release." / "Test sending arrives in a later release.", and Review always lists
    "Choose recipients" and "Send a test email". Review's Message card shows "Not set" for an
    empty sender name or subject.
  - Sprint 5 adds (`mockups/test-send.html`, D-083, D-086), in step order: "Add recipients",
    "Recipients are still being checked: wait for checking to finish", "Fix your recipients file:
    flu-oct.csv couldn't be used", "Upload a different file: no one in flu-oct.csv can receive
    this email", "Message uses {{clinic}}, which isn't in your recipients", "Send a test email",
    "You changed the message after your last test: send another test" (the last two stopped being
    blockers with D-106: the Test section shows "Recommended" instead). Review also gets the
    Recipients card (file, will receive, left out) and the Test card (last test, "Out of date" badge).
- "Send now" and "Schedule" stay focusable with `aria-disabled="true"` and
  `aria-describedby` "Fix the 3 items above first."
- With no blockers there's no summary, and the checklist cards show (frame 5).

Not borrowed from useSend: its send-now confirm is "Are you sure you want to send this campaign
now? Yes / Cancel" (`schedule-campaign.tsx:261-282`), the generic pattern D-009 rules out.

**Fixes:** #1, #14, #15, #19. **Implements:** F-44, F-46, F-93, D-009.

### J6. Password-protected email (no wireframe)

> **Superseded (D-177, 2026-11-24).** Password-protected email is dropped. It is replaced by Singpass-verified email (ADR 0006,
> S-144, S-146), designed in `redesign/envelope/singpass.html` and `singpass-open.html` (UX-73 in `redesign/envelope/README.md`).
> The journey below is kept for history.

**Legacy:** `create/email/ProtectedEmailRecipients.tsx`. Message A (the email, must include
`{{protectedlink}}`) and Message B (the content behind the password). Message B is encrypted in the
browser and never stored; it's lost on refresh or going back (#7, lines 163-166).

**New:**
- Same flow as J2 to J5, with a "Protected content" step after Message. The step says up front:
  "For security, Postman never stores this content. It only exists in this browser tab until
  you upload recipients."
- **Auto-save does not cover Message B.** That is deliberate (F-28 security). To prevent
  accidental loss:
  - leaving the page, closing the tab or switching steps while Message B has unsaved text asks
    for confirmation ("You'll lose the protected content");
  - encryption runs on "Encrypt and upload", after which the content is safe in its encrypted
    form and the warning goes away;
  - Message A and everything else auto-save normally.
- Recipients CSV needs `recipient` and `password`. Review shows rows missing a password as
  invalid. Protected campaigns use a one-off CSV only; mailing lists never hold passwords, because
  a stored password list would be a high-value secret the server must never see (D-024).
- **Password guidance** (D-023), shown inline on the protected-recipients step before upload, and
  repeated as review warnings:
  - "Passwords must be at least 8 characters." Shorter passwords make the row invalid.
  - "Don't use only an NRIC number or a date of birth. They're easy to guess." Rows whose password
    looks like only an NRIC or only a date get a warning count ("120 passwords look like a date of
    birth only"), with a download of those rows.
  - "Send the password by a different channel than this email, for example SMS from your own
    system or a letter." The Message A hint no longer suggests telling citizens the password rule
    in the email.
  - This replaces the legacy Message A placeholder, which suggested "birthday (DDMMYYYY) followed
    by the last 4 characters of your NRIC" (`create/email/EmailTemplate.tsx:87-88`).
- Test send unlocks with a chosen recipient's password; the success message says which row.
- Citizen unlock page (`components/protected/Protected.tsx`) is rebuilt with the same behaviour
  (Postwoman links only; legacy `/p/1` links are out of scope, D-045). New lockout (D-023): after 5 wrong passwords the
  message locks for 15 minutes. The page says so plainly before and after:
  - after the 2nd wrong try: "That password didn't work. You have 3 more tries before this message is
    locked for 15 minutes."
  - when locked: "This message is locked for 15 minutes because the password was entered wrongly
    5 times. You can try again at 3:42 pm. If you've lost your password, contact the sender:
    {agency}."
  - The time is shown as a clock time (SGT), not a live countdown, so nothing changes on screen
    while the citizen waits.
  - The separate per-IP limit (S-072) shows a friendly "Too many requests" page, not a raw 429.

**Fixes:** #7. **Implements:** F-28, F-33, D-023, D-024.

### J7. Track delivery and export the report (wireframed in 03)

**Legacy:** `create/email/EmailDetail.tsx`, `common/progress-details/ProgressDetails.tsx`,
`common/export-recipients/ExportRecipients.tsx`. False "has been sent!" before the first poll
(#13). Retry is shown during normal sending (#16). Halted is a dead end (#17). Report availability
is in a tooltip only (#20).

**Built in Sprint 6 (FE-56; D-098 (2), D-100..D-102; `mockups/campaign-page.html` 9a-9f).** After
Send the campaign page becomes a minimal read-only status page: no Rename, Edit, Stop, retry or
report, and no completion email (D-098 (3)). It has a header badge, a banner with the heading, one or
two sentences and "Updated hh:mm:ss am", a table "What happened to each email", "What you sent"
(To with "N left out when you reviewed it", From, Subject, Started, Last test) and the preview.
- **Starting** (run materialising): "Starting…" / "Postman has your campaign and is getting 4,812
  emails ready. Sending begins in a few seconds." / "You can leave this page. Sending carries on."
  No table yet.
- **Sending** (running): "Sending: 1,250 of 4,812 done" (done = everything no longer waiting), a
  navy progress bar, and the table with "Not sent yet".
- **Sent** (done): "Sent to 4,795 of 4,812" (accepted + delivered + complained, so the number never
  drops at the switch, D-100 (2)); when any bounced, failed or are unconfirmed, a sentence naming
  only those ("12 bounced, 3 failed and 2 are unconfirmed."); "Finished at 11:04 am SGT. Results
  from email providers can keep arriving for a few hours, so these numbers may still change." and
  "Tell us how this went" (legacy's FormSG form, address prefilled, URL from config, D-100 (4)).
  The badge stays "Sent" whatever the counts (D-100 (3)).
- **Nobody left** (done with 0 recipients, D-101 (5)): "Nobody was left to send to" / "Between your
  review and the start of sending, everyone who was going to get this email either unsubscribed
  or had an earlier email bounce or get reported as spam. Postman didn't send any emails." /
  "Finished at … To send this message to other people, create a new campaign." No table; To reads
  "flu-oct.csv · nobody left to send to".
- **Table rows** (D-102 (7), (8)): Delivered (incl. opened), Waiting for a result, Not sent yet
  (sending only; recipient_count − counted), Bounced, Reported as spam, Failed (incl. rejected),
  Unconfirmed, then Total (= recipient_count). Each has a plain meaning; zero rows stay, muted.
  Under 640 px each row stacks: status and count on one line, meaning under it.
- **Polling:** every 5 s while Starting or Sending, every 60 s for 24 h after Sent (late bounces
  and complaints, D-102 (6)), paused while the tab is hidden. A failed poll keeps the numbers with
  "Couldn't refresh at … Showing numbers from … Retrying…" and Refresh now.
- **Screen readers** hear state changes only ("Sending started.", "Sending finished. Sent to 4,795
  of 4,812."), never counts (`accessibility.md` "Send and status").
- **Campaign list:** Starting and Sending show "Sending"; done shows "Sent".

**Target design (S-055..S-058, S-061, S-062; not built):** one campaign page with a status banner,
progress, breakdown and report.

| State | Banner (example) | Actions |
|---|---|---|
| Scheduled | "Scheduled for Tue 20 Oct 2026, 9:00 am SGT" | Reschedule, Cancel schedule |
| Queued | "Waiting to start. Other campaigns are sending first." | Stop sending |
| Starting | "Starting… Your campaign has been accepted. Sending begins in a few seconds." | Stop sending |
| Sending | "Sending: 2,140 of 4,812 (44%). About 3 minutes left." | Stop sending |
| Stopping | "Stopping… Messages already handed to SES will still arrive." | none |
| Stopped | "You stopped this campaign. 2,186 sent, 2,626 not sent." | Resume sending |
| Sent | "Sent to 4,750 of 4,812. 62 couldn't be delivered." | Retry 12 failed, Download report |
| Halted | "Postman halted this campaign: 156 of 1,200 emails (13%) bounced." | see below |

- **Starting** replaces the false "sent" flash. The page never claims more than the backend
  returned.
- **Breakdown table** with plain descriptions: Delivered, Sent (waiting for delivery report),
  Not sent yet, Failed (we can retry), Invalid address, Bounced, Unsubscribed, Unconfirmed (handed
  to SES but no result came back). Each row links to the matching filter in the report.
- **Retry** appears only when sending has finished and some messages failed with a retryable
  error. It is labelled with the count: "Retry 12 failed messages" (F-51). Unconfirmed messages
  are excluded by default, because they may have arrived (D-022). When there are any, the retry
  confirm says so and offers an unticked "Also retry 5 unconfirmed (some people may get it twice)"
  (S-056).
- **Halted** (F-48) gives next steps: (1) Download the bounced addresses; (2) "Remove bounced
  addresses from 'Oct flu list'" for list campaigns; (3) "Resume sending to the 3,612 not yet
  sent" (bounced and blacklisted addresses are skipped automatically, F-54); (4) "Get help" with
  the campaign ID prefilled.
- **Live updates:** polled (F-50). "Updated 10:42:05" shown. If a poll fails, the last numbers
  stay with "Couldn't refresh. Retrying…" and a manual Refresh button. Never blank.
- **Report:** "Download delivery report (CSV)". While sending: "Available when sending finishes."
  First minute after: "Preparing report…". Ready: button. Visible expiry line: "Available until
  14 Nov 2026 (30 days after sending)" (F-52). After expiry: "This report expired on
  14 Nov 2026." The row in the campaign list shows the same.
- Completion email for **every** campaign when it finishes, halts or a scheduled send fails
  (D-022, S-058; legacy only emailed for scheduled and halted campaigns, F-49).

**Fixes:** #13, #16, #17, #18 (status from the backend), #20.
**Implements:** F-48, F-49, F-50, F-51, F-52, G-03, D-022.

### J8. Find and manage campaigns (wireframed in 04)

**Legacy:** `components/dashboard/campaigns/Campaigns.tsx`. The status filter lacks Sending and
Halted (#17). Delete is available in any status and doesn't name the campaign (#23). Rename has no
cancel.

**New:** same table (F-10) with a Status filter for every state, a "Needs attention" chip for
Halted and Stopped campaigns, a delete confirm that names the campaign and is not offered for
Scheduled or Sending campaigns (cancel or stop first), and rename with Save and Cancel (Escape).
Load errors show "We couldn't load this campaign. Check your connection and try again." with
"Try again" instead of "Page not found" (#24). A real 404 (deleted, or not the officer's; S-013)
shows "We can't find this campaign. Check the link, or go to your campaigns." with "Go to
campaigns", and no retry.
Duplicate (F-13) says what is copied: "Copies the message and settings. Recipients and test sends
are not copied." This matches legacy's template-only duplicate (F-13).

Postwoman starts with an empty database (D-045), so every officer's first visit shows the
first-use state (P-9): "Your campaigns will appear here. Create your first campaign to send an
email to a list or a file of recipients." Primary action: "Create campaign".

Wireframe 04 (`wireframes/04-campaign-list.html`) has every state and the rules. Final copy:

| Where | Copy |
|---|---|
| Page | Title "Campaigns · Postman", `h1` "Campaigns", primary button "Create campaign" |
| First use (no campaigns, no search or filter) | `h2` "Your campaigns will appear here". "Create your first campaign to send an email to a list or a file of recipients." Button "Create campaign". Replaces legacy "We are excited to have you here!" (`legacy/frontend/src/components/dashboard/campaigns/Campaigns.tsx:555-570`) |
| Loading (over 1 s) | Polite status "Loading campaigns…", with skeleton rows hidden from screen readers |
| Error | "We couldn't load your campaigns. Check your connection and try again." Button "Try again" (`role="alert"`, focus not moved) |
| Controls | "Search by campaign name" (search field, runs 300 ms after typing stops, as legacy `Campaigns.tsx:307-311`). "Status": All statuses, Needs attention, Draft, Scheduled, Sending, Sent, Stopped, Halted. "Sort by": Newest created first (default), Oldest created first, Most recently sent first, Least recently sent first |
| Summary (polite status) | "Showing 1 to 10 of 23 campaigns", plus ' matching "flu"' and " with status Sent" when used. Singular "1 campaign" |
| Columns | Name (link), Type ("Email" / "Password-protected email"), Status (word badge; Halted and Stopped add "Needs attention"), Created, Sent ("Scheduled for Mon 19 Oct, 9:00 am", or a dash read as "Not sent"). Times in SGT, "Sun 18 Oct 2026, 10:42 am" |
| Paging | 10 per page (legacy `Campaigns.tsx:65`). "Previous page", "Page 1 of 3", "Next page". After paging, focus goes to the summary line |
| No results | 'No campaigns match "dengue" with status Sent.' Button "Clear search and filters" (keeps sort, focus to the search field). Replaces legacy "Sorry, no matches found" (`Campaigns.tsx:587-610`) |

Rename, delete and duplicate (S-022, P1) come later, as a per-row "Actions for <name>" menu
button. As of Sprint 3, every campaign name links to its Message step; sent and scheduled
campaigns will link to their report or schedule page once those exist (J5, J7). The list was
built as above (712d689).

**Fixes:** #17, #23, #24. **Implements:** F-10, F-12, F-13, F-96.

### J9. Manage from addresses (post-MVP, D-052; no wireframe)

**Not in MVP.** D-052 drops custom from addresses and the admin console: campaigns use one
Postwoman sender address with the officer's sender name (J2), so MVP has no Settings > From
addresses page. The design below is kept for when custom addresses return.

**Legacy:** `settings/custom-from-address/CustomFromAddress.tsx` and its verify/update modals.
Adding a from address is a FormSG request plus a manual backend step. Verify and update failures
are dead ends with no retry (#21). Edit and verify are unlabelled icons (UX-1 §4.5).

**New:** Settings > From addresses. Table: Address, Display name, Status (Verified / Pending /
Failed, in words), Used by (draft and scheduled campaigns), actions "Send test" and "Edit name" as
labelled buttons.
- Request a new address: **first release keeps the legacy FormSG link** ("Request a from address", opens
  the form, `settings/custom-from-address/CustomFromAddress.tsx:129-137`). An in-app form routed
  to the admin console (G-02), with status "Requested on 12 Oct. We'll email you when it's
  ready.", is **P2** (D-034, S-124).
- Edit display name: name field (letters, numbers, spaces, dashes, underscores, validated on
  blur, as in `settings/update-custom-from-address-modal/UpdateCustomFromAddressModal.tsx:74-83`) and a
  test address. Failure keeps the form filled with "Try again".
- An address that stops verifying shows on every draft that uses it, and blocks Review and send
  with a link to pick another.
- Telegram and SMS tabs removed (D-010, D-015).

**Fixes (post-MVP):** #21. **Implements (post-MVP):** F-80, F-82, G-02.

### J10. Manage mailing lists (no wireframe; new, M-01)

Legacy had managed lists and removed them
(`legacy/backend/src/database/migrations/20230710095720-remove-managed-list.js`). Defaults follow
Q-008: a list belongs to the officer who made it, and one-off CSVs remain possible. The layout
borrows from useSend's contact books (`reference/usesend/apps/web/src/app/(dashboard)/contacts/`).

- **Lists page** (new nav item "Mailing lists"): table of Name, Recipients, Unsubscribed, Columns,
  Last updated, Used by. Empty state: "Keep a list of people you email often. Each list has its own
  unsubscribe." with "Create a mailing list".
- **List detail** (pattern from useSend's contact book page, `contacts/[contactBookId]/page.tsx:279-426`):
  a summary with total and unsubscribed counts, the list's columns (the fields campaigns can use),
  and recent campaigns sent to it. Tabs: Recipients, Unsubscribed.
- **Create:** name, optional description, then add recipients by **upload** (same upload and
  review as J3) or by **paste** for short lists: a text box taking one address per line, with an
  optional header row (pattern from useSend's bulk upload "Text Input" tab,
  `contacts/[contactBookId]/bulk-upload-contacts.tsx:429-459`). Paste goes through the same review.
- **Update:** "Replace all recipients" or "Add recipients", with the same review. A diff summary
  before saving: "+120 new, 4 already in list, 0 removed." The save button states the count
  ("Add 120 recipients"), as useSend does (`bulk-upload-contacts.tsx:609-616`).
- **Unsubscribed tab:** who unsubscribed, when and their reason. Unsubscribed people stay
  suppressed even if a new upload includes them; the review shows them under "Unsubscribed from
  this list" (D-013). useSend states the same rule in its upload dialog: "Cannot change from
  unsubscribed to subscribed via upload" (`bulk-upload-contacts.tsx:423-425`).
- **Weekly digest** (F-56) becomes per list.
- **Delete list:** blocked while a scheduled or sending campaign uses it. The confirm names the
  list and the number of recipients.

Not borrowed: useSend's double opt-in toggle and emoji per list (`contacts/[contactBookId]/page.tsx:229-258,430-476`).
Officers upload lists they already hold; double opt-in is a product decision, not a UX one.

**Implements:** M-01, D-013, F-55, F-56.

### J11. Citizen unsubscribe (no wireframe)

**Legacy:** `components/unsubscribe/Unsubscribe.tsx`. A reason is required before unsubscribing.
It doesn't stop future sends (F-55).

**New:**
- The page names the sender, the list and the address: "Stop emails from Ministry of Health, list
  'Flu vaccination reminders', to tan.ah.kow@example.com?" (showing the address is borrowed from
  useSend, `reference/usesend/apps/web/src/app/unsubscribe/page.tsx:130-136`).
- One "Unsubscribe" button in a plain form POST, so it works without JavaScript (useSend does the
  same with a server action, `unsubscribe/page.tsx:145-149`).
- The reason is optional and asked after unsubscribing ("Tell us why (optional)") (D-022).
- Confirmation: "You won't get emails from this list again." plus "Subscribe me back".
- One-click unsubscribe (RFC 8058) from mail clients needs no page (D-013).
- Unsubscribe links in test emails open a test version that changes nothing (as legacy does,
  `Unsubscribe.tsx:48-50`). Legacy `v1` unsubscribe links are out of scope (D-045).
- One-off CSV campaigns: the unsubscribe is **enforced** for that officer's future one-off
  campaigns (officer scope, D-022, ADR-0003), replacing the earlier advisory default (Q-008 b).
  Copy: "You won't get more emails like this from {sender name}, {agency}."
- Too many requests from one address (per-IP limit, S-070): a friendly page, "Too many requests.
  Wait a minute and try again", not a raw 429.

**Implements:** F-55, D-013, D-022.

### J12. API keys (no wireframe)

**Legacy:** `settings/api-key/ApiKey.tsx`, `CreateUpdateModal.tsx`, `CopyModal.tsx`. Works well.
Gaps: no empty state, errors auto-hide after 5 s (accessibility, timing), expiry is only a date.

**New:** same flow (F-70), for the email APIs only (D-015). An empty state explains what keys are
for. Errors stay until fixed. An expiry badge ("Expires in 12 days") and reminder emails (F-71).
The copy-once dialog can't be dismissed by clicking outside until the officer ticks "I've saved
this key".

**Implements:** F-70, F-71.

### J13. Sign in (no wireframe)

**Legacy:** `components/login/login-input/LoginInput.tsx`. Resend is enabled after 30 s with no
visible countdown, and there's no way to change the email once the OTP is sent.

**New:** same rules (F-01). Sessions end after 30 minutes idle, with a warning 2 minutes before
("You'll be signed out at 10:42 am. Stay signed in") and a 12-hour absolute limit (D-034). Drafts
auto-save, so a timeout never loses work. Auto-save doesn't count as activity, so it doesn't keep
the session alive (D-054 (3); see Behaviour below). "You can ask for a new code in 24 s" countdown (announced only when it ends).
"Use a different email" link. The OTP field accepts paste and uses `autocomplete="one-time-code"`
(WCAG 3.3.8). one.gov.sg button stays behind config (F-02).

Who can sign in (D-052): any email address ending in `.gov.sg`. There's no agency domain list to
maintain. The field hint reads "Your .gov.sg email, for example name@agency.gov.sg" (legacy
placeholder, `login-input/LoginInput.tsx:183`). Errors are shown under the field
(`aria-invalid`, `aria-describedby`) and focus stays in it:
- Empty: "Enter your email address."
- Not an email: "Enter an email address in the format name@agency.gov.sg."
- Not `.gov.sg`: "Use your .gov.sg work email. Postman is only for public officers."

The browser checks the format first, but the server is the gate: it applies the same `.gov.sg`
rule before sending a code, and the page shows its message in the same place.

Copy and behaviour for S-010/S-011 (UX-12 reviews against this). Legacy strings, replaced here
because `accessibility.md` §4 asks for plain English: `login-input/LoginInput.tsx:160-199`,
`legacy/frontend/src/services/auth.service.ts:24-25`, `legacy/backend/src/core/services/auth.service.ts:87,138,209`.

| Where | Copy |
|---|---|
| Sign-in page (both steps) | Under the sign-in card: "Email citizens, safely and at scale. For Singapore public officers." (V-8, D-071). The gov.sg masthead shows here, as on every signed-out page (V-6) |
| Email step | Title and `h1` "Sign in". Label "Email address", hint as above. Button "Get code", busy "Sending code…" |
| Code step | Title and `h1` "Check your email". Label "Code". Hint "We sent an 8-character code to name@agency.gov.sg. It works until 10:52 am." Button "Sign in", busy "Signing in…". Button "Resend code" with "You can ask for a new code in 24 s" next to it. Button "Use a different email" |
| Code errors | Empty: "Enter the code from your email." Wrong length: "The code has 8 letters and numbers. Check your email and try again." Wrong code: "That code didn't work. You have 3 more tries." (1: "1 more try") Expired or out of tries: "This code has expired or been tried too many times. Ask for a new code." |
| Either step | Rate limited: "Too many tries. Try again after 10:47 am." Server failure on the email step or resend: "We couldn't send the code. Try again in a few minutes. If it keeps happening, contact us." On "Sign in": "We couldn't sign you in. Try again in a few minutes. If it keeps happening, contact us." Any other error code gets the same copy ("contact us" links to the configured contact URL, 3.2.6; see Behaviour) |
| Resend | When the wait ends, announced once: "You can now ask for a new code." After resending: "We sent a new code to name@agency.gov.sg. The earlier code no longer works." (legacy overwrites the old code, `legacy/backend/src/core/services/auth.service.ts:227`) |
| Idle warning (2 min before) | Dialog title "You'll be signed out soon". Text "For your security, you'll be signed out at 10:42 am because you haven't used Postman for a while. Your drafts are saved." Buttons "Stay signed in" (primary) and "Sign out" |
| 12-hour warning (2 min before) | Dialog title "You'll need to sign in again soon". Text "For your security, sessions last 12 hours. You'll be signed out at 6:15 pm. Your drafts are saved." Button "OK" |
| Code already sent | Same address entered again while the resend wait runs: no new email is sent. Go to the code step and announce "We already sent a code to name@agency.gov.sg. Use that code, or ask for a new one when the wait ends." If the page no longer knows when that code expires (after a reload), the hint drops "It works until …" and doesn't show a made-up time |
| Signed-in header | One button, "Sign out" (D-076 removed "Sign out everywhere"). If it fails: "We couldn't sign you out. Try again." |
| After signing out | Notice above the form, focused like the others: "You've signed out." |
| Masthead and footer | Masthead on sign-in (signed-out pages only, V-6). Footer on the landing page only (D-236), following one.gov.sg (D-077): copy and order in `components.md` Footer and Masthead |
| "Stay signed in" fails | The dialog stays open with "We couldn't keep you signed in. Try again." (`role="alert"`); it closes only once the server has extended the session |
| Session check (signed-in pages) | While loading: nothing visible for the first second, then "Loading…" (status). If it fails without a 401: "We couldn't load Postman. Check your connection and try again." with a "Try again" button, which gets focus. No footer (D-236) |
| Login after sign-out | Notice above the form. Idle: "You were signed out because you hadn't used Postman for 30 minutes. Your drafts are saved. Sign in to carry on." 12 hours: "You were signed out because sessions last 12 hours. Your drafts are saved. Sign in to carry on." Other 401: "You were signed out. Sign in to carry on." |

Behaviour:
- Each step is a `form` with `novalidate`, so Enter submits and our messages replace the browser's
  bubbles (which disappear, against "errors stay until fixed"). Errors appear under the field with
  `role="alert"` and are linked by `aria-describedby`. Focus stays in the field.
- No autofocus on first load. After "Get code" succeeds, focus moves to the code field (its label
  and hint say where the code went). "Use a different email" returns to the email step with the
  address kept and focus in the field. After sign-in, the officer lands on the page they wanted
  (or Campaigns; `/` until the campaign list exists) with focus on its `h1`.
- Busy buttons use `aria-disabled="true"` and ignore clicks; `disabled` would drop focus to the
  page.
- Code field: `autocomplete="one-time-code"`, `autocapitalize="characters"`, `spellcheck="false"`,
  no `maxlength` (a pasted code with spaces must not be cut). Spaces are removed and letters
  uppercased before sending; the server does the same. Codes use A–Z without I and O, and 2–9
  (`legacy/backend/src/core/services/auth.service.ts:33`). No auto-submit at 8 characters (3.2.2).
- Resend: the button keeps the name "Resend code" and has `aria-disabled` during the wait; the
  ticking text next to it is not a live region, but the button points to it with
  `aria-describedby`, so a screen reader hears why the button is dimmed. The wait comes from the
  server's answer, not a fixed 30 s in the browser.
- "Contact us" means one configured contact URL, used in error messages and on the landing
  page, in its bar and footer (D-236, D-239). No other page has the link outside an error. Legacy used `https://go.gov.sg/postman-contact-us`
  (`legacy/frontend/src/locales/en/messages.po:191-192`). It is the `CONTACT_URL` config value
  (D-058; Postwoman's URL waits on Q-029, and until then it may hold a `mailto:`). No `/contact` route.
- No disabled-account state: MVP has no admin to turn an account off (D-052).
- Timeout dialogs: a native `<dialog>` opened with `showModal()` for now (D-057), shadcn
  `alert-dialog` in the restyle (D-070), focus on the first button, Escape counts as "Stay signed in".
  Times are clock times in SGT, no ticking countdown. The 12-hour warning has no extend button;
  it gives notice because 2.2.1 has no security exception. Closing a dialog returns focus to where
  it was. "Stay signed in" in one tab also clears the warning in other tabs. Only the officer's own
  actions and "Stay signed in" extend the idle session; auto-save and background polling (live
  stats, P-4) don't (D-054). Keystrokes and pointer presses anywhere count: the client sends
  `POST /api/auth/session` on `keydown`/`pointerdown`, at most once every 5 minutes (D-059).
- On sign-out the login page shows the notice with `tabindex="-1"` and focus on it, so it is read
  first.

**Implements:** F-01, F-02, F-03.

### J14. Teams (future, post-MVP, D-014; no wireframe)

Not built in MVP. Recorded so the MVP doesn't paint us into a corner.

- An officer creates a team for their unit and invites colleagues by gov.sg email.
- Campaigns, mailing lists and from addresses can belong to a team. Team members can view, edit
  drafts, and stop a sending campaign while the owner is away (#28).
- Roles: Member (create, edit, send) and Viewer (read reports). An "Approver" role (a second
  person confirms a send) is worth testing with agencies, since it directly attacks wrong-send
  mistakes.
- MVP implications for design: show an "Owner" column wherever we list campaigns and lists, so
  adding a team later is a column change, not a redesign.

---

## 4. Stop sending (G-03, decided D-022)

Legacy has no way to stop a send (`ProgressDetails.tsx`, unused GA event `PAUSE_SENDING` in
`services/ga.service.ts:12`). useSend has Pause / Resume
(`reference/usesend/apps/web/src/app/(dashboard)/campaigns/toggle-pause-campaign.tsx`), which
confirms the pattern is buildable; we don't copy its icon-only, unconfirmed button.

- **Stop sending** is available while Queued, Starting and Sending.
- The confirm names the campaign and the numbers: "Stop 'Flu jab reminder'? 2,140 messages have
  already been sent and can't be recalled. 2,672 won't be sent unless you resume."
- On confirm, messages not yet handed to SES stay unsent. Messages already handed over can't be
  recalled; they finish and appear in the report normally. The page shows "Stopping…" until the
  workers confirm, then **Stopped**.
- **Resume sending** reuses the F-51 retry semantics: it sends to everyone not yet sent, skipping
  anyone already sent.
- A stopped campaign can't be edited. To fix a wrong message, the officer duplicates it, fixes it,
  and sends it to the "Not sent" CSV downloaded from the stopped campaign. A one-click "Send
  corrected version to the rest" is post-MVP.
- Stopped campaigns show in "Needs attention" on the campaign list.

Backend: a stop flag checked by workers before each hand-off, plus Stopping and Stopped statuses
(system-architect to confirm against the BullMQ Pro design, D-016).

---

## 5. Scope questions (all answered)

| # | Question | Answer |
|---|---|---|
| UQ-1 | SMS campaigns on mailing lists? | Moot: email only (D-015). |
| UQ-2 | Excel uploads? | CSV only in MVP; `.xlsx` fast follow (D-022). |
| UQ-3 | Stop sending? | In MVP, as proposed (D-022). |
| UQ-4 | Unsubscribe reason optional? | Yes, asked after unsubscribing (D-022). |
| UQ-5 | Re-test after message changes? | Yes (D-022). |
| — | Upload row cap | 1,000,000 rows per file (D-022). |

Field fallback values (`{{name|there}}`, J2): P1 after the parity port (D-025).
Editor: TipTap 3, storing HTML, with our own toolbar (D-020, accepted after the spike in D-042;
`editor-survey.md`). Legacy messages are never opened in it (D-043); Word paste stays.

Dependencies raised in FE-3, both resolved in `architecture.md` v3 (review log):
- "Keep duplicates" opt-out (D-008): FE-2 C1 fixed by a unique key on
  `(first_run_id, import_row_no, queued_at)` (`architecture.md` §5.1).
- Resume sending (D-022): FE-2 A2 fixed by `removeOnComplete` and a fresh retry run on resume
  (`architecture.md` §6.2, §6.5).

---

## 6. Traceability

| Pain point (UX-1 §4) | Fixed in |
|---|---|
| #1 generic confirm | J5 |
| #2 duplicates | J3 |
| #3 no recipient review | J3 |
| #4 row-1-only preview | J3, J5 |
| #5 silent truncation | dropped with demos (D-012) |
| #6 Excel conversion | J3 (error copy); `.xlsx` fast follow (D-022) |
| #7 Message B loss | J6 |
| #8 confusing test send | J4 |
| #9 no total SMS cost | dropped with SMS (D-015) |
| #10 send rate lost on schedule | dropped with SMS (D-015) |
| #11 two save models | J2 (auto-save) |
| #12 late field mismatch | §2 rules, J2, J3 |
| #13 false "sent" | J7 |
| #14 swallowed errors | J5 |
| #15 feedback modal | J5 |
| #16 retry during sending | J7 |
| #17 halted dead end, filter gaps | J7, J8 |
| #18 browser-computed status | J7 (backend status) |
| #19 schedule timezone, reload | J5 |
| #20 report tooltip | J7 |
| #21 verify dead ends | J9 |
| #22 half-retired Telegram | dropped (D-010) |
| #23 delete any status | J8 |
| #24 load error as 404 | J8 |
| #25 create mid-draft | J1 (auto-save) |
| #26 stale empty-state copy | J1, J8 |
| #27 plain-text secrets | dropped with SMS credentials (D-015) |
| #28 no shared ownership | J14 (post-MVP) |

---

## 7. Backlog mapping (`backlog.md` v1.0)

| Journey | Stories |
|---|---|
| J1 Create | S-021, S-101 |
| J2 Message | S-030, S-031s, S-031a, S-031b, S-032, S-033, S-034, S-035, S-036, S-023 (auto-save), S-038 (fallbacks, P1) |
| J3 Recipients | S-040, S-041, S-043, S-042 (save as list), S-053 (suppression counts), S-063 (blacklist) |
| J4 Test | S-050 |
| J5 Review, send, schedule | S-023 (blockers), S-051, S-054 |
| J6 Protected email | S-037, S-044, S-072 |
| J7 Track and report | S-061, S-062, S-055 (stop/resume), S-056 (retry), S-057 (halt), S-058 (completion email), S-060 |
| J8 Campaign list | S-020, S-022, S-101 |
| J9 From addresses (post-MVP, D-052) | S-090, S-091 (admin), S-124 (in-app request form) |
| J10 Mailing lists | S-042, S-053 |
| J11 Unsubscribe | S-070, S-071 |
| J12 API keys | S-080, S-081 |
| J13 Sign in | S-010, S-011, S-012 |
| J14 Teams | S-120, S-122 |
| Accessibility (all) | S-102 |

UX details found without acceptance criteria in the consistency pass were accepted into the backlog
by D-034 (S-050, S-040/S-041, S-042, S-022, S-090, S-010, S-057, S-080). Resolved with
system-architect: there is no `cancelled` status (cancel schedule returns to draft; statuses are
draft, scheduled, sending, stopped, halted, sent), and the re-test hash covers subject, from,
reply-to, body and attachments (`architecture.md` §5.1).
