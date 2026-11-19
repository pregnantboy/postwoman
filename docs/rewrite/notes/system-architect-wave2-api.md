# Wave 2 API note: API keys and the transactional email API (SA-61)

Owner: system-architect. Cross-review: infra-expert (IE-54; IE-56 reviews abuse and deliverability once ruled). Rules on: `main`
(PM-11). Builds: fullstack-engineer (FE-108, FE-110). Stories: S-080, then S-082. Inputs: arch §4.2, §5.1, §7.2, §8; D-028, D-045,
D-052, D-146 (c), D-153 (d)(e); `0000_init.sql` `api_keys`, `transactional_emails`. Legacy keys don't carry over (D-045).
Status: **ruled in D-155 (2026-11-19).** Legacy references are `legacy/backend/src/…` unless
written out.

## 1. What legacy did

**Keys (F-70).**
- Officer routes `POST/GET/PUT/DELETE /api-key` (`core/routes/api-key.routes.ts`): create takes `label` (≤ 255) and
  `notification_contacts` (≥ 1 email, any domain); update changes contacts only; delete is a hard delete
  (`core/services/api-key.service.ts:60-70`); list returns every key, expired too, newest first (`:51-58`).
- Key `<name>_v1_<base64>`, where `name` is the officer's mailbox name; stored as bcrypt with **one global salt**
  (`API_KEY_SALT_V1`), so the hash is deterministic and looked up by equality (`core/services/credential.service.ts:332-353`,
  `core/services/auth.service.ts:177-192`). `valid_until` = created + 6 months; an expired key fails like a wrong one
  (`api-key.service.ts:41-48`). `last_five` = the key's last 5 characters. The key is returned once, as `plain_text_key`
  (`core/middlewares/api-key.middleware.ts`).
- The bearer is read as `Authorization: Bearer <key>`, split on `_` into exactly three non-empty parts
  (`auth.service.ts:159-171`). Failure is 401 `unauthenticated`, "Unauthenticated request. Please try again with correct
  authentication" (`core/middlewares/auth.middleware.ts:192-200`). `/transactional/email` accepts a cookie **or** a key
  (`core/routes/index.ts:265-266`).

**Transactional email (F-72).** Routes and validation: `email/routes/email-transactional.routes.ts`; behaviour:
`email/middlewares/email-transactional.middleware.ts`, `email/services/email-transactional.service.ts`; tests:
`email/routes/tests/email-transactional.routes.test.ts`; samples: `legacy/bruno/postman-email/Transactional email/`.
- `POST /v1/transactional/email/send` runs: per-user rate limit → multipart parser → validation → attachment checks → cc
  limit → **save the row as `UNSENT`** → from-address checks → send (blacklist, sanitise, file type) → `ACCEPTED`, 201. A
  failure after the save writes `error_code` on the row; the tests assert the stored row.
- Synchronous: 201 only after SES accepted. No idempotency. No templating of `{{fields}}`.
- Statuses `UNSENT, ACCEPTED, SENT, BOUNCED, DELIVERED, OPENED, COMPLAINT`; `SENT` comes only from SES's **Send** event
  (`email-transactional.service.ts:214-225`).
- **Attachments are refused when `from` is the default sender** (403 `unauthorized`, "Attachments are not allowed for Postman
  default from email address"): only an officer's own verified address may attach (`core/middlewares/file-attachment.middleware.ts`
  `checkAttachmentValidity`; test "Show throw 403 error is user is sending attachment from default email address").

## 2. Postwoman today

- `api_keys(id, user_id, label, client_id unique, secret_hash, last_five, valid_until null, notification_contacts, last_used_at,
  created_at, deleted_at)` (`0000_init.sql:135-147,298`). Nothing uses it.
- `route()` accepts `auth: 'apiKey'` but always answers 401 (`apps/api/src/route.ts:105-107`).
- `transactional_emails` and `transactional_email_recipients` mirror legacy's tables (`packages/core/src/transactional/schema.ts`),
  with `body_deleted_at`. Nothing writes them.
- The SES event ingest knows campaign rows (`delivery_id`) and tags `kind` (`packages/core/src/delivery/events.ts:18-19,100`);
  it blacklists bounces and complaints from any kind of mail (D-101 (3)). It has no `transactional_id` path.
- Non-campaign mail shares the `rl:ses:other` token bucket, 90/s at a 500/s quota, 2 s wait then 503 (arch §6.2, D-028, D-079).
- The audit actions `api_key.created`, `api_key.contacts_changed`, `api_key.deleted`, `api_key.first_use_new_ip` exist
  (`packages/core/src/admin/index.ts:11-14`); `audit_log.actor_api_key_id` exists.

## 3. API keys (S-080)

### 3.1 Format, hashing, lookup

- **Key:** `pw_<clientId>_<secret>`: `clientId` = 16 lowercase hex characters (8 random bytes), `secret` = 64 lowercase hex
  characters (32 random bytes, `crypto.randomBytes`). Hex has no `_`, so the key is exactly three parts, like legacy's, and
  any client code that splits on `_` keeps working. 84 characters.
- **Stored:** `client_id`, `secret_hash` = hex SHA-256 of the secret, `last_five` = the key's last 5 characters.
- **No pepper or KMS.** A 256-bit random secret can't be brute-forced from its hash, so an HMAC key adds a secret to store and
  rotate (and a rotation would kill every key) without making a stolen hash any less useless. This answers IE-53's "key
  hashing secret": none needed. Same reasoning as arch §5.1 and ADR-0004 §4.
- **Lookup** for every `auth: 'apiKey'` route:
  1. The header must be `Authorization: Bearer <key>` and the key must match `^pw_[0-9a-f]{16}_[0-9a-f]{64}$`; anything
     else is 401 without a database read.
  2. `SELECT … FROM api_keys k JOIN users u ON u.id = k.user_id WHERE k.client_id = $1` **on the writer** (a deleted key must
     fail at once, arch §5.4).
  3. 401 unless: a row exists, `timingSafeEqual(sha256(secret), secret_hash)`, `k.deleted_at IS NULL`, `k.valid_until >
     now()`, `u.disabled_at IS NULL`. Every failure is the same 401 `unauthenticated` with legacy's message; logs say which
     check failed and the key id, never the key. Metric `api_key_auth{result=ok|malformed|unknown|bad_secret|deleted|expired|
     disabled}` (key id as a property only; IE-54). A 401 for a well-formed key counts against `rl:apikey:bad:<ip>:<clientId>`
     (30 per 15 min, `hit()`, like the unsubscribe page's `limitBadToken`, `suppression/index.ts:78`); over it, that client
     id from that IP is 401 without a database read. Keyed by IP **and** client id (IE-56, infra.md §1.4 item 7), so one
     system retrying an expired key behind a shared government egress IP can't lock out the other keys on that IP. A
     malformed key costs no read and needs no limit; the WAF's per-IP backstop bounds random client ids.
  4. `req.user` = the owner, `req.apiKeyId` = the key id. Cookies are ignored on `/v1` (legacy also took a cookie; officers
     never call `/v1` from the app, and a cookie route would need CSRF).
- **`last_used_at`** is written at most once a minute per key (`… WHERE last_used_at IS NULL OR last_used_at < now() -
  interval '1 minute'`), outside any transaction.
- **First use from a new IP each day** (arch §8.3): Redis `SET apikey:ip:<keyId>:<sha256(ip)>:<SGT date> 1 NX EX 172800`;
  when it sets, write `api_key.first_use_new_ip { keyId }` with `actor_api_key_id` and `actor_ip`. This is the record a
  leaked-key investigation starts from.
- No scopes in wave 2: a key authorises `/v1/transactional/email` only (the campaign API F-75 isn't scheduled). Arch §8.1's
  optional scopes wait for F-75.
- No limit on keys per officer: the send rate limit is per officer (§4.6), so more keys don't mean more throughput.

### 3.2 Officer routes (session, `ownApiKey` on `:keyId`, same 404 for another officer's key)

| Route | Does | Audit |
|---|---|---|
| `GET /api/api-keys` | Non-deleted keys, newest first: `id, label, lastFive, createdAt, validUntil, lastUsedAt, notificationContacts`. Expired keys stay listed (with the badge) until deleted, as legacy | none |
| `POST /api/api-keys { label, notificationContacts }` | `label` trimmed 1-255; contacts 1-10 addresses through `normaliseEmail`, de-duplicated; `valid_until = now() + 6 months`. 201 with the same fields **plus `key` once**; `Cache-Control: no-store`. The key is never stored or logged | `api_key.created { keyId, label, contacts: n }` |
| `PUT /api/api-keys/:keyId/contacts { notificationContacts }` | Replace the contacts (same rules) | `api_key.contacts_changed { keyId, contacts: n }` |
| `DELETE /api/api-keys/:keyId` | Soft delete (`deleted_at`), so audit rows and `transactional_emails.api_key_id` keep their meaning. Takes effect on the next request | `api_key.deleted { keyId }` |

No rename (legacy had none). Contacts aren't used until S-081's reminders (P1).

### 3.3 Leaked key

The officer deletes it, and it fails on the next request. Ops can disable the officer (`users.disabled_at`), which fails every
key of theirs too. `transactional_emails.api_key_id` (new, §6) and the `first_use_new_ip` rows say what the key sent and from
where. IE-56 owns the alarms.

## 4. Transactional email API (S-082)

Base path `/v1/transactional/email`, `auth: 'apiKey'`. JSON, `application/x-www-form-urlencoded` and `multipart/form-data`
are all accepted, as legacy. Body parser limit for `/v1` JSON and urlencoded: 10 MB (legacy used 10 × the body limit so that
a too-large `body` gets the validation message, not a parser 413, `core/loaders/express.loader.ts:158-171`), as path-scoped
parsers mounted on `/v1` ahead of the global ones (`apps/api/src/app.ts:75-76`). urlencoded stays `extended: false`, as legacy
(`express.loader.ts:166-167`): repeated `cc=a&cc=b` keys arrive as an array, a stringified JSON array is accepted, `cc[]=` is not.
**Multipart:** legacy accepts plain fields as form-data (fixtures 9, 15), so the api adds `busboy` (one small dependency, the
parser express-fileupload wraps) for fields only, each field capped just above 1 MiB as legacy (`email-transactional.routes.ts`
`getFileUploadHandler`). Under Q-A1 (a) a file part gets the 403 at once and its stream is discarded unread, so no file is
buffered (IE-54). The WAF's `SizeRestrictions_BODY` must be in Count for `/v1` (IE-53 item 1).
**The rule for parity:** status and `code` always match legacy; `message` matches byte for byte wherever a legacy test pins it
(§4.8), and is otherwise close in meaning. Error bodies are `{ code, message }` (arch §4.2).

### 4.1 `POST /send`: request fields

| Field | Legacy rule (`email-transactional.routes.ts`) | Postwoman |
|---|---|---|
| `recipient` | required; email, no unicode; lower-cased | Same, through `normaliseEmail` (trim, lower-case, ASCII). Stricter than Joi's email on odd addresses; an address legacy took that ours refuses is 400 `api_validation` |
| `subject` | required string | Same; sanitised with `replaceNewLinesAndSanitize` at send |
| `body` | required; ≤ 1 MiB in UTF-8; message "body is a required string whose size must be less than or equal to 1MB in UTF-8 encoding" | Same, same message; sanitised with the campaign `filterXSS` allowlist at send (packages/templating). No `{{field}}` templating |
| `from` | optional, default `Postman <info@mail.postman.gov.sg>`; display name allowed; address must be the default (or legacy `donotreply@mail.postman.gov.sg`) or the officer's own verified address | Default the same. Address must be `info@mail.postman.gov.sg` or `donotreply@mail.postman.gov.sg`; anything else, **including the officer's own address**, is 400 `invalid_from_address` with legacy's message (D-052; custom from-addresses are S-090). Mail always goes from `MAIL_FROM`, with the request's display name as given (legacy sent `from` as is, no "via Postman"). Accepted forms, as legacy's `fromAddressValidator` (`core/utils/from-address.ts`): `Name <address>` or a bare address; a name alone is 400 `api_validation`, as legacy. The address is checked before any SES call, so IAM's `ses:FromAddress` condition is never what refuses it (IE-53 item 6) |
| `reply_to` | optional email; default the key owner's email | Same |
| `attachments` | form-data files only; JSON `attachments` → 400 `attachment_format`; default `from` → 403 `unauthorized` | **See Q-A1.** As legacy (recommended): any attachment is 403 `unauthorized` with legacy's message, because the default sender is the only sender |
| `classification` | optional; upper-cased; `URGENT`, `FOR_ACTION`, `FOR_INFO`; stored and returned only | Same |
| `tag` | optional; ≤ 255; stored, filterable | Same |
| `cc`, `bcc` | optional; array, or a stringified JSON array (form-data); unique; emails lower-cased; `cc + bcc ≤ 49` else 400 `too_many_recipients` "Maximum of 50 recipients allowed" | Same, with legacy's three pinned messages for a bad array (§4.8) |
| `disable_tracking` | boolean, default false; sends with the no-tracking configuration set | Same. Needs a second configuration set without open tracking: `SES_CONFIGURATION_SET_NO_TRACKING` (IE-53) |

If attachments are allowed (Q-A1 option b): multipart files only; each and all together ≤ 10 MiB (413 `attachment_limit`);
type by magic bytes, else extension, against the legacy allow-list (`core/services/file-extensions.service.ts`), else 400
`invalid_template` with `UnsupportedFileTypeError`'s message and the row's `error_code` `Error 400: Unsupported file type`;
`cid` set by index when the body has `cid:` tags; `attachments_metadata` = `{ fileName, fileSize, hash: md5 hex }` (the
tests check a 32-hex md5). Held in memory for the request, never stored (arch §8.2).

### 4.2 `POST /send`: order (as legacy, so the stored row matches the tests)

1. Authenticate the key (§3.1): a writer read; 401 before anything else.
2. Rate limit (§4.6, per officer, so after auth): 429, no row.
3. Parse and validate: 400 `api_validation` / `attachment_format` / `too_many_recipients` / 413 `attachment_limit`, no row.
4. Idempotency check (§4.5).
5. **Insert the row** `UNSENT` with `params = { subject, body, from, reply_to }` (as given, before sanitising, as legacy),
   `attachments_metadata`, `classification`, `tag`, `api_key_id`, and the cc/bcc rows.
6. `from` check: 400 `invalid_from_address`, row `error_code` `Error 400: <message>`.
7. Blacklist: main recipient on `email_blacklist` → 400 `invalid_template` "Recipient email is blacklisted", row `error_code`
   `Error 400: Blacklisted recipient`, no send (S-063 carried, D-146 (c)). Blacklisted cc/bcc are dropped silently: their rows
   get that `error_code` and they leave the response. Unsubscribe scopes don't apply to transactional mail (ADR 0003 §5).
8. Sanitise: empty subject or body after it → 400 `invalid_template` "Email subject and/or body empty after removing invalid
   HTML tags", row `error_code` `Error 400: Email subject and/or body empty after removing invalid HTML tags`.
9. Non-prod allowlist (D-101): any main, cc or bcc address outside it → 400 `invalid_recipient` (Postwoman only; legacy had
   no allowlist).
10. 1 + cc + bcc SES tokens (§4.7), then `SendEmail` (§4.7), tags `transactional_id=<id>`, `kind=transactional`. No
   `List-Unsubscribe` headers: this is service mail.
11. Accepted: `status = 'ACCEPTED'`, `accepted_at`; 201 with the response (§4.3).

### 4.3 Response body (`convertMessageModelToResponse`, `email-transactional.middleware.ts`)

`{ id, from, recipient, params, attachments_metadata, status, error_code, error_sub_type, accepted_at, sent_at, delivered_at,
opened_at, created_at, updated_at, classification, tag, cc, bcc }`. **`id` is a JSON string** (legacy's bigint; the test
checks `typeof id === 'string'`). Timestamps ISO strings or `null`. `cc`/`bcc` are arrays of the addresses not blacklisted.
`params` is omitted when `exclude_params=true` on the list route.

### 4.4 `GET /` and `GET /:emailId`

- List: `limit` 1-1000 (default 10), `offset` ≥ 0 (default 0), `tag` ≤ 255, `status` (upper-cased, one of the statuses),
  `created_at[gt|gte|lt|lte]` ISO dates, `sort_by` `^[+-]?(created_at|updated_at)$` (default `created_at`, descending unless
  `+`), `exclude_params` boolean. Response `{ has_more, data: [...] }`, `has_more = count > offset + limit`. Rows of the
  key's **officer** (any of their keys), as legacy. On the writer (integrators poll right after a send, arch §5.4).
  Index `(user_id, created_at DESC)`.
- By id: the officer's row, else 404 `not_found` "Email message with ID <id> not found."; a non-numeric id is 400
  `api_validation`.

### 4.5 Idempotency (new, optional): in Postgres, not Redis

Amends arch §5.1 and §7.2 (which put it in Redis). Redis has no AOF here, so a failover could forget a key and the retry would
email the citizen twice; the row we already write is the durable record.
- Header `Idempotency-Key`, 1-255 printable ASCII. Without it, legacy behaviour.
- `transactional_emails` gains `idempotency_key`, `request_hash` (SHA-256 of the validated request, attachments by hash) and a
  unique index `(user_id, idempotency_key) WHERE idempotency_key IS NOT NULL`. Step 5 inserts `ON CONFLICT DO NOTHING`; on
  conflict, read that row:
  - different `request_hash` → 409 `idempotency_key_reused`;
  - `UNSENT` with no `error_code` (another request is sending it) → 409 `idempotency_in_progress`, `Retry-After: 1`; if
    it has been so for over 60 s (the api died mid-send), set `Error 500: Unconfirmed` and answer as below;
  - `ACCEPTED` or later → 201 with the row as it is now;
  - `error_code` from steps 6-9 → the same error again;
  - `error_code` `Error 503: Not sent` (SES definitely didn't take it, §4.7) → send again on the same row, after claiming it
    in a short transaction (`UPDATE … SET error_code = NULL WHERE id = $1 AND error_code = 'Error 503: Not sent'`), so two
    concurrent replays can't both send: the one that updates no row answers 409 `idempotency_in_progress`;
  - `error_code` `Error 500: Unconfirmed` → the same 500; a later SES event fills in the status.
- A key is used once per officer for good (rows are never deleted). Simpler than a 24-hour window and never weaker.

### 4.6 Per-officer rate limit

As legacy: per officer (not per key), `users.rate_limit_per_s` (default 10) sends per fixed 1 s window, on `/send` only, before
parsing. Redis `INCR` + `PEXPIRE` in one script, key `rl:tx:user:<id>`. 429 `rate_limit` "Too many requests. Please try again
later." with `Retry-After: 1` and legacy's `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset` headers
(express-rate-limit `draft_polli_ratelimit_headers`). EMF `rate_limited` with limiter `transactional`. Ops raises a user's
limit by SQL (audited), as legacy did by hand.

### 4.7 Sharing SES with campaigns, and send outcomes

- **SES counts recipients, not calls** (IE-54): a transactional send takes **1 + cc + bcc tokens** (after blacklisted cc/bcc
  are dropped), all or nothing, from `rl:ses:other` (90/s at 500/s, D-028), shared with OTP, test sends and digests; waits up
  to 2 s, then 503 `service_unavailable` with `Retry-After: 1`, row `error_code` `Error 503: Not sent`. Campaigns keep their
  own 80% through the BullMQ limiter, so a transactional burst can't slow a campaign, nor the reverse.
- **OTP keeps a floor** (IE-56; as built in d79c1c4 and accepted by infra-expert as equivalent): transactional mail
  takes its 1 + cc + bcc tokens from `rl:ses:other` **and** a sub-bucket `rl:ses:tx` (`SES_TX_RATE_PER_S`, default 60),
  both or neither, in one Lua call. So transactional gets at most 60/s, OTP, test sends and digests always keep 30/s,
  and OTP can use all 90 when the API is idle. Out of tokens: `ses_busy{limiter=ses_tx}`. A message never needs more
  than a bucket holds (n is capped at each rate; one send needs at most 50). `SES_TX_RATE_PER_S` must be at least 50
  (a lower one can't carry a 50-recipient send, so config refuses it); low-quota accounts lower
  `SES_OTHER_RATE_PER_S`, not this, so the default always starts (infra-expert, infra.md fe6e5ef, D-155 (4a)).
- **Per-officer recipient cap** (IE-56): besides the 10 requests/s (§4.6), each officer may send at most 30 recipients/s
  (token bucket, burst 50, `rl:tx:rcpt:<userId>`), so one integrator can't take the whole 60/s. Over it: the same 429
  `rate_limit` as §4.6, no row.
- **No auto-halt for API sends in wave 2** (IE-56): alarms on the transactional configuration sets' bounce and complaint
  rates, and `tx_hard_bounce`/`tx_complaint` metrics with `userId` and `apiKeyId` as properties. The leaked-key runbook and
  the WAF `ops-blocklist` IP set are infra-expert's.
- `SendEmail` outcomes through `delivery/classify.ts` (arch §7.1): `accepted` → 201. `rejected_permanent` → 500
  `internal_server` (legacy turned every SES failure into 500), row `error_code` `Error 500: <SES error name>`.
  `throttled`, `not_sent_transient`, `account_blocked` → 503 `service_unavailable`, `Error 503: Not sent` (safe to retry).
  `ambiguous` → 500, `Error 500: Unconfirmed`; no automatic retry (arch §7.1's guarantee), and a later SES event sets the
  real status.
- **The api's SES client gets the worker's timeouts** (IE-54): today it has `maxAttempts: 1` but no request timeout
  (`packages/core/src/providers/mail.ts:132`), so a hung `SendEmail` could outlive §4.5's 60 s takeover. Connect timeout 3 s,
  request timeout 10 s with `throwOnRequestTimeout`, classified `ambiguous` (as worker-send, arch §6.2).
- **A late result still wins over the takeover:** the request's final write is `… WHERE id = $1 AND (error_code IS NULL OR
  error_code = 'Error 500: Unconfirmed')`, so `ACCEPTED` or SES's real error replaces `Unconfirmed`, as an SES event would.

### 4.8 Contract fixtures for FE-108 (from `email-transactional.routes.test.ts`)

| # | Case (legacy test line) | Expect |
|---|---|---|
| 1 | Invalid key (101) | 401 |
| 2 | Valid key, `{}` (110) | 400 |
| 3 | Valid send (119) | 201; `typeof id === 'string'`; row `ACCEPTED`, `error_code` null; `params` = subject, body, from, reply_to as sent |
| 4 | Custom from name with default address (150) | 201; `from` stored as sent |
| 5 | Officer's own address as `from` (189, 232, 257) | **400 `invalid_from_address`** (legacy 201 when verified: D-052 change); row `UNSENT` with the error |
| 6 | Subject `\n\n\n`, body `<script></script>` (285) | 400; no send; row `UNSENT`, raw params stored, `error_code` = the empty-message code |
| 7 | Subject `HELLO`, body `<script>…</script>` (322) | 201 (sanitised body not empty) |
| 8 | Body 5 MB and 2 MB JSON, also urlencoded (376-438) | 400 `api_validation`, the body-size message, no send |
| 9 | Body too large, multipart (445, 460) | 400, no send |
| 10 | Attachment with default `from` (476) | 403 |
| 11 | Unsupported attachment type (491) | 400; row `error_code` `Error 400: Unsupported file type` (only reachable if Q-A1 (b)) |
| 12 | Blacklisted recipient (541) | 400; no send; row `UNSENT`, `error_code` `Error 400: Blacklisted recipient` |
| 13 | Valid attachments, one and two, with `cid` (578, 652, 785) | 201; metadata `{ fileName, fileSize, hash /^[a-f0-9]{32}$/ }` (only if Q-A1 (b)) |
| 14 | Attachment > 10 MB, cumulative > 10 MB (729, 757) | 413 `attachment_limit` |
| 15 | cc/bcc valid, array and stringified, JSON and form-data (877, 910) | 201; response `cc` equals the input set |
| 16 | cc invalid (979, 1003), three cases | 400 `{ code: 'api_validation', message }` with the three exact messages at lines 962-976 |
| 17 | Rate limit 1/s: second call (1028), then after the window (1068) | 429 then 201; no row for the 429 |
| 18 | List: empty; descending; bad query (400); defaults 10/0; status, created_at, sort_by, combined (1164-1442) | as legacy |
| 19 | By id: own; missing 404; another officer's 404 (1491-1520) | as legacy |
| 20 | Postwoman only: idempotent replay, reused key 409, in-progress 409, cc > 49 400 `too_many_recipients`, deleted key 401, expired key 401, disabled officer 401, allowlist 400 | as §3-§4 |

Bruno samples (`legacy/bruno/postman-email/Transactional email/*.bru`) are the integrator's view and should run unchanged
against Postwoman with only the base URL and key changed (D-045), except the attachment sample under Q-A1 (a).

### 4.9 Status updates from SES events

The ingest gains a `transactional_id` tag path, with legacy's rules (`email-transactional.service.ts:131-235`), only for the main
recipient: Delivery → `DELIVERED`, `delivered_at`; Bounce → `BOUNCED`, `error_code` `Hard bounce`/`Soft bounce`,
`error_sub_type`; Complaint → `COMPLAINT`, feedback type and sub type; Open → `OPENED`, `opened_at` while `error_code` is null.
Postwoman adds the campaign rows' forward-only rank (arch §6.4), so a late Delivery can't undo a Bounce (legacy could). The
blacklist path is unchanged and already covers cc and bcc. An event for an `Unconfirmed` row sets its real status and clears
that `error_code`. **`SENT`**: Postwoman's configuration sets don't publish Send events (IE-4 #7), so no row would ever become
`SENT`. See Q-A2.

### 4.10 Bodies kept 30 days (D-022)

The nightly redaction job (03:00 SGT, D-149 (6)) also runs, in 10k batches through an id subselect with `LIMIT` (a bare
`UPDATE` on the condition would do it all at once), `UPDATE transactional_emails SET params = params - 'subject' - 'body',
body_deleted_at = now() WHERE id IN (SELECT id … WHERE created_at < now() - interval '30 days' AND body_deleted_at IS NULL
LIMIT 10000)`. The
API then returns `params` without them. Recipient addresses stay (see Q-A3). Index `(created_at) WHERE body_deleted_at IS NULL`.
`params` stays legacy's shape; arch §5.1's separate `subject`/`body_html`/`reply_to` columns aren't needed (amended).

### 4.11 Logs

Never the key, recipient, cc, bcc, subject, body or attachment names; ids, the key id, the error class and SES's error name.
`/v1` request bodies are already redacted by pino-http (arch §4.2).

## 5. Invariants for the checklist (section L)

- L19 A key is shown once; only its SHA-256 is stored; no log line, audit row or response after creation contains it.
- L20 A deleted, expired or wrong key, or a disabled officer's key, is 401 on the very next request.
- L21 Another officer's key is 404 on every key route; another officer's email is 404 on `GET /:emailId` and absent from the list.
- L22 Every legacy contract fixture in §4.8 passes (status, code, pinned messages, stored row).
- L23 A blacklisted main recipient is never sent to; a blacklisted cc or bcc is dropped and not returned.
- L24 With an `Idempotency-Key`, one key never produces two accepted SES calls, including across a Redis failover.
- L25 More than the officer's limit per second gets 429 and writes no row.
- L26 Transactional mail never takes campaign capacity (only `rl:ses:other`, one token per recipient, leaving the 30/s floor;
  at most 30 recipients/s per officer) and never carries
  `List-Unsubscribe`.
- L26a A send that dies between the insert and the result (api crash, or the ACCEPTED write failing) never wedges its
  idempotency key: after 60 s it reads as `Unconfirmed`.
- L26b A file part on `/send` is refused without being buffered (Q-A1 (a)).
- L26c An api `SendEmail` that hits the 10 s request timeout is classified `ambiguous` (unit test; `throwOnRequestTimeout` is
  in the installed `@smithy/node-http-handler` 4.12.1 and 4.13.0, IE-54).
- L27 Bodies and subjects are gone from rows older than 30 days.

## 6. Migration `0014` (fullstack-engineer-3, after `0013`; D-154)

```sql
UPDATE api_keys SET valid_until = created_at + interval '6 months' WHERE valid_until IS NULL;  -- none exist; keeps it safe
ALTER TABLE api_keys ALTER COLUMN valid_until SET NOT NULL;
CREATE INDEX api_keys_user_idx ON api_keys (user_id, created_at DESC) WHERE deleted_at IS NULL;
ALTER TABLE api_keys ADD CONSTRAINT api_keys_label_check CHECK (char_length(label) BETWEEN 1 AND 255);

ALTER TABLE transactional_emails ADD COLUMN api_key_id bigint REFERENCES api_keys(id);
ALTER TABLE transactional_emails ADD COLUMN idempotency_key text;
ALTER TABLE transactional_emails ADD COLUMN request_hash text;
CREATE UNIQUE INDEX transactional_emails_idem_key ON transactional_emails (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX transactional_emails_user_created_idx ON transactional_emails (user_id, created_at DESC);
CREATE INDEX transactional_emails_body_due_idx ON transactional_emails (created_at) WHERE body_deleted_at IS NULL;
```

## 7. Shared files this touches

`apps/api/src/route.ts` (the `apiKey` branch), `apps/api/src/app.ts` (the `/v1` body parsers, multipart if Q-A1 (b)),
`packages/core/src/delivery/events.ts` and `apps/worker/src/events.ts` (the transactional path), `packages/core/src/config.ts`
(`SES_CONFIGURATION_SET_NO_TRACKING`), `packages/contracts/src/index.ts`, the redaction job, `0013`.

## Questions for PM

- **Q-A1 (blocks the attachment half of S-082)** Legacy refuses attachments from the default sender, and D-052 makes the
  default sender the only one, so legacy parity means **no attachments in MVP**, while S-082's AC says "attachments ≤ 10 MB
  with the extension allow-list". (a) Parity, recommended: 403 as legacy until custom from-addresses (S-090); no multipart file
  handling, malware exposure or 10 MB request buffering in wave 2. Legacy blocked it on purpose: arbitrary files from a shared
  gov.sg sender are a phishing risk. (b) Allow attachments from the shared sender: a deliberate change from legacy, more
  build (§4.1's rules) and an IE-56 review of the risk.
- **Q-A2** Status `SENT` (legacy: SES's Send event). (a) Publish Send events on the transactional configuration sets only
  (recommended; one extra event per transactional email, campaigns unchanged; IE-53 to confirm), so `SENT` and `sent_at` mean
  what they meant; or (b) never return `SENT` (integrators filtering `status=SENT` would see nothing).
- **Q-A3** After 30 days only subject and body are removed (D-022). Should recipient, cc and bcc addresses also go, as campaign
  delivery rows do (D-022's 30-day redaction)? Legacy kept them for good. Recommended: keep them, as D-022 names only bodies,
  unless you want transactional and campaign data treated alike.
- **Q-A4** Notification contacts: any address (legacy), or `.gov.sg` only? Recommended any (agencies use vendor contacts);
  they get only S-081's expiry reminders.
- **Q-A6** A contract break for some integrators: legacy let an agency send as its officer's verified own address (with
  attachments); Postwoman refuses any `from` but the shared sender (D-052), so those integrations get 400 `invalid_from_address`
  (fixture 5). D-045 promised "only base URL and key change". Not a design choice here, but it belongs in the integrators'
  cutover notice (S-112) and in S-090's priority.
- **Q-A5** Show "Last used" in the API keys list? The data is there (§3.1); UX-64 doesn't list it. Recommended yes (it's how
  an officer spots a forgotten or leaked key).
