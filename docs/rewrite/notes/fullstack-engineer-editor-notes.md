# D-020 email editor: technical notes (fullstack-engineer)

Owner: fullstack-engineer. Input to `docs/rewrite/ux/editor-survey.md` (owned by ux-designer, who
merges these notes with credit). Disagreements go in the survey for the lead to decide.

Verification: Context7 was not available. Versions, licences and dates below are from the npm
registry and the GitHub API on **2026-10-15**. Anything I didn't check is marked *unverified*.

## 1. What the editor has to fit

- **Parity pipeline (F-23).** Whatever the editor outputs is stored as `body_html` and passes through
  the legacy templating + XSS allowlist at save and at send (`legacy/shared/src/templating/template-client.ts`,
  `xss-options.ts:33-108`). The allowlist keeps only: `span b strong i em u ins br p ul ol li h1-h6 a img
  div tbody table tr td th sup caption mark`, with `style` (default CSS whitelist + `white-space`) on most
  tags, `ol[start,type]`, `td[colspan,rowspan]`, `a[href,title,target]`,
  `img[src,alt,title,width,height,data-link]`. **Anything else the editor emits is stripped silently.**
  So the editor must produce HTML inside that set, or the allowlist must be widened on purpose (a
  parity change).
- **Legacy HTML must load.** Stored bodies come from legacy's custom draft-js converter
  (`legacy/frontend/src/components/common/rich-text-editor/utils/Converter.ts`, 836 lines). It emits:
  `<p>` blocks, `<span style="color/background…">` for inline styles, `<strong>/<em>/<ins>` style
  tags, nested `<ol>/<ul>`, tables with inline styles on `table/tr/td` (`TABLE_STYLE`, `Converter.ts:401-447`),
  `<img>` wrapped in `<a href>` when it has a link (`data-link`, `Converter.ts:228-244`), and `<br />`
  for soft breaks. Word-paste fixtures exist (`.../test-utils/htmlFromWord/*.txt`). These are our
  first import test corpus.
- **`{{variable}}` in text, in `href` and in `img[src]`** (keyword allowed raw there; `xss-options.ts:83-94`).
- **Server-side allowed image hosts** (D-006). The editor can warn, but the server decides.
- **No AGPL in our bundle** (D-021).

## 2. Technical criteria and how to test them

| # | Criterion | Test |
|---|---|---|
| T1 | **Email-client-safe output**: tables + inline styles, no CSS classes, no flex/grid, no `<style>` dependence, images with `width`/`height` | Render output through our theme into Litmus/Email on Acid or (cheaper) a manual check in Outlook desktop, Gmail web and iOS Mail for 10 fixtures |
| T2 | **Legacy HTML import is lossless** for the corpus | Load each stored legacy body, export, run both through the templating pipeline, byte-compare (or a normalised-DOM compare with a reviewed diff list) |
| T3 | **Output stays inside the XSS allowlist** | Property test: random editor documents -> export -> `filterXSS` must be a no-op |
| T4 | **Variable nodes**: atomic `{{name}}` node in text; variables accepted in link `href` and image `src`; unknown-field state | Unit tests on the node's parse/serialise; serialises to exactly `{{name}}` |
| T5 | **Testability**: headless (jsdom) editing commands and HTML serialisation in Vitest | Editor API callable without a real browser |
| T6 | **Licence** MIT/BSD/Apache only; no SaaS dependency | Check package metadata + repo LICENSE |
| T7 | **Maintenance**: release in the last 3 months, active repo | npm `time`, GitHub `pushed_at` |
| T8 | **Bundle size** of the editor route (lazy-loaded; officers only) | Vite build report; budget ~250 kB gz for the editor chunk (proposal) |
| T9 | **Extensibility**: custom nodes/marks for variables, allowlist-shaped schema, paste rules | Prototype the variable node in under a day |

## 3. Candidates

| Candidate | Version / date | Licence | Model | Fit |
|---|---|---|---|---|
| **TipTap 3** (`@tiptap/core`, `@tiptap/react`, `@tiptap/extension-table`) | 3.32.0, 2026-10-13 | MIT (core and the open extensions; some extensions and the collab cloud are paid, *unverified which*) | ProseMirror document; `getHTML()`, `generateHTML` on the server via `@tiptap/html` | **Best fit.** The schema can be shaped to the XSS allowlist. Custom `Variable` node (inline atom). Table extension exists. Needs custom extensions to keep `style` attributes (colour, background, alignment, table/cell styles) that legacy HTML carries, or they're dropped on load (T2 risk). Headless and testable in jsdom. |
| **Maily** (`@maily-to/core`, `@maily-to/render`) | 0.3.7, 2026-02-03; repo pushed 2026-10-14 | MIT (GitHub API; npm metadata has no licence field) | TipTap-based block editor, stores JSON, renders email HTML with its own renderer | Good email output and variable support out of the box, but pre-1.0, a single-maintainer project, a 4.2 MB unpacked package with Tailwind inside, and **its own block model**: legacy HTML import is not a goal of the project (T2 likely fails without heavy work). |
| **React Email editor** (`@react-email/editor`) | 1.7.13, 2026-10-14 | MIT (repo LICENSE.md) | TipTap-based (deps: `@tiptap/core`, `@tiptap/html`, mention, link…), output via React Email components | Worth a spike: maintained by Resend, actively released, email-safe rendering. No table extension in its dependency list (*check*). Same TipTap legacy-import caveats. |
| **useSend editor** (`reference/usesend/packages/email-editor`) | TipTap 2 + `jsx-email` renderer | Repo is **AGPL-3.0** (package.json says ISC; treat as AGPL) | JSON -> server-side render | **Excluded** (D-021). Pattern noted: store editor JSON, render HTML at send. Variable node with a fallback attribute. |
| **Lexical** (`lexical`, `@lexical/react`) | 0.52.0, 2026-09-28 | MIT | Own document model; HTML import/export via `@lexical/html` | Solid and maintained (Meta), but pre-1.0, with a thinner email ecosystem and no table-to-email story. More custom work than TipTap for the same result. |
| **Unlayer** (`react-email-editor`) | 2.1.3, 2026-10-04 | MIT wrapper only | Loads the proprietary editor from `https://editor.unlayer.com/embed.js` at runtime (seen in the package's `dist/index.mjs`) | **Reject**: third-party SaaS script in a government officer app (CSP, data residency, paid tiers, availability). |
| **GrapesJS + MJML** (`grapesjs`, `grapesjs-mjml`, `mjml`) | 0.23.8 (2026-10-15), 1.0.8, mjml 5.4.1 | BSD-3 / BSD-3 / MIT | Drag-and-drop page builder; MJML compiles to email HTML | Great email output, but a builder, not a rich-text editor: a big UX shift for officers, legacy HTML doesn't import into MJML, and the output (MJML tables) falls outside the legacy allowlist (would need widening). Heavy bundle. |
| **Easy Email** (`easy-email-editor`, `easy-email-core`) | 4.17.1, 2026-06-10 | MIT | MJML-based drag-and-drop | Peer-depends on React ^18.2 (we use 19) and `mjml-browser` ^4. Same builder and legacy-import issues as GrapesJS. Reject. |
| **React Email** (`@react-email/components`, `render`) | 1.0.12 / 2.1.0 | MIT | Rendering library, not an editor | Useful as the **renderer** if we choose a JSON model (like useSend/Maily). Not a candidate editor by itself. |

### 3.1 Answers to ux-designer's "things to confirm" (checked 2026-10-15)

| Question | Answer |
|---|---|
| TipTap core/table licence vs paid Pro | All `@tiptap/*` packages on public npm are MIT at 3.32.0, including the table extension and the formerly-Pro ones (`extension-drag-handle`, `unique-id`, `details`, `table-of-contents`, `file-handler`, `emoji`, `mathematics`, `invisible-characters`). The paid parts (collaboration cloud, AI, document conversion) come from a private registry and we need none of them. *That part was not checked in detail.* |
| Maily licence and tables | MIT (GitHub API). **No table extension** among its dependencies (`@maily-to/core` 0.3.7). Legacy bodies with tables would lose them. |
| Lexical a11y claims | *Unverified.* Not checkable from package metadata. Needs a hands-on screen-reader test in the spike if Lexical stays in the running. |
| Unlayer licence, hosted script | The npm wrapper is MIT, but at runtime it loads the proprietary editor from `https://editor.unlayer.com/embed.js` (found in `react-email-editor@2.1.3` `dist/index.mjs`). Third-party hosted script, so CSP and data-residency issues. Reject. |
| Easy Email maintenance | Last release 4.17.1 on 2026-06-10; repo pushed 2026-08-13, not archived. Peer-depends on React ^18.2 (we use 19). |
| React Email visual editor? | **Yes**: `@react-email/editor` 1.7.13 (MIT, 2026-10-14), described as "A rich text editor for editing and building email templates". It's TipTap-based. **No table extension** among its dependencies. |

**TipTap vs Lexical on T1-T7:** TipTap wins on T2 (ProseMirror's schema-driven HTML parsing lets us
mirror the allowlist and keep `style` attributes with extensions), T3, T4 (mention/atom node
patterns are mature), T5 (`@tiptap/html` serialises headlessly on the server) and T9 (the largest
extension ecosystem, including tables). Lexical ties on T6, T7 and T8. **Technical pick: TipTap.**

On Tab (ux §5): ProseMirror doesn't trap Tab by default. Only list indent binds it. We keep Tab for
indent inside lists only, and Tab elsewhere leaves the editor. That's testable in Playwright.

## 4. Recommendation (technical side)

**TipTap 3, storing HTML (not JSON)**, with a schema constrained to the legacy XSS allowlist:
- Custom extensions: `Variable` (inline atom serialising to `{{key}}`), a style-preserving
  `TextStyle`/`Color`/`Highlight` set that keeps legacy `span[style]`, table/cell styles, `ol[start,type]`,
  and image-with-link.
- **Store HTML**, because the parity pipeline, the API (transactional bodies are HTML) and migrated
  campaigns are all HTML. Storing editor JSON (useSend, Maily) would need a second rendering path and a
  legacy-HTML-to-JSON migration.
- Spike before locking (2-3 days): the T2 import corpus (legacy Word-paste fixtures + ~20 real stored
  bodies from staging) plus T3 allowlist property test. If T2 loss is unacceptable, fall back to a
  "this message was made in the old editor; edit as HTML or start fresh" mode for those bodies.
- Second choice: `@react-email/editor` if its table support and HTML round-trip pass the same spike.

## 5. Open points for ux-designer

- Fallback values (`{{name|there}}`) are a templating syntax change (see `fullstack-engineer-reviews.md`
  FE-3). The editor's Variable node can carry a `fallback` attribute either way.
- Word paste: TipTap's paste handling differs from legacy's `RichTextPasting.ts`. The Word fixtures
  above become regression tests.
