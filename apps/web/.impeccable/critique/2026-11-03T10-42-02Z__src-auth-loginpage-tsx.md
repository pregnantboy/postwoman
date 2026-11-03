---
target: sign-in
total_score: 33
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 0
target_identity: "file:/Users/ian/Documents/postwoman/apps/web/src/auth/LoginPage.tsx"
target_fingerprint: "sha256:b5e90e40965d3d8ada0b127e95d72af1783ee14e7aab121fa08fbb630cead096"
target_path: /Users/ian/Documents/postwoman/apps/web/src/auth/LoginPage.tsx
timestamp: 2026-11-03T10-42-02Z
slug: src-auth-loginpage-tsx
---
⚠️ DEGRADED: single-context (no sub-agent tool exposed to the ux-designer agent)

# Critique: sign-in (S-132, FE-84 d8a6b81 + 39cab9d)

Target `apps/web/src/auth/LoginPage.tsx`, seen live at http://localhost:3000/login and in `apps/web/ux-review/s132-signin-*` (1280, 320, forced colours, axe JSON). Spec: `docs/rewrite/ux/redesign/envelope/signin.html`.

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Busy buttons, countdown and the visible resent line are good; the last error stays on screen while the next request runs (D-138, FE-86) |
| 2 | Match System / Real World | 4 | J13 copy, SGT times, "Check your email" |
| 3 | User Control and Freedom | 3 | "Use a different email" is a small link under the resend row |
| 4 | Consistency and Standards | 3 | In forced colours an unavailable "Resend code" looks live, and link buttons draw a box (D-138, FE-86) |
| 5 | Error Prevention | 3 | Format and .gov.sg checks before any request |
| 6 | Recognition Rather Than Recall | 4 | The hint names the address the code went to and when it expires |
| 7 | Flexibility and Efficiency | 3 | one-time-code autocomplete, paste works, case doesn't matter |
| 8 | Aesthetic and Minimalist Design | 4 | One card, one action, the kraft edge as the only flourish |
| 9 | Error Recovery | 3 | Every error says what to do; a stale error during a retry muddies it |
| 10 | Help and Documentation | 3 | Contact link only on server failures |
| **Total** | | **33/40** | **Good** |

## Design Specificity Verdict

**LLM assessment:** Specific to Postman. The kraft edge, the stamp mark, the masthead and the Bricolage voice tie it to the Envelope screens without costume. The form itself is deliberately standard.

**Deterministic scan:** 2 advisories in scope: `shell.tsx:243` and `RequireSession.tsx:58` wordmark `text-[1.44rem]`, and `shell.tsx:69` masthead 0.8125rem. Both are known: the masthead is gov.sg's spec, and the wordmark size is on the 1.2 ratio but not a named token. UX-56 records them.

**Visual overlays:** not injected. Fallback: the engineer's screenshot set plus one live Orca screenshot.

## Overall Impression
Calm, quick and safe. The one thing that reads wrong is a leftover error next to a busy button.

## What's Working
- One primary at a time (Get code, then Sign in), full width at 48 px. There's no doubt about the next step.
- The code hint carries the address and the SGT expiry, so a wrong-inbox mistake is visible before the first try.
- The resent and already-sent lines are now visible, so sighted officers know a new code went out.

## Priority Issues
- **[P2] Stale error while busy.** Why: "Use your .gov.sg work email" next to a valid address and "Sending code…" reads as the new answer. Fix: clear the error when a request starts (ruled D-138, FE-86). Command: harden.
- **[P2] Unavailable buttons look live in forced colours.** Why: Windows contrast users can't tell that Resend is waiting. Fix: GrayText text and border on unavailable buttons (D-138, FE-86). Command: audit.
- **[P3] "Use a different email" is easy to miss.** Why: an officer who typed the wrong address must find a small link below the resend row. Fix: none needed now; watch for it in the screen-reader pass. Command: clarify.

## Persona Red Flags
**Jordan (first-timer):** After a typo in the address, the code goes nowhere. The hint names the address, but the way back is the small link at the bottom.
**Sam (accessibility):** Forced colours: unavailable Resend looks pressable (fix ruled). Errors use role=alert, and focus moves to the field: good.

## Minor Observations
- The busy primary shows the full focus ring after a mouse click (declined in D-138).
- Six state screenshots must be retaken after the response renders (D-138).

## Questions to Consider
- Should the wrong-address case get its own line ("Not your address? Use a different email") in the hint?
