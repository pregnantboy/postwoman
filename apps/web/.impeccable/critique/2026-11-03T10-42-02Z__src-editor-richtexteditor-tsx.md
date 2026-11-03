---
target: message editor
total_score: 28
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 0
target_identity: "file:/Users/ian/Documents/postwoman/apps/web/src/editor/RichTextEditor.tsx"
target_fingerprint: "sha256:438e27665aed8d80a028db330a74d5fd0ba6f368e6f748ce9c0895908114fd38"
target_path: /Users/ian/Documents/postwoman/apps/web/src/editor/RichTextEditor.tsx
timestamp: 2026-11-03T10-42-02Z
slug: src-editor-richtexteditor-tsx
---
⚠️ DEGRADED: single-context (no sub-agent tool exposed to the ux-designer agent)

# Critique: message editor (S-132, FE-85 e17d84f..4be9b3f, c6120a6)

Target `apps/web/src/editor/RichTextEditor.tsx` with `editor.css` and `campaigns/MessageView.tsx`, seen in `apps/web/ux-review/s132-editor-*` (harness) and `s132-sheet-*` (the compose sheet), 1280, 320 and forced colours. Spec: `docs/rewrite/ux/redesign/envelope/editor.html`.

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Saved line and "Loading editor…" are clear; idle Insert field flips from navy to unavailable on wake |
| 2 | Match System / Real World | 3 | Toolbar words are plain; "Alt text" is jargon softened by its hint |
| 3 | User Control and Freedom | 3 | Every dialog cancels and returns focus; Delete table undoes |
| 4 | Consistency and Standards | 2 | Headings in the editor are 30/24/18 px in Bricolage; citizens get 28/23/19 px Georgia. Leftover old tokens in editor.css |
| 5 | Error Prevention | 3 | Image host checked before insert; a flagged image blocks test and send, never the save |
| 6 | Recognition Rather Than Recall | 3 | Tooltips with shortcuts and reasons; Insert field lists the columns |
| 7 | Flexibility and Efficiency | 3 | Shortcuts, Cmd/Ctrl+K, typed `{{` |
| 8 | Aesthetic and Minimalist Design | 3 | Calm at 1280; the toolbar wraps to three rows at 320 (accepted, D-130) |
| 9 | Error Recovery | 3 | Errors name the fix; the decorative tick leaves a stale alt error (D-140, FE-86) |
| 10 | Help and Documentation | 2 | "Upload the image to file.go.gov.sg" assumes officers know how; no link |
| **Total** | | **28/40** | **Good** |

## Design Specificity Verdict

**LLM assessment:** It's a standard rich-text toolbar, which is right for an Operate surface. The specificity is in the field chips, the dashed "Image from <host>" box and the plain-English dialogs. Nothing here is generic slop. The weak spot is that the editor doesn't preview the citizen's typography.

**Deterministic scan:** 7 advisories in editor scope:
- `editor.css:58,61,64` heading sizes 1.875, 1.5, 1.125rem, off the ramp. This agrees with the heuristic-4 finding.
- `editor.css:21` 0.75rem. A false positive: it's DESIGN.md's Small step, which isn't in the front matter yet (UX-56).
- `editor.css:85` and `word-paste.ts:13` `#b5c4ff`: stored content, kept by ruling (D-133).
- `editor.css:105` `#c9d3ea`, the chip border: an audit §2 swap not yet done.
- `corpus.ts` colours: test data, ignored.

**Visual overlays:** not injected. Fallback: screenshots.

## Overall Impression
Solid and quiet, and it no longer jumps when it wakes. The biggest gap is truthfulness: headings look different here from the citizen's email.

## What's Working
- The lazy-editor handoff is invisible: same sizes idle and awake, and "Loading editor…" only when slow.
- The image rule is explained where it bites: in the dialog, in the flag naming the host, and on the image itself.
- The dialogs read as the app's own sheets, with the error above the field and the primary on top at 320.

## Priority Issues
- **[P2] Editor headings don't match the email.** Why: an officer sizes a heading by eye in the editor and citizens get something smaller, in a serif. Fix: `editor.css` `.rte-body h1/h2/h4` to 1.75rem/1.4375rem/1.1875rem with 600 weight, the email's 28/23/19 px. Keep the app family; Preview and test shows the real face. Command: typeset.
- **[P2] Ticking "decorative" leaves the alt error.** Fix: ruled in D-140 (FE-86). Command: harden.
- **[P3] Idle Insert field flashes from navy to unavailable when there's no file.** Fix: advice with main; the idle button shows its real availability. Command: polish.
- **[P3] Audit §2 swaps not done.** The chip border `#c9d3ea` (`editor.css:105`) and the `calc(var(--radius)*…)` radii (`editor.css:52,106`) remain, and the "visual-design.md" comments (`editor.css:2,100`). Fix: chip border `var(--border)` and `--radius-sm` (4 px), body ring corners 0 on the sheet, comments updated. Command: polish.
- **[P3] Where do images come from?** The hint tells officers to upload to file.go.gov.sg but not how. Fix: a scope question for the PM; for example, a "How to upload an image" link once there's a help page (S-103 is ruled out this phase, D-110 (3d)). Command: onboard.

## Persona Red Flags
**Jordan (first-timer):** Adds a large heading that looks bold and big here; the citizen sees a smaller serif. Pastes a poster from a web page: the dashed box and flag explain, but there's no route to "how do I host this".
**Casey (mobile):** At 320 the toolbar is three rows plus Insert field; with a table, five. That's accepted, but it pushes the text below the fold.

## Minor Observations
- The harness page wraps the toolbar at 28rem. It doesn't matter in the app.
- "Image without a web address" (D-139) wasn't shot in context.

## Questions to Consider
- Should the editor render headings in the email's face so the officer sees what citizens see, or is Preview and test enough?
