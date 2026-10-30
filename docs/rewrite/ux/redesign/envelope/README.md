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
| Campaign list | `list.html` | `full` (Draft, Sending, Sent with problems, Sent), `loading`, `error`, `empty` (first use), `nomatch` (search and filter), `create`, `create-error` ("Enter a campaign name."), `create-busy`, `rename` |
| Campaign page | `campaign.html` | `new` (nothing filled), `partial` (no sender), `checking` (file still being checked), `flagged` (To flagged), `from-edit`, `from-error` (Replies go to invalid), `ready` (3b, no test), `tested`, `stale` (changed since the last test) |
| Recipients (To view) | `recipients.html` | `upload`, `uploading`, `checking`, `err-excel`, `err-type`, `err-size`, `err-column`, `err-rows`, `err-malformed`, `err-utf8`, `err-empty`, `err-network`, `err-server`, `review` |
| Test dialog | `test.html` | `idle`, `multi`, `max` (5 addresses), `invalid`, `refused` (server), `find`, `nomatch`, `nofields`, `sending`, `success` (Done primary), `partial` (some failed), `rate`, `rate-none`, `server` |
| Send confirmation | `confirm.html` | `8a` to `8m` and `8d-save` (every row of FE-66 §2) |
| Status | `status.html` | `loading`, `firstfail`, `9a`, `9a-slow`, `9b`, `9c`, `9d`, `9e` (below the D-110 (3a) threshold: Sent postmark, problem sentence), `9e-problems` ("Sent with problems"), `9f` |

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
  - "You can send a test once there's a message."
  - "Recommended" is now a tag beside the heading.
- **Letter:** "As row 2 of 4,812 will see it, tan.ah.kow@example.com". The labelled "Subject" line.
- **Recipients review:** "Will receive this email" as the count's label, and "Left out (390)" as a heading.
- **Punctuation only:** "Row 2 · email" becomes "Row 2, email", and "flu-oct.csv · nobody left to send to" becomes
  "flu-oct.csv, nobody left to send to". The design system has no middot-joined strings.
- **Placeholder:** the test dialog's `refused` line ("This address isn't allowed to receive test emails.") stands in
  for the server's own message (D-102 (10)). The build shows whatever the server sends.

## Behaviour notes for the engineers

- The stamp and postmark are text, never controls. Screen readers hear "Status: …".
- The send sheet's "Starts now" stamp is decorative (`aria-hidden`). Starts is still a row in the facts list, which
  stays the `aria-describedby` target with the D-106 note (FE-69, `send.spec.ts:285`).
- At 320 the sheet's footer stacks in this order: the irreversibility line, then Send, then Go back. Primary on top
  as today, so `send.spec.ts:348-351` geometry holds.
- `#run-h` is the status headline in every run state. The mockup puts the id on one h2 only.
- List chips are one shared component (FE-70): Draft, Sending, Sent, Sent with problems.
