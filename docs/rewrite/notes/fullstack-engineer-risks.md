# FE-1: Legacy technical risk list (parity hot spots)

Owner: fullstack-engineer. Status: done (2026-10-15). Source: read-only clone in `legacy/`.
All paths below are relative to `legacy/`. Line numbers are from the clone at time of reading.

Each item: **Legacy does** / **Where** / **Risk if wrong** / **Test idea**.
Items marked **DECIDE** are legacy bugs or quirks where PM must choose parity or fix.

---

## 1. Template syntax, escaping and XSS sanitisation

Shared by backend, worker and frontend: `shared/src/templating/template-client.ts`,
`shared/src/templating/xss-options.ts`. Built on `mustache.parse` (tokens only, never
`mustache.render`) plus `xss` (js-xss) and `cheerio`.

**1.1 Keyword rules**
- Legacy does: keywords are lowercased (case-insensitive match to CSV headers); only `\w` chars allowed; `{{}}`, `{{ a-b }}`, sections (`{{#x}}`, `{{^x}}`, `{{/x}}`) and `{{{x}}}` throw `TemplateError` with specific user-facing messages. `{{recipient}}` must have a value; other missing keys render empty.
- Where: `template-client.ts:76-153`
- Risk: a different engine (Handlebars, Liquid, real mustache render) accepts or rejects different templates; existing saved templates break or newly allow code-like syntax. Error strings are parity surface for officers.
- Test: golden table of (template, params) -> (output | exact error) ported from `shared/src/tests/templating/template-client.test.ts`; run against legacy and new client.

**1.2 Raw param insertion, then sanitise the whole output**
- Legacy does: param values are pushed into the output unescaped, then the joined string goes through `filterXSS`. So CSV values may carry whitelisted HTML (bold, links) into email. Sanitisation also runs when the template is saved (`backend/src/email/services/email-template.service.ts:178-179`), so stored bodies are already sanitised.
- Where: `template-client.ts:104-117,175-180`
- Risk: HTML-escaping params (the "safe" default in most engines) changes what recipients see for existing CSVs. Migration that re-sanitises or escapes stored bodies double-escapes them.
- Test: param `<b>x</b>` renders bold in email, stripped in SMS; param `<script>` removed in all channels; migrated template body is byte-identical.

**1.3 `_url` / `_link` auto-hyperlinking**
- Legacy does: any key ending `_url` or `_link` becomes `<a href="v" target="_blank">v</a>`.
- Where: `template-client.ts:108-115`
- Risk: officers rely on this naming convention; dropping it silently turns links into plain text. `javascript:` values must still be neutralised by `safeAttrValue`.
- Test: `{{pay_link}}` with `https://x` -> anchor; with `javascript:alert(1)` -> href stripped.

**1.4 Backslash and `\n` unescaping (Squirrelly leftover)** DECIDE
- Legacy does: after templating, `\'` -> `'`, `\\` -> `\`, and the two-character sequence `\n` becomes a real newline, in both template and param text.
- Where: `template-client.ts:173-178`
- Risk: keeping it means a literal `\n` in a CSV cell (e.g. a Windows path) is mangled; dropping it changes output for officers who used `\n` as a line break.
- Test: CSV cell `C:\new` and `line1\nline2` through both clients.

**1.5 Pre/post processing**
- Legacy does: optional `replaceNewLines` (`\n` -> `<br />`), `removeEmptyLinesFromTables` (regex strips newlines inside `<table>`), `removeEmptyLines` (cheerio `xmlMode: true` removes empty tags recursively, then collapses 2+ `<br>` into one).
- Where: `template-client.ts:183-239`
- Risk: cheerio xmlMode round-trip rewrites markup (self-closing tags, entity encoding); a different HTML parser gives different bytes and different rendering in Outlook.
- Test: corpus of real templates (from staging export) -> byte-compare legacy vs new output.

**1.6 Whitelists per channel**
- Legacy does: email allows a fixed tag/attr set incl. `style` with default CSS whitelist + `white-space`; `{{keyword}}` allowed raw in `a[href]` and `img[src]`; `cid:` allowed in `img[src]`. SMS allows only `br`. Telegram allows `b i u s strike del p code pre a[href]` and `tg://` links.
- Where: `xss-options.ts:33-145`
- Risk: Telegram rejects messages with unsupported HTML (`parse_mode: 'HTML'` in `worker/src/telegram/services/telegram-client.class.ts:10`); SMS shows raw tags; email loses formatting.
- Test: port `template-client.test.ts:207-347` cases verbatim.

**1.7 Image source allowlist only enforced in the browser** DECIDE (security)
- Legacy does: `filterImageSources` throws if `img[src]` host is not allowed. Only the frontend constructs `TemplateClient` with `allowedImageSources` (`frontend/src/services/validate-csv.service.ts:21-26`); no backend or worker code passes it (grep for `allowedImageSources` in `backend/src`, `worker/src` returns nothing). The list itself is read from the lingui catalog.
- Where: `xss-options.ts:152-176`
- Risk: API callers and anyone bypassing the UI can embed arbitrary remote images (tracking pixels). Rewrite should enforce server-side.
- Test: POST template with `<img src="https://evil.example/x.png">` directly to API -> rejected.

**1.8 Rich-text editor HTML round-trip**
- Legacy does: email body authored in draft-js 0.11.7 + react-draft-wysiwyg 1.15, converted with `draftjs-to-html` / `html-to-draftjs`; paste handling has its own test (`frontend/src/components/common/rich-text-editor/tests/RichTextPasting.test.ts`).
- Risk: draft-js is unmaintained. A new editor (TipTap/Lexical) must load every existing stored HTML body without losing tables, inline styles or `{{keyword}}` inside `href`.
- Test: load N stored bodies into new editor, export, run through 1.5 corpus compare.

## 2. CSV parsing

Server: `backend/src/core/services/parse-csv.service.ts` (papaparse 5.2 on an S3 stream).
Client: `frontend/src/services/validate-csv.service.ts`, `protect-csv.service.ts`.

**2.1 Header rules**
- Legacy does: headers lowercased and stripped of zero-width chars and BOM (`\u200B-\u200D\uFEFF`); `recipient` column required (`RecipientColumnMissing`); template keys must be a subset of headers (`upload.service.ts:208-217`); only the first row is test-hydrated.
- Where: `parse-csv.service.ts:40-56`, `backend/src/email/services/email.service.ts:279-303`
- Risk: Excel-saved CSVs (BOM, `Recipient` capitalised) fail if not normalised exactly the same way.
- Test: fixtures with BOM, zero-width space, mixed-case headers, missing recipient.

**2.2 Encoding and delimiter**
- Legacy does: UTF-8 assumed; no charset detection. Server lets papaparse auto-detect the delimiter; the protected-email path forces `,` (`protect-csv.service.ts:58,113`).
- Risk: Windows-1252/UTF-16 exports from Excel produce mojibake in names (Chinese/Tamil names common in SG). Semicolon CSVs work on one path and not the other.
- Test: UTF-16LE, Windows-1252, semicolon-delimited fixtures; decide supported set and assert clear errors for the rest.

**2.3 Errors and limits**
- Legacy does: skips empty lines; only the first `FieldMismatch` error is reported, other papaparse errors ignored; `NoRowsFound` if zero rows. `messageLimit` defaults to `Number.MAX_SAFE_INTEGER` and the only caller never passes it, so there is no row cap. Presigned PUT (180 s expiry) has no size limit. Chunking is 100 MB per DB insert batch.
- Where: `parse-csv.service.ts:14,28,67-81,116-126`; `upload.service.ts:44-64,365`
- Risk: rewrite adding caps will reject files that work today; not adding them leaves the memory/DoS hole. Messages must remain row-numbered for officers.
- Test: 1M-row file streams under a memory ceiling; row 5 with extra column -> error names line 5.

**2.4 Duplicates and normalisation** DECIDE
- Legacy does: no dedupe at upload or enqueue; duplicate rows each get a message. Email recipients `trim().toLowerCase()` (`email.service.ts:327`); SMS `trim()` only at upload, normalised at send (`backend/src/sms/services/sms.service.ts:225`); Telegram `trim()` then E.164 at upload (`backend/src/telegram/services/telegram.service.ts:247-257`); protected-email recipients not normalised at all (`backend/src/core/services/protected.service.ts:84-95`).
- Risk: dedupe changes recipient counts officers expect; no dedupe double-sends. Inconsistent normalisation breaks blacklist matching (blacklist join is exact string, see 3.1).
- Test: CSV with `A@x.com` and `a@x.com ` -> agreed count; same for `+6591234567` vs `91234567`.

**2.5 Upload pipeline concurrency**
- Legacy does: browser PUTs to S3 via presigned URL + JWT-signed `transaction_id`; backend enqueues a bee-queue (Redis) job with id = campaignId so duplicates collapse; worker takes `pg_try_advisory_xact_lock(campaignId)`; whole parse runs in one DB transaction; `async-retry` x3 only for `NoSuchKey`; `IfMatch` ETag mismatch -> "Please try again". Re-upload destroys old messages, resets stats, flips `campaign.valid`. Status is polled from `s3Object.temp_filename/error`.
- Where: `upload.service.ts:44-64,137-201,270-392`
- Risk: losing the lock or the single transaction gives half-imported lists or two lists merged.
- Test: two concurrent uploads for one campaign -> exactly one list, count matches file.

**2.6 Template changed after upload**
- Legacy does: if new template needs keys not in the uploaded CSV, deletes all messages and stats and asks for re-upload; else re-hydrates the first record and sets `valid`.
- Where: `email-template.service.ts:96-163`
- Risk: silently sending with blank fields, or data loss without warning.
- Test: upload CSV, add `{{newcol}}` to template -> campaign invalid, UI prompts re-upload.

## 3. Recipient validation

**3.1 Email**
- Legacy does: no format check at upload; `validator.isEmail` at send time in the worker, failure recorded as `error_code='Recipient is incorrectly formatted'`. Blacklisted recipients (`email_blacklist`, exact-match LEFT JOIN) are marked `INVALID_RECIPIENT` at enqueue. Transactional API validates with Joi `.email({ allowUnicode: false })`, lowercases.
- Where: `worker/src/core/loaders/message-worker/email.class.ts:132-134`; `backend/src/database/migrations/20210501133459-create-enqueue-messages-email-function.js`; `backend/src/email/routes/email-transactional.routes.ts:63-71`
- Risk: validating at upload (better UX) changes counts; two validators (validator.js vs Joi) disagree on edge addresses.
- Test: shared fixture list of edge emails run through every validator in the rewrite; one validator only.

**3.2 Phone (SMS, Telegram)**
- Legacy does: custom SG regex `^(\+?65)?(8|9)\d{7}$` accepted even when libphonenumber says invalid "because libphonenumber's validation is out of date"; otherwise parse with default country SG, retry with `+` prefix; output E.164. SMS normalises at send time (`worker/.../sms.class.ts:89`); Telegram normalises at upload (`TelegramTemplateService.validateAndFormatNumber`, `telegram.service.ts:252-257`).
- Where: `shared/src/utils/phone-number.service.ts:3-28` (libphonenumber-js 1.10.6 `/max`)
- Risk: upgrading libphonenumber or dropping the regex rejects valid SG numbers (new 8/9 ranges) or accepts 3-prefixed ones.
- Test: port `backend/src/core/services/tests/phone-number.service.test.ts`; add SG 8xxxxxxx/9xxxxxxx, foreign numbers without `+`.

**3.3 Telegram recipient resolution**
- Legacy does: recipients are phone numbers; enqueue joins `telegram_subscribers.phone_number` to get `telegram_id`, and requires a `bot_subscribers` row for the campaign's bot; otherwise invalid. Subscribers are created when a citizen shares their contact with the bot (`backend/src/telegram/utils/callback/handlers/contact.ts`).
- Where: `backend/src/database/migrations/20210502052853-create-enqueue-messages-telegram-function.js:19-48`
- Risk: phone format mismatch between stored subscriber and CSV (see 2.4) silently drops recipients.
- Test: subscriber stored as `+6591234567`, CSV `91234567` -> delivered.

## 4. Rate limiting and send-rate controls

**4.1 Campaign send rate**
- Legacy does: officer-chosen rate (email default 225/s, `EMAIL_DEFAULT_RATE`); split into `ceil(rate / maxRatePerJob)` jobs (default 150) so several workers share a campaign; each worker loop fetches `rate` messages, `Promise.all` sends, pads to >= 1 s. One credential is used by only one campaign at a time (`is_credential_used`), FIFO by `job_queue.id`; `visible_at` drives scheduling. Design goal: under-send rather than over-send (Twilio limits).
- Where: `backend/src/core/config.ts:505-546`; `backend/src/core/services/job.service.ts:59-100`; `worker/src/core/loaders/message-worker/index.ts:287-334`; `backend/src/database/migrations/20221116075840-update-get-next-job.js`; `docs/sending.md`
- Risk: a queue-based rewrite (SQS etc.) without a per-credential token bucket over-sends and gets officers' Twilio accounts throttled/suspended; losing per-credential exclusivity changes ordering.
- Test: simulated provider records timestamps; 1000 msgs at rate 50 -> no 1 s window > 50; two campaigns on one credential never interleave.

**4.2 Transactional email API rate limit**
- Legacy does: Redis-backed `express-rate-limit`, key = user id, 1 s window, max = `user.rate_limit` for API key, 10 for cookie sessions. Draft rate-limit headers returned. Login OTP route: 5 req/s.
- Where: `backend/src/email/middlewares/email-transactional.middleware.ts:376-393`; `backend/src/core/middlewares/auth.middleware.ts:150-167`; `backend/src/core/models/user/user.ts:25`; `backend/src/core/routes/auth.routes.ts:155-162`
- Risk: per-user limits are contractual for agency integrations; changing semantics (per key vs per user, window size) breaks them.
- Test: user with rate_limit 3 -> 4th request in 1 s gets 429 with legacy body.

**4.3 Transactional SMS has no app-level rate limit**
- Legacy does: `/transactional/sms/send` has no rate-limit middleware; only Twilio's 429 is mapped to `ApiRateLimitError`.
- Where: `backend/src/sms/routes/sms-transactional.routes.ts:53-59`; `backend/src/sms/middlewares/sms-transactional.middleware.ts:116-122`
- Risk: rewrite adding a limit can break existing integrators; decide and document.
- Test: n/a until decided.

## 5. Retries and idempotency

**5.1 Campaign sending is at-least-once on crash, not exactly-once**
- Legacy does: `get_messages_to_send_email` sets `sent_at` before the send; worker sends, then sets `delivered_at`/status. Logger finalises a SENT/STOPPED job when all `sent_at` rows have `delivered_at`, OR 20 s after the latest `sent_at`. A worker death between `sendMail` and the UPDATE leaves the row with status NULL; `retry_jobs` re-enqueues status NULL/ERROR rows, so that recipient can be emailed twice. Retry only allowed when every job is LOGGED and not future-scheduled; retry reuses the old job row to keep priority.
- Where: `backend/src/database/migrations/20210502060116-create-get-messages-to-send-email-function.js`; `20210502063953-create-log-next-job-email-function.js`; `20221117032235-update-retry-jobs.js`; `worker/.../email.class.ts:155-181`; `docs/sending.md` ("each message is sent exactly once" is the stated goal)
- Risk: the 20 s timeout can also finalise a job while a slow batch is still in flight. Rewrite must state its guarantee explicitly and use a provider idempotency key where one exists.
- Test: kill worker mid-batch (fault injection), retry -> count duplicates; must be <= in-flight batch size and documented.

**5.2 Transactional API has no idempotency key**
- Legacy does: `saveMessage` inserts a row, then `sendMessage` sends; client timeouts/retries create duplicate rows and duplicate emails/SMS.
- Where: `email-transactional.routes.ts:131-153`; `email-transactional.middleware.ts:111-180`
- Risk: adding `Idempotency-Key` is a cheap win but must be optional for backward compatibility.
- Test: same key twice -> one send, same response body.

**5.3 Stop / halt**
- Legacy does: stop sets job STOPPED; resume = retry. Email campaigns auto-halt when hard bounces > 10 AND > 10 % of processed (`MIN_HALT_NUMBER`, `MIN_HALT_PERCENTAGE`); halted campaigns send a notification email to the officer.
- Where: `backend/src/email/utils/callback/query.ts:139-200`; `worker/.../index.ts:337-400`
- Risk: halt protects the shared SES reputation; missing it endangers every agency's deliverability.
- Test: 11 hard bounces of first 20 -> campaign halted, no further sends.

## 6. Provider callbacks and status mapping

**6.1 SES (via SNS HTTP)**
- Legacy does: SNS basic auth challenge (401 + `WWW-Authenticate`, then credentials); `SubscriptionConfirmation` only logged (202), confirmed manually. Each record must carry the `X-SMTPAPI` header auth `{username, hash=HMAC(secret, username)}` set on the outbound mail, else fall back to SNS RSA-SHA1 signature check. `unique_args.message_id` = our row id; `isTransactional` routes to the transactional table. Events for cc/bcc recipients ignored.
- Where: `backend/src/email/middlewares/email-callback.middleware.ts:6-65`; `backend/src/email/utils/callback/parsers/ses.ts:36-325`; `shared/src/clients/mail-client.class/index.ts:56-81`
- Risk: the auth hash travels in a header every recipient can read, so it is replayable; the rewrite should use SNS signature verification (SignatureVersion 2) or an SQS subscription. Keep message-id mapping so in-flight legacy mails still resolve after cutover.
- Test: forged callback with copied X-SMTPAPI but no basic auth -> 401; valid SNS v2 signature -> processed.

**6.2 Status precedence and ordering**
- Legacy does: Delivery -> `SUCCESS` unless already `READ`; Open -> `READ` (only if no error); Bounce Permanent -> `error_code='Hard bounce'`, other bounce -> `'Soft bounce'`, both set `status='INVALID_RECIPIENT'`; Complaint -> `error_code=complaintFeedbackType`. Out-of-order events guarded by `receivedAt < timestamp`.
- Where: `backend/src/email/utils/callback/update-status.ts:25-71`; `query.ts:35-137`
- Risk: stats and delivery reports officers download change meaning. Soft bounce counted as invalid recipient is arguably wrong. DECIDE
- Test: event sequences (Delivery, Open), (Open, Delivery), (Delivery, Bounce) with timestamps -> final status table.

**6.3 Blacklisting: complaints never blacklist** DECIDE (bug)
- Legacy does: `shouldBlacklist` returns true for hard bounce or non-`not-spam` complaint, but the address list is read only from `bounce.bouncedRecipients`, so complainers are never added to `email_blacklist`.
- Where: `backend/src/email/utils/callback/parsers/ses.ts:117-133,216-231` (only SES writer to `email_blacklist`; SendGrid parser is the other)
- Risk: parity = keep emailing people who marked us spam (SES reputation). Recommend fix.
- Test: complaint event -> recipient in blacklist; next campaign marks INVALID_RECIPIENT.

**6.4 Twilio**
- Legacy does: `statusCallback` URL embeds basic auth `username:HMAC(secret, username+messageId+campaignId)` with bcrypt fallback; no `X-Twilio-Signature` validation. Only `sent|delivered|undelivered|failed` processed; any `ErrorCode` -> ERROR; success only if no prior error (multi-segment SMS). Transactional uses `MessageSid` lookup.
- Where: `backend/src/sms/services/sms-callback.service.ts:15-200`; `backend/src/sms/routes/sms-callback.routes.ts`; `worker/src/sms/services/twilio-client.class.ts:70-85` (duplicated in `shared/src/clients/twilio-client.class/index.ts`)
- Risk: callback URLs for already-sent messages keep arriving after cutover; new auth must accept old URLs for a window.
- Test: replay recorded legacy callback against new endpoint -> accepted and mapped.

**6.5 Telegram**
- Legacy does: webhook route is `/callback/telegram/:botToken`; bot token in the path (and so in access logs). Send errors stored as `code: description`; no handling of Telegram 429 `retry_after`.
- Where: `backend/src/telegram/routes/telegram-callback.routes.ts`; `backend/src/telegram/middlewares/telegram-callback.middleware.ts:12-16`; `worker/.../telegram.class.ts:101-150`
- Risk: changing the webhook URL requires re-calling `setWebhook` for every stored bot at cutover. Use `secret_token` header in the rewrite.
- Test: migration script dry-run lists every bot and new webhook URL.

## 7. Protected (password) email

- Legacy does: encryption happens in the browser. PBKDF2-SHA256, 4000 iterations, salt = per-message UUID, AES-GCM-256, 12-byte random IV, 128-bit tag; ciphertext stored as `base64(cipher).base64(iv)`; server stores `passwordHash = base64(sha256(rawDerivedKey))` and returns the payload only if the hash matches; link is `${protectedUrl}/1/${id}` where `1` = `PROTECT_METHOD_VERSION`. Template may only use `recipient`, `protectedlink` (+ optional keys). CSV must have `recipient,password`.
- Where: `frontend/src/services/crypto.service.ts:6-128`; `frontend/src/services/protect-csv.service.ts:22-52`; `backend/src/core/services/protected.service.ts:16-121`; `frontend/src/services/decrypt-mail.service.ts`
- Risk: any parameter change makes every migrated protected message unreadable; upgrades (e.g. 600k iterations per OWASP) need version 2 alongside version 1 decrypt. 4000 iterations + server-held hash means an offline brute-force of weak passwords is feasible from a DB leak. The browser builds the output CSV by string concat with `recipient` unquoted (`protect-csv.service.ts:46`), so a recipient containing `,` or `"` corrupts the row.
- Test: fixtures encrypted by legacy code decrypt in the new viewer (known-answer test); recipient with comma round-trips.

## 8. Unsubscribe tokens

- Legacy does: link `/unsubscribe/v1?c=<campaignId>&r=<recipient>&h=<hex HMAC(algo,key) of "campaignId.recipient">`; only `v1` exists; versioned key config. Unsubscribe and re-subscribe are per campaign (`unsubscribers` table, upsert/soft delete, with reason). Unsubscribers are NOT excluded from later sends: `unsubscribers` is referenced only by its migrations and stats/report code, not by enqueue SQL or the worker. Only `email_blacklist` suppresses. Mail sets `List-Unsubscribe: <url>` but no `List-Unsubscribe-Post` (RFC 8058 one-click). Test sends use `${unsubscribeUrl}/test`. `timingSafeEqual` throws on length mismatch (500 instead of 400).
- Where: `backend/src/core/services/unsubscriber.service.ts`; `worker/.../email.class.ts:92-114`; `backend/src/core/routes/unsubscriber.routes.ts`; `shared/src/clients/mail-client.class/index.ts:76-81`; `backend/src/email/services/email-stats.service.ts:20,65`
- Risk: links in already-delivered emails must keep validating after cutover (same key, same format). Gmail/Yahoo bulk-sender rules expect one-click unsubscribe. DECIDE whether unsubscribe should suppress future sends from the same officer/agency.
- Test: legacy-generated link validates in new service; tampered `r` -> 400 (not 500).

## 9. Attachments

- Legacy does: transactional email only accepts attachments via multipart form-data (JSON attachments rejected); per-file and cumulative limit 10 MiB; busboy `fieldSize = bodySizeLimit + 1` so oversize bodies reach Joi (1 MiB body limit); attachments forbidden from the default `@mail.postman.gov.sg` from-address; type check by magic bytes (`file-type`) falling back to filename extension, against an extension allowlist; `cid:` inline images supported; cc+bcc <= 49 (SES 50-recipient cap). `sanitizeFiles` does the extension check only; there is no malware scan. Campaign "common attachments": upload (cookie auth, up to 50 MB, no type check) to a separate bucket; download `GET /:attachmentId/:fileName` is unauthenticated, protected only by the UUIDv4.
- Where: `backend/src/email/routes/email-transactional.routes.ts:131-153`; `backend/src/core/middlewares/file-attachment.middleware.ts:18-160`; `backend/src/core/services/file-extensions.service.ts`; `backend/src/core/services/file-attachment.service.ts:31-49`; `backend/src/core/routes/common-attachment.routes.ts`; `backend/src/core/config.ts:737-755`; `email-transactional.middleware.ts:366-374`
- Risk: the filename-extension fallback lets text-like files through by name only; no AV scan on either path. Unauthenticated download links are embedded in sent emails, so the rewrite must keep them resolving (or redirect) after cutover.
- Test: renamed `.exe` as `.pdf` -> rejected; 10 MiB + 1 byte -> 413-equivalent with legacy message.

## 10. API-key transactional endpoints

- Legacy does: key format `<name>_<version>_<base64 33 random bytes>`; stored as `<name>_<version>_<bcrypt(random, fixed global salt) minus salt prefix>` so lookup is a deterministic equality query; `validUntil` expiry; key parsed with `split('_')`. Endpoints: `/transactional/email/send|list|get`, `/transactional/sms/...`, govsg transactional. List limits: email 1-1000, SMS 1-100.
- Where: `backend/src/core/services/api-key.service.ts`; `backend/src/core/services/auth.service.ts:177-190`; `backend/src/core/routes/api-key.routes.ts`; `email-transactional.routes.ts:97-127`; `sms-transactional.routes.ts:20-60`
- Risk: changing the hash scheme invalidates every agency's integration at cutover. The request/response JSON shape (snake_case, `has_more`, status enums) is a public contract. OpenAPI docs exist via route comments.
- Test: contract tests generated from legacy responses (Bruno collection in `bruno/postman-email` is a starting point); legacy-issued key authenticates against new hash lookup.

## 11. i18n

- Legacy does: lingui 3.14 with a single `en` catalog (67 msgids in `frontend/src/locales/en/messages.po`). The catalog is also used as a config store: `allowedImageSources` and guide URLs are `t` macros (`frontend/src/config.ts:65-74`).
- Risk: low for translation (no other locales); medium for config, since the image allowlist and links disappear if the catalog is not carried over.
- Test: n/a; move these values to typed runtime config.

---

## Not in the brief (flag for PM / PM-1)

- GovSG / WhatsApp channel exists end to end: `backend/src/govsg/`, `worker/src/core/loaders/message-worker/govsg.class.ts`, `shared/src/clients/whatsapp-client.class/`, `frontend/src/components/dashboard/create/govsg`. Includes templates, verification passcodes, callbacks and a Slack alert on campaign errors (`worker/.../index.ts:170-218`).
- SendGrid callback parser still present (`backend/src/email/utils/callback/parsers/sendgrid.ts`); SNS fallbacks `smsFallback` / `emailFallback` (`worker/.../sms.class.ts:135-137`, `email.class.ts:27`).
- Scheduling and cancel (`visible_at`, `frontend/src/components/dashboard/create/cancel-scheduling-modal`), finalise/scheduled/halted notification emails (`worker/src/core/services/notification.service.ts`).
- Custom from-domains and automatic " via Postman" suffix on non-default sender names (`email-template.service.ts:186-209`); agency logo + masthead shown only for `.gov.sg` senders (`showMastheadDomain`); "BCC me" adds `bcc` param per row (`email.service.ts:313-330`); disable open tracking via separate SES configuration set (`mail-client.class/index.ts:111-133`).
- Twilio client is duplicated in `shared/` and `worker/src/sms/services/` with different callback hashing; a single implementation is needed.
- Login: email OTP (8 chars, Crockford-style alphabet) and one.gov.sg OIDC (auth code + PKCE, private_key_jwt) (`backend/src/core/services/auth.service.ts`, `one-gov-sg.service.ts`).
- Delivery reports expire 14 days after sending (strings in `messages.po`).

## Legacy dependency versions

| Area | Version | Source |
|---|---|---|
| Node | 18.15.0 (Docker `node:18-alpine`) | `.nvmrc`, `backend/Dockerfile` |
| TypeScript | 4.7.4 in backend/worker/shared/frontend; ^5.3.3 at root | each `package.json` |
| Frontend | React 18.1.0, react-scripts 5.0.1 + react-app-rewired 2.2.1 (CRA), react-router-dom 6.3, draft-js 0.11.7, react-draft-wysiwyg 1.15.0, lingui 3.14, papaparse 5.2.0, sass 1.49 | `frontend/package.json` |
| Backend | Express 4.21.1, Sequelize 6.29.1 + sequelize-typescript 2.1.6, pg 8.5.1, celebrate 12 (Joi), bee-queue 1.4.2, redis 3.1.2, express-rate-limit 5.5.1, express-session 1.18, helmet 3.23, openid-client 5.7.1, nodemailer 7.0.11, twilio 4.7.2, telegraf 3.38, AWS SDK v3 (3.370-3.499 mixed), dd-trace 5.26, Sentry node 5.30 | `backend/package.json` |
| Worker | same ORM/pg/nodemailer/twilio/telegraf, opossum 7, dd-trace 2.45 | `worker/package.json` |
| Shared | mustache 4.2.0, xss 1.0.13, cheerio 1.0.0-rc.10, libphonenumber-js 1.10.6, twilio 4.19.3 | `shared/package.json` |
| Tests | jest 27, ts-jest 27, supertest 6, msw 0.39, @testing-library/react 13, Playwright (e2e) | package files |
| Infra | sst 2.28.6, aws-cdk-lib 2.84 | `sst/package.json` |

Notes: CRA is deprecated; draft-js is unmaintained; Node 18 is EOL; AWS SDK versions are mixed across packages; frontend install needs `--legacy-peer-deps` (`package.json` root comment).

## Test coverage seen

| Package | Test cases (approx. `it`/`test` count) | Notes |
|---|---|---|
| backend | ~203 | routes (campaign, transactional, callbacks, settings, api-key, auth, protected), CSV parse, upload, phone, templates per channel, middlewares |
| shared | ~44 | templating + XSS (`shared/src/tests/templating/template-client.test.ts`), theme, from-address |
| worker | 1 | only notification email; the sending loop, enqueue SQL and callbacks-in-worker have no unit tests |
| frontend | ~44 | create-campaign components per channel, integration flows, login, protected viewer, unsubscribe |
| e2e | ~24 | Playwright: email campaign, encrypted campaign, scheduled, transactional, SMS (`e2e/tests/`) |

CI (`.github/workflows/ci.yml`): lockfile-lint, lint, detect-secrets, build, jest with Postgres + Redis service containers. No coverage thresholds. The highest-risk logic (job SQL functions in migrations, worker send loop) is the least tested; the rewrite should add integration tests there first.

## Not read (gaps in this review)

Stats SQL functions and report export, GovSG internals, custom-domain service, Telegram contact/start handlers in detail, one.gov.sg OIDC flow, `legacy/sst/` lambdas. None of these were checked for parity risks.
