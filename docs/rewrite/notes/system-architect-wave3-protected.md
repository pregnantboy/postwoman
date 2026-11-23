# Wave 3 protected email note: v2 payloads, recipients, unlock page (SA-66)

Owner: system-architect. Cross-review: infra-expert (IE-59). Rules on: `main` (PM-16). Builds: fullstack-engineer-2 (FE-130,
FE-132, FE-133, FE-134). Stories: S-037, S-044, S-072. Inputs: D-023, D-024, D-045, D-049, D-106, D-147 (1); arch §4.2, §5.1, §6, §8.
Status: **draft for PM-16.**

## 1. What legacy did

- **Message A** is the normal campaign body. For a protected campaign the subject may use only `{{recipient}}` and
  `{{protectedlink}}`, and the body must use `{{protectedlink}}` and may add only `{{recipient}}`
  (`legacy/backend/src/core/middlewares/protected.middleware.ts#verifyTemplate`). Protection is chosen when the campaign is
  created (`legacy/backend/src/core/routes/campaign.routes.ts:32`, `protect: Joi.boolean()`), not toggled later.
- **Message B** is typed on the recipients step and never stored: "For security reasons, we do not store password protected
  messages. You will lose the content below if you refresh" (`legacy/frontend/src/components/dashboard/create/email/ProtectedEmailRecipients.tsx:164-166`).
- **Recipients** are a `recipient,password` CSV plus any fields Message B uses, checked in the browser (stops at 3 errors;
  `legacy/frontend/src/services/validate-csv.service.ts#validateCsv`). Mailing lists are never offered.
- **Encryption** in the browser, per row (`legacy/frontend/src/services/protect-csv.service.ts#transformRows`,
  `legacy/frontend/src/services/crypto.service.ts`): Message B is filled with the row, a UUID is made and used **as the
  salt**, PBKDF2-SHA256 **4,000 iterations** derives an AES-GCM key from the password, the payload is
  `base64(cipher).base64(iv)`, and `passwordhash = base64(sha256(raw AES key))`. The browser uploads a new CSV
  `recipient,payload,passwordhash,id` by S3 multipart.
- **Server** (`legacy/backend/src/email/services/email.service.ts:350-410`, `legacy/backend/src/core/services/protected.service.ts`):
  checks those four headers, deletes the campaign's earlier protected messages, stores each row in `protected_messages`
  (with `recipient`, `version = 1`), and writes each message's params as `{ recipient, protectedlink: <PROTECTED_URL>/1/<id> }`.
- **Test send** fills Message A from an uploaded row; the officer opens the link and unlocks it with that row's password
  (`legacy/frontend/src/components/dashboard/create/email/EmailCredentials.tsx:62-71`).
- **Unlock** (`legacy/frontend/src/components/protected/Protected.tsx`, `legacy/frontend/src/services/decrypt-mail.service.ts`,
  `legacy/backend/src/core/routes/protected.routes.ts`): the page derives the key with the id as salt, posts
  `password_hash` to `POST /protect/:id`, gets the payload on a match (403 otherwise), decrypts, re-sanitises with the
  template client and renders it with `dangerouslySetInnerHTML`. **No rate limit** on `/protect` (`legacy/backend/src/core/routes/index.ts:190`).

## 2. Postwoman today

- Schema is there, unused: `campaigns.kind 'standard'|'protected'`, the check that a protected campaign targets an import
  (`0000_init.sql:29,33`), and `protected_messages(id uuid, campaign_id, recipient, payload, password_hash, kdf_params jsonb)`
  (`0000_init.sql:58-66`). `packages/crypto-protected/src/index.ts` is an empty stub.
- `POST /api/campaigns` takes `kind` (`apps/api/src/campaigns.ts:34`); the web always sends `standard`
  (`apps/web/src/campaigns/CreateCampaignDialog.tsx:41`); the list shows a "Password-protected email" tag (`CampaignsPage.tsx:262`).
- A list target on a protected campaign is already refused: 400 `list_not_allowed` (`packages/core/src/lists/index.ts:439`).
- The CSV path (`POST …/upload`, presigned PUT, `POST …/imports`, `jobs:import`, flip) is `packages/core/src/recipients/import.ts`;
  materialise copies `import_rows.params` into `deliveries.params` (`delivery/materialise.ts`); the worker fills the body from them.
- Redaction deletes `deliveries` and `import_rows` 30 days after the last run, nothing else (`delivery/retention.ts`).

## 3. The shape: a protected campaign is an ordinary CSV campaign whose rows carry `protectedlink`

**Ruling proposed.** The browser encrypts and uploads a **protected file** through the existing presigned PUT. For a campaign
with `kind = 'protected'`, `jobs:import` reads that file, writes one `protected_messages` row per data row, and writes
`import_rows` whose params are exactly `{ recipient, protectedlink }`, with `protectedlink = <APP_ORIGIN>/p?id=<id>`. The import's
`columns` are `['recipient', 'protectedlink']`. From there nothing is new: review, suppressions, dedupe, the allowlist, test send,
send, Resume, retry, events, the report and redaction treat it as a CSV campaign. Message A is filled by `template()` like any body.

Consequences:
- The server never receives a password, Message B, or any field Message B uses. Those exist only in the officer's browser.
- `field_missing` works unchanged: `protectedlink` is a column of the import.
- The rows a campaign sends keep their links in `deliveries.params`, which redaction deletes after 30 days; the link itself
  (in the citizen's inbox) keeps working because `protected_messages` is never redacted (D-049).

### 3.1 Protection is fixed at create

`kind` is chosen in the create dialog, as legacy, and never changes (no route changes it). Duplicate keeps it (SA-68).
Switching would leave a ready import in the wrong format. See Q-P1 (UX-71's "turn protection on").

### 3.2 Message A rules (blockers, not save errors, as D-067)

For `kind = 'protected'`, `draftBlockers` (`packages/core/src/campaigns/blockers.ts`) adds:
- `protected_link_missing`: the body has no `{{protectedlink}}` field.
- `protected_field_not_allowed { field }`: subject, preview text or body uses any field other than `recipient` and
  `protectedlink`. Reason: any other column would have to reach the server in plain text, defeating the point.

Both go into `TestBlockerCode` (`packages/contracts/src/test-send.ts`), so send inherits them. A standard campaign may still use
a column called `protectedlink`; it is just a field there.

### 3.3 Message B: in memory only

Message B lives in the page's memory on the recipients step. No server copy, no `sessionStorage`: session storage survives
reloads and is readable by any script on the origin for the life of the tab, so it would be a stored copy in all but name
(D-024's reasoning). While Message B is non-empty and its upload hasn't finished, the page warns on leave (`beforeunload` and the
in-app navigation guard the draft page already uses, `CampaignLayout.tsx:189-193`). After a successful upload Message B is
gone; to change it the officer types it again and uploads again. The officer sees Message B again only through a test send.
Message B is sanitised with the shared allowlist (`packages/templating`) before encryption, and image sources follow the same
rule as Message A (S-033, including uploaded images from SA-67). The server never sees Message B, so SA-67's `file_checking`
and `file_unusable` blockers can't guard it: **the browser refuses to encrypt while any uploaded image in Message B isn't
`ready`** (it polls `GET /api/files/:id` as the editor does), or a pending or infected image would be sealed into every
ciphertext and show broken in every unlocked message.

Message B is filled per row with the same `template()` as Message A (legacy `hydrateTemplate`), so fallbacks (S-038) work.
Fields are the CSV's columns. The password is a column like any other; legacy let Message B print it and so do we (harmless:
whoever reads it already typed it).

## 4. Recipients file and the browser's work

### 4.1 Officer's file

`recipient,password` plus any columns Message B uses (headers normalised as `import.ts#normaliseHeader`). Checked in the browser
before any encryption, with the same validator as the import (`normaliseEmail` from `@postwoman/contracts`):
- Errors (file refused, listed with row numbers, first 10): no `recipient` or `password` column; an invalid recipient; an empty
  password; a field Message B uses that isn't a column; a filled Message B over 256 KiB (UTF-8) for some row; more rows than the cap (Q-P2).
- Warnings (shown, don't block): passwords shorter than 8 characters, as a count (D-023's guidance, Q-P3).
- Duplicates and blacklisted or unsubscribed addresses are not the browser's job: the import and review flag them as for any CSV.

### 4.2 Cost of 600k iterations, and why it needs a ruling

PBKDF2-SHA256 at 600,000 iterations: **37-38 ms per derivation in Chrome on an Apple M5 Pro** (FE-133, f963cb9,
`scripts/protected-timing.html`); Node 24 measured 46-48 ms serially. **Chrome runs WebCrypto PBKDF2 on one thread per tab:
4 or 8 Workers at once take the same 37-38 ms each, so a Worker pool doesn't shorten the job** (Node does parallelise, which
this table first assumed wrongly). One derivation per row, serial:

| Rows | M5 Pro (~38 ms/row) | Agency laptop (estimate, 120-240 ms/row) |
|---|---|---|
| 1,000 | ~40 s | ~2-4 min |
| 10,000 | ~6 min | ~20-40 min |

The officer must keep the tab open throughout (the file is built in memory). So: encryption runs in one dedicated Worker
(D-023's Worker, which keeps the page responsive; more Workers buy nothing in Chrome), the page shows rows done and an
estimate, and Cancel discards everything. Encryption can outlast the 30-minute idle timeout with no request in between (IE-59), so
while it runs the page sends the D-059 activity ping (`POST /api/auth/session`) every 5 minutes, and it presigns only once
encryption has finished (presigned URLs last 300 s). The cap is 10,000 rows (D-164 Q-P2, kept by the human in D-167, who times it on an agency laptop; a WASM PBKDF2 in a Worker
pool, which would parallelise with the same v2 format and vectors, comes back only if 10,000 rows take over about 30 minutes). Lowering iterations would trade the offline guess cost (only
relevant if the database leaks) for officer time; D-023 chose 600k, and the unlock limit (§6) is the main online defence.

### 4.3 Protected file (what the browser uploads)

UTF-8 CSV, header exactly `recipient,id,salt,iterations,verifier,payload`, one row per data row of the officer's file, in the
same order, so row numbers match what the officer sees. `recipient` is the officer's value as typed (the import normalises it).
All binary values are base64url without padding. Uploaded with the existing `POST …/upload` (size cap 200 MiB, D-082) and
`POST …/imports`. At ~3 kB per row for a 2 kB Message B, 200 MiB is ~70k rows; a larger file gets the existing `file_too_large`.

## 5. v2 format (one spec for `packages/crypto-protected`, the officer page and the unlock page)

Inputs per row: password `P`, filled and sanitised Message B `H`.

1. `p = UTF-8(NFC(trim(P)))`. Trim removes leading and trailing white space (`String.prototype.trim`), on both the officer's
   cell and what the citizen types: a trailing space in a spreadsheet cell is invisible, and a citizen won't type it (Q-P4).
2. `id = crypto.randomUUID()` (lower-case v4), made by the browser. `salt` = 16 random bytes. `iterations = 600000`.
3. `M = PBKDF2-HMAC-SHA256(p, salt, iterations, 256 bits)`. **One block only**: asking PBKDF2 for 512 bits runs the
   iterations twice, doubling the officer's cost while an attacker still needs only one block.
4. `K_enc = HKDF-SHA256(M, salt = empty, info = "postwoman protected v2 enc", 256 bits)`;
   `K_auth = HKDF-SHA256(M, salt = empty, info = "postwoman protected v2 auth", 256 bits)`.
5. `verifier = SHA-256(K_auth)` (32 bytes).
6. `iv` = 12 random bytes; `C = AES-256-GCM(K_enc, iv, plaintext = UTF-8(H), additionalData = UTF-8(id), tag 128 bits)`.
7. `payload = "v2." + b64url(iv) + "." + b64url(C)` (C includes the tag).

Stored: `payload`, `verifier` (as `password_hash`, base64url) and `kdf_params = {"alg":"PBKDF2-SHA256","iterations":600000,"salt":"<b64url>"}`.
The server sees `K_auth` only during an unlock and never `M`, `K_enc`, `P` or `H`. `K_auth` can't decrypt: `K_enc` is a separate
HKDF output. Why not legacy's scheme: the salt was the public id (fine) but the verifier was a hash of the encryption key itself,
and 4,000 iterations; the split keys and a random salt cost nothing extra.

Unlock: the page fetches `kdf_params`, derives `M`, `K_auth`, `K_enc`, posts `b64url(K_auth)`, receives `payload`, checks the
`v2.` prefix and decrypts with `additionalData = id` from the URL. A payload moved to another id fails to decrypt.

### 5.1 Known-answer vectors (FE-132 makes these the package's tests)

Common inputs: `salt = 000102030405060708090a0b0c0d0e0f` (b64url `AAECAwQFBgcICQoLDA0ODw`), `iv = a0a1a2a3a4a5a6a7a8a9aaab`
(b64url `oKGio6Slpqeoqaqr`), `id = 3f2504e0-4f89-41d3-9a0c-0305e82c3301`, `H = <p>Dear Tan, your result is <b>A1</b>.</p>`.
Computed with Node 24.22 WebCrypto (`crypto.subtle`, the same API as the browser).

| # | `P` (JS string) | iterations | `M` (hex) | `K_auth` (b64url) | `verifier` (b64url) | `payload` |
|---|---|---|---|---|---|---|
| V1 | `'S1234567D01011990'` | 600000 | `d687fba24c2491780f59f93ece4b306a990a9437403f40765a905652bb72460a` | `vR_KIORtn31I5U0Tuyc5rfyS-DCPuzVJLwXsfYrVU_8` | `a8tv-c5LFwLii9a7vTUkcKfuoQaNBzIMMDVDGiF9vTk` | `v2.oKGio6Slpqeoqaqr.TAW_rcAzkHOIfqU0jOzL9iIKPUFbmY6pBqYBLOVsr3s32tX_5eJn24CgAMSYeIDklUOq8e6VWsoyQg` |
| V2 | `'  S1234567D 01011990 '` | 1000 | `e7c9e289afda5553642d900db816048049defdb3814c5266e485e0dfda1c5b2c` | `IeCyAs8UOusHybHuOjJGmUeTfs_YTuH2Kcm-ULHPA_Q` | `5MKLnRWoSL1_ongb5L27KNxvChZ-KM2tb9t-eyVE3Cg` | `v2.oKGio6Slpqeoqaqr.Xy3szmd1T3dXF88GKBO4Kaa5yo3-FakoDFZRBEKKIYpCfoZclpeiU_1MGnrcRFBwS_RxTqZ_N27vRA` |
| V3 | `'S1234567D 01011990'` | 1000 | same as V2 (trim) | same as V2 | same as V2 | same as V2 |
| V4 | `'pässwörd'` (NFC) | 1000 | `2f56986c68f37683f0c4f846ad3742cc90085e0bfdf205d7f45ec47e3caadce8` | `WGW9uHXMmwVnZyT5V6zy-i2jCf2zCcyf2YSP7aN9xMY` | `fUFudksvsZFYCnIO_kxvAWN25BMti3v41BZKaA1s5PY` | `v2.oKGio6Slpqeoqaqr.peUtF62opmTFLn_Cbx75F7jDghPdhekRBWzzeMyqSNRKIXYXT1LqNQ2Pekh8gKv5fuIn7vF5jaNSNg` |
| V5 | `'pässwörd'` (NFD) | 1000 | same as V4 (NFC) | same as V4 | same as V4 | same as V4 |

`K_enc` for V1 is `ec5b43912bffc8a4197d77cf8ce1285ec552bd71f28bfbdb6d979132bbd424bf`, for V2 `54b63a9bd651445069de68edd0f14db1a0a1d5df91fa0e63ed0a6f271fac2ff9`.
Negative cases, each must fail: V1's payload with password `'S1234567D01011991'`; V1's payload decrypted with
`additionalData = UTF-8('3f2504e0-4f89-41d3-9a0c-0305e82c3302')`; V1's payload with one character changed. The low-iteration
vectors keep unit tests fast; V1 pins the real setting. The encrypt function takes `salt` and `iv` as optional inputs for
these tests only.

## 6. Unlock: page, routes, limits

### 6.1 Routes (api, `auth: 'public'`, on `APP_ORIGIN` like `/unsubscribe`)

| Route | Answer |
|---|---|
| `GET /p?id=` | The unlock page (§6.3). Same page for any id, so it says nothing about whether the id exists. `Cache-Control: no-store`, `Referrer-Policy: no-referrer` |
| `POST /api/protected/kdf { id }` | 200 `{ kdf: { alg, iterations, salt } }`; 404 `not_found` for an unknown id or a malformed one |
| `POST /api/protected/unlock { id, key }` (`key` = b64url of 32 bytes) | 200 `{ payload }`; 403 `wrong_password { triesLeft }`; 429 `locked { retryAt }` or 429 `rate_limited { retryAt }`; 404 `not_found` |

- Both calls are `POST`s under `/api/`, so `route()`'s CSRF check applies (arch §4.2): the unlock script sends
  `x-postwoman-csrf: 1` (same origin, so nothing else changes). `/p` is served before `spa.ts`'s `index.html` fallback.
- The verifier check is `timingSafeEqual(sha256(key), password_hash)`. Reads use the writer (arch §5.4: citizen routes).
- `protected_messages` rows are found by id alone. The campaign's state doesn't matter: a soft-deleted or redacted campaign's
  links keep working (D-049).
- **The id never appears in a path** (IE-59): WAF logs keep URI paths for up to 400 days and mask only query strings, so
  the email link carries it as `?id=` (as `/unsubscribe?t=`, D-147 (1)) and both API calls in the JSON body. pino already
  drops query strings and bodies on citizen routes (arch §4.2). No metric label or audit row carries an id, key, verifier or payload.
- No audit rows (citizen reads, as unsubscribe page views). Metrics: `protected_unlock{result=ok|wrong|locked|rate_limited|not_found}`.

### 6.2 Limits (D-023), in Redis, OTP-style Lua (arch §5.1)

- **Per message:** key `rl:unlock:msg:<sha256(id)>`. One script, before the compare: if a lock key exists, 429 `locked` with
  its expiry; else `INCR` tries (TTL 15 min from the first try); if tries now exceed 5, set the lock key for 15 minutes and
  answer 429 `locked`. Only then compare. A correct key deletes the tries key. Spending the try before the compare means 100
  parallel guesses still get only 5 compares (legacy OTP read-compare-write let them share a try, arch §5.1).
- **Per IP:** failed tries (unlock 403 and 404, and kdf 404) per IP, fixed 15-minute window, limit 300, as unsubscribe's
  (IE-59): `rl:unlock:fail:ip:<ip>`, 429 `rate_limited`. Successes don't count, so citizens behind one carrier NAT, or staff
  behind one agency gateway opening their payslips, aren't blocked; the per-message lock already bounds guessing. The WAF
  rate rule in front is IE-58's.
- What this buys: one message gets at most 5 guesses per 15 minutes, 480 a day. A date of birth alone (about 36,500 values)
  falls in about 76 days of continuous guessing by someone holding the link; DOB plus 4 NRIC characters doesn't fall in any
  useful time. Known cost, accepted in D-023: anyone with a forwarded link can lock the citizen out for 15 minutes at a time.
  Q-P5 asks whether repeated lockouts should lengthen.

### 6.3 The page

- **Not the officer SPA.** A separate small Vite entry (`apps/web/unlock.html` + its own script), served by the api for
  `/p`, so citizens don't download the officer app (home JS 144.7 of 150 kB) and nothing is added to it. PBKDF2 runs in a
  dedicated Worker so the page stays responsive on slow phones. FE-133 confirms the entry and its size (IE-60).
- States (UX-71): password form; deriving ("Opening your message…"); wrong password with tries left; locked until a time
  (SGT); 429 rate limited ("Wait a few minutes, then try again", D-148 (3)); link not found; the message.
- **Showing the message:** the decrypted HTML is sanitised again with the shared allowlist (as legacy re-sanitised), then shown
  in an `<iframe srcdoc>` sized to its content (D-165, D-166, FE-133: a payslip in a fixed box with its own scroll is poor on a phone):
  1. `sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"`, exactly. Never `allow-scripts`, `allow-forms`
     or `allow-top-navigation*`: scripts plus same-origin is the combination that can lift a sandbox; without scripts nothing
     in the frame runs, reads cookies or storage, or fetches. The popup tokens let links work: before building the srcdoc the
     page sets every link to `target="_blank" rel="noopener noreferrer"`.
  2. The srcdoc starts with its own `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src <IMAGE_HOSTS> <FILES_PUBLIC_ORIGIN> <APP_ORIGIN>/email/; style-src 'unsafe-inline'">`.
     Policies add up, so this tightens the inherited one; no `'self'` and no `data:`, so nothing in the frame can request
     `APP_ORIGIN` beyond the crest path the email theme uses (`theme/letter.ts:43`; a CSP source with a path matches only
     that path), which matters because a same-origin frame's requests would carry a signed-in officer's Lax session cookie.
  3. Order unchanged: decrypt, sanitise (allowlist **and** the S-033 image rule with the uploaded-image case, `field: false`;
     `sanitiseEmailHtml` alone doesn't drop images, ADR-0005 put that rule in `template()`), srcdoc. The HTML never enters the page's own DOM
     (its styles could restyle the page, e.g. a fake password box).
  4. The page sets the frame's height from `contentDocument.documentElement.scrollHeight` on load, on each image's load and
     on a ResizeObserver on the frame's body. No fixed height, no inner scroll.
  The officer preview frame (`Preview.tsx`) keeps `sandbox=""`. The page's CSP:
  `default-src 'none'; script-src 'self'; font-src 'self'; worker-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' <the preview's img-src> <FILES_PUBLIC_ORIGIN>; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`
  (a `srcdoc` frame inherits it; `FILES_PUBLIC_ORIGIN` is SA-67's uploaded-image origin).
- Above the message, the S-072 notice: only trust links that end in `.gov.sg`, and don't share this page's link.

## 7. Import changes (`packages/core/src/recipients/import.ts`, fullstack-engineer-2)

For a campaign with `kind = 'protected'` the import, before writing any row:
- requires the header to be exactly `recipient,id,salt,iterations,verifier,payload` (after `normaliseHeader`); anything else,
  **including any file with a `password` column**, fails the import with a new error `protected_format` and deletes the object.
  That stops a raw `recipient,password` file being sent by a bug or a hand-made request (the browser offers only the protected
  path for a protected campaign, and the api can't see the file).
- per row: `id` a lower-case UUID; `salt` 16 bytes; `iterations` an integer in 600,000..10,000,000; `verifier` 32 bytes;
  `payload` matching `^v2\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22,}$`. A row failing any of these fails the whole file
  `protected_format` (the officer can't fix a file the browser made; it means a bug or tampering). An invalid `recipient`
  stays an ordinary invalid row.
- writes, in the same 10k-row transactions as `import_rows`, `protected_messages (id, campaign_id, import_id, payload,
  password_hash, kdf_params)`. A job that starts over already deletes the import's partial rows first (`runImport` calls
  `deleteImportRows`), which now deletes its `protected_messages` too, so a plain `INSERT` is enough; an id that already
  exists belongs to another import and fails the file `protected_format`.
- a superseded or failed import's `protected_messages` are deleted with its rows (the same 10k batches, `import.ts#deleteImportRows`
  and `failImport`); legacy did the same on re-upload. A test link sent from a superseded file then shows "not found".

The `imports.error` check gains `protected_format`; the recipients step shows "This file couldn't be read. Upload it again from
this page." (UX-71 words it).

Messages of the import a run sent with are kept forever, including rows that weren't sent (invalid, duplicate, suppressed):
their links were never mailed, and deleting them buys nothing. A deleted draft's import is cleaned up with its rows by the
redaction change in SA-68 §3.

## 8. Test send

Unchanged code path. A protected Message A always has a field, so a test needs a checked file (D-086). The test email carries
the chosen row's real link; the officer unlocks it with that row's password, which is the only way to see Message B again.
Each test unlock counts against that message's 5 tries.

**Test status covers Message B through the import.** A new upload (new Message B) must make the last test `changed`, so Send
asks for the D-106 acknowledgement again; standard campaigns are unaffected. **As built (d0bee51, accepted):** instead of adding
the import id to `messageHash`, the import flip sets `last_test_sent_hash = 'stale:import'` when a protected campaign's new
import becomes ready, in its transaction under the flip lock; a test sent after that matches again. Condition: test-send's
hash write takes the flip lock (`lockCampaignImports`) and, for a protected campaign, writes `'stale:import'` instead of the
hash if the ready import is no longer the one it filled the test from, so a flip landing while the test's SES calls run can't
be overwritten by a `current` hash for the old file.

## 9. Migration `0015` (fullstack-engineer-2, first in the wave)

```sql
-- No row exists yet (nothing writes the table), so these are safe without backfill.
ALTER TABLE protected_messages DROP COLUMN recipient;          -- never needed; would keep an address forever (D-049 vs D-022)
ALTER TABLE protected_messages ADD COLUMN import_id bigint NOT NULL REFERENCES imports(id);
CREATE INDEX protected_messages_import_idx ON protected_messages (import_id);
ALTER TABLE protected_messages ADD CONSTRAINT protected_messages_payload_check CHECK (payload LIKE 'v2.%');
ALTER TABLE protected_messages ADD CONSTRAINT protected_messages_kdf_check
  CHECK (kdf_params->>'alg' = 'PBKDF2-SHA256' AND (kdf_params->>'iterations')::int >= 600000);
ALTER TABLE imports DROP CONSTRAINT imports_error_check;
ALTER TABLE imports ADD CONSTRAINT imports_error_check CHECK (error IN ('no_recipient_column', 'no_rows', 'too_many_rows',
  'file_too_large', 'missing_file', 'not_utf8', 'malformed_csv', 'list_changed', 'too_many_members', 'protected_format', 'internal'));
```

Dropping `recipient` is a data-minimisation call: the unlock needs only the id, and an address kept forever would outlive the
30-day deletion (D-022). `campaign_id` stays (ops can find a campaign's messages).

## 10. Invariants (checklist section M)

- M1 The v2 functions reproduce V1..V5 exactly, and each negative case fails.
- M2 No request from the officer's browser carries a password, Message B or a Message B field: the protected file's header is
  exactly `recipient,id,salt,iterations,verifier,payload` (mocked e2e inspects the PUT body's first line and every API body).
- M3 A protected campaign's import refuses any other header, including one with `password`, before writing a row (`protected_format`).
- M4 A protected campaign's `import_rows.params` keys are exactly `recipient` and `protectedlink`, and the link is
  `<APP_ORIGIN>/p?id=<id>` of a `protected_messages` row of the same import.
- M5 Superseding or failing an import deletes its `protected_messages`; redaction and campaign deletion of a sent campaign never do.
- M6 A protected campaign can't target a list (`list_not_allowed`), and `kind` can't change after create.
- M7 Test and send are blocked without `{{protectedlink}}` in the body, and with any field other than `recipient` or
  `protectedlink` in subject, preview text or body.
- M8 A new upload on a tested protected campaign makes the test status `changed`.
- M9 Unlock: unknown id and malformed id both 404; a wrong key is 403 with `triesLeft`; the 6th try within 15 minutes is 429
  `locked` even if correct; 100 parallel wrong keys produce exactly 5 compares; a correct key resets the count.
- M10 Per-IP: the 301st failed try from one IP in 15 minutes is 429; successful unlocks and kdf reads don't count.
- M11 No URL path, log line, metric label or audit row contains a message id, key, verifier or payload (pino test on both `POST` routes and `GET /p?id=`).
- M12 The message frame's sandbox has no `allow-scripts`, `allow-forms` or top-navigation token, and its srcdoc carries the
  inner CSP; a crafted payload with `<script>`, `onerror`, a `javascript:` link, a `<form>` and `<img src="/api/campaigns">`
  runs nothing, submits nothing and makes no request to `APP_ORIGIN` (e2e watches the network); links open in a new tab; the
  frame's height fits its content.
- M13 The unlock page loads none of the officer SPA's chunks.
- M13a The officer page won't encrypt while an uploaded image in Message B isn't `ready`.

## Questions for PM

- **Q-P1** Protection is chosen when creating the campaign (legacy, recommended) and can't be switched on a draft. UX-71's
  "turn protection on" would then be the create dialog's choice. A toggle on a draft would have to throw away its file.
- **Q-P2** Row cap for protected campaigns. At 600k iterations a 10k-row file takes roughly 8-35 minutes in the officer's
  browser, 100k rows hours (§4.2). Recommended: **10,000 rows**, with the time estimate shown while encrypting; FE-133's real
  laptop measurement can move the number. Alternatives: no cap beyond 200 MiB (officers wait hours with the tab open), or fewer
  iterations (D-023 would change).
- **Q-P3** Passwords under 8 characters: a warning with a count (recommended; legacy accepted any non-empty password and many
  agencies use DOB plus NRIC-4), or refuse the file.
- **Q-P4** Trim spaces around passwords on both sides (recommended), or use them exactly as typed (legacy).
- **Q-P5** Lockout: a flat 15 minutes after 5 wrong tries (D-023, recommended for now), or doubling for each lockout within a
  day (stronger against DOB-only passwords, harsher on a citizen whose link was forwarded).
