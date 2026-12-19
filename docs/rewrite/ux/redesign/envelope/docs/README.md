# Officer guide and the app's Guide link (UX-73: S-103, S-101)

Owner: ux-designer. Look: Envelope (`apps/web/DESIGN.md`), in landing direction A, the pop-up book (D-201). The desk is
kraft, as on the landing. The page you read is card paper with the book's stacked page edge. Copy is word for word from
`docs/rewrite/notes/fullstack-engineer-4-docs-outline.md` (FE-143). Placeholders in the outline are left out, not filled in.

The guide is drawn on **Fumadocs UI 17's own skeleton** (`fumadocs-ui` and `fumadocs-core` 17.0.2, read from the npm
packages on 2026-12-19). The mockup uses Fumadocs' DOM ids (`#nd-docs-layout`, `#nd-sidebar`, `#nd-subnav`, `#nd-page`,
`#nd-toc`, `[data-toc-popover]`) and its breakpoints (md 48rem, xl 80rem). So each rule in `docs.css` is a CSS override
on a stock Fumadocs part. No component needs rewriting. Two things are put together from Fumadocs' own pieces: the
phone header and the search dialog (see "Slots and props").

## Files

| File | States (URL hash) | What it shows |
|---|---|---|
| `home.html` | `home` | The guide's home (`index`): the open book. The left page has the title, the one line and Contact us. The right page has the five groups |
| `article.html` | `top`, `rotate`, `menu` | API keys (`api/keys`). `rotate` is the page as the S-081 reminder email opens it (`/api/keys/#rotate`, D-206). `menu` is the phone drawer |
| `search.html` | `open`, `results`, `none` | The search dialog over the article: no query yet, results for "key", no results for "payslip" |
| `nav.html` | `bar`, `focus` | The signed-in app with the Guide link in the top bar and the footer (S-101). `focus` shows Guide's focus ring |

- **Shots:** `shots/<file>-<state>-1280.jpg` and `-320.jpg`. Home and `article-top` are whole pages. `article-rotate-1280`
  is the screen you land on. The dialog and drawer shots at 320 are one 320×640 screen, from `_gen/shoot_overlay.mjs`.
- **Sources:** `../_gen/docs_site.py` writes the HTML. `docs.css` is the guide's stylesheet. `nav.html` uses `../app.css`
  only.
- **To rebuild:** `python3 _gen/docs_site.py`, then `node _gen/shoot2.mjs docs/<file>.html`. Use `FULL=1` for `home` and
  `article top`. Then run `node _gen/shoot_overlay.mjs <absolute path to docs/>` for `article-menu-320` and
  `search-*-320`, because `shoot2` leaves those tall and blank. Delete `article-menu-1280.jpg`: the drawer is for
  phones only.

## The Guide link in the app (S-101)

- **Top bar:** **Guide** goes in the right-hand group, before the email address and **Sign out**. It does not go in the
  main nav. Campaigns, Mailing lists and API keys are places in the app. The guide is another site.
- **At 320:** Guide shares the first row with the wordmark and Sign out. The main nav keeps its own second row
  (`shots/nav-bar-320.jpg`). Putting a fourth link in the main nav would wrap it to a third row.
- **Footer:** **Guide** is the first link after "Postman", before Contact us. It is in the footer on every page, signed
  in or out.
- **New tab:** in the app, both Guide links open in a new tab. They show the external-link icon and have the hidden text
  "(opens in a new tab)". An officer opens the guide in the middle of a task and should not lose the screen they are on.
  This answers the outline's question 4.
- **For the PM:** the comment in `Footer.tsx` says footer links open in the same tab. With this change, Guide is the one
  footer link that opens a new tab. This is a proposal for the PM to rule on. If the PM says same tab, drop the icon and
  the hidden text, and nothing else changes.
- **Landing page:** the landing keeps its own Guide and Contact us links (`Landing.tsx`). Those open in the same tab,
  because nobody is mid-task there.
- **Style:** Guide uses ink-2 at 600 weight, underlined, with a 14 px icon. It is a link, not a nav tab, so it never gets
  the current-page underline.
- **What to change:** `shell.tsx` (`AppBar`, the `ml-auto` group) and `Footer.tsx` (the first item in `links`). The URL
  comes from `useSiteLinks()` as on the landing. Contact us stays in the footer only.
- **Error pages:** the error page and 404 need no change. They already use the shell and footer.

## Fumadocs: what the design keeps

| Fumadocs part | Kept as | Notes |
|---|---|---|
| `DocsLayout` grid (`Container`) | As is | Sidebar column, main column, TOC column. Default widths: `--fd-sidebar-width` and `--fd-toc-width` are both 268px |
| Sidebar (`slots.sidebar`) | As is | `nav.title` is the title. Below it are the full search button and the page tree. Set `sidebar.collapsible: false`, which removes the collapse button. Fumadocs scrolls the tree to the current page |
| `links` | One item | `{ text: 'Go to Postman', url: APP_URL, external: true }`. It sits above the page tree |
| Page tree | As is | `meta.json` separators make the five groups (see "Page tree" below) |
| `SidebarDrawer` (under md) | As is | Opens from the right, 85% wide, max 380px. The drawer has no title, because the header behind it already shows it |
| `DocsPage` | As is | `DocsTitle`, `DocsDescription` (the lead line) and `DocsBody`. The home page uses `full`, which turns off the TOC column. Also set `tableOfContentPopover.enabled: false` on home. Otherwise the group headings fill an "On this page" bar below xl |
| TOC (`#nd-toc`, xl and up) and TOC popover (below xl) | As is | Label "On this page". The current item gets a 2px navy rule |
| Page footer (`Footer`) | As is | The previous and next cards |
| `Heading` anchors | As is | The `[#id]` custom ids from the outline. `remarkHeading` has `customId` on by default |
| Search dialog parts (`fumadocs-ui/components/dialog/search`) | As is, put together for static search | In 17.0.2, `DefaultSearchDialog` only calls `useFetchSearch`, which needs a server. A static export needs a small `SearchDialog` built from the same parts with `useStaticSearch` (`fumadocs-core/search/client`). That is also where `Empty` goes (see "Slots and props"). `RootProvider search.links` gives the no-query list: Your recipients file, Personalise with fields, Send a test, Sending status and report. Results come from the page tree, so separator names show above each page, for example "For developers" |
| `SkipToContent` | As is | |

**Turn off:**
- the theme switch: `RootProvider theme={{ enabled: false }}` and `themeSwitch.enabled: false`, because Envelope is light
  only
- the breadcrumb: `breadcrumb.enabled: false`. The sidebar already shows where you are (D-156 (5))
- `githubUrl`, edit on GitHub, last updated, tabs and AI chat

## Fumadocs: what the design overrides

### 1. Colour variables

Set these on `:root` in `apps/docs`, after Fumadocs' `style.css`. They use the Envelope tokens from
`apps/web/src/styles/globals.css`.

| Variable | Value | Why |
|---|---|---|
| `--color-fd-background` | kraft `#ead9bc` | The desk |
| `--color-fd-foreground` | ink `#221d17` | |
| `--color-fd-card`, `--color-fd-card-foreground` | kraft, ink | The sidebar sits on the desk |
| `--color-fd-muted-foreground` | `#5a4f41` | Muted `#645a4c` is only 4.87:1 on kraft and 4.19:1 on kraft-2. Inside `#nd-page` set it back to `#645a4c` (6.6:1 on card paper) |
| `--color-fd-border` | kraft-2 `#dfc9a4` | Lines on the desk. Inside `#nd-page` and `.sd` use rule `#e2d8c6` |
| `--color-fd-popover`, `--color-fd-popover-foreground` | card paper `#fffcf6`, ink | The search dialog |
| `--color-fd-primary`, `--color-fd-primary-foreground` | navy `#1f2f5c`, `#fffcf6` | Links, the current page, matched words |
| `--color-fd-accent`, `--color-fd-accent-foreground` | `#e8ecf5`, navy | The active search result |
| `--color-fd-secondary`, `--color-fd-muted` | paper-3 `#efe8da` | |
| `--color-fd-ring` | navy | Focus. 9.4:1 on kraft, 12.7:1 on paper |
| `--color-fd-overlay` | `rgb(34 29 23 / .45)` | The scrim |
| `--font-sans` | Bricolage Grotesque Variable (Fontsource, as the app) | The mockup loads it from Google Fonts. Don't copy that |

### 2. CSS on stock parts (`docs.css` has each rule)

- **`#nd-page`:** the leaf. Card paper, 6px radius, the landing's stacked edge shadow (`.lp__book`), and a margin from
  the desk. On the home page, the book's two halves are a two-column wrapper in `index.mdx`. The left half has the
  gutter shade from `.lp__l`.
  The two halves sit side by side from 64rem only, with no gap between them. Between 48rem and 64rem they stack as on
  phones, because a half there is under 200 px wide (UX-74).
- **`#nd-sidebar a[aria-current="page"]`:** the current page. Ink, 700 weight, a 2px navy left border. It is a border,
  not a shadow or a tint alone, so forced colours keep it. Replace Fumadocs' `bg-fd-primary/10` look.
- **`#nd-toc` current item** (`data-active="true"`): the same 2px navy rule.
- **Separators:** 12px uppercase labels in `#5a4f41`.
- **`h2:target`:** the section a link opens. It gets a 4px navy left rule and the accent tint, with no motion. This is
  how the officer coming from a reminder email sees where "Change a key before it expires" starts. MDX has no section
  wrappers, so only the heading is marked.
- **`[role="option"][aria-selected="true"]`** in the search list: add `box-shadow: inset 3px 0 0 navy` on top of the
  tint. The active result then isn't shown by a pale colour alone (2.4.7, 1.4.1).
- **`::highlight(fd-search)`:** keep Fumadocs' navy underline. Add 700 weight.
- **`[data-toc-popover]`:** make it static rather than sticky. It is 44px high, not 40, so it is a full-size target.
- **Reduced motion:** Fumadocs' dialog, drawer and fade animations are not guarded. Turn the in-animations off, and
  make the out-animations 1 ms, not `none`. Fumadocs hides the drawer and its overlay on `animationend`, so with `none`
  the drawer never closes (UX-74 P0):
  `@media (prefers-reduced-motion: reduce) { :root { --animate-fd-fade-in: none; --animate-fd-dialog-in: none; --animate-fd-popover-in: none; --animate-fd-sidebar-in: none; --animate-fd-fade-out: fd-fade-out 1ms; --animate-fd-dialog-out: fd-dialog-out 1ms; --animate-fd-popover-out: fd-popover-out 1ms; --animate-fd-sidebar-out: fd-sidebar-out 1ms; } }`.
  Also add `transition: none` on `#nd-sidebar`, `#nd-sidebar-mobile` and the search list's animated height. Every
  `#nd-sidebar` rule also targets the phone drawer, `#nd-sidebar-mobile`.

### 3. Slots and props

- **`slots.header` (phones only):** replace it with a small component built from Fumadocs' own pieces:
  `slots.navTitle`, `slots.searchTrigger.sm`, and `slots.sidebar.trigger` with the children `<MenuIcon/> Menu`.
  - Fumadocs' header shows a bare `PanelLeft` icon. Officers who aren't technical won't read that as the page list, so
    the button says **Menu**.
  - It is static, not sticky, as the app's bar is (2.4.11).
  - It fits at 320: the title, a 44px search button and the Menu button.
- **`nav.title`:** the stamp mark, "Postman", a hairline, then "Guide". It links to the guide home.
- **Search dialog:** build it from the parts `DefaultSearchDialog` uses (`SearchDialog`, `SearchDialogOverlay`,
  `SearchDialogContent`, `SearchDialogHeader`, `SearchDialogIcon`, `SearchDialogInput`, `SearchDialogClose`,
  `SearchDialogList`), with `useStaticSearch` instead of `useFetchSearch`. Give it to
  `RootProvider search={{ SearchDialog }}`.
- **No-results message:** Fumadocs' "No results found" doesn't say what to do (D-156 (6)). The new text is: Nothing
  matches "payslip". Try another word, or **contact us**. The text has a link, so pass it as `Empty` to
  `SearchDialogList`.
- **Placeholder:** "Search" (Fumadocs' default), and the same in the sidebar button.
- **Masthead and footer:** these sit outside `DocsLayout`, in the root layout, in this order: the gov.sg masthead (as
  `Masthead` in `shell.tsx`, not sticky), then `DocsLayout`, then the site footer.
  - The footer is the app's `Footer.tsx` without the Guide link, since you're already in the guide.
  - Don't set `--fd-banner-height`. The masthead scrolls away, so the sidebar sticks at the top.

## Page tree and front matter

- **Groups:** use separators in the root `content/docs/meta.json`, in the outline's order:
  `"---Get started---"`, `"sign-in"`, …, `"---For developers---"`, `"...api"`.
  - `...api` pulls the `api/` pages into the root list, so "For developers" looks like the other groups, not like a
    folder that opens and closes.
  - Separators also feed the search result crumbs (`build-index`, fumadocs-core 17.0.2).
- **Two titles:** each page has a short name for the sidebar and a heading that asks the question, for example "API
  keys" and "Let your agency's system send email through Postman".
  - Put the short name in `title` and add a `heading` field to the front matter schema.
  - Render `<DocsTitle>{page.data.heading ?? page.data.title}</DocsTitle>`.
- **Home:** `index.mdx` with `full: true`, and the TOC popover off.

## Accessibility checks (WCAG 2.2 AA)

- **Contrast:**

  | Text | Background | Ratio |
  |---|---|---|
  | Ink | kraft | 12.1:1 |
  | Ink-2 (sidebar links) | kraft | 9.1:1 |
  | `#5a4f41` labels | kraft | 5.8:1 |
  | Navy links | kraft | 9.4:1 |
  | Navy links | paper | 12.7:1 |
  | Muted | card paper | 6.6:1 |

  Borders of controls on kraft (the search button, the header buttons) use muted `#645a4c`: 4.87:1 against kraft and
  6.6:1 against the button's card paper (1.4.11). Rule-2 `#8a7e6b` would be only 2.87:1 against kraft. Muted text never
  goes on kraft-2 (4.19:1).
- **Focus:** a 2px navy outline with a 2px offset on links, buttons and the search button. In the search dialog the
  input has a 2px navy rule, and the active result has its bar. `nav-focus` shows the Guide link focused.
- **Reflow at 320:** the scroll width is 320 on every state, so nothing scrolls sideways. Checked with a Playwright script
  that measures `scrollWidth` and any element past the right edge.
- **Target size:** controls are at least 24px high. The header buttons, the TOC bar and the footer links are 44px. The
  only smaller ones are links inside a sentence, which 2.5.8 allows.
- **Forced colours:** the leaf and the dialog get a `CanvasText` border. The current page, the TOC item and the target
  heading use borders. The active result uses a `Highlight` outline.
- **Reduced motion:** the mockups have no motion. Fumadocs' motion needs the override in "CSS on stock parts".

## Open

- **The `#rotate` section:** S-081 is built (98df21d0). The outline's line about reminder emails is still a placeholder,
  so it isn't shown here. FE-146 writes it from the S-081 ruling.
- **The guide's host name:** waits on IE-58, which feeds `GUIDE_URL` and the app's Guide link.
- **The home page repeats the sidebar:** at 768px and wider, all 20 page links show twice, in the sidebar and on the
  right-hand page (D-156 (1)). The outline asks for the groups as links, but it doesn't say the sidebar stays. Another
  option: hide the sidebar on home only (`sidebar.enabled: false` on a separate home layout). That would leave the search
  button and the title for the home page to show. This is for the PM to rule on. The mockup keeps the stock layout.
- **The no-query search list:** the four pages are a proposal (the questions the outline says officers ask most). The PM
  can change the list.
