# Sprint 4 review checklist (SA-22, light)

Owner: system-architect-2. Date: 2026-10-19. Sprint 4 is the Postmark restyle only (D-073): shadcn/ui +
Tailwind v4 (D-070, D-071, `ux/visual-design.md`). Visual and accessibility review is ux's; this checks
code shape, dependencies and the bundle. Same protocol as before (D-038).

Baseline at `712d689`: home page 109 kB gzip against a 120 kB guard (`apps/web/e2e/editor.spec.ts:252-270`),
editor chunk lazy, web runtime deps = React, react-router, TipTap, `@postwoman/*`.

| ID | Expected | Source | Verdict | file:line |
|---|---|---|---|---|
| K1 | shadcn components live in **one** folder (the `components.json` `ui` alias, e.g. `apps/web/src/components/ui/`), with one `cn()` helper; screens import from there; no second copy or hand-rolled duplicate of a component that exists there | D-070 | | |
| K2 | New runtime deps are only Tailwind's build plugin (dev), Radix primitives, and shadcn's helpers (`class-variance-authority`, `clsx`, `tailwind-merge`, an icon set that tree-shakes such as `lucide-react`, `tw-animate-css` as dev/CSS). Anything else is named in the commit with a reason. Tailwind and its plugin are devDependencies; nothing CSS-in-JS at runtime | D-070; FE-5 rule "boring, few deps" | | |
| K3 | Fonts (Inter, Fraunces) are self-hosted from the app's own origin (woff2, subset to Latin), not loaded from Google Fonts or another CDN at runtime | D-071; arch §8.2 (no third-party origins in the app) | | |
| K4 | Bundle guard still meaningful: the home budget stays 120 kB gzip unless a decision raises it; CSS counts toward it (or has its own stated budget); font files have their own stated budget; the editor stays a lazy chunk; the guard test still runs in CI's e2e job | D-069 (4); SA-20 J9 | | |
| K5 | Behaviour unchanged: no test removed or loosened to make the restyle pass (axe, keyboard, focus, autosave, conflict, login); changed selectors are re-pointed, not deleted | D-073 "no new features" | | |
| K6 | No server, contract or schema change in the range (restyle only); if one is needed, it comes as its own commit and message | D-073 | | |

At sprint end (SA-22 second half): one line in `architecture.md` §4.1 on the web UI stack.

## Review log

| Date | Range | Result | Findings sent |
|---|---|---|---|
