---
target: "schedule, reschedule, cancel"
total_score: 38
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 0
target_identity: "file:/Users/ian/Documents/postwoman/apps/web/src/campaigns/SendDialog.tsx"
target_fingerprint: "sha256:2e1f791276c58c511d205aaa1aa378e76674144f886d2e09caa224026d8d0cf3"
target_path: /Users/ian/Documents/postwoman/apps/web/src/campaigns/SendDialog.tsx
timestamp: 2026-11-19T19-24-24Z
slug: src-campaigns-senddialog-tsx
---
⚠️ DEGRADED: single-context (no sub-agent tool exposed to the ux-designer agent)

# Critique: schedule, reschedule, cancel (S-054; FE-110 b65a4fb, 86f671e, 2824976)

Target `apps/web/src/campaigns/SendDialog.tsx` with `Scheduled.tsx`, `when.ts`, seen in `apps/web/ux-review/fe110-*` (mocked api, 1280 and 320). Spec: `confirm.html` when-*, `status.html` scheduled states (UX-63, UX-68; SA-60).

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 4 | Postmark, headline and side all say Scheduled with the SGT time; the page flips to Starting by itself |
| 2 | Match System / Real World | 4 | "At a time I choose", "Time (SGT)", "Starts Fri 20 Nov, 9:00 am SGT, in 22 hours" |
| 3 | User Control and Freedom | 4 | Change time and Cancel schedule; cancel goes back to draft |
| 4 | Consistency and Standards | 4 | Scheduling is the send sheet; Change time is the Stop/Resume sheet |
| 5 | Error Prevention | 4 | Past times refused with the current time named; the button states the count |
| 6 | Recognition Rather Than Recall | 4 | The live "Starts …, in N hours" line confirms the reading |
| 7 | Flexibility and Efficiency | 3 | Native date and time inputs; no quick picks ("Tomorrow 9 am") |
| 8 | Aesthetic and Minimalist Design | 3 | The scheduled time appears three times (postmark, headline, side) |
| 9 | Error Recovery | 4 | Too-late and already-cancelled each land on the real state with a note |
| 10 | Help and Documentation | 4 | Not needed beyond the one line "To edit the email, cancel the schedule first." |
| **Total** | | **38/40** | **Excellent** |

## Design Specificity Verdict

**LLM assessment:** Specific: the schedule is a postmark on the campaign's envelope and the stamp on the send sheet reads "Starts 20 Nov 9:00 am".

**Deterministic scan:** `impeccable detect` on `SendDialog.tsx`, `Scheduled.tsx`: clean (0 findings).

**Visual overlays:** not injected. Fallback: screenshots.

## Overall Impression
Scheduling inherits every safeguard of Send because it is Send, with one more question. The only excess is saying the time three times on the scheduled page.

## What's Working
- The live "Starts Fri 20 Nov 2026, 9:00 am SGT, in 22 hours." catches a wrong AM/PM or day before the officer commits.
- The past-time error names the current time ("Choose a time after 10:52 am SGT today."), so the fix is obvious.
- A cancel that arrives after the start lands on Starting and says so, instead of a false failure.

## Priority Issues
- **[P3] The scheduled time is said three times.** Why: postmark, headline and the side's "Starts" all carry it (sloplint 69 flagged the same in the mockup). Fix: drop the side's Starts row while scheduled; the postmark is decorative and the headline is the fact. Mockup and build. Command: distill.
- **[P3] No quick picks for common times.** Why: officers often schedule "tomorrow morning"; native pickers are slow on desktop. Fix: later, two chips under the inputs ("Tomorrow 9:00 am", "Monday 9:00 am") that fill them. Backlog. Command: shape.

## Persona Red Flags
**Priya (schedules for tomorrow 9 am):** Picks Later, sets 09:00, reads "in 22 hours", schedules. Clear.
**Daniel (needs to fix a typo after scheduling):** Reads "To edit the email, cancel the schedule first.", cancels, edits, schedules again. Clear.
