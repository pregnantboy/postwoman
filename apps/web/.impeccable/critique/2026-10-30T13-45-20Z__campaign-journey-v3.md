---
target: docs/rewrite/ux/redesign/envelope/campaign.html, recipients.html
total_score: 35
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 0
target_identity: "file:/Users/ian/Documents/postwoman/docs/rewrite/ux/redesign/envelope"
timestamp: 2026-10-30T13-45-20Z
slug: campaign-journey-v3
baseline: 2026-10-30T03-33-09Z__src-campaigns.md (26/40); 2026-10-30T08-51-11Z__campaign-v3.md (34/40)
---
# Critique: the campaign journey on v3 (UX-43e, D-118)

Scope: `campaign.html` (20 states) and `recipients.html` (upload dialog and review panel, 17 states), at 1280 and
320. Personas: Jordan (a first-timer) and Mei (40k recipients at 5:45 pm).

## Design Health Score
| # | Heuristic | Score | Key issue |
|---|---|---|---|
| 1 | Visibility of system status | 4 | Upload progress and checking stay on the To row. The marker and status word on every part. The stamp beside the title |
| 2 | Match system / real world | 4 | To, From, Message, Test in order. The preview is a sheet of paper |
| 3 | User control and freedom | 3 | Cancel upload, Cancel From edits, Escape and Back close the dialog and panel. Still no Stop (S-055) |
| 4 | Consistency and standards | 4 | One row anatomy; the upload and review open the same way from every entry |
| 5 | Error prevention | 4 | Send unavailable with its reason; leave-with-unsaved asks; the old file stays while a new one is checked |
| 6 | Recognition rather than recall | 4 | The summaries restate count and file, sender, subject and test |
| 7 | Flexibility and efficiency | 3 | From in place and To in a dialog cut three page jumps to none. Upload continues while the officer works. The test address is remembered |
| 8 | Aesthetic and minimalist design | 4 | One card of parts, one preview, one primary |
| 9 | Error recovery | 3 | Every file error in the dialog, the server-found ones on the To row with Upload a different file. Help for a bad file is still only the error text |
| 10 | Help and documentation | 2 | Inline only (D-110 (3d)) |
| Total | | **35/40** | Good |

## Design Specificity Verdict
Unchanged from v3: the Envelope world lives in materials (rough paper, palette, Bricolage, stamp badge, the preview
sheet, the envelope in the send sheet, the postmark). Nothing interactive sits inside an illustration. Sloplint is clean
on all four screens. `impeccable detect` reports only the known Arial false positive (the citizen email preview).

## Persona walk-through
- **Jordan, first-timer:** on a fresh draft, To leads, with the navy marker, "Next" and an outlined Upload
  recipients. The dialog explains the file and offers the sample. After choosing a file, the dialog closes by itself
  and the row shows the progress, so Jordan isn't stranded in a modal. If the file has no recipient column, the error
  sits at the top of the dialog in plain words. Next leads to From, which opens in its row, so there's no page to get
  lost on.
- **Mei, 40k at 5:45 pm:** uploads (the dialog closes itself) and fills From while the file is checked ("You can keep working").
  The review panel slides over the page instead of leaving it, so the preview and Send stay where they were. At ready,
  Send is the first thing top right with the count in it. Test is one outlined button.

## Priority issues
- P2: the review panel is long at 320 (a full-screen sheet). It's fine, but the invalid-rows table and the first 5 are
  long stacks; consider collapsing them behind their existing toggles on phones.
- P2: in Checking, the To row has no button. The row anatomy says one button. It's acceptable because there's nothing
  to do, but the gap is visible; "Upload a different file" could live there if the API allows cancelling a check.

## Minor Observations
- The upload dialog is tall at 1280×720, so its body scrolls under a pinned Cancel.
- Copy carried over unchanged, except the dialog's line "When the upload starts you can close this. The To row shows its
  progress." (new, for the PM).
