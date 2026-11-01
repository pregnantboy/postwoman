# S-033 design note: server-side image-host allow-list (SA-47)

**Ruled in D-134 (2026-11-01):** save never rejects (D-067 stands); test, send and render check; row images dropped; copy per D-134 (4);
fullstack-engineer-2 owns `packages/core`, the contracts additions and `apps/web/src/campaigns/blockers.ts`. Sections below are updated to the ruling.

Owner: system-architect. Cross-review: infra-expert (IE-42). Rules on: `team-lead` (PM). Builds: fullstack-engineer-2 (FE-87, FE-88).
Inputs: D-006, D-127, D-132 (2)-(4); backlog S-033; legacy inventory F-21. ADR: `docs/rewrite/adr/0005-image-hosts-enforced-in-the-renderer.md`.

## 1. What legacy did

- The mechanism exists but the server never used it. `filterImageSources` (`legacy/shared/src/templating/xss-options.ts:148-176`)
  throws `TemplateError` for an `img src` whose `hostname` is not in the list, and `TemplateClient` turns it on only when
  `allowedImageSources` is passed (`legacy/shared/src/templating/template-client.ts:26-30`). Every backend and worker client is
  built without it: `legacy/backend/src/email/services/email-template.service.ts:22`, `legacy/worker/src/core/loaders/message-worker/email.class.ts:14`,
  `legacy/worker/src/core/loaders/message-worker/index.ts:24`, `legacy/backend/src/core/services/protected.service.ts:17`.
- Only the browser checked: the editor's image dialog (`legacy/frontend/src/components/common/rich-text-editor/utils/image.ts:26-30`,
  `URL.host`) and the protected-email CSV preview of the first row (`legacy/frontend/src/services/validate-csv.service.ts:21-26,70`).
  The list is the `allowedImageSources` locale string (`legacy/frontend/src/locales/en/messages.po:89-90`, read in `legacy/frontend/src/config.ts:89`),
  which also held `api-staging.postman.gov.sg` and `localhost:4000`.
- Gaps we do not port: (a) the shared check skipped anything that wasn't an absolute `http(s)` URL (`isValidHttpUrl`,
  `xss-options.ts:20-27`), and xss's default `safeAttrValue` keeps any value starting with `/`, so `//evil.example/p.png`
  (protocol-relative) passed; so did `data:image/...`, `ftp://` and relative paths. (b) The shared check compared `hostname`
  (no port) while the editor compared `host` (with port). (c) `{{field}}` image sources were skipped "to account for variable
  value" (`xss-options.ts:158`), and the filled-in value was never checked on the server.

## 2. Postwoman today

- `IMAGE_HOSTS` (`packages/contracts/src/index.ts:24`) is the list; the app CSP allows `https://` + each (`apps/api/src/app.ts:71`, D-127);
  the editor dialog checks `URL.host` and accepts `http:` or `https:` (`apps/web/src/editor/RichTextEditor.tsx:80-90`).
- The server sanitises with `XSS_EMAIL_OPTION` (`packages/templating/src/xss-options.ts`), which keeps any `img src` xss's default
  allows (http, https, `data:image/`, ftp, `/`, `./`, `../`, `#`, `mailto:`, `tel:`), plus `{{field}}` and `cid:`.
- `img src` is the only way a body can load a remote resource: the allowlist has no `srcset`, `background` or `<link>`, and a style
  with `url(` is dropped (D-068). Adding a tag or attribute that loads a URL to `XSS_EMAIL_OPTION` must extend this check (invariant I6).
- The subject can't carry an image: the theme renders it as text (`packages/templating/src/theme/index.ts:116`). Preview text is plain
  text (`packages/core/src/campaigns/index.ts:204`). So the check is body only, as D-132 (2) says.

## 3. The rule

One predicate, `isAllowedImageSrc(src: string): boolean`, in `packages/contracts` (no dependencies, so the web's main bundle, the
editor and the server share it without bundle cost, D-075). `src` is the URL the browser would fetch: entities decoded, trimmed.

| `src` | Allowed? | Why |
|---|---|---|
| `https://<host>/...`, `host` exactly one of `IMAGE_HOSTS` | yes | The list. Compared on WHATWG `URL.host` (lower-cased, default port dropped), as the editor does. |
| A subdomain of a listed host (`x.file.go.gov.sg`) | **no** | Exact match, as legacy (`indexOf`). The hosts are shared file services; a subdomain is a different service. |
| A listed host with a port (`https://file.go.gov.sg:8443/`) | no | `URL.host` keeps the port, so it doesn't match. |
| `https://file.go.gov.sg@evil.example/` | no | `URL.host` is `evil.example`; the URL parser is the browser's, so there is no parser mismatch. |
| `http://<listed host>/...` | **no** | https only. The app CSP already lists only `https://` hosts (D-127), so an `http` image shows broken on the compose sheet anyway. Change from legacy and from the editor (FE-85 aligns the dialog, §6). |
| `data:...` | **no** | Not a host. Lets an officer or API caller embed up to `MESSAGE_BODY_MAX` bytes the editor can't produce (tiptap Image drops `data:` on paste and parse: `allowBase64` defaults to false, `@tiptap/extension-image` 3.32.0); many inboxes block it. Change from legacy's server, same as legacy's editor. |
| Relative (`/x.png`, `./x`, `../x`), protocol-relative (`//evil.example/x`), `ftp:`, `mailto:`, `tel:`, `#`, empty | no | `new URL(src)` with no base throws or isn't https. Relative paths would resolve against the app origin in the preview. |
| `cid:...` | yes | Not a fetch: a part of the same email. Kept as `XSS_EMAIL_OPTION` keeps it (legacy `isCid`). |
| Only a field, `{{name}}` (as the existing `KEYWORD_REGEX`) | yes **in a stored body** | Parity (legacy and `RichTextEditor.tsx:81`). The value comes from the recipient row, so the renderer checks it (§4, row R). |

The list stays a code constant (D-132 (2)). The comment at `contracts/src/index.ts:21-23` loses "S-033 moves them to config" and
gains "the server enforces them (S-033)". `apps/web/src/editor/EditorPage.tsx:11` (dev-only page) keeps its extra hosts; it's not a
save path.

## 4. Every path that saves or sends a body, and where the check sits

The blocker goes in `packages/core`, not in the route, so every route that calls core gets it (today only the
session route; a `/v1` campaign API does not exist yet and would call the same core function).

| # | Path | Entry | Check | Result |
|---|---|---|---|---|
| S | Save (UI autosave and any API caller) | `PUT /api/campaigns/:id/message` (`apps/api/src/campaigns.ts:128-136`) → `saveMessage` (`packages/core/src/campaigns/index.ts:195-246`) | **No check (D-134 (1)).** The body is sanitised and saved like any draft (D-067). | 200; the image is a message problem shown by the blocker. |
| T | Test send | `POST /api/campaigns/:id/test-send` → `draftBlockers` (`packages/core/src/campaigns/test-send.ts:183`) | New message blocker in `messageBlockers` (`packages/core/src/campaigns/blockers.ts:23-33`). | 409 `test_blocked` with `{ code: 'image_host_not_allowed' }` in `blockers`. |
| N | Send (now or scheduled) | `POST /api/campaigns/:id/send` → `draftBlockers` (`packages/core/src/campaigns/send.ts:45`) | The same blocker (one line covers T and N). | 409 `send_blocked`. Covers a body stored before S-033 (D-132 (3): no backfill). A scheduled campaign is no longer a draft, so its body can't change after this check. |
| R | Render, every recipient: test, preview, worker | `themedFor` (`test-send.ts:94-104`) → `emailRenderer.template()` (`packages/templating/src/template.ts:32-42`); worker at `packages/core/src/delivery/send.ts:150` | Inside `TemplateRenderer.template()`'s sanitise (after fields are filled): an `img src` that fails the predicate (with the `{{field}}` exception **off**) removes the whole `<img>` element (xss `onTag` returning `''`), so no request is made and no empty box of the set width shows (IE-42). | The email goes out without that image. See ADR 0005. |

Why R is needed: `<img src="{{photo}}">` passes T and N, and the row then supplies `https://tracker.example/p.png`; a field value
can also hold a whole `<img>` tag, since `template()` inserts values unescaped and then sanitises (`template-client.ts:56`,
`template.ts:41`). Without R, a recipient file is a way round S-033. Because preview uses the same chain, the officer sees the gap in
the preview and the test before sending.

How T and N read the sources: from the sanitised HTML with xss's own parser (a `FilterXSS` pass whose `onTagAttr` collects `img src`
after `xss.friendlyAttrValue`), not a regex, so `https&#58;//evil.example`, `HTTPS://EVIL.EXAMPLE` and `&#x68;ttps://` are judged as the
browser reads them. Do not throw `TemplateError` for this: `parses()` would report it as `template_invalid` and `fieldsOf` swallows it.

The app CSP (`app.ts:71`) is unchanged. The preview CSP is IE-41's; with R in place every image reaching the preview is a listed host,
`cid:` or the crest at `APP_ORIGIN` (`theme/index.ts:167`), so narrowing `img-src` to those (and dropping `data:`, which the theme
does not use) loses nothing.

## 5. Error code and copy (D-134 (4))

- Code `image_host_not_allowed`, a message blocker only. Added to `TestBlockerCode` (`packages/contracts/src/test-send.ts`), so
  `SendBlockerCode` inherits it (`packages/contracts/src/send.ts:20-24`). Test-send answers 409 `test_blocked`, send 409 `send_blocked`.
- Copy comes from one function in contracts. Flag on the message: "Replace the image from <host>. Images can only come from file.go.gov.sg,
  file.for.sg, file.for.edu.sg, postman.gov.sg or api.postman.gov.sg, at an address starting with https://." (for `data:` or relative:
  "an image that isn't a web address"). Send's reason: "Fix the flagged section first: Message." The image dialog uses the same list
  sentence; an allowed host over `http:` gets "Enter the full image address, starting with https://."

## 6. Consequences (as ruled, D-134)

1. D-067 stands: a draft with a foreign image saves. The editor flags it (dashed "Image from <host>" box, which also stops the browser
   fetching it) using `isAllowedImageSrc`, so it flags exactly what the blocker blocks (checklist J9).
2. Row values (R) are dropped, whole `<img>`, counted per worker chunk (`images_dropped`), never the host.
3. Owners: fullstack-engineer-2 for `packages/core` (blocker, render check), the contracts predicate and copy function, and
   `apps/web/src/campaigns/blockers.ts`; fullstack-engineer uses them in `editor/` and `MessageView.tsx` (FE-85).
4. `http:` and `data:` images become problems: FE-85 aligns the dialog.

## 7. Test matrix for FE-87/FE-88 (SA-48 checks it)

Inputs: each of the five hosts over https (accept); `https://evil.example/p.png`; `https://x.file.go.gov.sg/p.png`;
`http://file.go.gov.sg/p.png`; `https://file.go.gov.sg:8443/p.png`; `https://file.go.gov.sg:443/p.png` (accept: `URL.host` drops the default port, as the CSP does, IE-42); `https://file.go.gov.sg@evil.example/p.png`; `//evil.example/p.png`;
`/p.png`; `data:image/png;base64,iVBO`; `https&#58;//evil.example/p.png`; `<img src="https://evil.example/p.png" src="https://file.go.gov.sg/a.png">` and the reverse order (both blocked and removed: every `src` on an `<img>` must pass, since browsers take the first and other parsers may not; SA-48); `{{photo}}` (accept at T/N); `cid:logo` (accept).

| Path | Test |
|---|---|
| Predicate | Unit table over all inputs, in `packages/contracts`. |
| S | Int test on `PUT .../message` as an API caller (raw body, no editor): a foreign image **saves** (200, version bumped, body stored sanitised); FE-87's rejection tests become this (D-134 (1)). |
| T, N | Int tests with a body written to the DB directly (a pre-S-033 draft): test-send and send return 409 with the blocker; an allowed host passes. |
| R | `template()` unit tests: `{{photo}}` with a foreign value, and a value holding `<img src="https://evil.example/p.png">`, render without a foreign `src`; an allowed-host value keeps it. Preview int test: the HTML has no foreign `src`. |
| CSP | `app.test.ts` still pins `img-src` from `IMAGE_HOSTS`. |
| Web | `blockers.ts` unit test for the new blocker; editor dialog rejects `http:` (FE-85). |

## 8. Invariants (added to the checklist for SA-52)

- I1 No email (test or campaign) contains an `img src` outside `IMAGE_HOSTS` over https, `cid:` excepted (R).
- I2 A body with a foreign image saves (D-067) but can't be tested or sent (T, N), through the UI or the API.
- I3 One predicate, shared by server, blockers and editor.
- I4 The check reads sources as the browser does (entities decoded, URL parser).
- I5 Ops (IE-42): T and N log once per request with the campaign id and the host (the officer's own body), never the full URL. R logs
  no host (a row value's host can be personal): one line per worker chunk with run id, chunk no and count (as every worker-send line; the run gives the campaign), and the `images_dropped`
  metric (infra.md §7.1).
- I6 A new URL-loading tag or attribute in `XSS_EMAIL_OPTION` extends this check.
