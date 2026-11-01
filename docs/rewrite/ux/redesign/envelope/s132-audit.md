# S-132 audit: what is still in the old look (UX-51)

Owner: ux-designer. Code read at `d21d225` (branch `build/redesign`). System: `apps/web/DESIGN.md` (Envelope). Each row
says what is off-system and whether the surface needs a **mockup** (composition changes, so the human sees it at
PM-6) or only a **token swap** (engineers fix classes against DESIGN.md; no drawing).

Summary: the Build v4 foundation already moved the shared primitives (`components/ui/*`, `globals.css`) to Envelope,
so most leftovers are local classes. Three surfaces need drawing: **sign-in** (its composition is the round-1
"visual-design.md" envelope card and breaks a DESIGN.md rule), the **editor's link, image and table dialogs** (a
separate native `<dialog>` that drifted from the app's dialog), and the **citizen email** (UX-53, gate-required; the
delta is small). The **recipients review parts** need no new mockup: `recipients.html#review*` already draws them.

## 1. Sign-in (`apps/web/src/auth/LoginPage.tsx`, `apps/web/src/shell.tsx`): mockup

| State | Where | Off-system | Needs |
|---|---|---|---|
| Card (every state) | `LoginPage.tsx:60-70` | The card has a kraft V flap across its top. DESIGN.md: "Kraft is the envelope. No other surface uses kraft." `Card` has a 1 px rule and `shadow-md` is added (63): a rule or a shadow, never both, and `shadow-md` is Tailwind's grey shadow, not a system one. The comment cites `visual-design.md` (Postmark). DESIGN.md has no sign-in section. | mockup |
| Email | `:197-226` | `PageHeading` is `text-title` (2.074rem) inside a 28rem card: the campaign page's h1 size on a small form. Submit is `lg` 48 px full width: fine. Tagline under the card in muted (`:224`). | mockup |
| Code | `:229-292` | Code input `font-semibold tracking-[0.3em] uppercase` (`:252`): tracked capitals, which DESIGN.md rules out for labels. I propose an OTP field is exempt (it's a code, not a label; the spacing helps reading 8 characters) and will draw it so. "Resend code" outline `sm` beside the countdown, then "Use a different email" as a `link` button (`:257-288`). | mockup |
| Wrong code, expired, rate-limited | `:36-40`, `Field` error above the input | Error style is `components/field.tsx` (danger 600, circle icon): on-system. | drawn in mockup |
| Network error, send and sign-in | `:42-47` | Same field error with the contact link. | drawn in mockup |
| Code already sent (`otp_resend_wait`) | `:138-145` | sr-only status only, code step shown. | drawn in mockup |
| Signed-out notices (idle, absolute, other, signed out) | `:19-24`, `:200-206` | Info `Alert` above the card, focused on arrival: on-system. | drawn in mockup |
| Busy (Sending code…, Signing in…) | `:51-58` | Spinner + label, `aria-disabled`: on-system. | drawn in mockup |
| Resend countdown | `:269-273` | "You can ask for a new code in 23 s" muted: fine. | drawn in mockup |
| Signed-out shell | `shell.tsx:222-231` | Wordmark `text-[1.44rem]` (`:225`): on the 1.2 ratio but not a token. Masthead greys `#f0f0f0`, `#333`, `#555` (`:69`, `:90-112`) are gov.sg's masthead spec, not ours: **keep**. | mockup (wordmark size) |

## 2. Editor (`apps/web/src/editor/RichTextEditor.tsx`, `editor.css`): mockup for dialogs, token swap for toolbar and menus

| Part / state | Where | Off-system | Needs |
|---|---|---|---|
| Toolbar buttons | `RichTextEditor.tsx:68-69` | `font-medium` (500: the system has 400, 600, 700 only); `rounded-md` (now 4 px through the token override, so harmless but reads off-system); icons 18 px. The idle toolbar (`MessageView.tsx:283`) uses 16 px icons and `rounded-sm`: **the icons change size when the editor wakes**, which DESIGN.md forbids ("nothing moves when it wakes"). | token swap, drawn at 1280 and 320 |
| Insert field (live) | `:402` | `buttonVariants({variant:'outline', size:'sm'})`: ink text. DESIGN.md and the idle twin (`MessageView.tsx:289`) say navy text. Another wake flash. | token swap |
| Toolbar band | `:454` | `rounded-t-xl` (overridden to 0 on the sheet by `editor.css:151`); `p-1.5` vs `px-10 py-2` idle: same on the sheet. Fine. | none |
| Tooltip | `editor.css:11-25` | `calc(var(--radius) * 0.8)` (4.8 px); `var(--shadow-md)` is not in `globals.css`; Tailwind v4 emits a theme variable only when a utility uses it, so it exists today only because `LoginPage.tsx:63` uses `shadow-md`, and the tip loses its shadow when sign-in is restyled. 0.8125rem / 500 is off the scale (Small is 0.75rem / 400). | token swap |
| Menus (Text style, Text colour, Insert field) | `:550`, `:561` | `rounded-2xl` (6 px now) and `shadow-lg` (Tailwind grey, not ink-tinted `--shadow-letter`); item `rounded-md`. Field-menu hint on-system. | token swap, drawn in `editor.html` for completeness |
| Link, Image, Table dialogs | `:589-626` (shared `Dialog`) | A native `<dialog>` on purpose (`:585-588`: focus return keeps the caret), so it never got the app's `DialogContent` restyle: `rounded-2xl`, `shadow-lg` not `--shadow-sheet`, no `animate-sheet-in`, no transparent forced-colours border; title `font-display text-[1.75rem] leading-9` vs the app's `DialogTitle` `text-sheet` (1.728rem). Footer order Cancel then Insert matches. One restyle covers all three dialogs; the Table dialog isn't in UX-52's list but I'll draw it. | **mockup** |
| Image dialog, host not allowed (client) | `:79-90`, `:693` | Error "Use an image from file.go.gov.sg, file.for.sg, file.for.edu.sg, postman.gov.sg, api.postman.gov.sg." Five hosts in one sentence; hint names only `hosts[0]` (`:718`). Copy question for the PM once SA-47's copy is in. | mockup |
| Image dialog, decorative checkbox | `:638-646` | Native 18 px checkbox; the system's `.check` (recipients "Keep repeated addresses") is 20 px with a 44 px row. | mockup |
| Body table borders | `editor.css:85` `#b5c4ff`, `word-paste.ts:13-15` | `#b5c4ff` is legacy's table border **stored inline in the message HTML**, so citizens get it. It is content, not theme: **do not change** in the restyle (it would change sent emails and the legacy round-trip). | none |
| Field chip | `editor.css:101-116` | `#c9d3ea` border and `calc(var(--radius) * 0.6)` (3.6 px; system 4 px). | token swap |
| Body focus ring | `editor.css:52` | `calc(var(--radius) * 1.4)` (8.4 px) corners: the system has 4 and 6. On the sheet the body has no corners at all. | token swap |
| Stale comments | `RichTextEditor.tsx:67,285,614,638`, `editor.css:2-3,100` | Cite `visual-design.md` / Postmark. | engineer cleanup |

`MessageView.tsx` (Subject, Preview text, idle body, "Loading editor…", flag notes) is already Envelope
(`campaigns/MessageView.tsx:124-226`). Only the idle/live toolbar mismatch above is open.

## 3. Recipients review parts (`apps/web/src/recipients/Review.tsx`): no new mockup, `recipients.html` is the spec

`components/ui/table.tsx` is already Envelope (head on paper deep, muted 400, 1 px rows). The parts used by
`ReviewPanel.tsx:156,176,177` are drawn in `recipients.html#review-invalid`, `#review-missing` and `#review-find`.

| Part | Where | Off from `recipients.html` | Needs |
|---|---|---|---|
| Invalid rows | `Review.tsx:28-45` | Wrapped in its own `Card p-5` with a nested table card; the mockup is a plain section with one table card. h3 has no size. | token swap |
| Rows table at 320 | `:75` | `Card overflow-x-auto`: scrolls sideways. The mockup stacks rows with visible "Row", "Status" and column prefixes (`.wide-table`, `.pfx`), as D-117 (2) ruled for the list. | token swap (layout per mockup) |
| Fields in your message | `:111-193` | h2 `text-xl` (1.25rem) not `text-section` (1.2rem) (`:132`); list in a Card with 20 px circle icons; mockup is an unboxed list with the 16 px check and warn icons, missing in danger. | token swap |
| "edit the message" fallback | `:151` | `<Link to="../message">`: a dead route since D-120 (`routes.tsx:57` redirects it). Only reached without `onEditMessage`. Behaviour, not look. | engineer cleanup |
| Check a few recipients | `:195-264` | h2 `text-xl` (`:209`); Find form matches the mockup. | token swap |
| Review panel itself | `ReviewPanel.tsx:111,114,126,130` | Count block `rounded-[calc(var(--radius)*1.4)]` (8.4 px) on kraft; `text-lg` subheads (1.125rem, off the scale). | token swap |

## 4. Citizen email (`packages/templating/src/theme/index.ts`): mockup (UX-53), small delta

Already table layout with an Outlook (`mso`) 600 px wrapper and a `max-width` div; the palette in it (`#f6f1e7`,
`#fffcf6`, `#e2d8c6`, `#221d17`, `#1f2f5c`, `#645a4c`) **is** Envelope's, because D-114 kept Postmark's colours.
Font stacks are frozen by D-115 (4): body `Inter, -apple-system, … Arial` (`:156`), headings `Fraunces, Georgia,
'Times New Roman', serif` (`:137`). Neither web font is ever loaded (D-085 (3)), so citizens get the system sans and
**Georgia headings**; the human should see that in the mockup.

| Part | Where | Off-system | Needs |
|---|---|---|---|
| Card | `:163`, `:165` | `border-radius: 11px` (system 6 px) | mockup |
| Headings | `:137-140` | 28 / 22 / 18 px; the scale is 2.074 / 1.728 / 1.2 rem (33 / 28 / 19 px). Weight 600 matches. | mockup |
| Masthead | `:165-169` | gov.sg grey `#f0f0f0` and `#333`: gov.sg's spec, keep (D-085 (1)). | keep |
| Preheader, spacer | `:151-154` | fine | keep |
| Footer | `:178-187` | 13 px muted, centred; Unsubscribe navy 600. On palette. | mockup (placement only) |
| Dark mode | `:126-127`, `:134` | `color-scheme: light` only: Apple Mail respects it; Gmail apps and Outlook invert anyway. Shots will show the forced inversion. | named in the checklist |
| Preview frame in the app | `campaigns/Preview.tsx:14,27` | `rounded-[calc(var(--radius)*1.4)]`, `rounded-[11px]`, `bg-[#f6f1e7]` | token swap |

## 5. Errors and 404: small mockup (proposed `errors.html`, four states)

| State | Where | Off-system | Needs |
|---|---|---|---|
| Page not found | `routes.tsx:16-24` | A bare `<p>` with a link. `<a href="/">` reloads the app. The `*` route (`:68`) is outside `RequireSession`, so a signed-in officer with a mistyped URL gets the **signed-out shell** (masthead, no top bar). | mockup + PM question |
| Something went wrong | `routes.tsx:26-36` | Bare `<p role="alert">`: no danger note, no Try again. | mockup |
| Campaign not found | `campaigns/CampaignLayout.tsx:98-102` | Bare `<p>` with "Go to campaigns" run on as a link. | mockup |
| Campaign load error | `CampaignLayout.tsx:107-112` | **A raw, unstyled `<button>Try again</button>`** and a bare `div role="alert"`. DESIGN.md `load-error` says: the error note with Try again. | token swap (spec exists in `campaign-v4.html#load-error`) |
| Session check failed | `auth/RequireSession.tsx:55` | `max-w-[72rem] px-6`, not the shell's `COLUMN`; no top bar. Danger note and Try again on-system. | token swap |
| Session loading | `RequireSession.tsx:69` | Bare "Loading…" `<p>`. | none (only after 1 s) |

## 6. Anything else still in the old look (token swaps, no mockup)

- `campaigns/UploadDialog.tsx:332`: drop zone `rounded-[calc(var(--radius)*1.4)]`.
- `campaigns/TestDialog.tsx:313` (`text-lg`), `:442`, `:446`, `:458` (`*1.4` radii) in `PreviewTestDialog`.
- `campaigns/RunStatus.tsx:410` `text-lg`; `campaigns/Envelope.tsx:37` `text-xl`; `campaigns/CampaignLayout.tsx:404,424`
  `text-xl leading-7` (conflict and unsaved headings).
- `components/ui/dialog.tsx:89` Close `rounded-md`; `components/ui/alert-dialog.tsx:157` media `rounded-md`.
- Stale "Postmark / visual-design.md" comments: `components/ui/dialog.tsx:1`, `alert-dialog.tsx:1`,
  `components/field.tsx:7`.

Rule of thumb for the swaps: `text-lg`/`text-xl` headings become `text-section`; `*1.4` and `11px` radii become
`rounded-lg` (6 px); `*0.6`/`*0.8` become `rounded-sm` (4 px); `shadow-md`/`shadow-lg` become `--shadow-letter`
(menus, tooltips) or `--shadow-sheet` (dialogs); `font-medium` becomes 400 or 600.

## 7. Questions for team-lead

1. **Sign-in has no kraft.** Kraft is the envelope only, so the redrawn sign-in drops the V flap and uses card paper
   with the 6 px kraft edge the compose sheet has (DESIGN.md Layout). Agree?
2. **404 shell.** Should a signed-in officer's 404 wear the signed-in shell (top bar, no masthead)? That means
   moving the `*` route under `RequireSession` for signed-in sessions, a behaviour change for fullstack-engineer.
3. **S-033 rejection surface.** The image dialog already refuses foreign hosts in the browser
   (`RichTextEditor.tsx:79-90`). But pasted HTML (Word, web pages) never passes through it: `LegacyImage`
   (`editor/extensions.ts:103`) has no host filter, so the server's S-033 rejection will arrive on **autosave**, with
   no dialog open. Today that would show "We couldn't save your changes. Check your connection.", which is untrue.
   I'll draw both: the dialog's error, and a message flag on the sheet (`#msg-flag-body`, naming the image) with
   Send's reason, unless SA-47 rules another surface. Asking system-architect for SA-47's copy and code.
4. **Review parts.** I propose no `review-parts.html`: `recipients.html` is already the spec, and section 3 is the
   swap list for FE-91. Agree?
5. **Errors.** A small `errors.html` (not found, something went wrong, campaign not found, load error) at 1280 and 320
   so the human sees them at PM-6. Agree, or token swap only?
