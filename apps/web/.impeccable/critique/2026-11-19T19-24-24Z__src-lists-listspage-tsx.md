---
target: "mailing lists"
total_score: 36
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 0
target_identity: "file:/Users/ian/Documents/postwoman/apps/web/src/lists/ListsPage.tsx"
target_fingerprint: "sha256:b64a545b6be79be58e74de308b80715cbb30b9e398558c55e76cc11ce1737ba3"
target_path: /Users/ian/Documents/postwoman/apps/web/src/lists/ListsPage.tsx
timestamp: 2026-11-19T19-24-24Z
slug: src-lists-listspage-tsx
---
⚠️ DEGRADED: single-context (no sub-agent tool exposed to the ux-designer agent)

# Critique: mailing lists (S-042; FE-116 2dc514e..1e68c99)

Target `apps/web/src/lists/ListsPage.tsx` with `ListPage.tsx`, `ChangeDialog.tsx`, seen in `apps/web/ux-review/fe116-*` (mocked api, 1280, 1280 forced colours, 320). Spec: `docs/rewrite/ux/redesign/envelope/lists.html` (UX-62, UX-68).

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 4 | Checking, the counted summary, applying and saved are each shown; applying survives a reload |
| 2 | Match System / Real World | 3 | The summary tables mix rows from the file with rows from the list, so they don't add up |
| 3 | User Control and Freedom | 4 | Nothing changes until Save; Cancel at every step; delete blocked with a way forward |
| 4 | Consistency and Standards | 4 | Same sheet, table and envelope language as campaigns |
| 5 | Error Prevention | 4 | Replace states who is removed before saving; uploads can't resubscribe |
| 6 | Recognition Rather Than Recall | 4 | Columns and Used by are on the page; the picker flags missing columns |
| 7 | Flexibility and Efficiency | 3 | Paste for short lists; no way to remove one member except a one-line paste |
| 8 | Aesthetic and Minimalist Design | 3 | Three equal header buttons; Replace all (destructive) looks like Remove |
| 9 | Error Recovery | 4 | list_changed and list_busy each say what to do |
| 10 | Help and Documentation | 3 | No help needed for most; the summary rows rely on short lines |
| **Total** | | **36/40** | **Excellent** |

## Design Specificity Verdict

**LLM assessment:** Specific. The list's count sits on the same envelope "To" block as a campaign, the summary is the campaign review's left-out table, and every number is the list's own.

**Deterministic scan:** `impeccable detect` on `src/lists/`: clean (0 findings).

**Visual overlays:** not injected (no browser automation in this agent). Fallback: the engineer's fe116-* screenshots.

## Overall Impression
Lists behave like the rest of Postman, and the save-after-check flow makes a 1M-row replace safe. The one thing that will trip officers is reading the summary tables as a sum.

## What's Working
- Nothing changes until the officer saves from a counted summary, and the button names the change ("Remove 192 and add 350").
- Delete blocked by a scheduled campaign names it, its time, and offers the way there.
- The picker in Choose recipients flags lists that lack a field the message uses before the officer picks one.

## Priority Issues
- **[P2] The summary rows look like a sum but aren't.** Why: in Remove, "On the list 3, Not on the list 2, Unsubscribed 1" reads as 6 of 5 pasted addresses; the unsubscribed one is one of the 3. Replace mixes file rows with "Removed from the list 192", which isn't in the file. An officer checking the arithmetic loses trust in the screen meant to give it. Fix: show "Unsubscribed from this list" as a note under the row it belongs to ("1 of them had unsubscribed and stays unsubscribed"), not as a peer row; in Replace, put "Removed from the list" in its own group under a rule ("Not in your file"). Mockup change by ux-designer (lists.html), then FE-116. Command: clarify.
- **[P3] Replace all looks like Remove.** Why: two outline buttons of equal weight beside Add; Replace all is the destructive one. Fix: keep Add primary; move Replace all and Remove into the list's side panel next to Delete, or keep them but let Replace all carry the upload icon only (already) and Remove a minus icon so they scan apart. Command: polish.
- **[P3] No way to remove one person except pasting their address.** Why: the common case ("this citizen asked to be taken off") takes a dialog and a paste. Fix: later, a Remove action on a found row (Find a recipient). Not in S-042's AC; note for the backlog. Command: shape.

## Persona Red Flags
**Siti (clinic admin, adds 120 new patients weekly):** Add, choose file, sees "New recipients 120", "Already on the list 4", presses "Add 120 recipients". Clear.
**Raj (ops, replacing a whole list):** Sees "192 people will be removed from the list." beside the button. Safe. If he adds the rows to check the file's 5,000, they don't add up (P2).

## Minor Observations
- The detail page at 320 now shows the side panel before 50 stacked members; still a long page, acceptable.
- Unsubscribed members aren't marked in the Recipients tab (accepted); the count and the tab cover it.

## Questions to Consider
- Should Remove live on a found row instead of a header button?
