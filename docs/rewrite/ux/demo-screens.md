# Demo screens (UX-75; story S-163, design D-4)

Status: draft for build, 2026-12-20. Sources: `docs/rewrite/notes/system-architect-demo-vercel.md` §3.3 and §5,
decisions D-212, D-214, D-216, D-218, D-220 and D-226 (the demo stays on Vercel), and `apps/web/DESIGN.md` (Envelope). No new visual direction: every colour,
note and table here is one Envelope already has.

The demo is a copy of Postman on a Vercel address (`<project>.vercel.app`, D-226). It sends no real email. Testers sign in as
`<name>@example.gov.sg`, read their code on the login page, and read "sent" mail in one shared inbox. Everything is
wiped at 03:00 SGT. The one job of these screens is that nobody can mistake the demo for the real Postman.

Everything below shows only when `/api/auth/config` says `demo: true`. With `demo` false nothing changes.

## 1. Demo banner (every page)

### Copy

> **Demo** This is not the real Postman. No email is sent, and all data is wiped every night at 3:00 am SGT.
> [Open the demo inbox](/demo/inbox)

- "Demo" is a tag. The sentence is ink.
- "Open the demo inbox" shows only to a signed-in officer, and not on `/demo/inbox` itself. This is how officers reach
  the inbox. No fourth top-bar link, because a fourth link would crowd the 320 px nav row.
- Tab title: "Demo" goes first, so a cut-off tab still shows it: `Demo · <page title> · Postman`. For example
  `Demo · Campaigns · Postman`. `index.html`: `Demo · Postman`.

### Look

- A full-width strip in the **info tone**: navy soft `#e8ecf5` ground, a 1 px navy `#1f2f5c` rule below, an info icon.
  Not amber: Envelope keeps warning for outcomes only (DESIGN.md, Notes and errors).
- The tag: a pill (`rounded-full`), navy fill, card `#fffcf6` text, 600, 0.75rem. Text: navy on navy soft is 10.96:1,
  card on navy is 12.66:1 (DESIGN.md contrast table).
- Sentence: 0.875rem, ink, inside the page container (same gutters as the top bar). The inbox link is navy, underlined.
- Padding 8 px top and bottom. No shadow, no texture.

### Placement and behaviour

- First thing on the page: above the top bar when signed in, and above the wordmark when signed out or on a citizen
  page. In the DOM: the skip link, then the banner, then the rest.
- **No gov.sg masthead under demo** (D-220 (2)). It is hidden on every page, signed out and citizen pages included. On a
  `vercel.app` address, "A Singapore Government Agency Website" claims an official site, which is the look-alike risk.
  `Masthead` in `shell.tsx` renders nothing when `demo` is true.
- In normal flow. **Not sticky or fixed.** At 320 px or at 400% zoom, a fixed strip would cover a third of the screen
  and could hide the focused field.
- It never dismisses. No close button.
- At 320 px the sentence wraps to three lines under the tag. Nothing scrolls sideways. The tag and the first words share
  line 1.

```
1280 px, signed in
+------------------------------------------------------------------------------------------+
| (i) [DEMO] This is not the real Postman. No email is sent, and all data is wiped every    |
|     night at 3:00 am SGT.  Open the demo inbox                                            |
+==========================================================================================+  1 px navy
| [mark] Postman   Campaigns  Mailing lists  API keys            Guide  tan@example.gov.sg  Sign out |
+------------------------------------------------------------------------------------------+

320 px, signed out
+------------------------------+
| (i) [DEMO] This is not the   |
|     real Postman. No email   |
|     is sent, and all data is |
|     wiped every night at     |
|     3:00 am SGT.             |
+==============================+
|          Postman             |  wordmark; no gov.sg masthead
+------------------------------+
```

### Unsubscribe page (citizen)

`/unsubscribe` is plain HTML from the api with no JS (DESIGN.md, Citizen unsubscribe page). It can't read
`/api/auth/config`. So under `DEMO_MODE` **the api renders the banner** into every unsubscribe state, styled in the
unsubscribe stylesheet with the same values, and each state's `<title>` gets the same `Demo · ` prefix. Same copy, no
inbox link. The api also leaves out the gov.sg masthead under `DEMO_MODE` (D-220 (2)). This file is not in the D-4 list
in the architect's note; D-220 (3) accepts it as an extra file for S-163.

## 2. Login page

### Email step

The existing email hint is **replaced**, not added to:

| | Production | Demo |
|---|---|---|
| Email hint | Your .gov.sg email, for example name@agency.gov.sg | Use any name at example.gov.sg, for example tan.mei@example.gov.sg. Mail to it lands in the demo inbox. |

Everything else stays: Get code, the errors, `not_gov_sg`.

The landing page at `/` has its own sign-in field (`Landing.tsx`, "Sign in with your .gov.sg email"). Under demo its
placeholder becomes `name@example.gov.sg` instead of `name@agency.gov.sg` (UX-76). The label stays.

### Code step

- The h1 and tab title change from "Check your email" to **"Enter your code"**. No email goes anywhere a tester can
  read before signing in.
- The code hint changes from "We sent an 8-character code to x." to **"No email is sent in the demo. Your code is
  above."** The "It works until 10:52 am SGT." part stays.
- The code goes through the page's **existing** `role="status"` line (`LoginPage.tsx`, the line under the h1). Do not
  add a second live region. Shown visibly, with the info icon, as the line already does.
- The code itself: 600, system mono (`--font-mono`, no font file), spaced 0.2em, selectable, so 0 and O read apart. It is
  8 characters, shown as one word with no space, so a copy and paste works.

| State | Status line |
|---|---|
| Fetching | Getting your demo code… |
| Shown | Your demo code is **K7QX2MPA**. |
| Resent | Your new demo code is **P3LM8RWT**. The earlier code no longer works. |
| Already sent (`otp_resend_wait`) | We already sent you a code. Your demo code is **K7QX2MPA**. |
| Fetch failed | We couldn't get your demo code. Use Resend code in a minute. |
| Rate limited | We couldn't get your demo code: too many tries. Try again after 10:47 am SGT. |
| Resend wait over | The line keeps the code as it was, and adds a visually hidden "You can now ask for a new code." at its end. The code never leaves the screen while the hint says "Your code is above." |

- Focus still moves to the Code field, as today. The status line announces the code politely after the field is read.
  The Code field's `aria-describedby` also points at the status line, so tabbing back to the field reads the code again.
- A failed fetch is not an error on the field. It is only the status line. Resend code fetches again.

```
320 px, code step
+------------------------------+
| [DEMO banner]                |
|          Postman             |
| +--------------------------+ |  kraft strip
| | Enter your code          | |
| | (i) Your demo code is    | |  role="status", visible
| |     K7QX2MPA.            | |
| | Code                     | |
| | No email is sent in the  | |
| | demo. Your code is above.| |
| | It works until 10:52 am  | |
| | SGT.                     | |
| | [________________]       | |
| | [      Sign in       ]   | |
| | [Resend code]            | |
| | Use a different email    | |
| +--------------------------+ |
+------------------------------+
```

### Signed out by the nightly reset

The reset flushes every session, so a tester working at 03:00 SGT lands on the login page with the "other" reason.
Under demo, that signed-out note (`LoginPage.tsx`, `other`) reads:

> You were signed out. The demo wipes all data and sign-ins every night at 3:00 am SGT.

The idle and 12-hour notes stay as they are.

## 3. Demo inbox (`/demo/inbox`)

A lazy route in the signed-in shell (so the home bundle doesn't grow). Exists only under `DEMO_MODE`; with demo off it
is the normal "Page not found". Tab title `Demo · Demo inbox · Postman`.

### List

```
1280 px
Demo inbox                                                             [Refresh]
Everyone testing the demo shares this inbox. It is wiped every night at 3:00 am SGT.
Updated 10:42 am SGT

Filter by recipient  [______________________]

> Try a bounce or a spam complaint                                  (details, closed)

+-------------------+------------------------+-----------------------+---------------------+------------------+
| Time              | To                     | Subject               | Campaign            | Status           |
+-------------------+------------------------+-----------------------+---------------------+------------------+
| 10:41 am SGT      | tan.mei@example.gov.sg | Your flu jab is due   | Flu jab (test)      | Delivered        |
| 10:39 am SGT      | bounce@simulator.am... | Your flu jab is due   | Flu jab             | /!\ Bounced      |  warning row
| 10:39 am SGT      | complaint@simulato...  | Your flu jab is due   | Flu jab             | /!\ Reported as spam |
| 9:58 am SGT       | tan.mei@example.gov.sg | Your campaign is sent | Officer notice      | Delivered        |
| 9:30 am SGT       | lim.wei@example.gov.sg | Appointment reminder  | Transactional API   | Sent             |
+-------------------+------------------------+-----------------------+---------------------+------------------+
Showing the newest 200.
```

- Newest first. Times say SGT; older than today shows the date, "19 Dec, 4:12 pm SGT".
- **Subject is the link** that opens the message. One link per row.
- **Campaign** cell: the campaign name; a test send adds " (test)"; mail with no campaign says what it is, in muted:
  "Officer notice" (completion, digest, key expiry) or "Transactional API".
- **Status** uses the app's own words from `RunStatus.tsx`: Sent (no event yet), Delivered, Bounced, Reported as spam.
  Bounced and Reported as spam take the problem-row treatment (warning soft, warning icon before the word), as the
  status page's table does.
- Long addresses truncate with an ellipsis and the full address in the cell's text for screen readers (`title` is not
  enough on its own; keep the whole address in the DOM and clip it with CSS).
- **Refresh** is a small secondary button. No polling. "Updated <time> SGT" changes after each load.
- **Filter by recipient**: a text input, matches part of the To address, filters as you type. 40 px, the normal input.
- At most the newest 200. The "Showing the newest 200." line shows only when there are more.
- Under 40rem the table rows stack (DESIGN.md Tables): each row shows Subject (link) on line 1, then To, then
  "Campaign · Time", then the status.

### Simulator hint

A `<details>`, closed by default, below the filter:

> **Try a bounce or a spam complaint**
>
> Demo email only goes to @example.gov.sg addresses and these test addresses. A list with any other address can't be
> sent.
> - `bounce@simulator.amazonses.com`: shows as Bounced.
> - `complaint@simulator.amazonses.com`: shows as Delivered, then Reported as spam.
>
> Add `+` and anything before the @ to make more of them, for example `bounce+1@simulator.amazonses.com`.

Addresses from `packages/testkit/src/fake-ses.ts:68`; outcomes from its comment at `:197`. The fake also knows
`suppressionlist@`, `transientbounce@`, `complaintnotype@` and `reject@`. They are left out on purpose: two cover what a
tester wants to see.

### States

| State | What shows |
|---|---|
| Loading | Three skeleton rows (DESIGN.md Skeletons). The heading, the shared line and Refresh are already there. |
| Empty | "No emails yet. Send a test from a campaign, and it lands here." and a secondary "Go to campaigns". |
| Filter, no match | No emails to an address with "lim". Then a link button "Clear filter". |
| Load failed | Danger note above the table: "We couldn't load the demo inbox." and a small Try again. Focus moves to the note. |
| Refresh failed | The list stays; a danger note: "We couldn't refresh the inbox. The list is from 10:42 am SGT." Try again. |

### One message (`/demo/inbox/:id`)

A separate view, not a side panel, so it works the same at every width and Back returns to the list.

```
< Back to demo inbox

Your flu jab is due                                         (h1)

From        Health Promotion Board <info@...>
To          tan.mei@example.gov.sg
Sent        10:41 am SGT, 20 Dec 2026
Campaign    Flu jab (test)
Status      Delivered

Unsubscribe link: Open the unsubscribe page (opens in a new tab)

+-------------------------------------------------------------+
|  [the email, in the Preview sheet's sandboxed frame]        |
|                                                             |
+-------------------------------------------------------------+
```

- The email renders in the **existing** sandboxed frame from `apps/web/src/campaigns/Preview.tsx`, with `frameCsp` as
  in `PrivateMessageDialog.tsx:160-161`. Not a new iframe. Drawn as the Preview sheet (card paper, 1 px rule).
- Frame title: `Email: <subject>`, for example "Email: Your flu jab is due".
- Links inside a `sandbox=""` frame can't open pages, so the message's `List-Unsubscribe` link appears beside the frame
  as a normal link, "Open the unsubscribe page", opening in a new tab with the hidden "(opens in a new tab)" as the
  Guide link does. Hidden when the message has none (officer mail).
- The facts are a `dl`, label left, value right; under 40rem label above value.
- Not found (a bad id, or wiped at 03:00): h1 "Email not found", "It may have been wiped. The demo is wiped every night
  at 3:00 am SGT." and "Back to demo inbox".
- Loading: the back link, then skeleton lines for the facts and a skeleton block for the frame.

## 4. Nightly reset copy, in one place

| Where | Copy |
|---|---|
| Banner, every page | This is not the real Postman. No email is sent, and all data is wiped every night at 3:00 am SGT. |
| Login, after the reset signs you out | You were signed out. The demo wipes all data and sign-ins every night at 3:00 am SGT. |
| Inbox, under the h1 | Everyone testing the demo shares this inbox. It is wiped every night at 3:00 am SGT. |
| Message not found | It may have been wiped. The demo is wiped every night at 3:00 am SGT. |

## 5. Accessibility (WCAG 2.2 AA)

- **Banner landmark.** The top bar is already a `<header>`, the page's `banner` landmark (the gov.sg masthead, the
  other `<header>`, is hidden under demo). So the demo strip is a labelled region, `<section aria-label="Demo notice">`, not a second `banner`. It is **not**
  `role="status"` or `alert`: it is static and must not be announced again on every route change. It is in the DOM
  after the skip link, so "Skip to main content" stays the first Tab stop.
- **Never colour alone.** The tag says "Demo" in words. Problem statuses carry the word and the warning icon.
- **Contrast.** Navy on navy soft 10.96:1, card on navy 12.66:1, ink on navy soft well above 4.5:1; the warning rows use
  the existing warning pair (6.16:1).
- **Reflow (1.4.10) and zoom.** The banner is in normal flow and wraps; nothing scrolls sideways at 320 px. The inbox
  table stacks under 40rem.
- **OTP live region.** The code goes through the login page's one existing `role="status"` line, and the Code field's
  `aria-describedby` points at it. Focus still lands on the Code field.
- **Iframe title.** `Email: <subject>` on the message frame, as the Preview sheet names its frame.
- **New tab.** The unsubscribe link says "(opens in a new tab)" to screen readers.
- **Focus.** Load errors take focus, as everywhere in Envelope. Opening a message lands on its h1 (the route's
  `PageHeading` focus). "Back to demo inbox" returns to the list.
- **Target size (2.5.8).** Refresh, Clear filter and the row links meet 24 by 24 px.
- S-163's own check: axe clean at 1280 and 320 on the login page (both steps), the inbox (list, empty, error), one
  message, and an unsubscribe state.

## 6. Settled and open

Settled by D-220:
1. **Name:** "Postman", with SGT, as the banner copy above.
2. **gov.sg masthead:** hidden on every page under `DEMO_MODE`, the unsubscribe page included (section 1).
3. **Unsubscribe banner:** the api renders it; an extra file for S-163.

Answered by fullstack-engineer (UX-76):
4. **Status in the list:** the demo transport records each mail's outcome when it sends (Sent, Delivered, Bounced,
   Reported as spam). The simulator address decides it.
5. **Campaign cell:** from the mail's tags plus the campaign name: the name, the name plus " (test)", "Officer notice"
   or "Transactional API". Sign-in code mail is left out of the shared inbox, since the login page shows the code.
