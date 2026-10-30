# FE-60: current UI inventory before the redesign

fullstack-engineer, 2026-10-30, measured on `build/redesign` at c3aad4b. No app code changed.

## 1. Headroom against D-075 (the numbers that constrain every direction)

| Budget (D-075) | Limit | Today | Headroom |
|---|---|---|---|
| Home page JS, gzip | 150 kB | **144.5 kB** (production build); 145.2 kB as the gate measures it | **about 5 kB** |
| Home page CSS, gzip | 15 kB | 8.4 kB (`index-*.css`, 39.4 kB raw) | 6.6 kB |
| Fonts on a signed-in page | 150 kB | **112.9 kB** (Inter latin 47.1 + Fraunces latin 65.7) | **37.1 kB** |

- **JS.** D-075 expected about 11 kB headroom; it is now about 5 kB. The home page loads `index-*.js` (71.9 kB),
  `CampaignLayout-*.js` (72.1 kB) and the runtime (0.4 kB). `CampaignLayout` is imported statically in
  `apps/web/src/routes.tsx:5`, so Vite `modulepreload`s it from `index.html` and it counts against the home page
  (it is the shared chunk: Radix dialogs, campaign shell). The gate's harness build (`VITE_EDITOR_HARNESS=1`) also
  preloads small `search` and `dialog` chunks, hence 145.2. Any new runtime dependency (animation library,
  headless component kit, icon set beyond lucide) has to fit in about 5 kB or move something off the home page.
- **Fonts.** Both families are variable, one file per subset covers every weight (100-900), so extra weights cost
  nothing. A static family costs one file per weight per subset. Replacing Fraunces (65.7 kB) frees its whole
  share; adding a third family must fit in 37 kB. Latin-ext, Cyrillic, Greek and Vietnamese subsets are emitted but
  only load if a page uses those glyphs (unicode-range); the only non-ASCII glyph in our copy is `…` (U+2026, in
  the latin subset).
- **CSS** is not a constraint at today's size.

**Gate gap.** `apps/web/e2e/editor.spec.ts:257-287` measures `/` with no API, which renders no Wordmark and no
heading, so it loads Inter latin only and reports fonts as 47.1 kB. It would not catch a display-font swap that
blows the budget. Fix in FE-62: measure fonts on `/login` (Wordmark and h1 both use the display face).

Reproduce:

```sh
cd apps/web
pnpm exec vite build --outDir <tmp> --emptyOutDir   # then gzip each asset with Node zlib (default level), as the gate does
E2E_PORT=4391 pnpm exec playwright test e2e/editor.spec.ts -g "editor route bundle size"
```

Gate output today: `Home page JS: 145.2 kB gzip, CSS: 8.4 kB gzip, fonts: 47.1 kB`; editor route adds 153.3 kB gzip
(lazy, not on the home page). Vite's own build summary prints slightly larger gzip figures (different level); the
gate's Node `zlib` numbers are the ones that count.

## 2. Design tokens (`apps/web/src/styles/globals.css`)

- Lines 1-7: Tailwind v4 import; fonts from npm (`@fontsource-variable/inter`, `@fontsource-variable/fraunces/opsz.css`), no CDN.
- Lines 9-54 `@theme inline`: `--font-sans` Inter, `--font-display` Fraunces; colour aliases (`background`,
  `foreground`, `card`, `popover`, `primary`, `primary-hover`, `secondary`, `muted`, `accent`, `destructive`,
  `border`, `input`, `ring`, `success|warning|danger` each with `-muted` and `-border`, `brand-kraft`, `brand-stamp`);
  radii `sm` 4.8 px, `md` 6.4, `lg` 8, `xl` 11.2, `2xl` 14.4 (all from `--radius: 0.5rem`); shadows `xs`, `md`, `lg`
  in warm brown `rgb(34 29 23 / …)`.
- Lines 56-83 `:root`: the Postmark palette (paper `#f6f1e7`, ink `#221d17`, card `#fffcf6`, navy primary `#1f2f5c`,
  kraft `#ead9bc`, stamp `#c8402a`, warm borders). No dark theme.
- Lines 85-101 base layer: global 2 px solid focus ring in `--ring` (lines 89, 92); bare links underlined in
  primary (96); `h1, h2` in the display face at 600 with -0.01em tracking (97); optical sizing (100).
- Lines 103-117: `.skip-link` (plain class; `routes.test.tsx` looks for it).

Swapping the palette is mostly a `:root` edit, because components use the semantic names. The exceptions are
the hard-coded values below.

## 3. Where Postmark-specific styling lives outside the tokens

Replace or tokenise in FE-62:

| File:line | What |
|---|---|
| `src/shell.tsx:16-31` | Stamp mark SVG, hard-coded `#c8402a`, `#f6f1e7`, `#fffcf6`, `#1f2f5c` |
| `src/shell.tsx:38` | Wordmark: `font-display text-[1.375rem]` |
| `src/shell.tsx:141` | Nav link style (underline-offset-8 marker; DESIGN.md issue 4: lost on `/campaigns/:id`) |
| `src/shell.tsx:170, 200` | `PageHeading` sizes `1.875rem/2.375rem`, `sm:2.25rem/2.75rem`; `1.75rem/2.25rem` with an aside |
| `src/auth/LoginPage.tsx:59-63` | Sign-in "envelope" card with a kraft flap (`bg-brand-kraft`, clip-path), `shadow-md` |
| `src/campaigns/CampaignsPage.tsx:91-99` | Empty-state envelope SVG (`#ead9bc`, `#d6c19c`, `#c8402a`, `#1f2f5c`) |
| `src/components/ui/button.tsx:17, 34` | Outline border `#d6cab4` |
| `src/components/ui/badge.tsx:11, 13` | Neutral `#ddd2bf`/`#4a4238`; progress border `#c9d3ea` |
| `src/components/ui/alert.tsx:12` | Info border `#c9d3ea` |
| `src/components/ui/table.tsx:19` | Row hover `#faf6ee` |
| `src/campaigns/CampaignPage.tsx:248` | Field token chip, border `#c9d3ea` |
| `src/campaigns/Preview.tsx:124` | Preview iframe backdrop `#f6f1e7`, `rounded-[11px]` |
| `src/editor/editor.css:77, 97` | Editor selection `#b5c4ff`, field-token border `#c9d3ea`; the rest of the file uses tokens |
| `src/components/ui/dialog.tsx:144`, `alert-dialog.tsx:128`, `editor/RichTextEditor.tsx:571` | Dialog titles `font-display text-[1.75rem]` |

Stays (gov.sg masthead per D-077, V-6, not Postmark): `src/shell.tsx:49, 65, 86-108` (`#f0f0f0`, `#333`, `#555`, `#db0000`).

Not UI styling, ignore: `#b5c4ff` in `src/editor/corpus.ts` and `src/editor/word-paste.ts` (legacy email HTML fixtures).

Out of `apps/web`: the email's own look in the preview comes from `@postwoman/templating`; a restyle of the app
does not touch it unless the PM rules otherwise.

## 4. shadcn components (`apps/web/src/components/ui/`, style new-york, lucide icons)

All have been customised to the Postmark guide (comments cite `visual-design.md` sections). `card.tsx`,
`badge.tsx`, `spinner.tsx`, `skeleton.tsx`, `native-select.tsx` are small hand-written ones, not stock shadcn.

| Component | Variants / notes | Used by |
|---|---|---|
| `button.tsx` | `default`, `destructive`, `outline`, `ghost`, `link`; sizes `default` 40 px, `sm` 32, `lg` 44, `icon`; `unavailable` (60% via `aria-disabled`, never `disabled`) | shell, LoginPage, RequireSession, CampaignsPage, CampaignLayout, CampaignPage, Preview, MessageView, FromSection, Create/Rename/Test/Send dialogs, RunStatus, ToView, RecipientsPanel, Review, RichTextEditor, dialog, alert-dialog |
| `alert.tsx` | `info`, `success`, `warning`, `danger`; 4 px left bar; focusable by script | LoginPage, RequireSession, CampaignsPage, CampaignLayout, FromSection, Create/Rename/Test/Send dialogs, RecipientsPanel, Review |
| `badge.tsx` | `neutral`, `scheduled`, `progress`, `success`, `warning`, `danger`; 24 px pill, icon + word | CampaignsPage, CampaignPage, RunStatus |
| `card.tsx` | border only, `rounded-xl` | LoginPage, CampaignsPage, CampaignLayout, RecipientsPanel, Review |
| `dialog.tsx` (Radix) | | CreateCampaignDialog, RenameDialog, TestDialog |
| `alert-dialog.tsx` (Radix) | | SendDialog, CampaignLayout, RequireSession, ToView |
| `input.tsx` | | LoginPage, CampaignsPage, MessageView, FromSection, Create/Rename/Test dialogs, Review, RichTextEditor |
| `label.tsx` | | `components/field.tsx`, CampaignsPage |
| `native-select.tsx` | | CampaignsPage (status filter) |
| `skeleton.tsx` | | CampaignsPage |
| `spinner.tsx` | | LoginPage, Create/Rename/Test dialogs |
| `table.tsx` | 15 px text, `#faf6ee` hover | CampaignsPage, Review |

`components/field.tsx` (label + hint + error wiring) is ours, not shadcn.

## 5. Fonts and type sizes

- Inter Variable (body, `font-sans`), Fraunces Variable with the opsz axis (h1, h2, Wordmark, dialog titles,
  `font-display`). Both self-hosted, weights 100-900 in one file per subset.
- Sizes in use (count of class occurrences in `src/**/*.tsx`): `text-sm` 79, `text-base` 15, `text-[1.75rem]` 11,
  `text-xl` 6, `text-lg` 6, `text-[0.9375rem]` 3, `text-[0.8125rem]` 3, `text-xs` 2, and one each of `[2.25rem]`,
  `[2rem]` (recipient count, `recipients/Review.tsx:144`), `[1.875rem]`, `[1.625rem]`, `[1.375rem]`. `editor.css`
  adds 0.8125, 1.125, 1.5, 1.875 rem.
- The arbitrary values are candidates for named type tokens in UX-42.
- Weights: `font-semibold` 80, `font-medium` 7, `font-bold` 2, `font-normal` 2. Headings 600 from `globals.css:97`.

## 6. Tests that will break on a restyle

Unit tests barely touch markup. The fragile ones are e2e, grouped by why they break.

**Computed style (breaks as soon as the token changes):**
- `e2e-stack/screenshots.spec.ts:54`: focus ring `outlineColor` must equal `rgb(31, 47, 92)` (today's `--ring`).
- `e2e/editor.spec.ts:151`: forced colours, pressed toolbar buttons differ by outline style or border width.

**Class or DOM-structure selectors:**
- `.notice` (the conflict banner class, `CampaignLayout.tsx:380`): `e2e-stack/draft.spec.ts:141`, `screenshots.spec.ts:145`.
- `src/routes.test.tsx:14-15`: exact `<a class="skip-link" href="#main">` and `<main id="main" tabindex="-1">`.
- `e2e-stack/test-send.spec.ts:207` `form > div.overflow-y-auto` (test dialog scroll body); `:222`
  `span.inline-flex.items-baseline` (token + comma wrapper); `:175-193` `dl[aria-labelledby="row-now"]` with `dt`/`dd`/`wbr`.
- `e2e/signin-layout.spec.ts:43-46, 68-73`: `main > div`, `header > div > :first-child`, `footer > div > :first-child`, `#masthead-panel`.
- `[data-slot="alert"]` (survives if shadcn's `data-slot` stays): `signin-layout.spec.ts:34`, `login.spec.ts:71`,
  `screenshots.spec.ts:64`, `recipients.spec.ts:90`, `test-send.spec.ts:85`.
- `e2e-stack/recipients.spec.ts:167`: recipient "tiles" found as the last `div` containing the title text.
- `e2e-stack/run-status.spec.ts:34` `p[role="status"]`; `send.spec.ts:121, 135, 215` first `[tabindex="-1"]` in the dialog.
- Ids: `#sec-test`, `#sec-message`, `#run-h`, `#invalid-rows`, `#campaign-search`, `#campaign-status`.
- Editor: `.field-token`, `.field-token.unknown` (`draft.spec.ts:95-96`), `.rte-item`, `.rte-tip`, `[data-tb]`
  (`e2e/editor.spec.ts`, `e2e/tables.spec.ts`). The editor is out of this phase's scope, so these should hold.

**Layout geometry (break if a direction changes density or stacking):**
- Header and whole checklist fit 1280×720: `test-send.spec.ts:29-30` (D-095).
- Buttons stack full width under 640 px with the primary on top: `test-send.spec.ts:208-211` (test dialog),
  `:217-220` (Send/Schedule), `send.spec.ts:348-351` (send dialog).
- Signed-out column centred ±1 px between masthead and footer, gap > 40 px: `signin-layout.spec.ts:40-60` (D-081).
- `scrollWidth === 320` (no sideways scroll): `screenshots.spec.ts:23`, `run-status.spec.ts:50`, `test-send.spec.ts:190`.

**D-110 behaviour changes (fail for product reasons, need rewriting, not selector fixes):**
- Schedule hidden (D-110 (3b)): `send.spec.ts:56-61` (asserts Schedule present with "Scheduling arrives in a later
  release."), `test-send.spec.ts:216-220`, `screenshots.spec.ts:106` (focus shot of the unavailable outline button;
  needs another unavailable control or dropping).
- "Password-protected email" hidden: `campaigns.spec.ts:30, 40`, `screenshots.spec.ts:99, 124`.
- One "Send a test" (DESIGN.md issue 4): `draft.spec.ts:46` uses `.first()`, which implies two; still passes with
  one, but the comment and intent should be updated. The Preview-scoped openers (`test-send.spec.ts:54, 137, 173, 204`,
  `send.spec.ts:41, 166`) break if the single button leaves the Preview region.
- "Sent with problems" (D-110 (3a)): no test asserts on "Sent" for a problem run today; `run-status.spec.ts` will
  need a new case (fullstack-engineer-2, FE-70).

**Copy:** most assertions are `getByRole({ name })`, `getByText` and `toHaveText`. They hold while copy is unchanged
(D-108 keeps content). Exact-text ones to watch: `send.spec.ts:141, 145` (`'Test Recommended'`, the h2 joins the
section name and its status word), `send.spec.ts:179` (`'Starting…'`), `RequireSession.test.tsx:51, 67` (button
order `['Stay signed in', 'Sign out']`, `['OK']`), `title.test.tsx` (page titles), `e2e/product-name.spec.ts`
(no "Postwoman" anywhere visible).

**Screenshots:** none are compared (`page.screenshot({ path })` only, written to `apps/web/ux-review/`), so no
baseline images break; they are regenerated by `screenshots.spec.ts` and the stack specs.

Logic-only unit tests (unaffected): `api.test.ts`, `campaigns/{blockers,CampaignPage,RunStatus,SendDialog,TestDialog,useDraftSave}.test.*`,
`recipients/upload.test.ts`, `editor/*.test.ts` (email HTML, not app UI).
