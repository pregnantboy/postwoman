# Email editor survey (D-020)

Owners: ux-designer (officer-facing criteria, §2-§3) and fullstack-engineer (technical criteria,
§4, merged from `docs/rewrite/notes/fullstack-engineer-editor-notes.md` with credit). PM decides.
Status: **decided (D-020): TipTap 3, storing HTML, with our own toolbar. Accepted after the S-031s
spike (D-042, 2026-10-16).** No legacy messages are migrated or opened in the editor (D-043), so
legacy import (U9, T2) and the D-030 fallback (§6) no longer apply. Word paste stays in scope.
Spike result in §5; item-by-item verdict in `editor-spike-checklist.md`.

Verification: versions, licences and dates were checked by fullstack-engineer on the npm registry
and GitHub API on 2026-10-15. ux-designer had no web access; officer ratings come from the
products' interaction models and the local code in `reference/usesend`.

## 1. What the editor has to do

Postwoman is email only (D-015), so the editor is the heart of the product. Officers write
letter-like messages: a greeting with fields, paragraphs, sometimes a table of appointment
details, a link, an agency signature. They often paste from Word or Outlook. They are not
designing marketing newsletters.

What legacy does today (`legacy/frontend/src/components/common/rich-text-editor/`):

| Capability | Legacy evidence |
|---|---|
| Toolbar: bold, italic, underline, colour, Normal/H1/H2/H4, alignment, lists (depth 4), link, image | `RichTextEditor.tsx:53-99` |
| Tables and inline file attachments as custom buttons | `RichTextEditor.tsx:127-130`, `controls/TableControl.tsx`, `controls/InlineAttachmentControl.tsx` |
| `{{field}}` highlighting | `decorators/VariableDecorator.tsx`, `RichTextEditor.tsx:52` |
| Links whose target is a field are kept as is; other links get `http://` added | `RichTextEditor.tsx:104-123` |
| Images by URL only (no upload), allowed hosts checked in the browser | `controls/ImageControl.tsx`, `utils/image.ts`, `locales/en/messages.po:89-90` |
| Word paste with custom HTML handling; fixtures for merged and nested tables | `RichTextPasting.ts`, `test-utils/htmlFromWord/*.txt` |
| Stores and reloads **HTML** through a custom 836-line draft-js converter | `utils/Converter.ts`, `RichTextEditor.tsx:156-160, 502-509` |
| Tab key inserts a tab character (keyboard can't leave the editor with Tab) | `RichTextEditor.tsx:203-224, 229-238` |
| Output passes the templating XSS allowlist at save and send; anything else is stripped silently | `legacy/shared/src/templating/xss-options.ts:33-108` (FE notes §1) |

The Tab row is an accessibility failure (WCAG 2.1.2, `accessibility.md`). The replacement must not
repeat it.

## 2. Officer-facing criteria (ux-designer)

| # | Criterion | Why it matters for officers |
|---|---|---|
| U1 | **Document-style editing** with a visible toolbar (Word/Outlook mental model), not a drag-and-drop page builder or slash commands only | Non-technical users under time pressure; less to learn means fewer mistakes |
| U2 | **Paste from Word/Outlook** keeps headings, bold, lists, links and tables; strips fonts and junk | Most content starts in Word (legacy built custom paste handling for this) |
| U3 | **Fields**: insert from a list of the recipients' columns, highlighted as tokens, unknown fields flagged, optional fallback | Core of personalisation; prevents wrong content (UX-1 #12) |
| U4 | **Links containing fields**, e.g. `https://go.gov.sg/appt/{{id}}` | Legacy supports it (`RichTextEditor.tsx:104-123`); agencies rely on per-recipient links |
| U5 | **Images by URL** from allowed hosts, with a prompt for alt text | Legacy parity, plus accessible emails |
| U6 | **Tables**, including those pasted from Word | Appointment and payment details are tabular |
| U7 | **Keyboard and screen reader**: toolbar reachable and operable by keyboard, Tab leaves the editor, formatting announced, fields readable | WCAG 2.2 AA (`accessibility.md`); officers include assistive tech users |
| U8 | **Preview fidelity**: what the officer sees is close to what citizens receive in Outlook and Gmail | Wrong-looking emails are a content mistake |
| U9 | **Saved messages reopen unchanged**: a Postwoman message saved, reopened and duplicated (F-13) looks the same. *Originally "legacy templates open unchanged"; legacy import dropped by D-043.* | Officers reuse past campaigns; a reformatted message looks like a bug |

## 3. Candidates: officer-facing assessment

Ratings: ● good, ◐ workable with our own work, ○ poor.

| Candidate | Kind | U1 | U2 | U3 | U4 | U5 | U6 | U7 | U8 | U9 | Officer notes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **TipTap 3** | Headless rich-text framework (ProseMirror); we build the UI | ● | ◐ | ● | ● | ◐ | ● | ◐ | ◐ | ◐ | We own the toolbar, so it can be SGDS-styled and accessible. Fields via a custom inline node. Table extension exists. Word paste needs our clean-up rules. |
| **React Email editor** (`@react-email/editor`) | TipTap-based email editor | ◐ | ◐ | ● | ◐ | ◐ | ○ | ◐ | ● | ◐ | Same engine as TipTap with email-safe rendering. No table extension (FE notes §3.1), so legacy tables would be lost. |
| **Maily** (maily.to) | TipTap-based block editor + email renderer | ◐ | ◐ | ● | ◐ | ◐ | ○ | ◐ | ● | ○ | Notion-style blocks and slash menu: unfamiliar for Word users. Variables with fallback built in. No table extension (FE notes §3.1); own block model, so legacy HTML would need conversion. |
| **useSend editor** (`reference/usesend/packages/email-editor`) | TipTap 2 + jsx-email renderer | ◐ | ◐ | ● | ◐ | ◐ | ○ | ◐ | ● | ○ | **Study only:** D-021 records the repo as AGPL-3.0, while its `package.json` says ISC; treat as AGPL. Main interaction is a slash menu (`extensions/SlashCommand.tsx:82-285`) and a bubble menu, with no fixed toolbar. Its variable node with a fallback popover (`nodes/variable.tsx:169-240`) is the best field interaction I've seen; we borrow the pattern. No tables (`package.json:38-62`). |
| **Lexical** | Rich-text framework; we build the UI | ● | ◐ | ● | ● | ◐ | ● | ◐ | ◐ | ◐ | Same officer outcome as TipTap if we build the same toolbar. Its accessibility claims are unverified and need a hands-on screen-reader test (FE notes §3.1). |
| **Unlayer** (`react-email-editor`) | Hosted drag-and-drop builder | ○ | ◐ | ◐ | ◐ | ● | ◐ | ○ | ● | ○ | Page-builder model: heavy for officers writing a letter. Drag-and-drop is hard to make accessible (WCAG 2.5.7). Legacy HTML would land in a raw HTML block. |
| **GrapesJS + MJML** | Open-source page builder | ○ | ○ | ◐ | ◐ | ● | ◐ | ○ | ● | ○ | Most learning for officers; style panels. |
| **Easy Email** | MJML drag-and-drop builder | ○ | ○ | ◐ | ◐ | ● | ◐ | ○ | ● | ○ | Same builder model. |
| **React Email** (components) | Renderer library, not an editor | n/a | n/a | n/a | n/a | n/a | n/a | n/a | ● | n/a | Possible renderer only. |

Reading the table:
- **Builders (Unlayer, GrapesJS, Easy Email) fail U1 and U7.** They solve layout design, which
  officers don't need, and make the common case (type a letter, paste from Word) harder.
- **Block editors (Maily, useSend) miss tables (U6) and lean on slash commands (U1).** Their
  field-with-fallback interaction is worth copying as a pattern.
- **Frameworks (TipTap, Lexical) score best for officers** because we design the UI ourselves.

## 4. Technical assessment (fullstack-engineer)

Summarised from `docs/rewrite/notes/fullstack-engineer-editor-notes.md` (criteria §2, confirmed
facts §3.1); see that file for the test method behind each criterion.

| # | Criterion |
|---|---|
| T1 | Email-client-safe output (tables, inline styles, no classes or flex/grid, sized images) |
| T2 | Legacy HTML import is lossless for the corpus (Word fixtures + ~20 stored bodies). *Stored-body import dropped by D-043; the re-save stability part stays* |
| T3 | Output stays inside the legacy XSS allowlist (`xss-options.ts:33-108`) |
| T4 | Variable node serialises to exactly `{{name}}`; variables allowed in `href` and `img[src]` |
| T5 | Headless testability in jsdom (Vitest) |
| T6 | Licence MIT/BSD/Apache only; no SaaS dependency |
| T7 | Maintenance: release in the last 3 months, active repo |
| T8 | Editor chunk budget about 250 kB gz (proposal) |
| T9 | Extensibility: custom nodes/marks, allowlist-shaped schema, paste rules |

| Candidate | Version / date | Licence | Technical verdict |
|---|---|---|---|
| **TipTap 3** | 3.32.0, 2026-10-13 | MIT: every `@tiptap/*` package on public npm, including tables and the formerly Pro extensions. Paid parts (cloud collaboration, AI, conversion) come from a private registry and aren't needed. | **Best fit.** Schema can be shaped to the allowlist; custom Variable node; table extension; testable headless. Needs style-preserving extensions for legacy `span[style]`, table/cell styles, `ol[start,type]` and image-with-link, or they're lost on load (T2 risk). |
| **React Email editor** | 1.7.13, 2026-10-14 | MIT | Maintained by Resend, email-safe rendering, but **no table extension** (confirmed). Same TipTap import caveats. |
| **Maily** | 0.3.7, 2026-02-03 | MIT (GitHub; no npm licence field) | Pre-1.0, single maintainer, 4.2 MB package with Tailwind, own block model; legacy import not a project goal. |
| **useSend editor** | TipTap 2 + jsx-email | AGPL-3.0 (repo) | **Excluded** (D-021). Pattern noted: JSON stored, HTML rendered at send. |
| **Lexical** | 0.52.0, 2026-09-28 | MIT | **Runner-up.** Viable, pre-1.0, thinner email ecosystem. Against TipTap: TipTap wins on legacy HTML import, the allowlist-shaped schema, Variable nodes, headless server serialisation and extensions; they tie on licence, maintenance and bundle size. |
| **Unlayer** | 2.1.3, 2026-10-04 | MIT wrapper only | **Rejected:** loads the proprietary editor from `editor.unlayer.com/embed.js` at runtime (third-party script in a government app: CSP, data residency, paid tiers). |
| **GrapesJS + MJML** | 0.23.8 / 1.0.8 / mjml 5.4.1 | BSD-3 / MIT | **Rejected:** builder; MJML output falls outside the allowlist; legacy HTML doesn't import. |
| **Easy Email** | 4.17.1, 2026-06-10 (not archived) | MIT | **Rejected:** peer-depends on React ^18.2 (we use 19); builder; same import issues. |
| **React Email** (components) | 1.0.12 / 2.1.0 | MIT | Renderer only; relevant if we stored JSON (we don't). |

## 5. Decision (D-020)

**TipTap 3, storing HTML, with a schema constrained to the legacy XSS allowlist and a Postwoman
toolbar on SGDS v3 tokens.** Run a 2 to 3 day spike to confirm. **Runner-up: Lexical**, if the
spike fails on TipTap; it would need the same toolbar and a screen-reader check.
`@react-email/editor` and Maily are out because neither has tables (U6).

Tab: ProseMirror (under TipTap) only binds Tab for list indenting, so "Tab leaves the editor" is
buildable and testable in Playwright (FE notes §3.1).

Both sides agree, for different reasons:
- **Officers (ux-designer):** a document-style editor with a fixed, labelled toolbar is the
  closest to Word and Outlook, supports tables, and lets us meet WCAG 2.2 AA ourselves. Builders
  and block editors don't fit how officers write.
- **Engineering (fullstack-engineer):** HTML storage matches the parity pipeline, the
  transactional API (and, before D-043, migrated campaigns). The schema can be held inside the allowlist (T3), and
  the editor is testable headless (T5). It's MIT and actively released.

**Spike exit criteria** (both owners agreed and sign off):
1. T2: the legacy Word fixtures (`test-utils/htmlFromWord/*.txt`) and ~20 stored staging bodies load
   and export with no visible change (normalised-DOM compare, reviewed diff list).
2. T3: random documents exported from the editor pass `filterXSS` unchanged.
3. U7: a keyboard-only and screen-reader (NVDA, VoiceOver) run of the prototype toolbar: Tab
   enters and leaves the editor; toolbar buttons are named and operable; field tokens are read as
   "field: name".
4. U2: pasting the Word fixtures keeps headings, lists, links and tables.

**Spike result (S-031s, 2026-10-16).** Report: `docs/rewrite/notes/fullstack-engineer-s031s-spike-report.md`;
checklist and verdict: `editor-spike-checklist.md`. **Accepted (D-042).** The real-body caveat
(Q-021) was dropped by D-043.
1. T2: **met.** 40 of 40 bodies shaped like legacy saves open with no meaning-changing difference,
   and all 59 bodies are stable on a second save. After D-043 only the re-save stability result
   still matters (U9).
2. T3: **met.** 500 random documents pass `filterXSS` unchanged.
3. U7: **not tested** (no toolbar yet). Moved into S-031a's definition of done; D-020 reopens if
   Tab can't leave the editor or field tokens can't be announced.
4. U2: **met, with one gap.** It needs a Word clean-up step ported from legacy `RichTextPasting.ts`
   (TipTap alone fails), and a single pasted paragraph loses its alignment (fix in S-031b).

Changes from the spike for S-031a/b (adopted into the backlog): an image-only paragraph saves as
`<div>`, because the email theme's `p` margin would add up to 32px around each image
(`legacy/shared/src/theme/email-theme.mustache:111-113`); a single pasted paragraph keeps its
alignment; the editor chunk is measured in a real browser. The drop list, `<caption>` fallback and
import-check items went away with D-043.

**Acceptance criteria** (backlog stories S-031s spike, S-031a editor core, S-031b tables and
paste, S-038 fallbacks):
1. Fixed toolbar with labelled buttons: bold, italic, underline, heading (Normal, H1, H2, H4, as
   in legacy `RichTextEditor.tsx:67-70`, which officers already know), bulleted and
   numbered list, alignment, link, image, table, attachment, Insert field. Keyboard: Tab moves into
   and out of the toolbar and editor; arrow keys inside the toolbar; standard shortcuts
   (Ctrl/Cmd+B, I, U, K).
2. Field tokens: inserted from the list or by typing `{{`, read by screen readers as "field:
   name", flagged when unknown (journeys.md J2). The node carries a fallback attribute from day one;
   the fallback UI and `{{name|there}}` syntax ship in **P1** (D-025, story S-038).
3. Links: dialog with URL and text; fields allowed in the URL; no forced `http://` on field-only
   URLs (legacy parity, `RichTextEditor.tsx:104-123`).
4. Images: URL dialog with required alt text (or a "decorative" tick); host checked on the server
   (F-21, D-006).
5. Tables: insert, add/remove row and column, header row, **merge and split cells** (D-047), up to
   20×20 (S-031b); Word tables paste as tables, merged cells included. Controls, disabled states and
   keyboard/screen-reader behaviour: TableToolbar in `components.md`.
6. Paste from Word/Outlook passes the legacy fixtures as regression tests. They are copied from
   `test-utils/htmlFromWord/` to `apps/web/src/editor/fixtures/word/`, and the spike code under
   `apps/web/src/editor/spike/` is gone (S-031a).

S-031a deviations accepted in D-057: bare link hosts get `https://` (legacy added `http://`); the
trailing empty `<p>` is dropped and alignment is stored on `li`/`td`; Tab is never captured,
including in tables; a native `<dialog>` is used until the shadcn restyle (D-070; SGDS was dropped).
7. Preview renders through the same server renderer used for sending (U8).
8. Reopening or duplicating a saved message and saving without edits produces identical output (U9).

## 6. Legacy bodies that don't import cleanly (superseded by D-043)

No legacy message is ever opened in the editor (D-043), so this fallback is not built. The
wireframe (former frame 8 of `wireframes/01-create-and-send.html`) and component were removed.
The officer UI has no HTML mode. The original D-030 design is kept below for the record.

If the T2 spike shows loss for some stored legacy bodies:

- Show the old message as a **read-only preview** with a warning: "Some formatting from the old
  editor can't be edited here."
- Offer **"Copy into a new message"**. It loads what imports cleanly into the normal editor and
  lists what was dropped ("2 table colours, 1 font size") before the officer confirms.
- **No raw HTML editing in the officer UI.** If an HTML mode is ever needed for rare cases, it
  lives in the admin console (G-02).

fullstack-engineer first proposed an "edit as HTML" mode (FE notes §4) and withdrew it in favour of
this: officers won't hand-write HTML that the sanitiser then strips, and there is less to build.
Nothing is dropped silently, and the spike measures how often this happens.

Spike outcome, before D-043: the fallback fired for 0 of 40 bodies shaped like legacy saves.
