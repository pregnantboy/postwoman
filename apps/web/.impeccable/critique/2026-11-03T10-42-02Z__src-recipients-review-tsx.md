---
target: recipients review parts
total_score: 33
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 0
target_identity: "file:/Users/ian/Documents/postwoman/apps/web/src/recipients/Review.tsx"
target_fingerprint: "sha256:252e177d5011aff1dabff26cdc6b48ae88b05656f99eed924a5596dfded88dee"
target_path: /Users/ian/Documents/postwoman/apps/web/src/recipients/Review.tsx
timestamp: 2026-11-03T10-42-02Z
slug: src-recipients-review-tsx
---
⚠️ DEGRADED: single-context (no sub-agent tool exposed to the ux-designer agent)

# Critique: recipients review parts (S-132, FE-91..FE-93 2dce0e9..3973eb1)

Target `apps/web/src/recipients/Review.tsx` in `campaigns/ReviewPanel.tsx`, seen in `apps/web/ux-review/fe91-*` and `fe80-review-*`, 1280, 320 and forced colours. Spec: `docs/rewrite/ux/redesign/envelope/recipients.html#review*`.

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Find result line is a status; the counts are server truth |
| 2 | Match System / Real World | 3 | Column names shown raw (`recipient`, `appointment_date_and_time`), on purpose: they're the officer's file |
| 3 | User Control and Freedom | 3 | Clear search; Done, Close and Escape |
| 4 | Consistency and Standards | 4 | Shape and colour separate missing from empty; one table style |
| 5 | Error Prevention | 4 | Keep repeated addresses is a card with its consequence; missing fields block sending |
| 6 | Recognition Rather Than Recall | 3 | The first 5 rows show the columns the message uses |
| 7 | Flexibility and Efficiency | 3 | Find by address or row; downloads for invalid and empty rows |
| 8 | Aesthetic and Minimalist Design | 3 | A long panel; at 320 the first-5 table waits behind a button |
| 9 | Error Recovery | 4 | Every problem row says why and links its CSV |
| 10 | Help and Documentation | 3 | Inline explanations; no column-format help |
| **Total** | | **33/40** | **Good** |

## Design Specificity Verdict

**LLM assessment:** Plain tables and lists, which suits this content. It's specific in what it says (left out and why, repeated addresses with a real example) rather than in how it looks.

**Deterministic scan:** No findings in `recipients/` or `ReviewPanel.tsx`.

**Visual overlays:** not injected. Fallback: screenshots.

## Overall Impression
Trustworthy and readable. The panel is long, but the order (count, left out, fields, check a few) is the order of questions an officer has.

## What's Working
- Every count has a reason and a download, so nothing is a mystery number.
- The 320 stacked rows keep the row number and status beside the address, and nothing scrolls sideways.
- "Keep repeated addresses" now reads as a decision, not a stray checkbox.

## Priority Issues
- **[P3] The scrolling table card is a tab stop even when it doesn't scroll.** Why: an extra stop per table for keyboard users. Fix: tabIndex only on overflow (declined as not worth a resize observer). Command: polish.
- **[P3] The panel is long at 320.** Why: Done is pinned, but "Fields in your message", the item that blocks sending, sits below the fold. Fix: none now; revisit if officers miss missing fields. Command: layout.

## Persona Red Flags
**Riley (stress tester):** 40 columns: the desktop first-5 table scrolls sideways inside its focusable card. That's acceptable.
**Casey (mobile):** Must scroll past Left out to reach the blocking "missing" field.

## Minor Observations
- None beyond the above.

## Questions to Consider
- Should a missing field (a send blocker) sort above Left out in the panel?
