---
target: citizen unsubscribe page
total_score: 31
max_score: 36
na_heuristics: 7
p0_count: 0
p1_count: 0
target_identity: "file:/Users/ian/Documents/postwoman/apps/api/src/unsubscribe-page.ts"
target_fingerprint: "sha256:cbeed625a9de21fb1aee8f953163690e4ba2fa7199168c2b3684fe46468d6e9e"
target_path: /Users/ian/Documents/postwoman/apps/api/src/unsubscribe-page.ts
timestamp: 2026-11-03T13-29-17Z
slug: unsubscribe-page-ts
---
⚠️ DEGRADED: single-context (no sub-agent tool exposed to the ux-designer agent)

# Critique: citizen unsubscribe page (S-070, FE-104 9a427cd + 134cc31, FE-105 66953e8)

Target `apps/api/src/unsubscribe-page.ts` (with `apps/api/public/unsubscribe/page.css`), rendered through `renderPage()` for landing, unsubscribed, reason-error, load-failed, invalid and subscribed, and seen in `apps/web/ux-review/fe104-unsubscribe-*` (all 14 states, 1280 and 320). Forced colours and keyboard focus were checked on the renders. Spec: `docs/rewrite/ux/redesign/envelope/unsubscribe.html` (D-147, D-148).

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Every outcome is its own page with the result in the title and h1; with no JS there is no busy state, so a slow phone shows nothing between the press and the next page |
| 2 | Match System / Real World | 4 | Plain citizen language; no "campaign", no "suppression" |
| 3 | User Control and Freedom | 4 | Nothing happens on GET; "Nothing changes until you press Unsubscribe"; Subscribe me back on every unsubscribed page |
| 4 | Consistency and Standards | 4 | One card, one primary, the gov.sg masthead and footer as on the signed-out pages |
| 5 | Error Prevention | 3 | One-click is safe and idempotent; the optional reason can still be sent empty (reason-none) |
| 6 | Recognition Rather Than Recall | 3 | "The Ministry of Health team that sent you this one" doesn't say which email; a citizen with several agency emails has to infer it |
| 7 | Flexibility and Efficiency | n/a | A single-purpose page reached from one link; RFC 8058 one-click is the fast path |
| 8 | Aesthetic and Minimalist Design | 4 | Card, masthead, tagline; the reason form only after success |
| 9 | Error Recovery | 3 | Each failure says the citizen's current state ("You're still unsubscribed"); invalid points to the latest email or a reply |
| 10 | Help and Documentation | 3 | "How to identify" and the reply route; the footer's Contact us is the app's officer contact, not a citizen route |
| **Total** | | **31/36** | **Good** (7 n/a) |

## Design Specificity Verdict

**LLM assessment:** Specific. It is the officer app's Envelope (paper, kraft edge, stamp mark) in system fonts, under the gov.sg masthead, so a citizen sees a government page that matches the email they came from. The copy is the specific part: the scope sentence says exactly what changes and what doesn't.

**Deterministic scan:** 12 findings on 6 rendered states, two rules each: `cream-palette` (page ground `#f6f1e7`) and `side-tab` (`.card::before` 6 px top stripe). Both are the locked system: the Envelope palette (D-114) and the sign-in card's kraft edge (D-133 (1)). False positives here.

**Visual overlays:** not injected (no live api route in this session). Fallback: the engineer's screenshot set and local renders of the built template with forced colours on and keyboard focus.

## Overall Impression
Calm, short and honest. A citizen can unsubscribe in one press and undo it on the same page. The one gap is anchoring: "the team that sent you this one" relies on the citizen remembering which email they clicked from.

## What's Working
- Unsubscribe first, reason after (D-022), so the reason never stands between the citizen and the result.
- Every failure says the citizen's current state ("You're still unsubscribed"), so nobody leaves unsure.
- Plain HTML with no JS: works on any phone, in any mail app's in-app browser, with no cookies.

## Priority Issues
- **[P2] Which emails?** Why: an agency can send many emails through Postman; "the Ministry of Health team that sent you this one" doesn't say which one, so a citizen can't tell what they're stopping. Fix: add the send date to the landing sentence ("…the team that sent you the email on 30 Oct 2026."). It's safe because it is not personal; the subject is not, because it can carry {{fields}}. Copy and scope for the PM. Command: clarify.
- **[P2] No sign of progress after pressing.** Why: on a slow connection the button looks unpressed until the next page loads; a citizen may press again or leave. Pressing again is harmless (idempotent), so this is reassurance, not safety. Fix: accept as the cost of no JS (D-147), or a CSS-only `:active` style on the primary that holds no state. Command: harden.
- **[P3] Contact us goes to the officer contact.** Why: a citizen who wants to complain about the emails lands on Postman's officer contact form. Fix: decide where citizen contact goes (the reply route already in invalid, or a citizen help page). Question for the PM. Command: clarify.

## Persona Red Flags
**Auntie Lim (older citizen, phone, in the Gmail app's browser):** Taps Unsubscribe on 3G; nothing changes for two seconds; may tap again (harmless). Reads "the team that sent you this one" and isn't sure if it means all MOH emails; the next sentence ("Other government emails aren't affected") helps.
**Sam (screen reader):** Each outcome is a new page; the title and h1 carry the result, as planned. The reason radios are a fieldset with a legend; the error sits above the box with aria-invalid. Good.
**Riley (stress tester):** A reason POST after resubscribing in another tab renders "subscribed" (FE-103); a forwarded link unsubscribes the original recipient. That is inherent to link-based unsubscribe and the same as legacy.

## Minor Observations
- reason-none's error sits between the hint and the radios; fine, but the citizen may read it as blocking. The copy ("You're already unsubscribed") defuses it.
- The masthead's "How to identify" panel stacks at 320 with no overflow (134cc31).
- The tick beside the h1 is decorative; in forced colours it keeps its circle.

## Questions to Consider
- Would the send date make the scope sentence concrete enough without exposing anything personal?
- Should a citizen ever see a "contact the agency" route, or is "reply to that email" the only one?
