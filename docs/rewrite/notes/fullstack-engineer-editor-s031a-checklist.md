# S-031a/S-031b editor: manual screen-reader checklist (for the human)

Owner: fullstack-engineer-editor. Agents can't run NVDA or VoiceOver; Playwright, axe and keyboard
tests cover the rest (`apps/web/e2e/editor.spec.ts`, `apps/web/e2e/tables.spec.ts`). This pass is part of S-031a's AC
and, for checks 25-43, S-031b's (tables D-047, paste, `{{` picker, list depth, image link)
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
| 13 | In the link dialog press Enter with an empty "Web address" | Focus moves to "Web address", reader says the error "Enter a web address or a field." | | |
| 14 | Image button, type `https://example.com/a.png`, alt "x", Insert image | Focus goes to "Image address", error read: "Use an image from file.go.gov.sg, …". Then a `file.go.gov.sg` address with no alt: focus to "Alt text" with its error. Tick "The image is decorative" and Insert image: image added. | | |
| 15 | Insert field button, Enter | "Insert field, menu", items name, date, recipient. Enter on "date" inserts it, focus returns to the text, and the reader says "Field date inserted." (polite). Reading the token says "field: date". | | |
| 16 | Zoom the page to 200% and 400% | Toolbar wraps; nothing is cut off; menus open below their button (1.4.10 Reflow). | | |
| 17 | NVDA only: press NVDA+Space to switch to browse mode, then arrow over the text | Line 1 reads "Dear field: name,"; line 2 reads "field: clinic, not in your recipients". | | |
| 18 | Arrow to Link, then Image | "Link, button, has pop-up dialog" (VO: "Link, pop-up button"), not "toggle button". Same for Image. | | |
| 19 | Hover a toolbar button with the mouse, then arrow to another one with the keyboard; press Escape | Each time a tooltip shows the name (plus the shortcut, e.g. "Bold (Ctrl+B)"). Escape hides it and focus stays put. The reader says the name once, not twice. | | |
| 20 | Select a half-bold word; then select a heading and a paragraph together | Bold reads "not pressed". Text style reads "Text style: Mixed". | | |
| 21 | Insert the same field (e.g. date) twice in a row from Insert field | "Field date inserted." is heard both times. | | |
| 22 | Open the Text style menu and press Tab | The menu closes, focus goes to the text, and nothing changes. | | |
| 23 | VO + Safari: Tab into the text | It's announced with the name "Message" (e.g. "Message, edit text"). | | |
| 24 | Windows: Settings > Accessibility > Contrast themes > "Night sky"; open the page in Chrome | Pressed buttons (e.g. Align left) look different from unpressed ones (thicker border, inner outline); the focus ring shows; field tokens have a solid border and the unknown one (`clinic`) a dashed border. | | |

### S-031b: tables, paste and the rest

For checks 25-36, start from an empty message: select all in the text and delete, then use the
Table button (or Tab to the toolbar, arrow to "Table", Enter).

| # | Do | Expect to hear (roughly; wording varies by reader) | NVDA | VO |
|---|---|---|---|---|
| 25 | Arrow to "Table" in the toolbar and press Enter | "Table, button, has pop-up dialog", then "Add table, dialog", focus in "Rows, spin button, 3, 1 to 20". Columns is next; "First row is a header row" checkbox; "Insert table". | | |
| 26 | Type 21 in Rows, press Insert table | Focus goes back to "Rows"; the error "Enter a number from 1 to 20." is read. Fix it to 2, Columns 3, Insert table. | | |
| 27 | After inserting | Focus is in the first cell of the table: NVDA "table with 2 rows and 3 columns, row 1 column 1"; VO "table 2 rows 3 columns", similar. | | |
| 28 | Shift+Tab to the toolbar and press End, then Left arrow through the new buttons | A "Table, grouping" (VO: "Table, group") is entered after Insert field. Buttons: Add row above, Add row below, Add column left, Add column right, Delete row, Delete column, "Header row, toggle button, not pressed", Merge cells, Split cell, Delete table. | | |
| 29 | On "Merge cells" and "Split cell" with only the caret in a cell | Each is "unavailable/dimmed", followed by its reason: "Select 2 or more cells next to each other to merge" / "Put the cursor in a merged cell to split it". | | |
| 30 | Type in three cells of row 1 ("one", "two", "three"; arrow keys move between cells). Go to the end of "one", press Shift+Right twice | After each press, a polite announcement: "2 cells selected, row 1, columns 1 to 2." then "3 cells selected, row 1, columns 1 to 3." The selected cells show a fill and an outline. | | |
| 31 | Shift+Tab to the toolbar, arrow to Merge cells (now available), press Enter | "Cells merged. Their text is now in one cell." Reading the cell gives "one", "two", "three" on separate lines; nothing is lost. | | |
| 32 | Arrow to Split cell, press Enter | "Cell split into 3." The text stays in the first cell, and the other two are empty. | | |
| 33 | Header row, Enter | "Header row, toggle button, pressed". Reading the table, row 1 is read as column headers. | | |
| 34 | Insert a 20 × 20 table; arrow to "Add row below" | "Add row below, unavailable", reason "Tables can have up to 20 rows and 20 columns". Same for the other three Add buttons. | | |
| 35 | In a table cell press Tab | Focus leaves the editor ("Next: Recipients, button"). It never moves to the next cell or adds a row. | | |
| 36 | Delete table, then Ctrl+Z (Cmd+Z) | "Table deleted. Press Ctrl+Z to undo." (Cmd on Mac); focus is back in the text. Undo brings back the table with its text. | | |
| 37 | In the text type `{{` | The "Insert field, menu" opens with focus on the first field ("name, menu item"). Enter inserts it: "Field name inserted.", and reading the line gives "field: name" with no braces left over. Type `{{` again and press Escape: focus is back in the text, after the two braces. Typing `{{date}}` without pausing still turns into "field: date". | | |
| 38 | In a bulleted list press Increase indent until it stops | 5 levels deep (NVDA "list nesting level 5"). The button then reads "unavailable", reason "Lists can have up to 5 levels". | | |
| 39 | Image button: an allowed address, alt text "Crest", "Link to (optional)" www.gov.sg, Insert image | Reading the image says "link, graphic, Crest" (VO: "link, Crest, image"). | | |
| 40 | Copy from Word: a right-aligned paragraph, a bulleted list, and a table with merged cells. Paste each into the text | Alignment stays right; the list is a list (not "•" text); the table stays a table, merged cells are kept, and every cell's text is there. Text containing `{{name}}` pastes as "field: name". | | |
| 41 | Type `{{`, then press Backspace | The menu closes, one brace is left in the text, and focus is in the text right after it. | | |
| 42 | Windows contrast theme ("Night sky"): select cells with Shift+Arrow; turn Header row on | Selected cells have a visible outline (Highlight colour). The pressed "Header row" looks different from the other Table buttons (thicker border, inner outline). | | |
| 43 | VoiceOver: with the VO cursor in a table cell, press Shift+Right | The cell selection still extends and "2 cells selected, …" is announced. If VO swallows the keys, note whether Quick Nav or the VO cursor was tracking focus, and retry with VO+Shift+F3 (cursor tracking off). | | |

## If check 4 fails

The token is `<span contenteditable="false"><span class="sr-only">field: </span><span aria-hidden="true">{{</span>name<span aria-hidden="true">}}</span></span>`
(`apps/web/src/editor/extensions.ts`, Field `addNodeView`). Chromium's accessibility tree already
reads it as `paragraph: "Dear field: name ,"` (Playwright `ariaSnapshot` in `e2e/editor.spec.ts`).
Fallback, a one-line change: put
`role="img" aria-label="field: name"` on the outer span instead. Note which reader and which
reading mode (by character, word, line) failed.
