# S-031s editor spike: officer acceptance checklist (UX-7)

Owner: ux-designer. Input to fullstack-engineer's S-031s report
(`docs/rewrite/notes/fullstack-engineer-s031s-spike-report.md`); reviewed against this file in UX-8.
Basis: `editor-survey.md` §2 (U1-U9), §5 exit criteria, §6 / D-030; `accessibility.md`.
Status: **closed.** TipTap 3 accepted (D-042). After D-043 (no legacy messages are migrated or
opened in the editor), sections B and C and verdict conditions 2, 4 and 6 are kept for the record
only. Still live: A7 (re-save stability), D (Word paste), E (T3, keyboard and screen reader) and
verdict conditions 1, 3, 5 and 7.

The question for officers is simple: **if I reopen an old message, or paste from Word, will citizens
receive what I meant to send?** Every item below is a yes/no the report must answer with evidence.

## A. How the report must present results

| # | The report must include |
|---|---|
| A1 | **Two corpora, never mixed.** Each row is labelled either *stored body: load → export* (U9, T2) or *Word paste* (U2). They are different tests. |
| A2 | **Stored-body corpus.** Until Q-021 is answered, seed it with legacy's own stored shape: the expected strings in `legacy/frontend/src/components/common/rich-text-editor/tests/RichTextPasting.test.ts:62-81` (these are exactly what legacy's `Converter.convertToHTML` saves), plus the synthetic bodies in B19. Word-paste corpus: the `.txt` fixtures in `test-utils/htmlFromWord/`. |
| A3 | **Pipeline.** The compare is: stored HTML vs (load into TipTap → `getHTML()` → legacy `filterXSS` with `XSS_EMAIL_OPTION`, `legacy/shared/src/templating/xss-options.ts:34-108`). Comparing before `filterXSS` hides attributes the sanitiser later strips. |
| A4 | **Normalisation rules, listed in one place** (whitespace, attribute order, `style` declaration order, self-closing tags, tag synonyms in B3). A reviewer must see what "identical" hides. Nothing else may be normalised away silently. |
| A5 | **Summary table**, one row per body: id, corpus, class (*identical* / *cosmetic* / *meaning-changing*), fires D-030 fallback (yes/no), officer-readable drop list (C3). Totals at the bottom. |
| A6 | **For every non-identical row:** input HTML, output HTML, and a rendered side-by-side. One static HTML file with old and new rendered next to each other is enough (link it from the report). I review from that file, so it must render without a build step. |
| A7 | **Second round-trip:** export → load → export again equals the first export, for every body. An officer who saves twice without editing must not see the message drift. |
| A8 | **Scope statement:** what the spike did not test (e.g. NVDA run, Outlook rendering). Anything not tested is reported as *not tested*, never left blank, so absence isn't read as pass. |

## B. What must survive (stored body load → export unless marked)

"Class if lost" is what a difference counts as. *Meaning-changing* means a citizen could receive
different words, a different link, a missing field or a missing table cell. *Cosmetic* means the
same message looks slightly different; cosmetic diffs are listed but never trigger the fallback.

| # | Item | Legacy source | Pass when | Class if lost or changed |
|---|---|---|---|---|
| B1 | All text, character for character, in the same order, including `&nbsp;` runs (legacy turns a Tab into four `&nbsp;`) | `Converter.ts:271, 486-487` | Text content identical after A4 normalisation | Meaning-changing |
| B2 | Paragraph breaks and soft breaks (`<br />`), and empty `<p></p>` used as spacing | `Converter.ts:271`; test strings end in `<p></p>` | Same number of blocks and `<br>`; empty paragraphs kept | Breaks lost: meaning-changing (lines run together). Empty-paragraph count changed: cosmetic |
| B3 | Bold, italic, underline. Legacy stores `<b>`, `<i>`, `<u>` | `Converter.ts:55-59` | Each run keeps its style. `<b>`→`<strong>`, `<i>`→`<em>`, `<u>`→`<ins>`/`<u>` are allowed synonyms (all in the allowlist, `xss-options.ts:37-42`) | Style lost: meaning-changing (officers use bold for dates, deadlines, warnings). Synonym swap: cosmetic, listed in A4 |
| B4 | Text colour: `<span style="color: …">` from the 12-colour palette | `RichTextEditor.tsx:71-87`, `Converter.ts:86-98, 793-796` | Same colour on the same run | Cosmetic, but **must be listed** in the drop list (officers use red for warnings) |
| B5 | Background colour: `<span style="background-color: …">`. Must **not** be serialised as `<mark style>`: the allowlist gives `mark` no attributes, so the colour would be stripped at save | `Converter.ts:90-91, 796`; `xss-options.ts:72` | Output uses `span[style]`, colour present after `filterXSS` | Cosmetic, listed |
| B6 | Headings H1, H2, H4 (toolbar) and H3, H5, H6 (converter accepts them from older or pasted bodies) | `RichTextEditor.tsx:67-70`; `Converter.ts:41-53, 491-502` | Same heading level. H3/H5/H6 load as themselves, not as paragraphs | Level changed between headings: cosmetic. Heading → paragraph: meaning-changing (structure and screen-reader navigation lost) |
| B7 | Alignment: `style="text-align: …"` on `p`, `h1-h6`, `li`, `td` (left, centre, right, justify). Legacy only ever emits `text-align` as a block style | `Converter.ts:429-438` | Same alignment on the same block | Cosmetic, listed. Other block styles (not produced by legacy) are not a regression |
| B8 | Lists: `ul`/`ol`, nested to depth 4, mixed types, an `<li>` holding text then a nested list. `ol[start,type]` if present | `RichTextEditor.tsx:47`; `Converter.ts:318-388`; test strings `:74-75`; `xss-options.ts:46` | Same nesting, item count, order and list type; `start`/`type` kept | Item lost, reordered or un-nested: meaning-changing. Numbering style changed: meaning-changing if `start` is lost (step "4" becomes "1"), otherwise cosmetic |
| B9 | `<p>` wrapping inside `li` and `td` on export (TipTap default) | n/a | Rendered side-by-side (A6) shows no visible spacing shift | Cosmetic if no visible shift; otherwise fail, fix in S-031b |
| B10 | Links: text and `href` exact; attributes only `href`, `title`, `target` (`target="_blank"` is legacy default). No extra attributes such as `rel` or `class` that `filterXSS` would strip or the compare would flag | `RichTextEditor.tsx:99-124`; `Converter.ts:670-694`; `xss-options.ts:54` | `href` byte-identical; link covers the same text | `href` or linked text changed: meaning-changing. `target`/`title` dropped: cosmetic, listed |
| B11 | Three `href` shapes: whole-value field `{{link}}` (the only shape the keyword regex keeps unescaped), field inside a URL `https://go.gov.sg/appt/{{id}}`, and `mailto:` | `RichTextEditor.tsx:52, 110`; `xss-options.ts:14, 83-85` | Each shape byte-identical after `filterXSS`; braces not percent-encoded; no `http://` prepended to `{{link}}` | Meaning-changing (wrong or broken link per recipient) |
| B12 | Inline attachment links: plain `<a href>` to the attachment URL; no special node | `controls/InlineAttachmentControl.tsx:130-135` | Same as B10 | Meaning-changing |
| B13 | Fields `{{name}}` in body text, headings, list items, table cells, bold/coloured runs, link text, `href` and `img[src]` | `decorators/VariableDecorator.tsx`; `xss-options.ts:83-91` | Every field present, unescaped, in the same place. In the editor it shows as a field token (T4) | Field lost, split, escaped or turned into plain text that no longer substitutes: meaning-changing. `{{ name }}` → `{{name}}`: cosmetic, **must be reported** |
| B14 | Images: legacy stores `<div><img src height="auto" width="100%" data-link=""/></div>`, or wraps the image in `<a href>` when it has a click-through link. **Legacy images have no `alt`** | `controls/ImageControl.tsx:93, 245-252`; `Converter.ts:41-44, 228-245, 696-711` | `src` byte-identical (http(s), `{{field}}`, `cid:`); width/height kept; click-through link kept | Image or `src` lost: meaning-changing. Click-through link lost: meaning-changing. `height="auto"` or `data-link=""` dropped: cosmetic if render unchanged |
| B15 | Image without alt text loads normally and shows the editor's missing-alt warning; it does **not** block load or fire the fallback | `accessibility.md` (editor warns on missing alt) | Loads; warning visible | Blocking or fallback here: fail (every legacy image would trigger it) |
| B16 | Image from a host not on the allowed list still loads in the editor; the server decides at save/send (D-006) | `xss-options.ts:152-176` | Image visible in editor, host warning shown | Image silently removed: meaning-changing |
| B17 | Tables: same rows, columns and cell text; inline styles on `table`, `tr`, `td` (border, collapse, min-width, padding, computed `width: NN.NNN%`) | `Converter.ts:71-84, 390-427, 440-448`; test strings `:77-79` | Cell count and cell text identical; styles kept | Cell, row, column or cell text lost or moved: meaning-changing. Border colour/padding/width changed: cosmetic, listed |
| B18 | Table parts legacy's editor never produces but the allowlist permits: `th`, `caption`, `td[colspan,rowspan]` | `xss-options.ts:66-71` | Load, not stripped | Content lost: meaning-changing. Merged cells flattened with content kept: cosmetic, listed as "merged cells split" (D-039; merge/split editing was later brought into MVP by D-047, so merges should be kept) |
| B19 | Synthetic stored bodies the test strings don't cover (add to the corpus): bare text not wrapped in `<p>`; H3/H5/H6; image with and without click-through link; `&nbsp;` runs; `<br />` inside a paragraph; runs of empty `<p></p>`; depth-4 mixed list; colour + bold + field in one run; field in `href` and `img[src]`; a 20×20 table; `<sup>`; a `<div>` wrapper with text | `Converter.ts:41-53, 228-245, 486-487, 826-831`; `xss-options.ts:64, 70` | Each one reported per A5-A7 | per items above |

## C. When the D-030 read-only fallback fires

| # | Rule |
|---|---|
| C1 | **Fires** when the A3 compare of a stored body differs in **any item classed meaning-changing** in B. That message opens read-only with "Some formatting from the old editor can't be edited here" and "Copy into a new message". |
| C2 | **Never fires** for cosmetic-only diffs. Those load into the normal editor. The cosmetic list is still recorded so the report can show it, but officers aren't interrupted. |
| C3 | **Every lossy case must be nameable in officer language** before the officer confirms the copy, e.g. "1 table cell", "2 text colours", "1 image link", "1 field in a link". The report lists, per lossy body, the exact phrases the UI would show. A drop the code can detect but can't name is a fail. |
| C4 | **Detection is in the product, not just the spike.** The report states how the app will detect C1 at load time (same compare as A3, run in the browser or on the server) and its cost on a 20×20-table body. |
| C5 | **False positives reported:** how many bodies would open read-only although the side-by-side shows no visible difference. Target: 0. |
| C6 | **Provisional threshold (Q-021):** bodies in legacy's own saved shape (A2 test strings and the B19 bodies built from `Converter.ts` output) must import **with no fallback: 0 of N**. Legacy parses every body with `convertFromHTML` on load and regenerates it with `convertToHTML` on every change (`RichTextEditor.tsx:156-160, 498-508`), so any body saved from the legacy editor should look like these; any fallback here means real officers will hit it routinely. Fallback is acceptable only for B18-type bodies the old editor couldn't produce, and only with C3 naming. Revisit when real bodies arrive. |

## D. Word paste (U2, exit criterion 4)

| # | Item | Legacy source | Pass when |
|---|---|---|---|
| D1 | Bold, italic, underline, H1/H2/H4, alignment (right/centre/justify), nested lists, links, simple tables from the `.txt` fixtures | `tests/RichTextPasting.test.ts:20-81` | Same result as legacy's expected string, allowing B3/B9 cosmetic differences |
| D2 | Strikethrough is dropped (legacy behaviour; not in the toolbar) | `RichTextPasting.test.ts:45, 66` | Text kept, strike removed. Either way, reported |
| D3 | Word fonts, sizes, `mso-*` styles, classes and comments are stripped; output passes `filterXSS` unchanged (T3) | `RichTextPasting.ts` | No foreign attributes in output |
| D4 | Nested tables: legacy unwraps a single-cell nested table and renders only the inner table otherwise | `RichTextPasting.test.ts:57-58, 78-79` | Report what TipTap does; **no cell text lost** |
| D5 | Merged-cell table: legacy flattens it into paragraphs, keeping all five cell texts (`tableMerged.txt` has `rowspan="2"` on test1.1 and no "test2.1"; corrected in UX-8, it was wrongly stated here as lost text). The new editor must not lose text (D-039). Since D-047 (merge/split in MVP) it should keep the merge, as the spike already does | `RichTextPasting.test.ts:59, 80`; `test-utils/htmlFromWord/tableMerged.txt` | All cell text present |

## E. Also in the spike exit criteria (report or mark *not tested*)

| # | Item | Pass when |
|---|---|---|
| E1 | T3: random editor documents → export → `filterXSS` is a no-op | Property test result and run count |
| E2 | U7: Tab moves into and out of the editor (Tab inside a list item may indent; elsewhere it leaves). Fixes legacy's Tab trap, `RichTextEditor.tsx:203-238` | Keyboard-only run described |
| E3 | U7: toolbar buttons have accessible names and `aria-pressed` state; arrow keys move within the toolbar | Names listed |
| E4 | U7: a field token is announced as "field: name" (NVDA and VoiceOver, or *not tested*) | Transcript or *not tested* |

## Verdict (UX-8, 2026-10-16)

Reviewed: `docs/rewrite/notes/fullstack-engineer-s031s-spike-report.md` (commit 1ef633e), with
code in `apps/web/src/editor/` (7de69c5). I read the side-by-side file's HTML but can't render
it. The one visual question, image spacing in rows S03, S04 and S10, was settled from the email
theme instead (see 3 below).

**Recommendation: accept TipTap 3 (D-020 stands). Provisional on Q-021, with the conditions
below.** For officers, every legacy-shaped body (40 of 40) opens in the normal editor with no
lost words, links, fields, list items or table cells, and saving twice doesn't change anything.
The one fallback case (S18 `<caption>`) is a shape the old editor never produced, and the
fallback names what it drops.

| Item | Result | Note |
|---|---|---|
| A1-A5, A7, A8 | Pass | Corpora kept separate, A3 runs after `filterXSS`, 6 normalisation rules listed, 59 of 59 stable on a second save, gaps listed |
| A6 | Pass | Static file present; rendering not checked by me (see above) |
| B1-B13, B17 | Pass | B3 and B4 differ only by the synonyms and spacing in A4 rules 3-4. B9 fixed on save rather than left as a cosmetic diff |
| B14 | Pass, cosmetic | Image `<div>` becomes `<p>`: possible extra margin around every legacy image. Condition 3 |
| B15, B16 | Pass on load; warnings not tested | Missing-alt and image-host warnings move to S-031a |
| B18 | Partial, accepted | `th` and `colspan` kept; `caption` becomes a row and fires the fallback, named "1 table caption, 1 table cell". Acceptable for MVP |
| B19 | Pass | S01-S23 |
| C1, C2, C5, C6 | Pass | Fires only on meaning-changing diffs; 0 false positives; 0 of 40 legacy-shaped bodies fire |
| C3 | Pass, one follow-up | "some text" is too vague for an officer to act on. Condition 4 |
| C4 | Pass | Same compare in the browser on open, about 600 ms for 20×20 in jsdom; cache the result per body |
| D1 | Pass, one gap | A single-paragraph paste loses its alignment. Condition 5 |
| D2-D4 | Pass | |
| D5 | Pass | Table, merges and all text kept. The checklist premise was wrong (corrected above); D-039 still holds, and D-047 makes keeping the merge the target |
| E1 | Pass | 500 random documents, fixed seed, in CI |
| E2-E4 | Not tested | No toolbar built. Condition 1 |

Spike exit criteria (`editor-survey.md` §5): 1 (T2) met provisionally, 2 (T3) met, 3 (U7) **not
tested**, 4 (U2) met with one gap.

Conditions (backlog changes are proposed to PM):
1. **S-031a definition of done includes E2-E4** in a real browser with NVDA and VoiceOver. The
   toolbar is ours and ProseMirror only binds Tab in lists, so the risk is low. If the field
   token can't be announced or Tab can't leave the editor, reopen D-020 (runner-up Lexical).
2. **Re-run the harness on real bodies** when Q-021 is answered. Any fallback on a real
   legacy-editor body reopens this verdict.
3. **S-031b: save an image-only paragraph as `<div>`**, as legacy does. Settled without a browser
   check: the legacy email theme gives `p` a 16px top and bottom margin and `div` none
   (`legacy/shared/src/theme/email-theme.mustache:111-113`), so `div`→`p` adds up to 32px around
   every image in sent mail. Many campaigns open with an agency logo, so this shift would look like
   a bug to officers (U9). Now in S-031b's AC.
4. **S-031b: drop list names the lost words** instead of "some text", with one line per
   change that describes the change. For example, S18 shows one line, "The table caption "Fees"
   becomes the first row of the table", not "1 table caption, 1 table cell"
   (`wireframes/01-create-and-send.html` frame 8).
5. **S-031b: a single pasted paragraph keeps its alignment** (close the pasted slice).
6. **S-031b: `<caption>`** stays a fallback case for MVP. Add a caption node only if Q-021 data
   shows real bodies use it.
7. **S-031a: measure** the C4 compare and the editor chunk (T8) in a real browser.
