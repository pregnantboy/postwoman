---
target: "live progress counts"
total_score: 34
max_score: 36
na_heuristics: 5
p0_count: 0
p1_count: 0
target_identity: "file:/Users/ian/Documents/postwoman/apps/web/src/campaigns/RunStatus.tsx"
target_fingerprint: "sha256:928e73e73453698f24577f464dbac369a1d3fa99dc5b796530dc87ba4fe24026"
target_path: /Users/ian/Documents/postwoman/apps/web/src/campaigns/RunStatus.tsx
timestamp: 2026-11-19T19-24-24Z
slug: src-campaigns-runstatus-tsx
---
⚠️ DEGRADED: single-context (no sub-agent tool exposed to the ux-designer agent)

# Critique: live progress counts (S-061; FE-110 b65a4fb, 86f671e)

Target `apps/web/src/campaigns/RunStatus.tsx`, seen in `apps/web/ux-review/fe98-*` (trimmed copy, the "Not sent to" table, "What each status means"). Spec: `status.html` (UX-63, UX-68; SA-60 §7, D-102 (7) as amended in D-155).

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 4 | Progress bar, "Sending: 1,250 of 4,812 done", counts updated with the time |
| 2 | Match System / Real World | 4 | Delivered, Waiting for a result, Waiting to send, Bounced: plain words |
| 3 | User Control and Freedom | 4 | Stop sending right under the progress line |
| 4 | Consistency and Standards | 4 | Same table component as the review's left-out rows |
| 5 | Error Prevention | n/a | Read-only surface; Stop is critiqued in the status run of 2026-11-03 |
| 6 | Recognition Rather Than Recall | 4 | Meanings one click away under the table |
| 7 | Flexibility and Efficiency | 3 | No Refresh while sending (S-065, not scheduled) |
| 8 | Aesthetic and Minimalist Design | 3 | Zero rows in "Not sent to" still take two rows on every run |
| 9 | Error Recovery | 4 | A failed poll keeps the numbers and says when they're from |
| 10 | Help and Documentation | 4 | "What each status means" |
| **Total** | | **34/36** | **Excellent** |

## Design Specificity Verdict

**LLM assessment:** Specific: the run is postmarked on the envelope and the counts are the campaign's own.

**Deterministic scan:** `impeccable detect` on `RunStatus.tsx`: clean (0 findings).

**Visual overlays:** not injected. Fallback: screenshots.

## Overall Impression
After the UX-68 cut the counts read as a ledger: one status, one number. Never "sent" before the first update (L17) holds.

## What's Working
- Problem rows (Bounced, Unconfirmed) are amber with an icon, zeros are muted, so problems are found without reading every row.
- "Not sent to" separates people who were never emailed from emails that failed (D-102 (7) amended).
- The meanings are one disclosure, not a column the officer reads on every visit.

## Priority Issues
- **[P3] "Not sent to" with nothing in it.** Why: a clean run still shows a two-row table of zeros under the counts. Fix: hide the table when both rows are 0 (as the mockup hides Invalid for a list campaign). Command: distill.
- **[P3] Nothing says the numbers update themselves.** Why: the human missed this before (S-065). Fix: S-065's "Updates automatically" line and Refresh, when it's scheduled. Command: clarify.

## Persona Red Flags
**Priya (watching a 4,812 send):** Sees the bar move and Delivered rise; the Updated time in the side panel is the only sign it's live (S-065).
