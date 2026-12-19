---
target: "Officer guide (S-103) and the app's Guide link (S-101)"
total_score: 30
max_score: 40
na_heuristics:
p0_count: 1
p1_count: 4
target_identity: "file:/Users/ian/Documents/postwoman/apps/docs"
timestamp: 2026-12-19T13-33-49Z
slug: guide-and-guide-link
---
⚠️ DEGRADED: single-context (no sub-agent tool in this teammate session)

# Critique: UX-74, the guide (S-103, 06936f26 plus the uncommitted `layout.tsx` and MDX hunks) and the Guide link (S-101, 9ffe9758)

Spec: UX-73 `docs/rewrite/ux/redesign/envelope/docs/` (README, `docs.css`, shots) and D-207.
Seen: the static export at 127.0.0.1:47113 at 320 and 1280 (the home also at 768 and 1024), with reduced motion, forced colours and axe
(wcag2a to wcag22aa). The app: `vite preview` of `apps/web/dist` with `/api/**` mocked as `e2e/guide-link.spec.ts`
does, at 1280 and 320, focused and in forced colours. The shot and probe scripts were throwaway files outside the repo.

**Verdict: not signed off.** The Guide link is signed off. The guide has one P0 and four P1s. Each is a small change in
`apps/docs`.

## Design Health Score

| # | Heuristic | Score | Key issue |
|---|---|---|---|
| 1 | Visibility of system status | 3 | Current page clear in the sidebar. The drawer loses it (P1-2) |
| 2 | Match system / real world | 4 | Question headings, the open book, steps named as the app names them |
| 3 | User control and freedom | 1 | With reduced motion on, the phone menu can't be closed (P0) |
| 4 | Consistency and standards | 3 | Drawer unstyled against the sidebar. "Docs" crumb in search |
| 5 | Error prevention | 3 | Search empty state says what to do. 404 has a way home |
| 6 | Recognition rather than recall | 3 | Contents on home. The Menu button's spoken name differs from its label (P1-1) |
| 7 | Flexibility and efficiency | 3 | Ctrl/Cmd+K, the no-query list, anchors |
| 8 | Aesthetic and minimalist | 3 | Matches the mockup at 1280 and 320. Home breaks at 768 to 1023 (P1-3) |
| 9 | Error recovery | 3 | 404 page good. Its tab title is generic (P2) |
| 10 | Help and documentation | 4 | It is the help. `#rotate` says when reminders go and to whom (D-207 (3), `api/keys.mdx:28`) |
| **Total** | | **30/40** | Good once the P0 and P1s are fixed |

## Design specificity verdict
The guide is plainly Envelope: the kraft desk, the card-paper leaf with the stacked edge, the stamp numerals and the
Postman | Guide title. It reads as Postman's own book, not stock Fumadocs. Detector (URL scan, 1280, home and
`api/keys`): 13 gray-on-color on kraft: 11 are `#5a4f41`, the designed kraft-muted labels (5.8:1), and 2 are muted
`#645a4c` (4.87:1, above 4.5:1). Both pass AA and come from the UX-73 README contrast table, so they're false positives. Advisory: 1 hard-offset-shadow, which is the book's
stacked edge (`.lp__book`, kept).

## What matches
- **Guide link (S-101).** In the top bar before the email and Sign out, and first in the footer. Both have the 14 px
  icon, the hidden "(opens in a new tab)", `target=_blank` and `rel=noopener noreferrer`. Ink-2 600 underlined in the
  bar, muted in the footer. At 320 it shares row 1 with Sign out. scrollWidth is 320. Focus ring visible. Forced
  colours keep the ring and the icon. The landing's Guide link stays same-tab (`landing/Landing.tsx:46`). D-207 (1) met.
- **D-207 (2).** The home keeps its contents list at 768 and wider (`[[...slug]]/page.tsx` `Home`). It is built from
  the page tree, so it can't drift from the sidebar.
- **D-207 (3).** `#rotate` gives the reminder days (28, 14, 3 and 1), the time (about 8 am), who gets them (the key's
  contacts, or the officer if it has none) and the 30-day list on the page.
- **Reflow:** scrollWidth equals the viewport on every page and state at 320 and 1280, the search dialog and the
  drawer included.
- **Focus:** 2 px rings on every tab stop checked (masthead, skip link, title, search, sidebar, TOC, anchors, footer).
- **Target sizes:** header buttons 44, TOC bar 44, footer links 44, search button 40. The only links under 24 px are
  in sentences, or in the TOC and the "What to do next" lists. Those sit on a pitch of 32 px or more, which the 2.5.8
  spacing exception allows.
- **Forced colours:** the leaf border, the sidebar's current page, the search dialog and its active-result outline all hold.
- **axe:** 0 violations on `/`, `api/keys#rotate`, `send`, `sign-in`, `create-a-campaign`, `404.html`, the search
  dialog and the drawer, at both widths. The `/nope/` hit (`html-has-lang`) is the test server's own error page. The
  built `404.html` passes. CloudFront serves that file.

## Priority issues

- **[P0] With reduced motion on, the phone menu never closes.** `apps/docs/app/global.css:129-133` sets
  `--animate-fd-sidebar-out` and `--animate-fd-fade-out` to `none`. Fumadocs hides the drawer and its overlay only on
  `animationend` (`SidebarDrawerContent` and `SidebarDrawerOverlay` in `fumadocs-ui/dist/components/sidebar/base.js`).
  With no animation, that event never fires. After Esc, the close button or tapping a page, the drawer stays on top
  of the page and catches every click. Windows "Animation effects: off" and the iOS and macOS Reduce Motion setting
  both turn this on. The bug comes from my own UX-73 README, which said `none`. I have corrected the README.
  **Fix:** keep the in-animations at `none`. Give the four out-animations 1 ms, so the event still fires:
  `--animate-fd-fade-out: fd-fade-out 1ms; --animate-fd-dialog-out: fd-dialog-out 1ms; --animate-fd-popover-out: fd-popover-out 1ms; --animate-fd-sidebar-out: fd-sidebar-out 1ms;`.
  Checked by injecting that CSS: the drawer becomes hidden, the overlay unmounts and focus goes back to Menu. Add a
  Playwright check under `reducedMotion: 'reduce'`: open Menu, press Esc, and expect `#nd-sidebar-mobile` to be hidden.
- **[P1-1] The Menu button's spoken name is "Open Sidebar".** In `apps/docs/components/header.tsx:17`, Fumadocs'
  aria-label replaces the visible word "Menu". A voice-control user who says "click Menu" gets nothing (2.5.3 Label in
  Name). Fumadocs spreads props after its own label. **Fix:** `<slots.sidebar.trigger className="pw-iconbtn" aria-label="Menu">`.
  `aria-expanded` already tells screen readers whether the menu is open.
- **[P1-2] The phone drawer doesn't get the sidebar's styles.** The drawer is `#nd-sidebar-mobile`, but
  `apps/docs/app/global.css:50-57` and `:134` only target `#nd-sidebar`. In the drawer, the current page has no 2 px
  navy rule, weight 400 and a 10% tint. In forced colours, "API keys" looks the same as every other link (1.4.1). The
  group labels aren't the small uppercase labels either. **Fix:** change each selector to
  `:is(#nd-sidebar, #nd-sidebar-mobile)` on lines 50 to 57 and 134.
- **[P1-3] The home page is too cramped between 768 and 1023 px.** The book's right page is 191 px wide at 768. The
  links break to one or two words per line, and one link runs into the next ("Rename, / duplicate / or delete / a /
  campaign"). D-207 (2) keeps the list at these widths, so it has to work there. The fault is in my spec too: UX-73's
  `docs.css:91` set two columns at every width above 48rem, and the mockups were only shot at 1280 and 320. The README
  now says 64rem. **Fix** (the CSS I injected and checked): add after `global.css:99`
  `@media (min-width: 48rem) and (max-width: 63.99rem) { #nd-page.pw-book { grid-template-columns: 1fr; } .pw-book__l, .pw-book__r { padding: 40px 32px; background: none; } .pw-book__l { padding-bottom: 0; gap: 24px; } }`.
  At 768 the book stacks with the contents under the title. At 1024 and 1280 it stays two pages. This changes the
  approved mockup between 768 and 1023 px only, so the PM has been told.
- **[P1-4] The editor screenshot's alt text loses a pair of braces.** `apps/docs/content/docs/write-your-message.mdx:14`
  builds to `alt="… two fields, {name} and {clinic} …"`, because MDX reads `{…}` as an expression. A screen-reader user
  is taught the wrong field syntax on the page that teaches it. **Fix:** escape the braces as `\{\{name\}\}` and
  `\{\{clinic\}\}`, and check the built alt.

- **[P2] The fold has a seam.** At 1024 and wider, a 16 px flat band sits between the two gutter shades, because
  Fumadocs' `#nd-page` has a gap. **Fix:** add `gap: 0` to `#nd-page.pw-book` (`global.css:95`). Checked by injecting it.
- **[P2] The `#rotate` heading has no mark in forced colours.** `global.css:84` marks it with a tint only, and forced
  colours remove the tint. The mockup set a Highlight left rule there. **Fix:** give the `h2:target` rule
  `border-left: 4px solid var(--pw-navy)`, and in the forced-colours block (`:136`) set `border-left-color: Highlight`.
- **[P2] "Go to Postman" opens a new tab without saying so.** `app/layout.tsx:26` (uncommitted) uses `external: true`,
  which gives `target=_blank` and an icon but no hidden words. The app's Guide link does say so. **Fix:** set `text` to
  `<>Go to Postman<span className="sr-only"> (opens in a new tab)</span></>`.
- **[P2] The 404 page's tab title is just "Postman guide".** **Fix:** add `export const metadata = { title: 'Page not found' }`
  to `app/not-found.tsx`.
- **[P2] The screenshots shrink until the words can't be read.** They are 1x captures (976, 958, 800 and 496 px wide)
  shown 608 px wide at 1280 and 272 at 320. The words in `campaign-checklist.png` come out at about 4 px on a phone.
  The alt text and the prose carry the meaning, so this is legibility, not a failure. **Fix:** shoot at
  `deviceScaleFactor: 2`, and crop to the part the step is about.

## Nits
- Home: the h1 sits on the lead line with no space between them (the mockup has about 16 px). At 320 there are about
  100 px of empty space between the lead and "Something wrong?" (`.pw-book__l` gap 40 plus the padding).
- The search crumbs start with "Docs >". Set `"title": "Guide"` in `content/docs/meta.json`, or drop the root crumb.
- The previous and next cards show a chevron and the page description, with no "Previous" or "Next" word as in the
  mockup.
- The drawer's close button is Fumadocs' panel icon, not an X.
- The TOC's current item is Fumadocs' thin line with a dot, not the mockup's 2 px navy rule. It survives forced colours.
- The TOC popover opens and closes under both motion settings (checked on `create-a-campaign` at 320).
- The Guide link's focus ring is square in the app and rounded in the mockup (`nav-focus-1280.jpg`).
- The prose says "three rows: From, To and Message", and the alt text says the same. The screenshot shows From, To,
  Subject, Preview text and the editor. The engineer should confirm the words match what the officer sees.
- "payslip" now matches 2 pages, so the mockup's no-results example word is out of date. The empty state itself works
  ("Nothing matches "qwertyzz". Try another word, or contact us.").
- My mockup shot `shots/article-menu-320.jpg` is a broken render. I will reshoot it on my side.

## Persona red flags
- **Time-pressed officer on a phone with Reduce Motion on:** opens Menu, can't get back to the page (P0).
- **Voice-control user:** "click Menu" fails (P1-1).
- **Screen-reader user learning fields:** hears `{name}` where the app wants `{{name}}` (P1-4).
- **Officer on a 768 to 1023 px tablet or a narrow window:** the contents list is hard to scan (P1-3).

For the PM: P1-3 changes the approved home layout between 768 and 1023 px (stacked, contents kept). Sent as a note.
The DESIGN.md guide section describes the target after these fixes, not what is built now.
