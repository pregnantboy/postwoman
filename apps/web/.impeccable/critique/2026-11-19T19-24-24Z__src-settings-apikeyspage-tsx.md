---
target: "API keys"
total_score: 36
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 0
target_identity: "file:/Users/ian/Documents/postwoman/apps/web/src/settings/ApiKeysPage.tsx"
target_fingerprint: "sha256:2670877c1084140f2753efa0a7c6d11d9fcb710ef7868172cfb9d68ecdfa7318"
target_path: /Users/ian/Documents/postwoman/apps/web/src/settings/ApiKeysPage.tsx
timestamp: 2026-11-19T19-24-24Z
slug: src-settings-apikeyspage-tsx
---
⚠️ DEGRADED: single-context (no sub-agent tool exposed to the ux-designer agent)

# Critique: API keys (S-080; FE-121 a6810c7, 5ad3e79, 363609c)

Target `apps/web/src/settings/ApiKeysPage.tsx`, seen in `apps/web/ux-review/fe121-*` (mocked api, 1280, forced colours, 320). Spec: `api-keys.html` (UX-64, UX-68; SA-61 §3).

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 4 | Expiry badges, Last used, the 30-day note |
| 2 | Match System / Real World | 4 | "Expires in 12 days", "Never", "pw_…3b6d2" |
| 3 | User Control and Freedom | 3 | No rename (SA-61); the label is fixed once created |
| 4 | Consistency and Standards | 4 | Same table, sheets and danger button as lists |
| 5 | Error Prevention | 4 | The key dialog can't close until the save is confirmed; delete names last use |
| 6 | Recognition Rather Than Recall | 4 | The expiring key is named with the rotation steps |
| 7 | Flexibility and Efficiency | 3 | Rotation is three manual steps |
| 8 | Aesthetic and Minimalist Design | 3 | A red Delete on every row |
| 9 | Error Recovery | 4 | Copy failure selects the key and says how to copy it |
| 10 | Help and Documentation | 3 | No API guide link until S-103 (D-155) |
| **Total** | | **36/40** | **Excellent** |

## Design Specificity Verdict

**LLM assessment:** Mostly generic by nature (a key table), anchored by the Envelope's sheets and the expiry note written in the officer's terms.

**Deterministic scan:** `impeccable detect` on `ApiKeysPage.tsx`: clean (0 findings).

**Visual overlays:** not injected. Fallback: screenshots.

## Overall Impression
The page does the one thing that matters, making a key impossible to lose silently, and warns before one expires. Red Delete on every row is the loudest thing on a calm page.

## What's Working
- The key dialog's tick gate and blocked Escape make "I didn't copy it" impossible.
- The 30-day note names the key and the three rotation steps.
- Delete says when the key was last used, which is the real risk signal.

## Priority Issues
- **[P3] A red Delete on every row.** Why: four red labels make a calm list look alarming and pull the eye from the expiry badges, which are the real signal. Fix: Delete as a quiet (muted) text button that turns danger on hover and focus; the confirm stays red. Command: quieter.
- **[P3] Rotation is manual.** Why: create, switch, delete is three steps with a gap in between. Fix: later, "Create a replacement" on an expiring key that copies its label and contacts. Backlog. Command: shape.

## Persona Red Flags
**Wei (agency developer):** Creates a key, copies it, ticks the box, Done. Clear. Comes back in 5 months, sees the amber badge and the note. Clear.
