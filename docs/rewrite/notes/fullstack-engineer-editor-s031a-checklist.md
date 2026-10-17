# S-031a editor: manual screen-reader checklist (for the human)

Owner: fullstack-engineer-editor. Agents can't run NVDA or VoiceOver; Playwright, axe and keyboard
tests cover the rest (`apps/web/e2e/editor.spec.ts`). This pass is part of S-031a's AC
(`backlog.md` S-031a, `ux/editor-survey.md` §5 criterion U7). **If check 3 (Tab leaves) or check 4
(field read as "field: name") fails, tell product-manager: D-020 reopens.**

## Setup

```sh
pnpm install
pnpm --filter @postwoman/web build && pnpm --filter @postwoman/web exec vite preview --port 4173
```

Open <http://127.0.0.1:4173/editor>. The page has an editor with three fields (`{{name}}`,
`{{clinic}}`, `{{date}}`; the sample recipients have no `clinic` column, so that one is flagged as
unknown) and a "Next: Recipients" button after it. "Saved HTML" under the editor
shows what would be stored.

Run each check twice:

- **NVDA** (latest) + **Chrome** on Windows, default settings (punctuation level "some").
- **VoiceOver** + **Safari** on macOS, default settings. Turn on Safari > Settings > Advanced >
  "Press Tab to highlight each item on a webpage", or Tab skips buttons.

Record pass/fail and what was actually said, word for word where it differs.

## Checks

| # | Do | Expect to hear (roughly; wording varies by reader) | NVDA | VO |
|---|---|---|---|---|
| 1 | Click the "Editor" heading, press Tab | "Message formatting, toolbar" then "Text style: Normal text, menu button" (VO: "pop-up button") | | |
| 2 | Press Right arrow several times, then End, Home | Each button's name: "Bold, toggle button, not pressed" (VO: "Bold, toggle button"), Italic, Underline, "Text colour: Default, menu button", Align left (pressed), Align centre, Align right, Justify, Bulleted list, Numbered list, Increase indent, Decrease indent, Link, Image, Insert field. End goes to Insert field, Home to Text style. Right from the last wraps to the first. Tab stays one stop (the toolbar isn't a row of Tab stops). | | |
| 3 | From the toolbar press Tab, then Tab again | First Tab: "Message, edit, multi-line" (VO: "Message, edit text"), caret in the text. Second Tab: "Next: Recipients, button". **Tab never indents or inserts a tab.** Shift+Tab from the text goes back to the toolbar. | | |
| 4 | In the text, go to the start of line 1 and arrow right word by word / character by character over `{{name}}` | The token is read as **"field: name"** (NVDA may add "clickable" or "not editable"). It should not spell "left brace left brace". Also check line-by-line reading (Down arrow) reads "Dear field: name,". Line 2 reads "field: clinic, not in your recipients". | | |
| 5 | Put the caret just after a field and press Backspace | The whole field goes at once (no half-deleted braces). Ctrl/Cmd+Z brings it back. | | |
| 6 | Type `Hi {{clinic}}` | After the last `}` the text turns into a field token; reading the line says "Hi field: clinic". | | |
| 7 | Select a word, Tab to the toolbar, press Space on Bold | "Bold, toggle button, pressed". Focus stays on Bold. The word is bold in Saved HTML. Ctrl/Cmd+B, I, U also work in the text. | | |
| 8 | Arrow to "Text style", press Enter | "Text style, menu" and "Normal text, checked, menu item radio 1 of 4" (VO: "Normal text, checked, menu item"). Up/Down move; Escape closes and focus is back on "Text style: Normal text, menu button". Enter on "Large heading" closes the menu; focus stays on the button, which now says "Text style: Large heading". | | |
| 9 | Same with "Text colour" | Colour names read as words (Default, Black, Grey, Blue, Teal, Dark blue, Dark teal, Dark red, Navy, Deep teal, Maroon), the current one "checked". Focus returns to the button. | | |
| 10 | Arrow to "Increase indent" while not in a list | "Increase indent, button, unavailable/dimmed", then the reason: "Put the cursor in a list to indent it" (NVDA reads the description after a pause; VO after its hint delay, or VO+Shift+H). | | |
| 11 | In a bulleted list's second item, press Increase indent | Item nests; reading it says "list, 1 item, level 2" or similar. Decrease indent brings it back. | | |
| 12 | In the text (no selection) press Ctrl+K (Cmd+K on Mac) | "Add link, dialog", focus in "Link text, edit, Leave blank to show the address". Then "Web address, Or a field, such as {{link}}". Escape closes it; focus returns to the text where the caret was. | | |
| 13 | In the link dialog press Enter with an empty "Web address" | Focus moves to "Web address", reader says the error "Enter a web address or a field". | | |
| 14 | Image button, type `https://example.com/a.png`, alt "x", Insert | Focus goes to "Image address", error read: "Use an image from file.go.gov.sg, …". Then a `file.go.gov.sg` address with no alt: focus to "Alt text" with its error. Tick "The image is decorative" and Insert: image added. | | |
| 15 | Insert field button, Enter | "Insert field, menu", items name, date, recipient. Enter on "date" inserts it, focus returns to the text, and the reader says "Field date inserted." (polite). Reading the token says "field: date". | | |
| 16 | Zoom the page to 200% and 400% | Toolbar wraps; nothing is cut off; menus open below their button (1.4.10 Reflow). | | |

## If check 4 fails

The token is `<span contenteditable="false"><span class="sr-only">field: </span><span aria-hidden="true">{{</span>name<span aria-hidden="true">}}</span></span>`
(`apps/web/src/editor/extensions.ts`, Field `addNodeView`). Chromium's accessibility tree already
reads it as `paragraph: "Dear field: name ,"` (Playwright `ariaSnapshot` in `e2e/editor.spec.ts`).
Fallback, a one-line change: put
`role="img" aria-label="field: name"` on the outer span instead. Note which reader and which
reading mode (by character, word, line) failed.
