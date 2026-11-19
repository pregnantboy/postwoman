# Product

<!-- impeccable:product-schema 1 -->

Owner: product-manager (product truth). Source of record for decisions: `docs/rewrite/decisions.md`;
scope and stories: `docs/rewrite/backlog.md`; journeys: `docs/rewrite/ux/journeys.md`.

## Platform

web

## Users

Singapore public officers at any government agency, usually communications or operations staff
rather than engineers. They send email campaigns to citizens from a recipients file (CSV), a few
times a month, often under time pressure. A wrong send is public and can't be taken back, so the
job is to get the right message to the right people, once, and know it arrived.

Secondary audiences: citizens who receive the emails (they see the email, the unsubscribe page
and protected-message pages, never the app); agency developers who send transactional email
through the API (S-080..S-083).

## Product Purpose

Postman lets any officer with a `.gov.sg` address email large groups of citizens safely: write a
personalised message, upload recipients, check who will and won't receive it, send a test, send,
and see delivery, bounces and complaints. Success is an officer sending a campaign correctly the
first time without help, and citizens trusting what arrives.

Postwoman is the internal codename for this ground-up rewrite of legacy Postman
(legacy.postman.gov.sg); users only ever see "Postman" (D-092).

## Positioning

The official government channel for emailing the public. Citizens see "<agency> via Postman" from
`info@mail.postman.gov.sg` (D-066, D-099) under the gov.sg masthead, so they can trust it. It is
free for agencies. It is built so an officer can't send to the wrong people or send something they
didn't check: every irreversible action names its object and size, recipients are checked at
upload, and the real delivery state is shown, never an optimistic one.

## Operating Context

- Officers work on government laptops in a desktop browser (layouts are checked at 1280×720 and
  up, and down to 320 px); sign-in is a one-time code to their `.gov.sg` email (D-052).
- Recipients come from Excel-made CSV files of up to 1M rows and 200 MB, with personalisation
  columns used as `{{fields}}` in the message (D-022, D-083).
- One campaign page holds the whole job as a checklist: To, From, Message, Test, then Send
  (D-090, D-095). Sending can be stopped and resumed; a send halts itself on too many bounces (D-147).
- A test send is recommended, not required; skipping it needs an explicit acknowledgement (D-106).
- Email only, via Amazon SES (D-015). SMS, Telegram, WhatsApp and demo campaigns are dropped.

## Capabilities and Constraints

- Built: sign-in, campaign list, campaign page, rich-text editor with Word paste and tables,
  CSV upload and review (invalid, repeated, unsubscribed and blacklisted rows), test send, send
  with confirmation, sending status with delivery, bounce and complaint counts, citizen email theme.
- Built and tested in P0 wave 1 (D-146 to D-152): stop and resume, auto-halt on
  bounces, delivery report CSV, global blacklist, one-click unsubscribe with a no-JS citizen page.
- Built and tested in P0 wave 2 (D-153 to D-157): mailing lists and choosing a list as recipients,
  scheduling in Singapore time, live progress counts, API keys and the transactional email API (no
  attachments yet, S-090). Copy follows "say it once" (D-156): each fact once per screen, warnings only
  next to actions that can't be undone.
- Planned (backlog): password-protected email (S-072, wave 3), documentation site (S-103),
  analytics (S-104).
- Images in a message load only from file.go.gov.sg, file.for.sg, file.for.edu.sg, postman.gov.sg
  or api.postman.gov.sg over https (S-033, D-134). A draft with any other image still saves; test
  and send are held with the host named, and an image a field fills in from elsewhere is removed.
- Constraints: all times shown in Singapore time and labelled; recipient data deleted 30 days after
  sending (D-022); no recipient data, message content or officer emails in analytics or logs.
- Terminology: "campaign", "recipients file", "field" (a `{{name}}` placeholder), "test",
  "send", "bounced", "reported as spam", "unconfirmed".
- Undecided: usage numbers per feature (Q-002); production sending quota (Q-012).

## Brand Commitments

- Name: "Postman" everywhere users see it (D-092). Citizen-facing sender: "<agency> via Postman".
- gov.sg masthead on signed-out and citizen-facing pages only (V-6); footer links per D-077.
- Visual system "Envelope" (human, 2026-10-30, D-114): the Postmark palette on warm rough paper; each campaign
  is an envelope (return address, stamp, address block) with the letter tucked under it. Recorded in `DESIGN.md`;
  references in `docs/rewrite/ux/redesign/round-3/envelope/`. Replaces Postmark's composition (D-071, D-108).
- Voice: plain language, no jargon, say exactly what will happen before it happens
  (`docs/rewrite/ux/journeys.md` §0). Sign-in tagline: "Email citizens, safely and at scale.
  For Singapore public officers."

## Evidence on Hand

- Legacy feature inventory and screen audit with pain points: `docs/rewrite/legacy-inventory.md`,
  `docs/rewrite/ux/legacy-screen-audit.md`.
- Mockups of every built screen: `docs/rewrite/ux/mockups/`.
- Local load test results (100k recipients, 0 duplicates):
  `docs/rewrite/notes/fullstack-engineer-s052b-load.md`.
- Absent, do not fabricate: usage analytics, officer testimonials, agency case studies, production
  volumes.

## Product Principles

1. Say exactly what will happen before it happens: name the campaign, the count and the file.
2. Show the real state, never an optimistic one; errors are always shown.
3. Catch mistakes at the earliest step (upload, writing), not after sending.
4. Nothing is lost by accident; drafts save themselves.
5. Calm and plain: warnings inform rather than alarm (D-106 (5)).

## Accessibility & Inclusion

WCAG 2.2 AA for every officer and citizen page (`docs/rewrite/ux/accessibility.md`, S-102): full
keyboard use, visible focus, screen-reader announcements for state changes only, no colour-only
status, motion respects `prefers-reduced-motion`.
