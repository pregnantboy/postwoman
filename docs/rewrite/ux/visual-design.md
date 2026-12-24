# Visual design: Postmark

Owner: ux-designer-2 (from ui-designer, whose session ended). Status: **approved by the human,
2026-10-19**; masthead and footer updated for D-077, sign-out for D-076.
Inputs: D-070 (`decisions.md`), `ux/accessibility.md`, `ux/components.md`, `ux/journeys.md`,
wireframes 01 and 04, legacy colours `legacy/frontend/src/styles/_variables.scss`.
Built on **shadcn/ui + Tailwind CSS v4** (D-070). This guide decides how things look; behaviour
and copy stay in `journeys.md` and `components.md`.

Mockups (open in a browser; they use CDN fonts and Tailwind for layout, mockup only):

| File | Shows |
|---|---|
| `mockups/sign-in.html` | J13 email step, code step, idle sign-out notice |
| `mockups/campaign-list.html` | Wireframe 04 results state and first-use empty state |
| `mockups/message-step.html` | Wireframe 01 frame 2: stepper, fields, editor toolbar, field tokens, field check |
| `mockups/components.html` | Every component look in §7, with states |
| `mockups/campaign-page.html` | **The campaign page (D-090, D-093..D-096), as built in Sprint 5:** checklist (To, From, Message, Test), preview, From accordion, Message view, To view, test dialog, send confirm. Supersedes the stepper in `message-step.html` |
| `mockups/flow-directions.html` | The three flow directions shown to the human (A wizard, B checklist, C compose); B was chosen (D-090) |
| `mockups/recipients-step.html` | J3 Recipients step (Sprint 5, upload only): upload, checking, each error, review tiles, field check, find a recipient |
| `mockups/test-send.html` | J4 Test step (addresses, row picker, results, errors) and the J5 recipients and re-test blockers on Review |
| `mockups/email.html` | The citizen email itself (S-034, D-072), email-safe; `mockups/email-preview.html` shows it at 320 and 640 px with notes on what degrades |
| `mockups/postmark.css` | The tokens and component CSS the mockups use (reference, not app code) |
| `mockups/brand-directions.html` | The three directions shown to the human (A Airmail, B Postmark, C Dispatch) |

---

## 0. Decisions (human, 2026-10-19)

| # | Topic | Decision |
|---|---|---|
| V-1 | Direction | **B. Postmark**: letters on good paper. Warm paper neutrals, ink-navy actions, Fraunces headings. Chosen over A Airmail (legacy indigo + airmail stripe) and C Dispatch (dark sidebar + lime). |
| V-2 | Theme | Light only for now. Tokens are CSS variables, so dark mode is one `.dark` block later. |
| V-3 | Type | Inter for everything except headings; Fraunces for headings 20 px and up. |
| V-4 | Density | Comfortable: 16 px body, 40 px controls, 48 px table rows, 44 px consequential buttons. |
| V-5 | Radius | 8 px (`--radius: 0.5rem`); badges are pills. |
| V-6 | Masthead | The gov.sg masthead shows **only on signed-out pages**: sign-in and the citizen unsubscribe and protected-email pages. Signed-in pages have none. |
| V-7 | Layout | Top navigation, centred content. No sidebar. Current nav item: bold with a 3 px navy underline (as the app does today), not a pill. |
| V-8 | Sign-in tagline | Keep "Email citizens, safely and at scale. For Singapore public officers." under the sign-in card (new copy, see Follow-ups). |

The earlier "calm and clear, Postman indigo `#2c2cdc`" picks were replaced by V-1 after the human
found them too plain.

---

## 1. Brand

### Idea

Postman sends official letters to citizens. (Users see the product name "Postman" everywhere;
"Postwoman" is only the internal codename, D-092.) Postmark borrows from good stationery and the
post: cream paper, navy ink, a kraft envelope, a postage stamp and its cancellation mark. It
should feel calm, careful and trustworthy, like a well-set government letter, not like a
marketing tool.

### Voice

The copy rules already exist (`accessibility.md` §4, every string in `journeys.md`). The brand
adds nothing new to them; it names the three traits they already have:

| We are | We are not | Example (from `journeys.md`) |
|---|---|---|
| Plain | Jargon ("credentials", "template keywords") | "Use your .gov.sg work email. Postman is only for public officers." |
| Calm | Alarming ("Uh oh", "Failed!") | "You were signed out because you hadn't used Postman for 30 minutes. Your drafts are saved." |
| Exact | Vague ("some", "soon") | "Send to 4,812 recipients", "It works until 10:52 am." |

### Logo

Replaced by D-238 (2026-12-24). The red stamp with the navy postmark is gone.

- **Logo:** the word "Postman", its o wearing the postie's cap. Letters in ink `#221d17`, the cap in navy. It is one
  image, never type set beside a mark.
- **Mark:** the postie looking out of a marigold card. It is used alone, as the favicon.
- **White version:** only where forced colours give a dark page, because ink letters would vanish there.
- **Sizes (height):**

  | Place | Height |
  |---|---|
  | App top bar | 28 px; 24 px under 352 px wide |
  | Landing page | 36 px; 28 px under 416 px, 24 px under 368 px |
  | Sign-in and the signed-out error pages | 44 px |
  | Citizen pages (unsubscribe, unlock) | 32 px |
  | Officer guide | 28 px; 24 px in the phone header, 20 px there under 352 px |

- **Rules:** the image's alt text is "Postman". It sits on paper, kraft, marigold or sky. Don't recolour it. Citizen emails
  have no logo (D-085 (4)).
- **Source:** `logo.svg` and `logo-white.svg` in `apps/web/src/assets/logo/`, copied to `apps/docs/public/` and
  `apps/api/public/unsubscribe/`; `favicon.svg` and `favicon.png` in `apps/web/public/`; `icon.svg` and `icon.png` in
  `apps/docs/app/`. The drawings are in `ux/redesign/flourish/logo/`.

### Imagery and icons

- **Icons:** `lucide-react` (shadcn's default), 2 px stroke, 16 px in badges and small buttons,
  18 px in buttons, 20 px in alerts. Decorative (`aria-hidden`) and always next to text, except
  editor toolbar buttons, which have accessible names and visible tooltips (`components.md`).
- **Illustration:** one flat envelope (kraft, stamp, postmark ring), used only on empty states
  and with `alt=""`. No photos, no people, no gradients.
- **Motion:** 150 ms colour transitions on hover. The busy spinner is the only animation and runs
  only under `prefers-reduced-motion: no-preference`. No entrance animations.

---

## 2. Colour

### Palette

| Name | Hex | Role |
|---|---|---|
| Paper | `#f6f1e7` | Page background, table header, app bar |
| Card | `#fffcf6` | Cards, inputs, dialogs, popovers |
| Paper deep | `#efe8da` | Muted surfaces: neutral badge, description-list box, hover |
| Rule | `#e2d8c6` | Card and table borders (decorative) |
| Input line | `#8a7e6b` | Input, select and editor borders (3:1 non-text) |
| Ink | `#221d17` | Body text |
| Ink muted | `#645a4c` | Hints, meta, table headers |
| Navy | `#1f2f5c` | Primary buttons, links, focus ring, current nav and step |
| Navy deep | `#142045` | Primary hover and busy |
| Blue wash | `#e8ecf5` | In-progress badge, pressed toolbar button, known field token, info alert |
| Success | `#1d5b34` on `#e6f2e8`, border `#b9dcc2` | Sent, test sent |
| Warning | `#854d0e` on `#fdf2d8`, border `#f0d58f` | Sent with failures, needs attention, field check |
| Danger | `#a12a1c` on `#fbe9e6`, border `#f1bfb6` | Halted, field errors, error alerts |
| Destructive | `#b3261e` | Delete buttons (white text) |
| Kraft | `#ead9bc` | **Brand only:** sign-in envelope flap, empty-state envelope |
| Stamp | `#c8402a` | **Art only** since D-238; it was the logo mark |

Rule: **kraft and stamp red never appear in app chrome or next to status colours.** Kraft is close
to the warning background and stamp red is close to danger. Keeping them on brand surfaces stops
officers from reading a decoration as a status.

### Status colours

Every badge is icon + word (WCAG 1.4.1). States from `components.md` StatusBanner:

| Look | States | Icon |
|---|---|---|
| Neutral | Draft, Stopped | pencil, square |
| Scheduled (navy outline on card) | Scheduled, Queued | clock, hourglass |
| In progress (blue wash) | Starting, Sending, Stopping | send, send, square |
| Success | Sent | check-circle |
| Warning | Sent with failures, Needs attention | triangle-alert |
| Danger | Halted | pause-circle |

Campaign type isn't a badge: "Password-protected email" is plain text with a lock icon.

---

## 3. Tokens (Tailwind v4 + shadcn)

`apps/web/src/styles/globals.css` (replaces `styles.css` when the restyle story lands). The names
are shadcn's, so copied components pick them up unchanged. Hex is used so the contrast table can
be checked by eye; shadcn accepts any colour format.

```css
@import "tailwindcss";
@import "tw-animate-css";
@import "shadcn/tailwind.css";
@import "@fontsource-variable/inter";
@import "@fontsource-variable/fraunces";

@theme inline {
  --font-sans: "Inter Variable", ui-sans-serif, system-ui, sans-serif;
  --font-display: "Fraunces Variable", Georgia, serif;

  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-hover: var(--primary-hover);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --color-success: var(--success);
  --color-success-muted: var(--success-muted);
  --color-success-border: var(--success-border);
  --color-warning: var(--warning);
  --color-warning-muted: var(--warning-muted);
  --color-warning-border: var(--warning-border);
  --color-danger: var(--danger);
  --color-danger-muted: var(--danger-muted);
  --color-danger-border: var(--danger-border);
  --color-brand-kraft: var(--brand-kraft);

  --radius-sm: calc(var(--radius) * 0.6);   /* 4.8 px: field tokens */
  --radius-md: calc(var(--radius) * 0.8);   /* 6.4 px: toolbar buttons */
  --radius-lg: var(--radius);               /* 8 px: buttons, inputs, alerts */
  --radius-xl: calc(var(--radius) * 1.4);   /* 11.2 px: cards, toast */
  --radius-2xl: calc(var(--radius) * 1.8);  /* 14.4 px: dialogs */

  --shadow-xs: 0 1px 2px rgb(34 29 23 / 0.06);
  --shadow-md: 0 4px 12px rgb(34 29 23 / 0.08), 0 1px 2px rgb(34 29 23 / 0.06);
  --shadow-lg: 0 16px 40px rgb(34 29 23 / 0.16), 0 2px 6px rgb(34 29 23 / 0.08);
}

:root {
  --radius: 0.5rem;
  --background: #f6f1e7;
  --foreground: #221d17;
  --card: #fffcf6;
  --card-foreground: #221d17;
  --popover: #fffcf6;
  --popover-foreground: #221d17;
  --primary: #1f2f5c;
  --primary-hover: #142045;
  --primary-foreground: #ffffff;
  --secondary: #efe8da;
  --secondary-foreground: #221d17;
  --muted: #efe8da;
  --muted-foreground: #645a4c;
  --accent: #e8ecf5;
  --accent-foreground: #1f2f5c;
  --destructive: #b3261e;
  --destructive-foreground: #ffffff;
  --border: #e2d8c6;
  --input: #8a7e6b;
  --ring: #1f2f5c;
  --success: #1d5b34;  --success-muted: #e6f2e8;  --success-border: #b9dcc2;
  --warning: #854d0e;  --warning-muted: #fdf2d8;  --warning-border: #f0d58f;
  --danger: #a12a1c;   --danger-muted: #fbe9e6;   --danger-border: #f1bfb6;
  --brand-kraft: #ead9bc;
}

@layer base {
  * { @apply border-border; }
  body { @apply bg-background text-foreground font-sans; }
  /* WCAG 2.4.7: one solid 2 px ring everywhere. Replaces shadcn's `outline-ring/50`. */
  :focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }
  /* Tailwind's preflight resets links to inherit colour with no underline. Bare links get them back.
     A link that carries any class must add `text-primary underline underline-offset-3` itself
     (table name links, "Back to campaigns"); the `link` button variant already does. */
  a:not([class]) { color: var(--primary); text-decoration: underline; text-underline-offset: 3px; }
  h1, h2 { @apply font-display; font-weight: 600; letter-spacing: -0.01em; }
}
```

Not defined, because nothing uses them: `--sidebar-*` (no sidebar, V-7), `--chart-*` (delivery
numbers are tables, `components.md` DeliveryBreakdown), `.dark` (V-2).

**shadcn defaults to change after copying components:** components ship with
`outline-none focus-visible:ring-ring/50 focus-visible:ring-[3px]`. A 50% navy ring on paper is too
faint to be sure of 3:1. In every copied component, **remove all three classes** (`outline-none`
or `outline-hidden` too, or it switches off the base outline) and rely on the base
`:focus-visible` rule above. `aria-invalid:ring-destructive/20` becomes the 2 px danger border in
§7.

---

## 4. Contrast

Measured with the WCAG 2.x relative-luminance formula. Text needs 4.5:1 (1.4.3); input borders,
focus ring and state indicators need 3:1 (1.4.11).

### Text

| Text | On | Ratio |
|---|---|---|
| Ink `#221d17` | Card `#fffcf6` | 16.33 |
| Ink | Paper `#f6f1e7` | 14.85 |
| Ink | Paper deep `#efe8da` | 13.71 |
| Ink | Row hover `#faf6ee` | 15.51 |
| Ink | Kraft `#ead9bc` | 12.06 |
| Ink muted `#645a4c` | Card | 6.60 |
| Ink muted | Paper | 6.00 |
| Ink muted | Paper deep | 5.54 |
| Ink muted | Row hover | 6.27 |
| Navy `#1f2f5c` (links, outline badge) | Card | 12.66 |
| Navy | Paper | 11.52 |
| Navy | Paper deep | 10.64 |
| Navy | Blue wash `#e8ecf5` | 10.96 |
| Navy | Row hover | 12.03 |
| Navy | Kraft | 9.36 |
| White | Navy (buttons, current nav, toast) | 12.97 |
| White | Navy deep `#142045` (hover, busy) | 15.88 |
| White | Destructive `#b3261e` | 6.54 |
| Destructive `#b3261e` | Card | 6.38 |
| Neutral badge `#4a4238` | Paper deep | 8.10 |
| Success `#1d5b34` | Success muted `#e6f2e8` | 7.02 |
| Success | Card | 7.89 |
| Warning `#854d0e` | Warning muted `#fdf2d8` | 6.16 |
| Warning | Card | 6.69 |
| Danger `#a12a1c` | Danger muted `#fbe9e6` | 6.25 |
| Danger (field errors) | Card | 7.16 |
| Danger | Paper | 6.51 |
| Danger | Paper deep | 6.02 |
| Success | Paper (stepper done mark) | 7.18 |
| Warning | Paper (stepper attention mark) | 6.09 |
| Masthead `#333333` | `#f0f0f0` | 11.09 |

Lowest text pair: 5.54:1.

### Non-text

| Element | Against | Ratio | Note |
|---|---|---|---|
| Input line `#8a7e6b` | Card | 3.89 | Inputs, selects, editor frame |
| Input line | Paper | 3.53 | |
| Focus ring (navy) | Paper / card | 11.52 / 12.66 | 2 px, 2 px offset |
| Current nav underline, current step dot, checked radio (navy) | Paper / card | 11.52 / 12.66 | |
| Pressed toolbar button: navy border + navy icon | Paper | 11.52 | The blue-wash fill alone isn't enough; the border carries the state |
| Error input: 2 px danger border | Card | 7.16 | Plus text and icon (P-2) |
| Rule `#e2d8c6` (card, table lines) | Paper | 1.25 | Decorative; cards aren't controls |
| Outline button border `#d6cab4` | Card | 1.58 | Allowed: the label identifies the button |

---

## 5. Typography

Fonts are self-hosted from npm (`@fontsource-variable/inter`, `@fontsource-variable/fraunces`,
both SIL OFL; the engineer confirms the package names when installing) so they load on locked-down
agency networks. No Google Fonts in the app. Fontsource's default variable import covers weight
only; import Fraunces's optical-size file as well (`@fontsource-variable/fraunces/opsz.css` or
the current equivalent) so large headings get the display cut the mockups show.

| Style | Font | Size / line height | Weight | Use |
|---|---|---|---|---|
| Heading 1 | Fraunces | 36 / 44 (30 / 38 under 640 px) | 600, −0.01em | Page titles, sign-in, campaign name |
| Heading 2 | Fraunces | 28 / 36 | 600, −0.01em | Step headings, dialog titles, status banner, empty-state titles |
| Heading 3 | Inter | 20 / 28 | 600 | Card and panel titles |
| Body | Inter | 16 / 24 | 400; 600 for emphasis | Everything else |
| Label | Inter | 16 / 24 | 600 | Field labels |
| Small | Inter | 14 / 20 | 400 | Hints, meta, table headers (600), summary lines |
| Badge | Inter | 13 / 18 | 600 | Status badges |

Rules: Fraunces only at 20 px and above and only for headings; never for numbers, buttons, labels
or body. Numbers in tables, counts and stats use `font-variant-numeric: tabular-nums` (P-8). Sizes
are in rem, so 200% zoom works (1.4.4).

---

## 6. Space, shape, depth, layout

- **Spacing:** Tailwind's 4 px scale. Label to hint 4 px, hint to field 8 px, between fields 28 px,
  card padding 24 px, between page sections 48 px.
- **Radius:** 8 px default; cards 11 px; dialogs 14 px; badges are pills.
- **Depth:** borders do the work. Shadows: `xs` on outline buttons, `md` on the sign-in envelope,
  `lg` on dialogs, popovers and the toast. Shadows are tinted with ink, not grey.
- **Signed-out pages:** masthead bar (not sticky), then one centred column 28 rem wide: logo,
  envelope card (kraft flap across the top), tagline. No footer since D-236.
- **Signed-in pages:** app bar 64 px, paper, bottom rule, **not sticky** (2.4.11): logo + wordmark,
  main nav links 24 px apart (current: `aria-current="page"`, ink 700 with a 3 px navy underline 8 px
  below the text, so the state isn't colour alone; hover: ink with a 1 px underline),
  officer's address, "Sign out" (one button, D-076). Content max width 72 rem, padding 32 px top
  and 24 px sides. Page header: Heading 1 left, the page's one primary action right.
- **Campaign steps:** a 13 rem stepper column and a form up to 54 rem wide. Under 1024 px the
  stepper sits above the form; under 640 px it collapses to "Step 2 of 4: Recipients" with a menu
  (`accessibility.md` 1.4.10).
- **Footer** (landing page only since D-236; follows one.gov.sg, D-077): paper, top rule, content
  max width 72 rem, padding 32 px top and bottom, 24 px sides. One row, as one.gov.sg (built in
  6c6350e, final):
  - "Postman" (Inter 14/600, ink), then the links Contact us, Terms of Use, Privacy Policy and
    Report Vulnerability (Inter 14/500, muted, no underline, underlined on hover, 24 px apart),
    then "Built by" (14, muted) and the Open Government Products logo, 24 px high.
  - No copyright line and no social icons.
  - Under 640 px the items wrap and centre, as one.gov.sg does. Each link sits in a row at least
    44 px high.
  - The logo paints in the link colour. In forced colours it uses `LinkText`, so it stays visible
    in dark contrast themes.
  - The logo follows the link colour (`currentColor`), so it stays visible in dark forced-colours
    themes.

---

## 7. Components

### Look, component by component

| Component | Look |
|---|---|
| Button | 40 px, 8 px radius, Inter 16/600. **Primary** navy, white text, hover navy deep. **Outline** card fill, `#d6cab4` border, `xs` shadow, hover paper deep. **Ghost** no fill, hover paper deep. **Destructive** `#b3261e`, white, verb label (P-6). **Link** navy, underlined. Sizes: `lg` 44 px for send, schedule, stop, retry and sign-in; `sm` 32 px for rows, pagination and toolbar. Busy: label changes ("Sending code…"), spinner, `aria-disabled`, full contrast kept. Unavailable (`aria-disabled` with a reason, still focusable, e.g. "Previous page" on page 1): same variant at 60% opacity, `cursor: not-allowed`; WCAG 1.4.3 exempts inactive controls, and the reason is read out. |
| Input, textarea, select | 40 px, card fill, 1 px input line, 8 px radius. Label above (600), hint below the label (small, muted), error text **above** the field with an icon (P-2), then a 2 px danger border. Select uses the native element with a chevron. |
| Checkbox, radio | Native controls with `accent-color: navy`, 18 px, label to the right, optional muted description under the label, grouped in `fieldset`/`legend`. |
| Table | Card with rule border and 11 px radius. Header row paper, small 600 muted. Rows 48 px, rule between rows, hover `#faf6ee`. Badges, dates and numbers don't wrap; the name and the last column do. On narrow screens the table scrolls sideways inside its card (1.4.10). Numbers right-aligned and tabular. |
| Badge | Pill, 24 px, 13/600, icon + word, colours per §2. |
| Alert (inline) | 8 px radius, 4 px left bar in the strong colour, tinted fill, matching icon, bold title line optional. Info navy, success, warning, danger. Never auto-hides. |
| StatusBanner | Card with a 4 px navy left bar (warning or danger bar for those states), badge, Heading 2 with the numbers, one sentence, "Updated hh:mm:ss" small; actions on the right. |
| Dialog | Card fill, 14 px radius, `lg` shadow, 24 px padding, Heading 2 title, muted description, summary in a paper-deep box (`dl`), buttons right-aligned: safe outline button first (initial focus, P-5), then the primary or destructive action at `lg`. Backdrop ink at 45%. |
| Toast | Sign-out notice only. Navy fill, white text, 11 px radius, `lg` shadow, bottom-right, dismiss button. |
| App bar and nav | See §6. Nav items are text links; the current one is bold and underlined in navy. |
| CampaignStepper | Vertical list. Number in a 28 px circle. Current: card fill with a rule outline, navy filled circle, 600. Done: green check circle. Needs attention: amber triangle. Meta line under the name (small, muted): "4,812", "Not sent", "Fix 2". |
| Editor (RichTextEditor) | Card fill framed by the input line. Toolbar on paper with a bottom rule: 32 px icon buttons, 6 px radius, groups split by 1 px rules, "Normal text" and "Text colour" as text-plus-chevron menu buttons, "Insert field" as an outline `sm` button at the end. Pressed: blue-wash fill + navy border + navy icon. Unavailable (`aria-disabled`): muted icon. |
| FieldToken | Inline chip, 5 px radius, blue wash, navy 600. Unknown: danger muted fill, danger text, 1.5 px dashed danger border, plus the text warning (`components.md`). |
| FieldPicker, popovers, menus | Card fill, 14 px radius, `lg` shadow, rule border; highlighted option blue wash + navy 600; hint line at the bottom, small muted. |
| SaveIndicator | Small muted text next to the campaign name, green check when saved; failures use the danger alert (P-1). |
| EmptyState | Card, centred: envelope illustration, Heading 2, one muted sentence, one primary button (P-9). |
| Masthead | Follows one.gov.sg (D-077). Grey `#f0f0f0` bar, 13 px `#333`, padding 4 px 24 px. The crest is 16 px, red `#DB0000` as on one.gov.sg (legacy `legacy/frontend/src/assets/img/sg-crest.svg` is navy `#040651`; recolour the copy in `apps/web`), `aria-hidden`. Then "A Singapore Government Agency Website", then the "How to identify" button (underlined, `#333`, with a chevron that turns when open). Open, a panel below the bar (same grey, 16 px padding) holds two blocks side by side, stacked under 640 px. Each block has a lucide icon (`Building`, `Lock`; 20 px, muted grey, `aria-hidden`), a 600 title and a 14 px muted body, with **.gov.sg** and **https://** in bold. "Trusted websites" is a link with lucide `SquareArrowOutUpRight` (`aria-hidden`). Copy is in `components.md` Masthead. Signed-out pages only (V-6). |
| Footer | See §6. Links are muted text links: they're in a footer list, not body text, so they don't need an underline at rest (1.4.1); they underline on hover and show the focus ring. The OGP logo link has `alt="Open Government Products"`. |

### Mapping from `components.md` to shadcn

Install with the shadcn CLI into `apps/web` (Radix base, D-070). "Native" means a plain HTML
element styled with the tokens, because it already meets the behaviour in `components.md`.

| `components.md` item | Build with | Notes |
|---|---|---|
| Masthead | Native (custom) | "How to identify" is a `button` with `aria-expanded`/`aria-controls` (not `summary`, which would make the whole bar the button) |
| Top navigation | Native `nav` + links | `aria-current="page"` styles the underline |
| Footer | Native `footer` with a `nav aria-label="Footer"` list | OGP logo from `legacy/frontend/src/assets/img/brand/company-logo-dark.svg`, inlined with `fill="currentColor"` so it takes the link colour, plus a `forced-colors` rule setting it to `LinkText`, because forced colours don't recolour SVG fills by themselves (`company-logo.svg` is the white version for dark backgrounds) |
| Button | `button` | Variants: default (primary), outline, ghost, destructive, link; sizes default, `lg`, `sm`, `icon`. Add the busy state |
| Text input, textarea | `input`, `textarea`, `field` | Move `FieldError` above the control (P-2) |
| Select | `native-select` | Native unless search is needed (`components.md`) |
| Checkbox, radio | `checkbox`, `radio-group`, `field` (`FieldSet`, `FieldLegend`) | |
| Toggle | `switch` | Post-MVP (D-052) |
| Alert (inline), System banner | `alert` | Add info, success, warning variants; banner not sticky |
| Modal dialog | `dialog` (forms), `alert-dialog` (confirmations) | See Follow-ups: replaces native `<dialog>` (D-057) |
| Description list | Native `dl` | Paper-deep box |
| Table, DeliveryBreakdown, InvalidRowsTable | `table` | Caption, `th scope` |
| Pagination | `button` (outline, `sm`) | Keep the built "Previous page / Page 1 of 3 / Next page" buttons; shadcn `pagination` uses links |
| Tabs | `tabs` | |
| Badge | `badge` | Add the six variants in §2 |
| Progress bar | `progress` | Plus the sentence with numbers |
| Skeleton | `skeleton` | Paper-deep fill |
| Date and time | Native `input type="date"` and `type="time"` styled as `input` | Labels say SGT; avoids a calendar popover |
| File upload, RecipientUpload | Native file input behind a `button` + drop zone | 2.5.7 |
| Side navigation (settings) | Native `nav`, styled like the stepper links | |
| Toast | `sonner` | Sign-out notice only |
| Spinner in busy buttons | `spinner` | `motion-safe` |
| CampaignStepper | Custom | |
| SaveIndicator, LiveUpdateNote | Custom text | |
| FieldPicker | Custom (already built) on `popover` styling | Keep the built keyboard model; don't swap in `command` |
| FieldToken | Custom (TipTap node view) | |
| RichTextEditor, TableToolbar | Custom toolbar using `toggle` for pressed buttons, `dropdown-menu` for Text style and Text colour, `separator` between groups, `tooltip` for names | Keep the built roving tabindex |
| FallbackPopover | `popover` | P1 |
| TestSendPanel, CountTiles, ReviewChecklist, ListSummary, StatusBanner, RecipientPreview | `card` | |
| SourceChooser, ListPicker | `radio-group` as cards; `table` with radios | |
| SendConfirmDialog (was ConfirmSummaryDialog) | `alert-dialog` | |
| RunStatus | `card`, `badge`, `table`, native `progress` | Banner uses StatusBanner's look (§7) |
| SchedulePicker | Native date and time inputs in `dialog` | |
| ReportDownload | `button` + text state | |
| SecretOnceField | `input` (read-only) + `button` + `checkbox` | |
| PasteRecipients | `textarea` + `field` | |
| EmptyState | `empty` | Envelope illustration in `EmptyMedia` |

---

## 8. Checks before this lands in the app

- axe and keyboard pass of each copied shadcn component (as `accessibility.md` §5 planned for SGDS).
- Re-measure the editor's 10 text-colour swatches against card `#fffcf6` (they were chosen on
  white, `components.md` RichTextEditor). They should all still pass, since card is lighter than
  paper, but check.
- Windows forced colours: badges and pressed toolbar buttons must keep a visible border (both
  have one in §7); the current nav underline is text decoration, which forced colours keep.

---

## Follow-ups (files I don't own)

| For | File | Change |
|---|---|---|
| ux-designer-2 | `ux/components.md` | Replace the SGDS intro and §1 "SGDS v3 element" column with the shadcn mapping in §7 (D-070). Masthead row: "signed-out pages only" (V-6), not "every page". |
| ux-designer-2 | `ux/accessibility.md` | Remove SGDS references (1.4.3 "SGDS tokens" → this guide's §4; 2.2.1 and 4.1.2 `sgds-modal` → shadcn `dialog` / `alert-dialog`; §5 SGDS element checks → shadcn components). 2.4.11 masthead note now applies to signed-out pages only. |
| ux-designer-2 | `ux/components.md` P-5, `accessibility.md` 4.1.2 | shadcn `alert-dialog` gives `role="alertdialog"` and ignores backdrop clicks, which suits confirmations better than SGDS's `dialog`. Confirm the switch. |
| ux-designer-2 / product-manager | `ux/journeys.md` J13 | Add the sign-in tagline the human approved (V-8) to the J13 copy table: "Email citizens, safely and at scale. For Singapore public officers." |
| ux-designer-2 | wireframes 01–04 | The masthead appears on signed-in frames; it shouldn't (V-6). Low priority, wireframes are low fidelity. |
| product-manager | `backlog.md` | A restyle story: install Tailwind v4 + shadcn in `apps/web`, add `globals.css` from §3, self-host the fonts, restyle sign-in, campaign list and message step to match the mockups, then the rest. D-070 says no restyling before this guide, so this is the gate. |
| product-manager | `decisions.md` | Record V-1 to V-8 (or point to §0). V-6 departs from the gov.sg convention that `components.md` calls "required on gov.sg sites"; record the human's reason with it (none was given in the design session). |
| fullstack-engineer | `apps/web` | Native `<dialog>` (D-057) → shadcn `dialog`/`alert-dialog` once the restyle story is picked up; remove shadcn's `ring-ring/50` focus classes (§3). |
| system-architect / product-manager | email theme (F-24) | The email that citizens receive has its own theme; this guide covers the officer app and citizen web pages only. Decide whether the email masthead follows Postmark. |
