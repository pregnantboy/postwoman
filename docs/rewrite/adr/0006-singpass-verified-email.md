# ADR 0006: Singpass-verified email replaces password-protected email

- Status: **proposed** (2026-11-24). Rules on it: the PM, after infra-expert's review (bottom of this file).
- Owner: system-architect. Reviewer: infra-expert. Builds: fullstack-engineer, after the human approves code work (D-177).
- Related: D-177, D-178 (supersede D-023, D-024; D-049 revisited in §7), D-045, D-054, D-147 (1), D-165;
  `notes/product-manager-singpass-protected.md` (PM plan); `notes/system-architect-wave3-protected.md` (SA-66, the password design
  this replaces; its §6.3 message-frame rules are kept); architecture.md §4.2, §5.1, §5.2, §8; infra.md §1.1, §1.5 item 7, §5.

## Context

**Legacy.** A protected campaign sends Message A with `{{protectedlink}}`; Message B is filled and encrypted per row in the
officer's browser under a password from the CSV and never stored in clear ("For security reasons, we do not store password
protected messages", `legacy/frontend/src/components/dashboard/create/email/ProtectedEmailRecipients.tsx:164-166`). The server
stores `id, recipient, payload, passwordHash` per row and writes each row's params as
`{ recipient, protectedlink: <PROTECTED_URL>/1/<id> }` (`legacy/backend/src/core/services/protected.service.ts#storeProtectedMessages`).
The citizen opens `/p/1/:id`, types the password (`legacy/frontend/src/components/protected/Protected.tsx`), and the server returns
the payload when `id` and `passwordHash` match (`protected.service.ts#getProtectedMessage`, `POST /protect/:id` in
`legacy/backend/src/core/routes/protected.routes.ts`, no rate limit: `legacy/backend/src/core/routes/index.ts:190`). Message A may
use only `recipient` and `protectedlink` (`legacy/backend/src/core/middlewares/protected.middleware.ts#verifyTemplate`).

**Now.** The human dropped the password type with no fallback (D-177) and chose server-side encryption under AWS KMS with a keyed
hash of each NRIC or FIN (D-178). Threat model (D-178): a database-only breach and outside attackers; the operator is trusted.

**What Singpass gives us (checked 2026-11-24).** I read the Singpass developer docs' markdown pages directly
(`https://docs.developer.singpass.gov.sg/docs/technical-specifications/integration-guide/*.md`, FAPI 2.0 integration guide, the only
current one; the docs say all apps must be FAPI 2.0 by 31 December 2026):
- **"4. Parsing the ID Token"**: `sub` is "a globally unique identifier for the user" (a UUID). `sub_attributes.identity_number` is
  "For Singapore Citizens and Permanent residents ... their NRIC. For FIN holders ... their FIN. For Singpass Foreign Account holders
  ... their foreign ID", and is "only present if the `user.identity` scope was requested". `sub_attributes.account_type` is
  `standard` or `foreign`; `identity_coi` is `SG` for citizens, PRs and FIN holders. **So matching on NRIC/FIN works, with scope
  `user.identity`.** Not a blocker; the PM's open question 5.1 is answered.
- The same page lists `act` ("currently unused, but ... may be used in the future for delegation, e.g. a child acting on behalf of
  their parent") and `acr` (`loa:1` "will only happen in the staging environment"; `loa:2` is 2FA).
- **"1. The Authorization Request"**: PAR is required; PKCE `S256` only; DPoP (header or `dpop_jkt`); `private_key_jwt` client
  assertion; `state` and `nonce` generated and kept by the backend; `authentication_context_type` is mandatory for Login apps;
  `request_uri` lives 60 s. **"3. The Token Request"**: the code must be exchanged within 60 s; `token_type` is `DPoP`.
  **"2. Handling the Redirect"**: the callback carries `code`, `state` and `iss`, or `error` (`server_error`,
  `temporarily_unavailable` are the only listed values); do not show `error_description` verbatim.
- **JWKS page**: we register a JWKS (one `sig` key, one `enc` key, EC P-256/384/521; enc alg `ECDH-ES+A*KW`), hosted publicly and
  answering within 3 s, rotated at least yearly. **DPoP page**: a new ephemeral key pair per login, used for PAR and token.
- **Login FAQ Q3**: new apps get **QR login only**. **FAQ Q4**: foreigners need to be 15 or older with a valid Singpass account.
  **Pre-requisites §3** and **Login key principles**: "Singpass cannot be the only form-filling or authentication option ...
  provide a manual or alternative method". That conflicts with D-177's "no fallback" (blocker B2).
- Singpass's own Node demo (`github.com/singpass/demo-app`, `examples/nodejs`) uses `openid-client` 6.x, which is OpenID-certified
  for FAPI 2.0 RP and implements PAR, DPoP, `private_key_jwt` and decrypting JWE ID tokens.

## Decision

### 1. Shape

A Singpass-verified campaign (`campaigns.kind = 'singpass'`) is an ordinary one-off CSV campaign whose rows carry `protectedlink`,
as SA-66 §3 made the password one. Message A is the email; Message B is the private message behind Singpass. Message A rules,
the list ban (D-024's rule kept: a stored NRIC list would be a high-value target), Message A blockers, review, suppression, send,
retry and redaction are unchanged from SA-66 §3.1-3.2 with the names changed. `{{protectedlink}}` keeps its legacy name.

**Message B is filled in the officer's browser and never stored as a template** (legacy behaviour, and SA-66 §3.3). The browser
fills Message B per row from the officer's file, sanitises it with the shared allowlist, and uploads a **Singpass file**:
`recipient,nric,message`. The server never stores Message B as a template, so D-178's "templates stay plaintext" is not
stretched, the api needs no KMS permission, and there is no stale-template rule. To change Message B the officer uploads again
(legacy did the same). Preview of Message B per row happens in the browser, from the file in memory. Chosen over a server-stored
encrypted template, which would put `Decrypt` on the api, add a staleness blocker, and still leave a template readable on the
officer's screen and in the api's memory; flagged to the PM as Q-S7.

### 2. Upload and import

**Browser (officer).** Checks, before building the file (first 10 errors with row numbers, as SA-66 §4.1): `recipient` and `nric`
columns present (`fin` accepted as the header name too); each recipient valid (`normaliseEmail`); each NRIC/FIN normalised (§4)
and passing the format and checksum check; every field Message B uses is a column; each filled Message B under 256 KiB; row cap
(Q-S6). Refuses to build while an uploaded image in Message B isn't `ready` (SA-66 M13a). The checksum (S, T, F, G and the 2022
M series) is pinned by fullstack-engineer in `packages/contracts` with test vectors from an authoritative source, shared by
browser and import; I do not write the tables here from memory. Upload by the existing presigned PUT (infra.md §1.1).

**Where the NRICs live in clear.** Only: (a) the officer's own file and browser memory; (b) the uploaded object in `uploads`
(SSE-KMS under `files`, unversioned, key built from ids, infra.md §1.1); (c) worker-jobs memory during the import; (d) the
`GenerateMac` request to KMS in TLS. Nowhere else.

**Encrypt-and-delete.** `jobs:import` already deletes the object after the import's `ready` or `failed` status commits, on both
paths (`packages/core/src/recipients/import.ts:371,381`), and `uploads` is unversioned, so `DeleteObject` removes it (infra.md §1.1).
That rule is enough here; the 7-day lifecycle backstop covers a crashed job, and a shorter backstop for Singpass keys is infra-expert's
call (asked). Note arch §5.2 said redaction deletes the CSV; the code deletes it at import end, which the doc now says.

**Import job** (`kind = 'singpass'`), before writing a row:
- Header must be exactly `recipient,nric,message` after `normaliseHeader`; anything else fails the file `singpass_format` and deletes
  the object (the browser made it; a different header means a bug or a hand-made request).
- Per row: recipient as any CSV (an invalid one is an ordinary invalid row). NRIC/FIN normalised and checked (§4) again on the server,
  since the browser is not a trust boundary: a failure is an invalid row, `reason = 'invalid_nric'`, row number only. `message` is
  sanitised again on the server with `template()`'s sanitise and the S-033 image rule (ADR 0005), so a hand-made file can't place
  script or foreign images; over 256 KiB fails the row `message_too_large`.
- Per valid row: `id = randomUUID()`; `GenerateMac` over the normalised identifier (§4); `GenerateDataKey` (AES_256) with the
  encryption context of §5; AES-256-GCM locally with a 12-byte random IV and the AAD below; plaintext data key overwritten after use.
  **AAD** = `UTF-8("pw-singpass-v1|" + id + "|" + mac_key + "|")` followed by the 32 `id_mac` bytes. Binding the MAC matters: without
  it, someone with write access to the database (a leaked `server_user` login, D-178's case) could copy their own row's `id_mac`
  onto other rows and open them with their own Singpass login. With it, a changed `id_mac` or `mac_key` fails decryption.
  KMS calls run with bounded concurrency (infra-expert sets it against the KMS quota). Writes `singpass_messages` in the same 10k-row
  transactions as `import_rows`, whose params are exactly `{ recipient, protectedlink: <APP_ORIGIN>/p?id=<id> }`.
- Superseded or failed imports delete their messages (unchanged rule, `import.ts#deleteImportRows`).

**What is logged.** Counts and error codes only. Never an NRIC/FIN, a MAC, a message id, `message` content, or a cell value: not in
logs, metrics (no id-shaped labels), audit rows (`campaign.recipients_imported` keeps `{ importId, filename }`), CSV parse errors
(the import records codes, not text from the file), or job payloads (BullMQ jobs carry `importId` only).

**Other NRIC sinks, all closed:** `import_rows.params` has only `recipient` and `protectedlink`; review and `recipients/rows` read
`import_rows`; `recipients/download` and the report export stream `import_rows`/`deliveries`, so they hold no NRIC or Message B
(the officer has their own file); the server preview renders Message A only; `deliveries.params` is a copy of `import_rows.params`.

**Duplicates.** `markDuplicates` dedupes on the address. On a Singpass campaign two people sharing one address (a family inbox)
would lose the second message. Recommend dedupe on (address, MAC) for `kind = 'singpass'` (needs `row_no` on the message; §3).
Flagged as Q-S5.

### 3. Data model

`protected_messages` is dropped and replaced:

```
singpass_messages(
  id           uuid PRIMARY KEY,        -- the link's ?id=; random v4
  campaign_id  bigint NOT NULL REFERENCES campaigns(id),
  import_id    bigint NOT NULL REFERENCES imports(id),
  row_no       integer NOT NULL,        -- joins import_rows (dedupe, Q-S5); UNIQUE (import_id, row_no)
  id_mac       bytea  NOT NULL,         -- 32 bytes, HMAC-SHA256 by KMS key mac_key (§4)
  mac_key      smallint NOT NULL,       -- which HMAC key (config maps 1 -> key ARN), for rotation
  enc_v        smallint NOT NULL DEFAULT 1,  -- format: AES-256-GCM, iv(12) || ciphertext || tag(16), AAD binds id, mac_key, id_mac (§2)
  ciphertext   bytea,                   -- NULL once expired (§7)
  wrapped_key  bytea,                   -- KMS CiphertextBlob of the data key; NULL once expired
  expired_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CHECK ((ciphertext IS NULL) = (wrapped_key IS NULL) AND (ciphertext IS NULL) = (expired_at IS NOT NULL))
)
indexes: (import_id), (campaign_id)
campaigns: kind IN ('standard','singpass'); singpass_retention_days smallint NULL, CHECK IN (30, 90, 365, 730),
           required when kind = 'singpass' (§7)
```

Not stored, and why:
- **No recipient address.** The open needs only the id; an address kept beyond the 30-day deletion would break D-022 (SA-66 §9 made
  the same cut).
- **No KMS key id column.** The wrapped key blob names the key; decrypt passes the configured key ARN as `KeyId` anyway (AWS
  practice), so a blob from another key fails. One key per environment; rotation keeps old backing keys (§5).
- **No encryption context column.** It is rebuilt from `campaign_id` and `id` (§5).
- **No password hash, KDF parameters or browser payload** (D-177).
- **No raw or reversible NRIC/FIN**, no Singpass `sub`, name or token.

### 4. NRIC/FIN normalisation and the keyed hash

Normalise: Unicode NFKC, remove all white space (leading, trailing and inner), upper-case. Valid iff `^[STFGM][0-9]{7}[A-Z]$` and the
checksum passes (pinned in `packages/contracts`, §2). The same function runs in the browser, the import, and on the ID token's
`identity_number`.

`id_mac = KMS GenerateMac(HMAC_SHA_256, key = singpass-id-mac, message = "postwoman/singpass/v1:" || normalised)`.
- **Can NRIC and FIN collide?** No. The prefix letter is part of the string (S/T for NRIC, F/G/M for FIN), so one string is never both.
  A Singpass Foreign Account's `identity_number` is a foreign ID in a third namespace that could in principle look like one; the
  login hard-gates on `account_type = 'standard'` and `identity_coi = 'SG'` before hashing (§6), so it never reaches the hash.
- **Known miss:** a FIN holder who later becomes a PR gets a new NRIC; Singpass returns the new one and a file with the old FIN
  doesn't match. Officers must use the current number (copy for UX).
- **Why KMS HMAC and not a Secrets Manager secret.** The NRIC/FIN space is about 10^8 strings. Anyone holding the secret and a DB
  dump reverses every MAC in seconds. A KMS HMAC key never leaves KMS (in the separate key account, §5), so a DB dump plus every
  app secret still needs live, logged KMS calls. Cost: one `GenerateMac` per row and one per login.
- **Rotation.** (infra-expert to confirm) KMS HMAC keys have no automatic rotation. To rotate, create a new key, give it the next
  `mac_key` number, and use it for new imports; old rows keep theirs. At login the session computes one MAC per active key
  (normally one, at most two during a rotation), so old rows still match. Nothing re-hashes old rows, which is impossible without
  the NRICs anyway.

### 5. KMS (with infra-expert)

- **Keys,** both in a separate key account per D-178 (`postwoman-keys-prod`; dev and staging layout is infra-expert's):
  `singpass-messages` (symmetric, yearly automatic rotation; old backing keys stay, so old messages still decrypt) and
  `singpass-id-mac` (HMAC_256).
- **Encryption context** for message keys: `{ purpose: "singpass-message", campaign_id: "<id>", message_id: "<uuid>" }`. A
  ciphertext or wrapped key moved to another row fails (context and AAD both bind the id; the AAD also binds the MAC, which stays
  out of the context so CloudTrail never logs it). CloudTrail records the context in clear,
  so message ids appear in CloudTrail; with Singpass the id alone opens nothing, but this contradicts infra.md §1.5 item 7
  ("No log holds a message id"). Flagged as Q-S9; the fallback is to bind only `purpose` and `campaign_id` in the context and keep
  the id in the AAD.
- **Who may do what** (key policy grants to role ARNs in the app account; `kms:EncryptionContext:purpose` conditions on the message
  key only, since HMAC operations take no encryption context, infra-expert to confirm):

| Role | `singpass-messages` | `singpass-id-mac` |
|---|---|---|
| `worker-jobs` (import) | `GenerateDataKey` | `GenerateMac` |
| `citizen` (open, §6) | `Decrypt` | `GenerateMac` |
| `api`, `worker-send`, humans in the app account | none | none |
| Anyone in the app account | never `ReEncrypt*`, `CreateGrant`, `PutKeyPolicy`, `DisableKey`, `ScheduleKeyDeletion` | same |

  D-178 says "app account allowed to decrypt only". Read literally the import couldn't encrypt or hash; the table is the minimum
  (use, never manage). Flagged as Q-S8 so the decision's wording can be amended.
- **Never deleted.** Key-policy deny on `ScheduleKeyDeletion` and `DisableKey`, plus an SCP on the key account; key policy and
  grants only through the Pulumi pipeline with two required reviewers (no human role holds `kms:PutKeyPolicy`); EventBridge alert
  on `PutKeyPolicy`, `CreateGrant`, `DisableKey`, `ScheduleKeyDeletion`, `CancelKeyDeletion` on these keys. The key policy's backup
  is the Pulumi code in git. Multi-Region replica for disaster recovery: infra-expert's call.
- **Audit.** CloudTrail records every `Decrypt` and `GenerateMac` (management events; no trail may exclude KMS events). Whether
  CloudTrail logs `GenerateMac`'s `Message` parameter (the NRIC) is infra-expert to confirm; if it does, §2's list of places the NRIC
  exists grows by CloudTrail, and the MAC input should be pre-hashed with a fixed public salt (still reversible by enumeration, but
  not plain text in logs). A second alarm on `GenerateMac` volume by the `citizen` role catches someone hashing guesses. One citizen open is exactly one
  `Decrypt`, and decrypt happens only after a match (§6), so `Decrypt` volume equals successful opens. Alarm on unusual volume
  (thresholds infra-expert's), with the app metric `singpass_open{result}` as a second signal. No `audit_log` row per open: CloudTrail
  is the record, and an app row would add a citizen-linked trail for no gain.

**Unlock service: recommended.** Run a third ECS service, `citizen`, from the same image (as `worker-send` and `worker-jobs` are),
behind ALB path rules for `/p`, `/p/*` and `/.well-known/jwks.json`. It alone holds `Decrypt` on message keys, the Singpass client
keys and `CITIZEN_SESSION_KEY`. Reasons: the api carries the largest attack surface (officer sessions, editor, uploads, API keys); with the split, remote code
execution in the api can't decrypt a message, it can only be noticed. The citizen service's own surface is three routes. Cost is one
more task set, one more task role and ALB rules (infra-expert prices it); no new codebase (ADR 0002 still holds: two deployables,
now three services). Rejected alternative: the api decrypts, guarded only by the alarm; that is detection, not prevention, for the
one attacker D-178 names.

### 6. Citizen login and open

**Routes** (`citizen` service, all on `APP_ORIGIN`; plain server-rendered HTML pages as `/unsubscribe` (D-147 (1)), so a citizen
downloads no app bundle; the message frame follows SA-66 §6.3 unchanged: `sandbox="allow-same-origin allow-popups
allow-popups-to-escape-sandbox"`, inner CSP, links `target=_blank rel=noopener noreferrer`, no `allow-scripts`; a small static script
only sizes the frame):

| Route | Does |
|---|---|
| `GET /p?id=<uuid>` | No citizen session: the "Log in with Singpass" page, **identical for every id** (no lookup). With a session: §6 open. |
| `POST /p/login` (form, `id`) | Rate limit; new login transaction; PAR; 303 to Singpass's authorization URL. POST so link scanners never start a billed login. |
| `GET /p/callback?code&state&iss` or `?error&state&iss` | Checks, token exchange, ID-token checks, session, 303 to `/p?id=`. |
| `POST /p/logout` | Ends the citizen session; back to `/p?id=`. |
| `GET /p/test` | The fixed page test emails link to (§8). |
| `GET /.well-known/jwks.json` | Our public signing and encryption keys. |

The id never appears in a path (IE-59): query only, as now. Every page: `Cache-Control: no-store`, `Referrer-Policy: no-referrer`,
`X-Robots-Tag: noindex`, `frame-ancestors 'none'`.

**Login transaction** (FAPI 2.0, `openid-client` 6.x as Singpass's demo):
1. `POST /p/login`: generate `state`, `nonce` (each 256 bits, base64url), PKCE `code_verifier` (S256 challenge), and an ephemeral
   ES256 DPoP key pair. Set a binding cookie `__Secure-pw_spl` (256-bit random; `HttpOnly; Secure; SameSite=Lax; Path=/p`; 10 min).
   Store `spl:<sha256(state)>` in Redis, TTL 10 min: `{ bind: sha256(cookie), id, nonce, codeVerifier, dpopPrivateJwk }`. PAR with
   `scope=openid user.identity` (nothing else: no name, email or mobile), `authentication_context_type=APP_AUTHENTICATION_DEFAULT`,
   a fixed `authentication_context_message` ("Open a message sent to you through Postman"), `private_key_jwt`, DPoP header.
   `server_error`, `temporarily_unavailable`, `upstream_dependency_error`: up to 3 retries with backoff (the docs' advice), then the
   "Singpass isn't available" page.
2. Callback: `GETDEL` the state record (single use); refuse if missing, expired, or `sha256(cookie) ≠ bind` (login CSRF); check `iss`
   equals the discovered issuer. On `error`: the matching page (below); never echo `error_description`.
3. Token request with the same DPoP key; the library decrypts the JWE with our `enc` key and verifies the JWS with Singpass's JWKS
   (discovery cached and refreshed hourly), `iss`, `aud`, `exp`, `iat`, `nonce`.
4. Our checks, each failing to the "not sent to this account" page except where noted: `sub_type = 'user'`;
   `sub_attributes.account_type = 'standard'`; `identity_coi = 'SG'`; `identity_number` normalises and validates (§4); `acr` is
   `loa:2` or `loa:3` (`loa:1` accepted only when `SINGPASS_ENV=staging`); **`act` absent** (delegation: refused with "Log in with
   your own Singpass account", Q-S4).
5. `GenerateMac` once per active `mac_key`. Set the sealed session cookie; drop everything else from the token. (The `spl:*` record
   sits in the shared Redis; tampering with it gains nothing, because the identity comes only from Singpass's signed token.)

**What we read and keep from the ID token.** Read: `iss`, `aud`, `exp`, `iat`, `nonce`, `sub_type`, `acr`, `act`,
`sub_attributes.{account_type, identity_coi, identity_number}`. Kept: only the MACs, inside the session. Not kept anywhere: `sub`,
`identity_number`, the tokens. The access token is never used (Login apps parse the ID token; no userinfo call).

**Citizen session: a sealed cookie, not a Redis record.** Cookie `__Secure-pw_cit` (`HttpOnly; Secure; SameSite=Lax; Path=/p`, no
`Domain`, so host-only, and no `Max-Age`) whose value is AES-256-GCM over `{ macs: { <mac_key>: <mac> }, exp }` under
`CITIZEN_SESSION_KEY`, a Secrets Manager secret only the `citizen` role can read. **15 minutes absolute, no sliding, no account.**
Why sealed: the app's Redis user can write any key (infra.md §5, `~* +@all`) and the api shares it, so a Redis-held session could be
forged by code running in the api (read a row's `id_mac`, write a session holding it, ask the citizen service to open the message),
which would undo the unlock-service split. The api can't make a cookie it can't seal. `Path=/p` keeps the cookie off every api
request (`__Host-` would force `Path=/`). Logout clears the cookie; there is no server-side revocation, which the 15-minute cap
bounds. Lax is needed: the callback is a top-level cross-site GET from Singpass. 15 minutes lets a citizen open several messages after one login (a payslip and a
letter) and keeps a shared-device session short. The open page has "Log out".

**Open** (`GET /p?id=` with a session):
1. Rate limit per session (below). Read the row by id from the writer.
2. Open the session cookie (a bad or expired seal is the logged-out page). Compare `timingSafeEqual(row.id_mac, session.macs[row.mac_key])`. **Unknown id, malformed id, and a MAC mismatch all render the
   same page with the same status (200): "This message wasn't sent to this Singpass account"**, with "Log out" so another person on
   the same device can log in. The page never names the sender, campaign or recipient. Decrypt is never called on this path.
3. Match and expired (`ciphertext IS NULL`): "This message has expired. Contact the agency that sent it." Shown only to the person it
   was for, so it reveals nothing to anyone else.
4. Match: `Decrypt` (context §5) → AES-GCM open with the AAD of §2 → re-sanitise (SA-66 §6.3 order) → frame. `KMS` failure: "We can't
   open messages right now. Try again later." (no retry loop).

**States the page must handle:** logged out; Singpass unavailable (PAR failure or `temporarily_unavailable`); login not finished
(any other callback `error`, a missing or used state, or a missing binding cookie; the docs list no cancel error, so all of these get
one page: "You didn't finish logging in", with "Try again", which restarts with the same id); not sent to this account; delegated
login refused; expired; rate limited (429, "Wait a few minutes"); message.

**Rate limits** (Redis fixed windows as the other `rl:*` keys; numbers proposed, infra-expert to set): per IP `POST /p/login` 60 per
15 min (each start may be a billed Singpass transaction); per IP failed callbacks 60 per 15 min; per citizen session 60 opens per
15 min. No per-message try lock: there is nothing to guess (D-023's lock goes). WAF rate rule in front (infra-expert).

**Metrics:** `singpass_login{result=ok|error|cancelled|refused|unavailable}`, `singpass_open{result=ok|mismatch|expired|kms_error}`.
No ids in labels; no NRIC, MAC, state, code or token in any log line (pino already drops query strings and bodies on citizen routes).

### 7. Expiry (D-049 revisited)

D-049 kept password messages forever because their payloads were unreadable to the server. Now the server can read them, and NRIC-
linked personal data kept forever is hard to justify under PDPA. **Recommended: the officer picks how long the message can be opened
when creating the campaign: 30 days, 90 days, 1 year (default) or 2 years**, stored as `campaigns.singpass_retention_days`, counted
from the first run's start. A nightly job (`jobs:redaction`'s schedule) sets `ciphertext`, `wrapped_key` to NULL and `expired_at` on
due rows, in 10k batches. The tombstone (id, MAC) lets the right person see "expired" instead of "not sent to you"; tombstones are
deleted 1 year after expiry. Messages of a draft that is never sent go with the draft's deletion (unchanged). DB backups keep
ciphertexts for the backup retention window, still under KMS. The KMS key is never deleted (D-178): old backing keys are needed for
the backup window and for any message still open. Default and options are the PM's (Q-S2).

### 8. Test send

The officer can't open a citizen's message (they log in as themselves), and has no NRIC in the file. **Recommended:** a test email
carries Message A with `protectedlink = <APP_ORIGIN>/p/test`, a fixed page showing what a citizen sees before login, with a note that
Message B was checked in the browser preview (as `/unsubscribe/test`, D-147 (1)). The test-status rule `stale:import` (SA-66 §8, as
built) stays: a new upload marks the last test `changed`. Alternative: the officer types their own NRIC for a test message; rejected
as collecting officer NRICs for little gain. Q-S3.

### 9. Removing the password feature

Nothing is removed until the human approves code work (D-177). fullstack-engineer's inventory is authoritative; mine from the tree:
- **Remove:** `packages/crypto-protected` (whole package and its vectors); `apps/web/unlock.html`, `apps/web/vite.unlock.config.ts`,
  `apps/web/src/protected/unlock/*` (`main.ts`, `derive.worker.ts`, `copy.ts`, `unlock.css`, tests); `apps/web/e2e/unlock.spec.ts`;
  `apps/api/src/protected.ts`, `apps/api/src/protected.int.test.ts`; `packages/core/src/protected/*`; `ProtectedKdf*`,
  `ProtectedUnlock*` in `packages/contracts/src/protected.ts`; the sealed path in `packages/core/src/recipients/import.ts`
  (`PROTECTED_HEADER`, `sealedRow`); `PROTECTED_MAX_ROWS` becomes `SINGPASS_MAX_ROWS` (value Q-S6); `protectedMessages` in
  `packages/core/src/campaigns/schema.ts`; `protectedRoutes` in `apps/api/src/app.ts`; the `protected_unlock` metric name
  (`apps/api/src/metrics.ts`); `retention.ts:74`'s delete of a deleted draft's messages points at the new table;
  `lists/index.ts:439` (`list_not_allowed`) checks `'singpass'`.
- **Keep and move:** the frame rules and the re-sanitise (`packages/templating/src/unlock.ts`, `sandbox.test.ts`'s assertions) and the
  page CSP builder (`apps/api/src/protected-page.ts`) move to the citizen pages; protected blockers in
  `packages/core/src/campaigns/blockers.ts` are renamed; test-send's `stale:import`.
- **Migration:** a forward migration `0018_singpass` (next free number): `DROP TABLE protected_messages`; `CREATE TABLE
  singpass_messages` (§3); `campaigns.kind` check to `('standard','singpass')` with `UPDATE ... SET kind = 'singpass' WHERE kind =
  'protected'` and those campaigns' ready imports marked `failed` `singpass_format` (dev and staging data are synthetic); the
  protected-import check renamed; `singpass_retention_days`; `imports_error_check` swaps `protected_format` for `singpass_format`;
  `import_rows_reason_check` (`0003_recipients.sql`) and `INVALID_REASONS` (`packages/contracts/src/recipients.ts`) gain
  `invalid_nric` and `message_too_large`.
  `0015_protected.sql` stays as written (applied migrations are never edited). D-054 (1) allowed a squash only because nothing was
  deployed; a forward migration is right whether or not a shared database has run 0015-0017, so no squash (asked fullstack-engineer).
- **Tests:** the citizen e2e runs against a local fake Singpass in compose: `oidc-provider` (panva, the same author as
  `openid-client`; its README lists PAR, DPoP and FAPI 2.0), so CI never needs a real Singpass login (QR only). fullstack-engineer
  to confirm it can issue encrypted ID tokens with a custom `sub_attributes` claim; if not, a small fake in `packages/testkit`.

## Invariants (checklist section N)

- N1 No NRIC/FIN, MAC, message id, Message B, Singpass code, state, nonce or token in any log line, metric label, audit row,
  `import_rows.params`, `deliveries.params`, download, report or job payload (pino test on every citizen route and the import).
- N2 The import refuses any header but `recipient,nric,message` (`singpass_format`), re-checks every NRIC/FIN, re-sanitises every
  message, and deletes the object after the status commits.
- N3 Unknown id, malformed id and MAC mismatch give byte-identical pages and the same status; no `Decrypt` is called on any of them.
- N4 A ciphertext or wrapped key copied to another row fails to open, and so does a row whose `id_mac` or `mac_key` was changed.
- N5 Login refuses: missing or reused state, a binding-cookie mismatch, wrong `iss`, a bad nonce, `account_type ≠ standard`,
  `identity_coi ≠ SG`, `act` present, `acr` `loa:1` outside staging.
- N6 The api task role has no permission on either Singpass key and can't read `CITIZEN_SESSION_KEY`; only `citizen` can `Decrypt`;
  a session record written to Redis by anyone opens nothing (sessions are sealed cookies).
- N7 Expired rows open to "expired" for the matching person and to "not sent to this account" for anyone else.
- N8 The frame rules of SA-66 M12 still hold.

## Alternatives considered

- **Keep passwords as a fallback.** Rejected by the human (D-177).
- **Match on Singpass `sub` (UUID).** The officer has no UUID for a citizen; only NRIC/FIN works. (Option 2 of Singpass's key
  principles, UUID only, doesn't fit.)
- **Myinfo instead of Login.** Myinfo returns more data under consent screens and costs more; Login's ID token already carries the
  identifier.
- **Encrypt in the browser to a KMS public key.** Hides content from the api at upload, but the server must decrypt at open anyway,
  and the operator is trusted (D-178). More code for no change in the threat model.
- **HMAC secret in Secrets Manager.** Simpler, but a leaked secret plus a DB dump reverses every hash (§4).
- **Plain SHA-256 of the NRIC.** Reversible by enumeration in seconds.
- **A per-campaign data key.** Fewer KMS calls, but D-178 chose one per message.
- **Server-stored Message B template.** See §1.

## Consequences

- Citizens without Singpass can't open these messages: people without an account, foreigners under 15, Singpass Foreign Account
  holders, and anyone whose number changed since the officer's file. New Singpass apps are QR-only (FAQ Q3).
- Each open costs one Singpass transaction (government price list on the WOG intranet, not in the public docs) and two KMS calls;
  each imported row costs two KMS calls.
- The officer-facing promise changes from "Postman never stores it" to "stored encrypted and shown only to the person you name"
  (PM plan §3).
- A third ECS service and a separate key account to run.
- Singpass outages make messages unreadable for their duration; no workaround (PM plan 5.4).

## Blockers for the human

- **B1 Singpass onboarding:** a Login app with the `user.identity` scope (NRIC/FIN, "Option 1" of the key principles, needs a
  justification against the PDPC NRIC advisory guidelines), the user-journey submission, staging and production apps, and the
  government price per transaction.
- **B2 Non-Singpass alternative:** Singpass's pre-requisites say Singpass "cannot be the only ... authentication option". D-177 has no
  fallback. Confirm with Singpass whether "contact the sending agency" counts, or whether an exemption applies.
- **B3 Coverage:** accept who can't open (Consequences, first bullet).
- **B4 PDPA and agency policy** on officers uploading NRICs (PM plan 5.5).
- **B5 The key account** (`postwoman-keys-prod`) in Pulumi, and who the two approvers for key policy changes are.

## Questions for the PM

- Q-S2 Expiry default and choices (§7).
- Q-S3 Test send to a fixed page (§8).
- Q-S4 Refuse delegated logins (`act` present) (§6).
- Q-S5 Dedupe on (address, NRIC) for Singpass campaigns (§2).
- Q-S6 Row cap. 10,000 existed only for PBKDF2's cost in the browser (D-164, D-167); the import now does two KMS calls per row.
  Recommend keeping 10,000 for the first release and lifting it after a staging measurement.
- Q-S7 Message B filled in the browser and never stored (§1).
- Q-S8 D-178 "decrypt only" amended to "use, never manage" (§5).
- Q-S9 Message ids in CloudTrail via the encryption context (§5).

## Verify in staging (not settled by the docs)

- What the callback receives when a citizen cancels or closes the Singpass QR page (the redirect page lists no cancel error).
- Mobile: opening the link from a mail app's in-app browser, logging in through the Singpass app, and whether the callback returns to
  the same browser with the binding cookie. If it doesn't, the "didn't finish logging in" page restarts login in that browser.
- `acr` values returned in staging and production; the `authentication_context_message` as shown in the Singpass app.

## Review

| Date | Reviewer | Point | Outcome |
|---|---|---|---|
| | infra-expert | (pending) | |

### Disagreements and how they were settled

(none yet)
