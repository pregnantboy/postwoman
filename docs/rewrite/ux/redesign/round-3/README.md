# Redesign round 3 (UX-40c): three directions as real HTML screens

Owner: ux-designer. Status: **for the human's pick**. Brief: D-113, after rounds 1 (`../directions.md`, D-112) and 2
(`../directions-2.md`) were rejected. This round is built, not generated: every screen is an HTML file you can open,
and the PNGs are 1280×720 renders of those files.

## How it was made

- **Hallmark** dealt three themes for the prompt "Postman: Singapore public officers email citizens safely at scale;
  campaign page, send confirmation, sending status" (genre modern-minimal, seed
  `postman-singapore-public-officers-7a19·8985ac34·2026-10-30·r0`, log in `.hallmark/log.json`). One direction per
  dealt theme, all three kept: each can carry the product. App scope (`flow.md` § App screens): the theme lends
  palette, faces and surfaces; the structure is ours. Each folder has the scaffold's `tokens.css` and `base.css`
  (`theme.mjs scaffold --scope app`), an `app.css` carrying the Hallmark stamp, and one HTML file per screen.
- **Impeccable** (`impeccable context`, new-work, bolder, craft-floor, critique): Operate mode, code-led.
  `concept-seed --scope direction --mode operate` ran (seed:8980b38656c6413f); the PM's brief pinned one direction per
  Hallmark theme, which beats the roll, so no decision page or telemetry was sent. Three of its dealt challengers
  were fused as raises, one line each below. Craft-floor checks and the critique heuristics are the self-check.
- **Structure is free (D-113).** All three drop the four-section checklist, the separate section views as the main
  route, and the header Send. Each takes a different answer to the three moments: where the send summary lives,
  what the confirmation is, and what the status page leads with.

| | Wayfind | Console | Rim |
|---|---|---|---|
| Ground | light, cool grey | light, warm paper | dark, warm black |
| Send summary | always on screen, on a pass | a trail of what has happened, ending in Send | a ruled manifest beside the email |
| Confirmation | the pass turns into the confirmation, in place | a sign-off sheet (modal dialog) | its own page |
| Status leads with | a live board of counts | one reading set large, then the counts | one measurement and the run on an SGT time axis |

## Bindings kept in every direction

Send is the only filled button on each screen (D-108); "Send a test" is secondary. The confirmation names the
campaign, From, Subject, the count with its file, Replies go to, Last test and Starts. "Once sending starts, you can't
stop it or take emails back." sits beside or directly above Send. With no current test: "No test sent yet." and the
unticked "Send without a test" box, with Send unavailable and described by "Tick the box to continue." (D-106). The
8d error is drawn ("We couldn't start sending. Nothing was sent.", Try again) above the summary (D-009, D-100..D-102).
Status shows Delivered, Waiting for a result, Bounced, Reported as spam, Failed, Unconfirmed and Total (Not sent yet
while sending), zero rows muted, never dropped; "Sent with problems" in a warning tone with an icon (D-110 (3a));
the headline sentence names the complaint; the couldn't-refresh line with Refresh now. Every time says SGT. No
masthead on these signed-in screens. Fictional data only: the flu campaign, flu-oct.csv, officer@example.gov.sg.
The email preview is set in Arial on purpose: it is the citizen's email, not the app.

## States drawn

Each screen switches state by URL hash, as the old mockup did. PNGs:

| Screen | Hash | PNG |
|---|---|---|
| Campaign, no test yet (3b) | none | `<dir>/campaign.png` |
| Campaign, test sent | `#tested` | `<dir>/campaign-tested.png` |
| Confirmation, no test, box unticked (8j) | none | `<dir>/confirm.png` |
| Confirmation, box ticked | `#ticked` | `<dir>/confirm-ticked.png` |
| Confirmation, service busy (8d) | `#busy` | `<dir>/confirm-busy.png` |
| Status, sent with problems (9e) | none | `<dir>/status.png` |
| Status, sending, couldn't refresh (9b, 9c) | `#sending` | `<dir>/status-sending.png` |

Not drawn here (the behaviour and copy are unchanged from `../../mockups/campaign-page.html`): 8b, 8c, 8e to 8i, 8k
to 8m, 9a, 9d, 9f, the To, From and Message editing views, and the test dialog. They follow once a direction is
chosen.

---

## 1. Wayfind: the pass

```
Hallmark · v2.0.0
- Screen · campaign page, send confirmation, sending status · states: 3b, tested, 8j, ticked, 8d, 9e, 9b+9c
- Theme · Wayfind, dealt 1/3 (cool grey paper, blue-black ink, Chivo Mono throughout, square 2px ink borders,
  ink plates, cobalt for the action and what is live, amber for figures on ink) · colourway platform
- Chrome · nav: top bar, wordmark, Campaigns, the officer at the right · footer: none on app screens
- Signature · the pass: the send summary, built while you work, confirmed in place
- Raise (Impeccable challenger, boarding pass and gate board) · the pass carries only real send facts in labelled
  segments; the board updates rows in place and a problem row holds its amber flag until the numbers change
- Outcome · sloplint Floor 0 FAIL, Reflex 0 (64 waived: Wayfind's material is mono), WARN 0 · detector: Arial in
  the email preview, dismissed
```

**What it is.** Public signage. The right column is a pass with an ink plate on top: "Send to 4,812" in amber, then
From, Replies go to, Subject, Last test and Starts, then a perforated stub holding Send. It is on screen the whole
time, so the officer reads the summary while working, not only at the end. The message sits on the left as the
citizen will read it, with the row pager and Edit message.

**Confirmation.** Pressing Send does not open a dialog. The message dims and goes inert, and the pass turns into the
confirmation where it stood: "Send this campaign now?", the count, the facts locked, the no-test note and box, the
irreversible line, Go back and Send. The officer's eye doesn't move.

**Status.** The pass stays on the left as "What you sent". The right is a departure board on ink: each status a row,
its meaning, and its count in amber at title size. Bounced, spam, failed and unconfirmed carry an amber flag.

**How it differs from today.** No checklist, no header Send, no modal. One summary object follows the campaign from
draft to sent.

**Risk.** Mono everywhere, including prose, reads technical to some officers and runs wide, so body type is 14px;
that needs testing with officers. The in-place confirmation is tight at 1280×720: in the 8d error state the buttons
sit at the fold edge (focus moves to the error, which scrolls). A non-modal confirmation needs the rest of the page
inert and careful focus handling, which the current SendDialog gives for free.

**Fonts (D-111).** One family: Chivo Mono (OFL, variable, self-hostable from Google Fonts' files). Its Latin
Extended subset must ship for recipient names.

## 2. Console: the record

```
Hallmark · v2.0.0
- Screen · campaign page, send confirmation, sending status · states: 3b, tested, 8j, ticked, 8d, 9e, 9b+9c
- Theme · Console, dealt 2/3 (paper colourway: warm paper, pale panels cut from one surface by hairlines,
  Host Grotesk for reading, Atkinson Hyperlegible Mono for what was measured, amber for a person and the one
  action, cool blue for an instrument)
- Chrome · nav: top bar, wordmark, Campaigns, the officer at the right · footer: none on app screens
- Signature · the trail: the campaign's record from draft to delivered, with Send as its next entry
- Raise (Impeccable challenger, dark-first developer console) · the irreversible action is isolated by space:
  in the sheet, Go back and Send sit at opposite ends with the warning line between them
- Outcome · sloplint Floor 0 FAIL, Reflex 0, WARN 0 · detector: Arial in the email preview, dismissed
```

**What it is.** An instrument kept by careful people. The left column is the email as one document: To (4,812 from
flu-oct.csv, 390 left out, Review), From (Edit), Replies go to and Subject as envelope lines, then the message with
the row pager and Edit message. The right column is the record: Draft created, Recipients checked, Message saved,
Test (recommended, with Send a test), and the next entry, Send. Times are cool blue, people amber, so "who did what
when" reads at a glance.

**Confirmation.** A sign-off sheet over the dimmed page, the most familiar of the three: the count as a large
reading with its file, the six facts beside it, the no-test note and box, and a footer band with Go back at one end,
Send at the other and the irreversible line between them.

**Status.** One reading set large, "4,795 of 4,812 sent", the sentence beside it, then the counts in one panel with
the problem rows tinted amber and marked. The record carries on: Sent without a test (by whom, when), Sending started,
Finished, Results still arriving.

**How it differs from today.** The checklist becomes a history: what has happened, then what is next. The status
page is the same record continued, so the audit trail D-106 (4) already keeps becomes visible.

**Risk.** The closest to today's familiar layout, so the least surprising and the least bold. The trail must only
show events the app really stores (created, file checked, saved, test, send, finished); check each timestamp exists.
The AA-safe amber for a white-text button is a deep burnt amber that some will read as brown.

**Fonts (D-111).** Two families: Host Grotesk and Atkinson Hyperlegible Mono (both OFL, variable). Host Grotesk keeps
Latin Extended for names.

## 3. Rim: the run in SGT

```
Hallmark · v2.0.0
- Screen · campaign page, send confirmation, sending status · states: 3b, tested, 8j, ticked, 8d, 9e, 9b+9c
- Theme · Rim, dealt 3/3 (night: warm black paper, warm off-white ink, Switzer 500, Geist Mono for every time and
  count, square hairline surfaces, orange for the action, sky blue for the sending window)
- Chrome · nav: top bar, wordmark, Campaigns, the officer at the right · footer: none on app screens
- Signature · the send in SGT: the count set as a measurement and the run drawn on a time axis
- Raise (Impeccable challenger, airport wayfinding) · one decision per screen: the confirmation page shows only
  the next decision and its facts, nothing else from the campaign
- Outcome · sloplint Floor 0 FAIL, Reflex 0, WARN 0 · detector: Arial in the email preview, dismissed
```

**What it is.** An instrument at night, exact because every edge is hard and every time carries its zone. The left
column is a ruled manifest titled "What goes out" (To, From, Replies go to, Last test, Starts) ending in a wide
orange Send. The right is a well with corner ticks holding the email: the subject set large as the citizen will see
it, then the body.

**Confirmation.** Its own page, not a dialog: "Send this campaign now?", the count at display size in Geist Mono
with its file, the facts as ruled rows, and a foot with the no-test box, Go back, the irreversible line and Send.

**Status.** "4,795 of 4,812 sent" as a measurement, with the run beside it on an SGT axis: the sending window as a
sky-blue band from Started 10:56 to Finished 11:04, and an orange pin at Updated 11:20:12. While sending, the band
grows to the last numbers. The counts follow as ruled rows with large mono figures and a warning icon on each
problem row.

**How it differs from today.** The confirmation becomes a page with its own address and Back, with room to set the
count huge and nothing else from the campaign competing with it. The status page shows time, which today is a line of
text.

**Risk.** Dark only, under office daylight; it passes AA, but some officers will find it heavy for long sessions.
Times are 24-hour in mono (10:56 SGT), unlike the am/pm used elsewhere in Postman. The confirmation page adds a route
and a back-navigation case (what Back does after Send). The time axis is new UI to build (CSS only, no chart
library).

**Fonts (D-111).** Two families: Switzer (Fontshare, free licence that allows self-hosting) and Geist Mono (OFL).
Check Switzer's Latin Extended coverage for recipient names before choosing it.

## 4. Envelope: the human's steer (added 2026-10-30)

The human asked to keep the current colours and go "more envelope theme, warm paper", with a rough paper background.
This is a custom Hallmark run (`theme.mjs scaffold --custom --scope app`), not a dealt theme.

```
Hallmark · v2.0.0
- Screen · campaign page, send confirmation, sending status · states: 3b, tested, 8j, ticked, 8d, 9e, 9b+9c
- Theme · custom, by request: the Postmark palette unchanged (paper #f6f1e7, card #fffcf6, ink #221d17, navy
  #1f2f5c, kraft #ead9bc, stamp red #c8402a, the existing warning and danger sets), Bricolage Grotesque
- Texture · rough paper: a fibre mottle (0.12) and fine specks (0.08), page ground only, never under the cards
  that hold running text, never animated, CSS data-URI SVG with no image requests
- Chrome · nav: top bar with the existing stamp mark and wordmark · footer: none on app screens
- Signature · the envelope: the campaign's front, with the return address (From, Replies go to), the address
  block (To, 4,812 recipients, flu-oct.csv) and a stamp that is the status badge
- Outcome · sloplint Floor 0 FAIL, Reflex 0, WARN 0
```

**Campaign page.** A kraft envelope on rough paper. The return address top left (From, Replies go to, Edit sender),
the stamp top right ("Draft, not sent"), and the address block in the middle with "4,812 recipients" set large,
"from flu-oct.csv" and "390 rows left out. Review recipients". The letter, on card paper, tucks under the envelope:
the subject, Edit message, the row pager and the email as citizens see it. The right column holds Test
(recommended, Send a test) and Send.

**Confirmation.** A sheet over the page with the envelope again, now stamped "Starts now", then Campaign, Subject
and Last test, the no-test note and box, and Go back, the irreversible line and Send in the footer.

**Status.** The envelope postmarked: a round postmark with wavy cancellation lines that says "Sent with problems,
30 Oct 2026, 11:04 am SGT" in the warning tone (navy "Sending" while it runs). Below it "Sent to 4,795 of 4,812",
the sentence, and the counts on card paper with problem rows tinted. Subject, Last test and the times sit to the
right.

**UX-41c intuitiveness pass (after D-114).** Envelope gained `campaign.html#new` (a draft with nothing filled in) and
`#stale` (message changed since the last test), a read-only perforated stamp, one button style for each part of the
envelope, a labelled Subject on the letter, and a Test part that names its address and row. The critique scores it
34/40, up from the 26/40 baseline: `apps/web/.impeccable/critique/2026-10-30T07-28-40Z__envelope.md`.

**Risk.** An envelope can tip into costume; here every mark on it is a send fact, and the stamp and postmark are the
status badge. The texture costs no requests, but check it on low-end laptops (a fixed full-screen layer). Bricolage
Grotesque replaces Inter and Fraunces (one variable family, OFL, with Latin Extended), which changes the type even
though the colours stay.

---

## Self-check (Impeccable critique heuristics, 0 to 4)

| # | Heuristic | Wayfind | Console | Rim |
|---|---|---|---|---|
| 1 | Visibility of system status | 4 (pass always on, live board) | 4 (record plus reading) | 4 (axis plus measurement) |
| 2 | Match with the real world | 3 (signage words, mono may feel technical) | 4 | 3 (24-hour times) |
| 3 | User control and freedom | 3 (in-place confirm needs clear Go back) | 4 | 3 (extra page and Back) |
| 4 | Consistency and standards | 3 | 4 | 3 |
| 5 | Error prevention | 4 (summary seen all along) | 4 | 4 (the count is the loudest thing on the page) |
| 6 | Recognition rather than recall | 4 | 4 (record) | 3 |
| 7 | Flexibility and efficiency | 3 | 3 | 3 |
| 8 | Aesthetic and minimalist design | 3 | 3 | 4 |
| 9 | Error recovery | 3 (busy state at the fold) | 4 | 4 |
| 10 | Help and documentation | 2 (meanings inline only, S-103 later) | 2 | 2 |
| | **Total** | **32/40** | **36/40** | **33/40** |

Read the totals as usability, not taste: Console scores highest because it is the most familiar, which is also its
risk. Rim and Wayfind make bolder structural moves.

## Checks run and not run

- `sloplint --scope app --genre modern-minimal --render` on every file in each folder: clean. Its render tier shoots
  the default state of each file (1280×800, 1440×900, 1920×1080, 375 and 1440 full pages); the hash states were
  checked by eye from the 1280×720 PNGs only. Contrast (gate 40) is checked by that render tier on the default states.
- `impeccable detect`: one finding per file with an email preview, "overused font: Arial", which is the citizen
  email's own face. Dismissed.
- Not run: Hallmark's and Impeccable's fresh-context finish reviews (no subagent available in this session), and
  Impeccable's documenter. `apps/web/DESIGN.md` is rewritten after the human picks a direction.
