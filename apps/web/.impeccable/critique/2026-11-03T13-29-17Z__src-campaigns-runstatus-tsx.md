---
target: "status page: stop, resume, halt, report"
total_score: 35
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 0
target_identity: "file:/Users/ian/Documents/postwoman/apps/web/src/campaigns/RunStatus.tsx"
target_fingerprint: "sha256:e07548370cd2bb3ff6f096610848d1e04c9687b17b11128b67faa8e965f118bc"
target_path: /Users/ian/Documents/postwoman/apps/web/src/campaigns/RunStatus.tsx
timestamp: 2026-11-03T13-29-17Z
slug: src-campaigns-runstatus-tsx
---
⚠️ DEGRADED: single-context (no sub-agent tool exposed to the ux-designer agent)

# Critique: status page, stop, resume, halt and report (S-055, S-057, S-062; FE-98 02a209a)

Target `apps/web/src/campaigns/RunStatus.tsx` (with `RunControl.tsx`, `Envelope.tsx`), seen in `apps/web/ux-review/fe98-*` (12 states at 1280×720 and 320, mocked api). Spec: `docs/rewrite/ux/redesign/envelope/status.html` (UX-58, D-147, D-148).

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 4 | Stopping, Stopped, Halting and Halted are each named, timed and counted; no-reply refetches the real state |
| 2 | Match System / Real World | 3 | "Not sent yet" (Sending) and "Not sent" (Stopped) are two row labels a word apart |
| 3 | User Control and Freedom | 4 | Stop while Sending, Keep sending, Resume with a confirm; halted runs never resume unasked |
| 4 | Consistency and Standards | 4 | Stop and Resume sheets reuse the send sheet; the Stopped count matches "Sent to" |
| 5 | Error Prevention | 3 | Resume asks first and names who is left out; after a halt, "If the rest of your file is right" gives no path when it isn't |
| 6 | Recognition Rather Than Recall | 4 | The halt says why (14 of 240) and what to do, in order |
| 7 | Flexibility and Efficiency | 3 | One report download serves the halt; filtering is in Excel (Q-E4) |
| 8 | Aesthetic and Minimalist Design | 3 | Halted stacks headline, reason, a two-step note, two buttons and the report line before the table; at 320 that is long |
| 9 | Error Recovery | 4 | Stop failure says "Sending carries on"; Resume failure says "Nothing was sent"; no reply is calm |
| 10 | Help and Documentation | 3 | The report line explains the CSV; no link explains bounces |
| **Total** | | **35/40** | **Excellent** |

## Design Specificity Verdict

**LLM assessment:** Specific. The postmark carries the run's state (Sending, Stopping, Stopped, Halted) on the campaign's own envelope, and every sentence names the campaign's numbers and times. Nothing here could belong to another product.

**Deterministic scan:** `impeccable detect` on `RunStatus.tsx`, `RunControl.tsx` and `Envelope.tsx`: clean (0 findings).

**Visual overlays:** not injected (mocked-api shots). Fallback: the engineer's 24 screenshots.

## Overall Impression
The page tells the truth at every step of a bad send: how many went, how many are held, why it stopped and what to do next. The biggest opportunity is the halted next step, which assumes the officer can judge "the rest of your file" without offering the other road.

## What's Working
- The halt explains itself with the campaign's own numbers and gives an ordered next step, with Download report as the primary.
- Stop is one secondary button right under the progress bar while Sending, and never offered while Starting.
- Resume's sheet is the send sheet: the same envelope, count and irreversibility line, so a resume gets the same scrutiny as a send.

## Priority Issues
- **[P2] The halted next step has only one road.** Why: "If the rest of your file is right, resume…" leaves an officer whose file is wrong with nothing to do. In wave 1 they can't edit the list here. Fix: add the other road to step 2, e.g. "If not, leave this campaign stopped and send a new campaign with a corrected file." Copy for the PM. Command: clarify.
- **[P3] Two near-identical row labels.** Why: "Not sent yet" (waiting its turn) and "Not sent" (held by Stop) can sit in the same mind a minute apart. Fix: keep "Not sent yet" for queued and rename the held row "Held" ("Held when sending stopped. Resume sends these."), and use the same word in the report CSV's Status column. Copy for the PM; it touches the S-062 column words. Command: clarify.
- **[P3] Stop is below the fold at 320.** Why: on a phone the envelope pushes Stop sending to about 810 px. Officers work at 1280, where it sits at 500 px, so it is low risk. Fix: none now; revisit if officers use phones. Command: layout.
- **[P3] Stop sheet spacing.** Why: the description touches the facts list's last rule. Fix: a small top margin (sent to fullstack-engineer). Command: polish.

## Persona Red Flags
**Priya (comms officer, wrong attachment spotted 2 minutes in):** Finds Stop sending under the bar, reads "Sent so far 1,250 of 4,812" and what Stop does, presses Stop. Sees Stopping, then Stopped with the count not sent. Clear. She can't fix the message and resume; the page doesn't say so, but Resume's sheet shows the same subject, so she won't resume by mistake.
**Daniel (ops officer, campaign halted):** Reads why, downloads the report, filters Bounced. If his file is old, step 2 tells him only how to resume, not what to do instead (P2 above).
**Sam (screen reader):** The new announcements cover each change; the no-reply note takes focus. Focus on the unavailable Resume while halting is not yet verified (requested from fullstack-engineer).

## Minor Observations
- The Stop sheet's "Sent so far" is a snapshot while sending continues underneath; acceptable, since the Stopped page shows the final count.
- "Report: Available" while halting, then a date once the stop job finishes (accepted deviation).
- Mock data has Updated earlier than Halted in the halted shots; not a product issue.

## Questions to Consider
- Should a halted campaign offer "Copy to a new campaign" one day, so the corrected-file road is a button, not a sentence?
- Is "Held" clearer than "Not sent" for the rows Stop holds back?
