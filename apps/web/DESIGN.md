# Design

Status: **interim.** The current look is "Postmark" (approved 2026-10-19, D-071), documented in
`docs/rewrite/ux/visual-design.md` with mockups in `docs/rewrite/ux/mockups/`. The human has
decided to redesign the whole app as the next phase (D-108): more intuitive, bolder, more modern
and more aesthetic. That redesign, run with Impeccable, replaces this file with the new visual
system. Until then, this file records the known design issues the redesign must solve.

Product truth: `PRODUCT.md`. Decisions: `docs/rewrite/decisions.md`.

## Known issues (Impeccable critique, 2026-10-30)

Scope: `apps/web/src/campaigns` (campaign list, campaign page, test dialog, send dialog, status
page). Score 26/40 (Acceptable). Full report: `.impeccable/critique/2026-10-30T03-33-09Z__src-campaigns.md`.

| # | Heuristic | Score | Key issue |
|---|---|---|---|
| 1 | Visibility of system status | 3 | Send flashes as an unavailable "Send" before the count loads |
| 2 | Match system / real world | 4 | "Row 2 · 1 of 3" mixes two numbering systems |
| 3 | User control and freedom | 2 | No stop (S-055); dead Schedule; a stale test offers no "send a test now" path |
| 4 | Consistency and standards | 2 | Two "Send a test" buttons; pencil on Rename and the Draft badge; nav underline lost on campaign pages; same green "Sent" for clean and problem runs |
| 5 | Error prevention | 4 | Strongest area |
| 6 | Recognition rather than recall | 3 | Preview row and test row are independent |
| 7 | Flexibility and efficiency | 1 | Test addresses reset every open; no duplicate campaign; no outcome column in the list |
| 8 | Aesthetic and minimalist design | 3 | Dead Schedule plus its explanation; "Type: Email" column identical on every row |
| 9 | Error recovery | 3 | "261 bounced. What each means is below." leads nowhere yet |
| 10 | Help and documentation | 1 | No help link; fields and CSV columns barely explained (S-103) |

### Design specificity

Authored in voice and colour, generic in composition: the Postmark tokens and the consequence
copy are specific to Postman, but the shapes are standard shadcn (list table, checklist card,
alert dialog with a grey summary box). The send dialog, the highest-stakes moment, is the least
designed screen.

### Priority issues

1. **[P1] The send summary renders in hint colour.** `SendDialog.tsx:228` wraps the summary `dl`
   in `AlertDialogDescription asChild`, whose muted class overrides `text-foreground`, so the
   campaign, from, subject, count and file look like secondary metadata. Reply-to and the current
   test are missing; "Once sending starts, you can't stop it or take emails back." is small plain
   text. Fix: point `aria-describedby` at the list instead; make the count large; add "Replies go
   to" and "Last test" rows; give the irreversibility line weight beside the buttons.
2. **[P1] "Sent" looks like success even when it wasn't clean.** A run with 261 bounces and 24
   spam reports shows the same green badge and border on the status page and in the list; the
   headline sentence omits complaints. Fix: a warning-toned "Sent with problems" on both, as
   `visual-design.md` §2 already intends; add complaints to the sentence. Threshold: PM decision.
3. **[P1] "Password-protected email" can be chosen but isn't built.** The create dialog offers it
   with "You can't change this later." Fix: show it as unavailable until J6 is built.
4. **[P2] Duplicate and dead header controls.** Two "Send a test" buttons, a permanently
   unavailable Schedule with an explanation, a pencil on both Rename and the Draft badge. Fix:
   one "Send a test" (in the Test section), hide Schedule until S-054, drop the badge's pencil.
   Send stays the primary button (human, 2026-10-30).
5. **[P2] Preview and test don't share a recipient.** The preview pager and the test row picker
   are separate; the preview never names the recipient; after a test succeeds, "Send test" stays
   the primary button. Fix: open the test on the previewed row, show "Row 2 · email" in the
   preview, make "Done" primary after success.

### Persona red flags

- **Power user:** re-types test addresses each time; no duplicate campaign; no outcome column.
- **Keyboard and screen reader:** a mouse-activated unavailable Send moves focus with no visible
  ring (focus styling is `:focus-visible` only); the preview pager doesn't say which recipient is
  shown; the list card is an extra tab stop.
- **First-timer:** can create an unbuilt protected campaign; three equal starting buttons with no
  "start here"; fields explained only as "Type {{"; "Row 2 · 1 of 3" is confusing.
- **Agency comms officer, 40k recipients at 5:45 pm:** skipping the test is the faster path at the
  riskiest moment; the count isn't the loudest thing in the send dialog; nothing says when sending
  finishes (S-058); the list shows a green "Sent" the next morning.

### Minor observations

- The citizen preview's crest loads from `localhost:3000` while the api runs on 3001 (local config).
- The current-nav underline (V-7) is missing on `/campaigns/:id`.
- "Draft created at…" and "Saved at…" have no SGT label (principle 6).
- At 390 px the list's "Type" column pushes Status off-screen; the send dialog's title clips when
  the acknowledgement box shows.
- "What you sent" shows raw `{{clinic}}`; a middot dangles at a line break in the Message summary.
- The "Tell us how this went" link has the same weight as the facts around it.
- The detector flags the status card's left accent stripe (`RunStatus.tsx:178`, its colour
  carries meaning, so a design call) and the cream page background (the approved Postmark paper,
  a false positive under the current system).
