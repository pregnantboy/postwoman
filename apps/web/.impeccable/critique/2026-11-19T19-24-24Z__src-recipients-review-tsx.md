---
target: "recipients step, list or CSV"
total_score: 37
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 0
target_identity: "file:/Users/ian/Documents/postwoman/apps/web/src/recipients/Review.tsx"
target_fingerprint: "sha256:432f459e2f61ade84fa6be1d587850f562512629f4dd981d304e26f8c8bdea2d"
target_path: /Users/ian/Documents/postwoman/apps/web/src/recipients/Review.tsx
timestamp: 2026-11-19T19-24-24Z
slug: src-recipients-review-tsx
---
⚠️ DEGRADED: single-context (no sub-agent tool exposed to the ux-designer agent)

# Critique: the recipients step, list or CSV (S-043; FE-116 2dc514e..1e68c99)

Target `apps/web/src/recipients/Review.tsx` with `campaigns/UploadDialog.tsx`, `recipients/UploadZone.tsx`, seen in `apps/web/ux-review/fe116-choose-*`, `fe116-review-list-*`, `fe116-list-ready-*`, `fe80-*`, `fe91-*`. Spec: `recipients.html`, `campaign-v4.html#list-ready` (UX-62, UX-68).

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 4 | The To row shows the source and count; checking progress is live |
| 2 | Match System / Real World | 4 | "A mailing list" / "A CSV file, for this campaign only" say what each is |
| 3 | User Control and Freedom | 4 | Change recipients from the To row and the review; the old file stays until the new one is checked |
| 4 | Consistency and Standards | 3 | The unselected CSV card's muted fill reads as unavailable |
| 5 | Error Prevention | 4 | Missing-column flags in the picker; the snapshot line where it matters |
| 6 | Recognition Rather Than Recall | 4 | Columns needed are listed above the drop zone |
| 7 | Flexibility and Efficiency | 3 | Search lists; no "last used" ordering |
| 8 | Aesthetic and Minimalist Design | 4 | UX-68 cut: label and number, meanings on demand |
| 9 | Error Recovery | 4 | One-sentence file errors with the fix |
| 10 | Help and Documentation | 3 | "What these mean" covers the left-out rows |
| **Total** | | **37/40** | **Excellent** |

## Design Specificity Verdict

**LLM assessment:** Specific: the envelope's "Will receive" block and the To row pill carry the list's name, and the review's left-out rows are Postman's suppression rules in plain words.

**Deterministic scan:** `impeccable detect` on `UploadDialog.tsx`, `Review.tsx`, `UploadZone.tsx`, `ReviewPanel.tsx`: clean (0 findings).

**Visual overlays:** not injected. Fallback: screenshots.

## Overall Impression
The choice between a list and a file is one clear decision, and a list campaign reads the same as a file campaign everywhere after. The main risk is the unselected card looking disabled.

## What's Working
- The picker warns "No name, clinic or date column" before the officer picks a list that would send blanks.
- A list campaign's review drops the rows that can't apply (invalid, repeated) instead of showing zeros.
- "Sends to whoever is on the list when sending starts." sits beside the count, not inside a disclosure.

## Priority Issues
- **[P3] The unselected source card looks unavailable.** Why: the CSV card's muted fill (an accepted deviation) is the app's disabled-ish tone; an officer with lists may not see that a file is still an option. Fix: unselected cards on card paper with a 1 px rule (as the mockup), selected in navy soft with a 2 px navy border. Command: polish.
- **[P3] Lists in the picker are newest-updated first, not last-used.** Why: an officer who sends to the same list weekly scans for it each time. Fix: later, put the list this officer used last at the top. Backlog note. Command: shape.

## Persona Red Flags
**Mei (first list campaign):** Choose recipients, the list is preselected, "Use Flu jab reminders", the To row says "4,782 recipients from the list Flu jab reminders". Clear.
**Ahmad (has lists, wants a one-off CSV):** Must notice the second card; with the muted fill he might think it's disabled (P3).

## Minor Observations
- "Change recipients" in the review sits tight against the list name at 1280; a small gap would help.
