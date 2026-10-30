---
target: docs/rewrite/ux/redesign/envelope/campaign-v4.html, preview-test.html
total_score: 36
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 0
target_identity: "file:/Users/ian/Documents/postwoman/docs/rewrite/ux/redesign/envelope"
timestamp: 2026-10-30T23-53-57Z
slug: campaign-v4-preview-test
baseline: 2026-10-30T14-04-21Z__campaign-v4.md (35/40)
---
# Critique: v4 with Preview and test (UX-43g, D-119)

Scope: `campaign-v4.html` (new, partial, ready, tested) and `preview-test.html` (16 states), at 1280 and 320.
Personas: Jordan (a first-timer) and Mei (40k recipients at 5:45 pm).

## campaign-v4.html: 36/40
| # | Heuristic | Score | Note |
|---|---|---|---|
| 1 | Visibility of system status | 4 | Test status and Send's reason sit as one line each under their buttons, top right |
| 2 | Match system / real world | 4 | A compose window: Send at the top right, as in Outlook and Apple Mail |
| 3 | User control and freedom | 3 | No Stop (S-055) |
| 4 | Consistency and standards | 4 | The two page-level actions are in one place; the header fields keep their actions on the right |
| 5 | Error prevention | 4 | Send unavailable with its reason; the confirm dialog unchanged (D-009, D-106) |
| 6 | Recognition rather than recall | 4 | Test status is visible next to the button that changes it |
| 7 | Flexibility and efficiency | 4 | Preview, test and send without leaving the page |
| 8 | Aesthetic and minimalist design | 4 | The footer bar is gone; nothing wraps past one line at 1280 or 320 |
| 9 | Error recovery | 3 | D-117 and D-118 row errors unchanged |
| 10 | Help and documentation | 2 | "Next" beside an empty To; inline hints only |

## preview-test.html: 35/40
| # | Heuristic | Score | Note |
|---|---|---|---|
| 1 | Visibility of system status | 4 | "Row 2 of 4,812" is live; sending, sent, partial and the errors are inline notes |
| 2 | Match system / real world | 4 | "Send test of row 2" says exactly what it sends |
| 3 | User control and freedom | 4 | Close, Escape, change the row, add or remove addresses |
| 4 | Consistency and standards | 4 | The same letter look and notes as the rest of Envelope |
| 5 | Error prevention | 4 | All gating shown with its reason; the test button is unavailable when blocked |
| 6 | Recognition rather than recall | 4 | The preview and the row it tests are the same thing, on one screen |
| 7 | Flexibility and efficiency | 3 | Find by row or address; remembered addresses. No keyboard shortcut for the next row |
| 8 | Aesthetic and minimalist design | 4 | Two columns at 1280, one at 320 |
| 9 | Error recovery | 3 | Rate limit says when; server error says what to do. Partial failure names the address |
| 10 | Help and documentation | 1 | None beyond inline copy |

## Persona walk-through
- **Jordan:** "Preview and test" is the obvious second button beside Send. The dialog shows the email as Tan Ah Kow
  will get it, and the test button names the row. When the file is missing, the dialog says "Add recipients first",
  and the test button says why it's unavailable.
- **Mei:** opens the dialog, checks row 2 and an odd row found by email, sends one test to herself, and closes it. The
  header now reads "Tested 10:53 am SGT, row 2", and Send is right there.

## Fixed in this pass (would have been P1)
- The tested status had no SGT. It now reads "Tested 10:53 am SGT, row 2".
- The missing-field state previewed a blank row. It now shows the real row with only `{{clinic}}` unfilled.
- The 320 status line used to wrap over four lines. It's now one line.

## Minor
- The no-fields sample body ("Dear resident…") is placeholder content for the mockup only.
- New copy for the PM:
  - "Preview and test"
  - "Test recommended"
  - "Tested 10:53 am SGT, row 2"
  - "See the email as each recipient will get it, then send yourself a test."
  - "Send a test to me"
  - "Test recommended. It's sent only to the addresses below."
  - "Up to 5 email addresses. We remember them on this browser."
  - "Send test of row 2"
  - "Send test of row 2 to 3 addresses"
  - "2 recipients match "…". Using row 3."
