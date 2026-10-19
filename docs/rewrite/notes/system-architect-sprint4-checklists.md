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
| 2026-10-19 | `1bb3198` (FE-25), `4a435a3` (FE-26, for K5/K6) | **No fails; K4 waits on a ruling; 2 should-fix.** At `4a435a3` in a clean worktree: lint, typecheck clean, 187 unit green; my `vite build`: home JS 138.5 kB gzip, CSS 7.7 kB gzip | fullstack-engineer-2 + team-lead, 2026-10-19 |

### SA-22: FE-25 (`1bb3198`)

| ID | Verdict | Evidence |
|---|---|---|
| K1 | pass | `apps/web/src/components/ui/*` (shadcn, `components.json`), one `cn()` in `src/lib/utils.ts`; `components/field.tsx` is an app composite over them, not a duplicate |
| K2 | pass, 1 should-fix | runtime: `radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, `@fontsource-variable/{inter,fraunces}`; dev: `tailwindcss`, `@tailwindcss/vite`, `tw-animate-css`, `shadcn`. Should-fix: `shadcn` (the whole CLI) is a devDependency only for `@import "shadcn/tailwind.css"` (`styles/globals.css`); the lockfile grew about 4,500 lines. Copy that CSS (or the parts used) into `styles/` and run the CLI with `pnpm dlx shadcn` when adding components |
| K3 | pass | fonts from `@fontsource-variable/*`, bundled woff2 served from the app's origin; `unicode-range` means a page loads only the subsets it uses (Latin: Inter 48 kB + Fraunces 67 kB) |
| K4 | **pending ruling**; 1 should-fix | home JS now 134-138 kB gzip against the 120 kB guard (`apps/web/e2e/editor.spec.ts:268`); proposal to raise to 150 kB is with team-lead. I agree with 150: the growth is Radix (~10 kB), `tailwind-merge` (~8 kB) and class strings, not the editor, which stays lazy. Should-fix: the guard counts `resourceType() === 'script'` only, so CSS and fonts are unbudgeted; add CSS (e.g. < 15 kB gzip, now 7.7) and the font bytes loaded by `/` (e.g. < 150 kB, now about 115) to the same test |
| K5 | pass | Radix dialogs replace native `<dialog>`; `RequireSession.test.tsx` re-pointed to `role="alertdialog"` and now also asserts focus on "Stay signed in"; `login.spec.ts` selector re-pointed; nothing deleted |
| K6 | pass | no change under `apps/api` or `packages/` in `712d689..4a435a3` |

Fix round (2026-10-19): `74f26ce` K2 pass (`shadcn` CLI and `tw-animate-css` dropped, nothing used from their CSS; lockfile -1,660 lines; components via `pnpm dlx shadcn add`). `d382173` K4 pass with one nit: CSS (< 15 kB gzip) and fonts (raw woff2 bytes, > 0 and < 150 kB) budgeted in the same test, but the JS assertion says `140 * 1024` (`apps/web/e2e/editor.spec.ts:282`) while D-075 as amended (`605706a`) is 150 kB; set it to 150 so code and decision agree. `e711fbf` (server change, outside K6, reviewed anyway): helmet CSP `font-src 'self'` with a test; `style-src` keeps helmet's default for the editor's inline styles; OFL licence files ship beside the fonts. Pass.
- `b35c0f9`: JS guard now `150 * 1024` (D-075), CSS and font assertions cite D-075. Nit closed.
