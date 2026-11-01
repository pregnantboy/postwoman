# ADR 0005: Image hosts are enforced in the email renderer, not only on the stored body

- Status: **accepted** (2026-11-01, D-134)
- Owner: system-architect. Reviewer: infra-expert (IE-42)
- Related: D-006, D-127, D-132, D-134; `docs/rewrite/notes/system-architect-s033.md` (rule, paths, tests)

## Context

S-033 makes the server block test and send of message bodies with images outside `IMAGE_HOSTS` (`packages/contracts/src/index.ts:24`). Legacy only
checked in the browser: `filterImageSources` (`legacy/shared/src/templating/xss-options.ts:148-176`) is never enabled on the server
(`legacy/backend/src/email/services/email-template.service.ts:22`, `legacy/worker/src/core/loaders/message-worker/email.class.ts:14`).

A check on the stored body is not enough. A body may use a field as an image source, `<img src="{{photo}}">` (legacy parity, and the
editor allows it), and a field value may hold a whole `<img>` tag; `template()` fills values unescaped, then sanitises
(`packages/templating/src/template.ts:32-42`). The value comes from the recipient file, so a foreign image (a tracking pixel) can
reach citizens after the body passed every save and send check.

## Decision

The rule is one predicate (`isAllowedImageSrc`, `packages/contracts`). It is applied (a) as a test/send blocker to the officer's
stored body (no check on save, D-134 (1)), and (b) inside `TemplateRenderer.template()`'s sanitise, after fields are filled, where an `<img>` whose `src` fails
is removed whole (an emptied `src` would leave an empty box; IE-42). (b) is the one chain behind the preview, the test and every worker send (`themedFor`, `packages/core/src/campaigns/test-send.ts:94`),
so no rendered email can load an image from elsewhere, whatever the row holds.

## Alternatives considered

- **Save and send checks only.** Leaves the field-value route open.
- **Ban fields as image sources.** Closes it at save, but breaks legacy parity (per-recipient images on an allowed host, e.g. QR codes)
  and still misses a value that holds an `<img>` tag.
- **Check every row when the recipient file is checked.** Catches it earlier, but adds work to the import for a rare case and still
  needs (b) for a body changed after the import.
- **Fail the delivery instead of dropping the image.** Possible; a product call (note §6 (2)). Dropping is simpler and visible in preview.
- **Empty the `src` instead of removing the tag.** Equally safe, but the citizen sees an empty box of the set width (IE-42).

## Consequences

- The renderer depends on the allow-list; changing the list changes what every future send renders (intended).
- The preview CSP can be narrowed to the listed hosts and `APP_ORIGIN` without breaking any preview (IE-41).
- Adding a URL-loading tag or attribute to `XSS_EMAIL_OPTION` must extend the predicate's reach (note I6).
