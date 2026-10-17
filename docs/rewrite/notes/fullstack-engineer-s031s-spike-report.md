# S-031s editor spike: TipTap 3 legacy-HTML import (FE-10)

Owner: fullstack-engineer. Date: 2026-10-16. Answers `docs/rewrite/ux/editor-spike-checklist.md`
(UX-7) item by item. Reviewed by ux-designer (UX-8).

## Verdict

**Stored-body AC not met: real stored legacy bodies were not available (Q-021). 23 synthetic
bodies were used, plus the 18 stored-shape strings from legacy's own converter tests. The verdict
is provisional until Q-021 is answered.**

On that corpus, **recommendation: accept TipTap 3** (D-020), with the extensions and the Word
clean-up step built in this spike.
- Stored bodies (41): 34 identical after normalisation, 6 cosmetic, 1 meaning-changing. The one
  meaning-changing body is S18, which uses `<caption>`. The allowlist permits it, but the legacy
  editor never produced it. **0 of 40 legacy-shaped bodies would fire the D-030 read-only
  fallback** (C6).
- Word paste (18 fixtures): with the clean-up step (a port of legacy `RichTextPasting.ts`), no
  text, list, link or table cell is lost. Every difference from legacy's result is cosmetic, apart
  from the merged-cell table, which TipTap keeps as a table where legacy flattened it into
  paragraphs (D5). **Without** the clean-up step, TipTap 3 alone fails: Word lists arrive as
  paragraphs with "·" characters, Word colours and `mso-*` styles get in, and some bodies drift on
  a second save.
- Every body exported a second time is byte-identical to the first export (A7, 59 of 59).
- 500 random editor documents pass legacy `filterXSS` unchanged (T3, E1).
- Not tested: keyboard and screen-reader use, the toolbar, email-client rendering, and running in a
  real browser. Everything ran headless in jsdom. See A8.

## How to reproduce

The spike harness (`corpus.ts`, `compare.ts`, `s031s.spike.test.ts`) was deleted in S-031a
(3aab0d0). To re-run it, check out the spike commit 7de69c5 in a separate worktree:

```sh
git worktree add /tmp/s031s 7de69c5 && cd /tmp/s031s && pnpm install
WRITE_SPIKE_REPORT=1 SPIKE_SUMMARY=/tmp/s031s.json \
  pnpm vitest run --project unit apps/web/src/editor/spike/s031s.spike.test.ts
```

Kept after S-031a: `extensions.ts`, `legacy-html.ts`, `word-paste.ts`, the Word fixtures (now in
`apps/web/src/editor/fixtures/word/`), the sanitiser copy (now `apps/web/src/editor/sanitise.ts`)
and the T3 property test (now `apps/web/src/editor/sanitise.test.ts`). Paths marked "(7de69c5)"
below exist only in that commit.

| File | What |
|---|---|
| `apps/web/src/editor/extensions.ts` | TipTap 3 schema for legacy HTML: headings 1-6, `span[style]` colour and background, `text-align`, `sup`, inline image with `data-link`, tables keeping inline styles and no colgroup, links without added `rel`/`target`, `Field` token node |
| `apps/web/src/editor/legacy-html.ts` | Load: `{{field}}` text becomes a field token. Save: tokens go back to text, and the single `<p>` TipTap puts in each `<li>`/`<td>` is unwrapped (legacy shape, `Converter.ts:475-476`) |
| `apps/web/src/editor/word-paste.ts` | Word clean-up for `transformPastedHTML`. It ports `RichTextPasting.ts` rules: mso-list paragraphs become nested lists, nested tables are unwrapped, styles, classes and colours are dropped, and the legacy table look is applied. Unlike legacy, merged cells are kept |
| `apps/web/src/editor/spike/corpus.ts` (7de69c5) | Both corpora. Word fixtures copied unchanged into `apps/web/src/editor/fixtures/word/` (legacy is MIT) |
| `apps/web/src/editor/sanitise.ts` (was `spike/xss.ts`) | Test-only copy of legacy `XSS_EMAIL_OPTION` on pinned `xss@1.0.13` |
| `apps/web/src/editor/spike/compare.ts` (7de69c5) | A4 normaliser and B/C classifier (the C4 detector prototype); its own tests are in `compare.test.ts` |
| `apps/web/src/editor/spike/s031s.spike.test.ts` (7de69c5) | Harness: A3 pipeline, A7 second round trip, T3 property test (now `sanitise.test.ts`), side-by-side output |
| `docs/rewrite/notes/fullstack-engineer-s031s-side-by-side.html` | A6: every non-identical body, rendered legacy vs TipTap, with HTML. Static, no build step |

Short source names below (`Converter.ts`, `RichTextPasting.ts`, `ImageControl.tsx`, ...) are in
`legacy/frontend/src/components/common/rich-text-editor/`; `xss-options.ts` is
`legacy/shared/src/templating/xss-options.ts`.

## A. Method

**A1, A2. Corpora (never mixed).**
- *Stored body: load → export*: 41 bodies.
  - L01-L18 are the strings legacy's `Converter.convertToHTML` saves, taken from
    `tests/RichTextPasting.test.ts:62-81`. L04 and L08 are the same string.
  - S01-S23 are synthetic bodies, written by hand to `Converter.ts`'s output rules. They cover
    every B19 case plus three extra: an attachment link, alignment on a heading, list item and
    cell, and fields in a heading, list item and link text. Rules followed: inline tags sorted by
    tag name (`<b><span style>`), colours as `rgb(r,g,b)` from the toolbar palette
    (`RichTextEditor.tsx:71-87`), images as an atomic `<div>` with a trailing space and
    `data-link`, link attributes in entity order (`href`, `target`, `title`), and no text escaping
    (a raw `&`).
- *Word paste*: the 18 `.txt` fixtures from `test-utils/htmlFromWord/`, each compared with
  legacy's expected result for that fixture.

**A3. Pipeline.** Stored: `filterXSS(stored)` vs `filterXSS(save(load(stored)))`. Word:
`filterXSS(legacy expected)` vs `filterXSS(save(paste(fixture)))`. Here `load` = `toEditorHtml`
plus TipTap `setContent`, `save` = `getHTML` plus `fromEditorHtml`, and `paste` =
ProseMirror `view.pasteHTML` with the clean-up step as `transformPastedHTML`. `filterXSS` uses
legacy `XSS_EMAIL_OPTION`.

**A4. Normalisation: the complete list.** Nothing else is hidden. Source:
`spike/compare.ts` `NORMALISATION_RULES` (7de69c5).
1. Whitespace runs (space, tab, newline) in text collapse to one space. `&nbsp;` is kept.
2. Attribute order is ignored.
3. `style` declarations are re-serialised by the DOM: sorted, one spacing style, so
   `rgb(1,2,3)` = `rgb(1, 2, 3)` and `solid 1px #b5c4ff` = `1px solid rgb(181, 196, 255)`.
4. Tag synonyms: `<b>` = `<strong>`, `<i>` = `<em>`, `<ins>` = `<u>` (B3).
5. A single `<p>` that is a direct child of `<li>`, `<td>` or `<th>` is unwrapped (B9). After the
   save step above, TipTap's output no longer has these, so this rule rarely applies.
6. Void tags: `<br />` = `<br>`, `<img ... />` = `<img ...>` (DOM parse).

Byte-level differences that rules 3 and 4 hide: TipTap writes `<strong>`/`<em>` where legacy
wrote `<b>`/`<i>`, and `rgb(231, 87, 96)` where legacy wrote `rgb(231,87,96)`.

**A5. Summary.** Class is *identical* (after A4), *cosmetic* or *meaning-changing*. The drop
list uses the checklist item, then `[M]` meaning-changing or `[c]` cosmetic, then the officer
phrase. "Fallback" applies to stored bodies only.

| Body | Corpus | Class | Fallback | Drop list (C3) | A7 stable |
|---|---|---|---|---|---|
| L01 bold | stored body: load → export | identical | no | — | yes |
| L02 italics | stored body: load → export | identical | no | — | yes |
| L03 underline | stored body: load → export | identical | no | — | yes |
| L04 strike | stored body: load → export | identical | no | — | yes |
| L05 headerOne | stored body: load → export | identical | no | — | yes |
| L06 headerTwo | stored body: load → export | identical | no | — | yes |
| L07 headerFour | stored body: load → export | identical | no | — | yes |
| L08 alignLeft | stored body: load → export | identical | no | — | yes |
| L09 alignRight | stored body: load → export | identical | no | — | yes |
| L10 alignCenter | stored body: load → export | identical | no | — | yes |
| L11 alignJustify | stored body: load → export | identical | no | — | yes |
| L12 unorderedList | stored body: load → export | identical | no | — | yes |
| L13 orderedList | stored body: load → export | identical | no | — | yes |
| L14 link | stored body: load → export | identical | no | — | yes |
| L15 table | stored body: load → export | identical | no | — | yes |
| L16 tableNestedSingleCell | stored body: load → export | identical | no | — | yes |
| L17 tableNested | stored body: load → export | identical | no | — | yes |
| L18 tableMerged | stored body: load → export | identical | no | — | yes |
| S01 bare text, no &lt;p&gt; | stored body: load → export | cosmetic | no | A4 [c] layout tags changed (no visible content change) | yes |
| S02 H3/H5/H6 | stored body: load → export | identical | no | — | yes |
| S03 image, no link | stored body: load → export | cosmetic | no | A4 [c] layout tags changed (no visible content change) | yes |
| S04 image with click-through link | stored body: load → export | cosmetic | no | A4 [c] layout tags changed (no visible content change) | yes |
| S05 &nbsp; runs from a Tab | stored body: load → export | identical | no | — | yes |
| S06 &lt;br /&gt; inside a paragraph | stored body: load → export | identical | no | — | yes |
| S07 runs of empty &lt;p&gt; | stored body: load → export | identical | no | — | yes |
| S08 depth-4 mixed list | stored body: load → export | identical | no | — | yes |
| S09 colour + bold + field in one run | stored body: load → export | cosmetic | no | A4 [c] layout tags changed (no visible content change) | yes |
| S10 field in href and img src | stored body: load → export | cosmetic | no | A4 [c] layout tags changed (no visible content change) | yes |
| S11 20x20 table | stored body: load → export | identical | no | — | yes |
| S12 &lt;sup&gt; | stored body: load → export | identical | no | — | yes |
| S13 &lt;div&gt; wrapper with text | stored body: load → export | cosmetic | no | A4 [c] layout tags changed (no visible content change) | yes |
| S14 link shapes: field in URL, mailto, title="" | stored body: load → export | identical | no | — | yes |
| S15 colour + background in one span | stored body: load → export | identical | no | — | yes |
| S16 alignment on heading, list item, cell | stored body: load → export | identical | no | — | yes |
| S17 inline attachment link | stored body: load → export | identical | no | — | yes |
| S18 th, caption, colspan (allowlist only) | stored body: load → export | meaning-changing | yes | B17 [M] 1 table cell; B18 [M] 1 table caption; B17 [c] table borders, widths or spacing | yes |
| S19 spaced field, raw ampersand | stored body: load → export | identical | no | — | yes |
| S20 ol start and type | stored body: load → export | identical | no | — | yes |
| S21 italic + underline in a heading | stored body: load → export | identical | no | — | yes |
| S22 fields and bold in table cells | stored body: load → export | identical | no | — | yes |
| S23 fields in heading, list item, link text | stored body: load → export | identical | no | — | yes |
| W bold | Word paste | cosmetic | n/a | B2 [c] 1 blank line | yes |
| W italics | Word paste | cosmetic | n/a | B2 [c] 1 blank line | yes |
| W underline | Word paste | cosmetic | n/a | B2 [c] 1 blank line | yes |
| W strike | Word paste | cosmetic | n/a | B2 [c] 1 blank line | yes |
| W headerOne | Word paste | identical | n/a | — | yes |
| W headerTwo | Word paste | identical | n/a | — | yes |
| W headerFour | Word paste | identical | n/a | — | yes |
| W alignLeft | Word paste | cosmetic | n/a | B2 [c] 1 blank line | yes |
| W alignRight | Word paste | cosmetic | n/a | B2 [c] 1 blank line; B7 [c] 1 alignment | yes |
| W alignCenter | Word paste | cosmetic | n/a | B2 [c] 1 blank line; B7 [c] 1 alignment | yes |
| W alignJustify | Word paste | cosmetic | n/a | B2 [c] 1 blank line; B7 [c] 1 alignment | yes |
| W unorderedList | Word paste | identical | n/a | — | yes |
| W orderedList | Word paste | identical | n/a | — | yes |
| W link | Word paste | cosmetic | n/a | B2 [c] 1 blank line | yes |
| W table | Word paste | cosmetic | n/a | B2 [c] 1 blank line | yes |
| W tableNestedSingleCell | Word paste | cosmetic | n/a | B2 [c] line breaks added | yes |
| W tableNested | Word paste | cosmetic | n/a | B2 [c] 1 blank line | yes |
| W tableMerged | Word paste | meaning-changing | n/a | B2 [c] 1 blank line; B17 [M] 5 table cells; B17 [c] table borders, widths or spacing | yes |

| Totals | Identical | Cosmetic | Meaning-changing | Fallback | A7 stable |
|---|---|---|---|---|---|
| Stored bodies (41) | 34 | 6 | 1 (S18) | 1 (S18) | 41 |
| Word paste (18) | 5 | 12 | 1 (tableMerged, see D5) | n/a | 18 |

**A6. Side by side.** `docs/rewrite/notes/fullstack-engineer-s031s-side-by-side.html` has all 20
non-identical rows. Each row has the drop list, both sides rendered after `filterXSS`, and the
input, legacy and TipTap HTML. What each one is:
- S01, S13: bare text and `<div>text</div>` become `<p>text</p>`.
- S03, S04, S10: the image's `<div>` becomes `<p>`. `src`, `width`, `height`, `data-link` and the
  click-through `<a>` are kept. In email clients a `<p>` has default margins and a `<div>` doesn't,
  so there may be a small spacing change around images; check it in the side-by-side.
- S09: `<b><span style="color">` becomes `<span style="color"><strong>`, the same run nested the
  other way round.
- S18: the `<caption>` becomes a first table row holding the caption text. `th` and `colspan` are
  kept. No text is lost, but the table gains a row, so this is meaning-changing and fires the
  fallback.
- Word rows: see D.

**A7. Second round trip.** For all 59 bodies, export → load → export equals the first export,
byte for byte. The harness asserts this for every body.

**A8. Not tested** (absence is not a pass):
- Real stored bodies (Q-021).
- A real browser. All runs used jsdom 30 under Vitest, and clipboard paste used ProseMirror's
  `pasteHTML`, not a real paste event.
- NVDA, VoiceOver, keyboard-only use, and the toolbar (E2-E4). No toolbar was built.
- Email-client rendering in Outlook, Gmail or iOS Mail (T1).
- Bundle size of the editor route (T8). The editor isn't wired into a route yet.
- Google Docs and Outlook paste. Only the Word fixtures exist.
- The editor warnings for missing alt text and disallowed image hosts (B15, B16). Only "loads
  without blocking" was tested.
- Editing commands: only load, save and paste were run.

## B. What must survive

| # | Result | Evidence |
|---|---|---|
| B1 Text | **Pass** | Text identical in all 41 stored bodies, `&nbsp;` runs kept (S05), raw `&` kept (S19) |
| B2 Breaks, empty `<p>` | **Pass** | `<br />` kept (S06), empty paragraph runs kept (S07, L-rows) |
| B3 Bold, italic, underline | **Pass** (synonym swap, cosmetic) | L01-L03, S09, S21 identical after rule 4 |
| B4 Text colour | **Pass** | S09, S15 identical. Legacy `rgb(r,g,b)` is written back as `rgb(r, g, b)` (rule 3) |
| B5 Background colour | **Pass** | Serialised as `span[style="background-color"]`, not `<mark>`, and survives `filterXSS` (S15) |
| B6 Headings 1-6 | **Pass** | L05-L07, S02 (H3, H5, H6 load as themselves), S16, S21, S23 |
| B7 Alignment | **Pass** | L09-L11, S16 (heading, list item, table cell) |
| B8 Lists | **Pass** | L12, L13, S08 (depth 4, mixed), S20 (`start="4" type="a"` kept) |
| B9 `<p>` in `li`/`td` | **Pass** | Fixed on save: the single `<p>` is unwrapped (`legacy-html.ts`), so output matches legacy and there's no margin shift. Tested in `legacy-html.test.ts` |
| B10 Links | **Pass** | L14, S14: `href` byte-identical, `target` and `title=""` kept, no `rel` or `class` added |
| B11 `href` shapes | **Pass** | `{{link}}` kept with no `http://` added (S10); field inside a URL (S14, S23); `mailto:` (S14) |
| B12 Attachment links | **Pass** | S17 identical |
| B13 Fields | **Pass** | In body text, heading, list item, table cell, bold and coloured run, link text, `href` and `img[src]` (S05, S09, S10, S22, S23). `{{ name }}` is kept byte-identical (S19). In the editor they are `field` atom nodes (`legacy-html.test.ts`) |
| B14 Images | **Pass**, cosmetic change | `src` (http, `{{field}}`), `width`, `height`, `data-link` and the click-through link are kept. The `<div>` wrapper becomes `<p>` (S03, S04, S10) |
| B15 Image without alt | **Pass** (load), warning *not tested* | Legacy images have no `alt`. They load without blocking and without the fallback (S03, S04) |
| B16 Image host not allowed | **Pass** (load), warning *not tested* | The editor doesn't check hosts. Images from any host load (S03) |
| B17 Tables | **Pass** | L15-L17, S11 (20×20), S16, S22: cells, text and inline styles kept; no colgroup or `min-width` added |
| B18 `th`, `caption`, `colspan`/`rowspan` | **Partial** | `th` and `colspan` kept (S18). TipTap supports merged cells, so nothing is flattened. **`caption` is not supported**: its text becomes a first row, which fires the fallback with "1 table caption" |
| B19 Synthetic bodies | **Done** | S01-S23, all reported above |

## C. D-030 fallback

- **C1, C2.** The rule as built is: fire only when the A3 compare finds a *meaning-changing*
  difference. Cosmetic-only bodies (S01, S03, S04, S09, S10, S13) load normally.
  `compare.test.ts` checks that each meaning-changing B loss is caught: text, line break, bold,
  heading to paragraph, list nesting, `ol start`, `href`, image link, table cell, and a field in a
  link. It also checks that cosmetic diffs (colour, heading level, alignment, field spacing,
  `div`→`p`) don't fire.
- **C3. Officer phrases.** Each difference produces one: "1 table caption", "1 table cell",
  "2 links", "1 image link", "1 field", "bold formatting", "list structure or numbering",
  "heading "X" became normal text", "line breaks", "some text"; cosmetic ones are "2 text colours",
  "1 alignment", "1 blank line", "table borders, widths or spacing". For S18 the UI would show:
  **"1 table caption, 1 table cell"**. "Some text" is the vaguest phrase; S-031b should name the
  lost words.
- **C4. Detection in the product.** Run the same compare in the browser when a legacy message
  opens: load, save, `filterXSS` both sides, classify. `filterXSS` already runs in the browser in
  legacy. Cost in jsdom on this laptop: about 5-50 ms per body, **about 600 ms for the 20×20
  table (S11)**. That's an upper bound; a real browser should be faster but wasn't measured. To
  avoid running it on every open, the result can be stored with the body the first time.
- **C5. False positives:** 0. The one body that fires (S18) has a visible change: the caption
  becomes a table row.
- **C6. Provisional threshold:** 0 of 40 legacy-shaped bodies fire (L01-L18, S01-S17, S19-S23).
  S18 is the B18-type exception and can be named.

## D. Word paste

With `word-paste.ts`; legacy's expected result is the baseline.

| # | Result | Evidence |
|---|---|---|
| D1 Bold, italic, underline, H1/H2/H4, alignment, lists, links, simple tables | **Pass with one cosmetic gap** | Headings and both nested lists are identical. Bold, italic, underline, link and table differ only by legacy's extra trailing `<p></p>` (cosmetic). **Alignment is lost on a single-paragraph paste.** The clean-up step keeps `text-align` (`word-paste.test.ts`), but ProseMirror merges the first pasted block into the paragraph you paste into, and that paragraph's alignment wins. Multi-paragraph pastes keep it from the second block on. Fix in S-031b by closing the pasted slice (`transformPasted`) |
| D2 Strikethrough dropped | **Pass** | Text kept, strike removed (strike is off in the schema) |
| D3 Word styles stripped | **Pass** | No `mso-*`, classes, fonts, colours or `<o:p>` in the output (`word-paste.test.ts`). Without the clean-up step this fails: Word colours and cell styles get in |
| D4 Nested tables | **Pass** | Single-cell inner table: its text goes into the outer cell. Legacy joined it on one line ("test2.3.outer test2.3.inner"); TipTap puts it on two lines in the same cell (cosmetic, "line breaks added"). Other nested tables: only the inner table is kept, as legacy does. No cell text lost |
| D5 Merged cells | **Pass: all text kept, and the table is kept** | Correction to the checklist and to D-039's premise: **`tableMerged.txt` has no "test2.1"**. Cell test1.1 spans two rows (`rowspan="2"`), so the fixture has five cells, and legacy's expected string `RichTextPasting.test.ts:80` has all five texts. Legacy didn't lose text; it flattened the table into paragraphs. TipTap keeps it as a table with `rowspan`. The classifier reports "5 table cells" only because legacy's baseline has no table |

## E. Other exit criteria

| # | Result |
|---|---|
| E1 T3 property test | **Pass**: 500 random documents (headings, paragraphs, nested lists, tables with colspan, images with http, `{{field}}` and `cid:` sources, all marks, links with field and `mailto:` hrefs, field tokens, hard breaks) export HTML that `filterXSS` leaves unchanged after A4. Fixed seed, runs in CI |
| E2 Tab in and out | *Not tested*: no toolbar or browser run |
| E3 Toolbar names, `aria-pressed`, arrow keys | *Not tested*: no toolbar built |
| E4 Field announced as "field: name" | *Not tested*. The token is an atom `<span data-field>`, so S-031a can give it an accessible name |

## Findings for S-031a/S-031b

1. Port the Word clean-up as a real feature (it's here as `word-paste.ts`, with tests) and add
   Google Docs and Outlook fixtures. TipTap without it fails D1 and D3.
2. Close the pasted slice so a single pasted paragraph keeps its alignment (D1).
3. `<caption>`: add a caption node, or accept the fallback for those rare bodies (B18).
4. Image paragraphs: consider saving an image-only paragraph as `<div>` to match legacy spacing
   (S03, S04, S10). Check this in the side-by-side first.
5. Make "some text" in the drop list name the words lost.
6. Measure the C4 compare and the editor chunk size (T8) in a real browser.
7. Re-run this harness on the real bodies when Q-021 is answered: add them to `corpus.ts`.
