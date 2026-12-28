# ADR 0006: Singpass-verified email replaces password-protected email

- Status: **withdrawn** (2026-12-28, D-241): the feature was removed before it was deployed. The code, tables, `unlock` service and key accounts below no longer exist. Kept as the record of the design.
- Earlier status: accepted (2026-11-24; D-182, D-186), cross-reviewed with infra-expert (bottom of this file). No code approved yet. B2 set aside by the human (D-187): no fallback, D-177 stands. Backlog: E14, S-139..S-151 (S-150 the additive Singpass migration; S-149 the password removal; S-151 opened status, D-188).
- Owner: system-architect. Reviewer: infra-expert. Builds: fullstack-engineer, after the human approves code work (D-177).
- Related: D-177, D-178, D-179, D-180 (supersede D-023, D-024; D-049 revisited in §7), D-045, D-054, D-147 (1), D-165, D-209, D-211, D-213, D-215, D-217;
  `notes/product-manager-singpass-protected.md` (PM plan); `notes/system-architect-wave3-protected.md` (SA-66, the password design
  this replaces; its §6.3 message-frame rules are kept); architecture.md §4.2, §5.1, §5.2, §8; infra.md §1.1, §1.6 (IE-63: keys,
  alarms, costs), §5.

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
  provide a manual or alternative method". That conflicts with D-177's "no fallback" (B2; set aside by the human in D-187: no fallback, and the citizen page's "No Singpass?
Contact the agency that sent you the email" is the final wording).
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

**Where the NRICs live in clear.** Only: (a) the officer's own file and browser memory; (b) the uploaded object `uploads/singpass/<campaign_id>/<uuid>.csv`
(SSE-KMS under `files`, unversioned, no replication, `GetObject` denied to all but `worker-jobs`, infra.md §1.6 d); (c) worker-jobs memory during the import; (d) the
`GenerateMac` request to KMS in TLS. Nowhere else.

**Encrypt-and-delete.** `jobs:import` already deletes the object after the import's `ready` or `failed` status commits, on both
paths (`packages/core/src/recipients/import.ts:371,381`), and `uploads` is unversioned, so `DeleteObject` removes it (infra.md §1.1).
A crashed job is covered by a 1-day lifecycle backstop on the `singpass/` prefix (infra.md §1.6 d). Note arch §5.2 said redaction deletes the CSV; the code deletes it at import end, which the doc now says.

**Import job** (`kind = 'singpass'`), before writing a row:
- Header must be exactly `recipient,nric,message` after `normaliseHeader`; anything else fails the file `singpass_format` and deletes
  the object (the browser made it; a different header means a bug or a hand-made request).
- Per row: recipient as any CSV (an invalid one is an ordinary invalid row). NRIC/FIN normalised and checked (§4) again on the server,
  since the browser is not a trust boundary: a failure is an invalid row, `reason = 'invalid_nric'`, row number only. `message` is
  sanitised again on the server with `template()`'s sanitise and the S-033 image rule (ADR 0005), so a hand-made file can't place
  script or foreign images; over 256 KiB fails the row `message_too_large`.
- Per chunk, before encrypting, the job reserves its rows' internal ids from the table's sequence
  (`SELECT nextval(pg_get_serial_sequence('singpass_messages', 'id')) FROM generate_series(1, n)`), because the KMS context and the
  AAD need `id` and the row is inserted only after encryption; a retried chunk reserves new ids (gaps are harmless).
- Per valid row: `link_id = randomUUID()`; `GenerateMac` over the normalised identifier (§4); `GenerateDataKey` (AES_256) with the
  encryption context of §5; AES-256-GCM locally with a 12-byte random IV and the AAD below; plaintext data key overwritten after use.
  **AAD** = `UTF-8("pw-singpass-v1|" + id + "|" + link_id + "|" + mac_key + "|")` followed by the 32 `id_mac` bytes. Binding the MAC matters: without
  it, someone with write access to the database (a leaked `server_user` login, D-178's case) could copy their own row's `id_mac`
  onto other rows and open them with their own Singpass login. With it, a changed `id_mac` or `mac_key` fails decryption.
  KMS calls run with bounded concurrency (infra-expert sets it against the KMS quota). Writes `singpass_messages` in the same 10k-row
  transactions as `import_rows`, whose params are exactly `{ recipient, protectedlink: <APP_ORIGIN>/p?id=<link_id> }`.
- Superseded or failed imports delete their messages (unchanged rule, `import.ts#deleteImportRows`).

**What is logged** (D-180, infra.md §1.6 b's never-logged list). Counts and error codes only. Never an NRIC/FIN (whole or masked), a MAC, a link id, `message` content, or a cell value: not in
logs, metrics (no id-shaped labels), audit rows (`campaign.recipients_imported` keeps `{ importId, filename }`), CSV parse errors
(the import records codes, not text from the file), or job payloads (BullMQ jobs carry `importId` only).

**Other NRIC sinks, all closed:** `import_rows.params` has only `recipient` and `protectedlink`; review and `recipients/rows` read
`import_rows`; `recipients/download` and the report export stream `import_rows`/`deliveries`, so they hold no NRIC or Message B
(the officer has their own file); the server preview renders Message A only; `deliveries.params` is a copy of `import_rows.params`.
**Link ids are not shown to officers either (D-184).** For `kind = 'singpass'`, `recipients/rows`, the review lists, the problem-row
download and the report export leave out `protectedlink`: they show row number, email and reason (D-180) and delivery status. A
link alone opens nothing, but nobody needs it, and keeping it off screens and out of downloaded files keeps it from being
forwarded. The test email is the only place an officer sees a link, and that is `/p/test`.

**Size caps, in order.** The browser checks each filled message against 256 KiB (an oversized one is a problem row), then the
built file against the upload cap (`UPLOAD_MAX_BYTES`, 200 MiB) before presigning, refusing with the existing "file too large"
message (D-184, D-185). At 10,000 rows the file cap binds
first once messages average over about 20 KiB, so both checks are needed. The import re-checks both (§2 import job; infra.md §1.1).

**Duplicates.** `markDuplicates` dedupes on the address. On a Singpass campaign two people sharing one address (a family inbox)
would lose the second message. Recommend dedupe on (address, MAC) for `kind = 'singpass'` (needs `row_no` on the message; §3).
Flagged as Q-S5.

### 3. Data model

`protected_messages` is dropped and replaced:

```
singpass_messages(
  id           bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,  -- internal; the KMS context's pw_msg (§5); reserved before encrypting
  link_id      uuid NOT NULL UNIQUE,    -- the link's ?id=; random v4; never in a log or the KMS context
  campaign_id  bigint NOT NULL REFERENCES campaigns(id),
  import_id    bigint NOT NULL REFERENCES imports(id),
  row_no       integer NOT NULL,        -- joins import_rows (dedupe, Q-S5); UNIQUE (import_id, row_no)
  id_mac       bytea  NOT NULL,         -- 32 bytes, HMAC-SHA256 by KMS key mac_key (§4)
  mac_key      smallint NOT NULL,       -- which HMAC key (config maps 1 -> key ARN), for rotation
  enc_v        smallint NOT NULL DEFAULT 1,  -- format: AES-256-GCM, iv(12) || ciphertext || tag(16), AAD binds id, link_id, mac_key, id_mac (§2)
  ciphertext   bytea,                   -- NULL once expired (§7)
  wrapped_key  bytea,                   -- KMS CiphertextBlob of the data key; NULL once expired
  expired_at   timestamptz,
  first_opened_at timestamptz,         -- set once by unlock after the first successful decrypt (§6a, D-188); kept with the tombstone
  created_at   timestamptz NOT NULL DEFAULT now(),
  CHECK ((ciphertext IS NULL) = (wrapped_key IS NULL) AND (ciphertext IS NULL) = (expired_at IS NOT NULL))
)
indexes: (import_id), (campaign_id)
campaigns: kind IN ('standard','singpass'); singpass_retention_days smallint NULL, CHECK IN (30, 90, 365, 730),
           required when kind = 'singpass' (§7)
```

Not stored, and why:
- **No recipient address.** The open needs only the link id; an address kept beyond the 30-day deletion would break D-022 (SA-66 §9 made
  the same cut).
- **No KMS key id column.** The wrapped key blob names the key; decrypt passes the configured key ARN as `KeyId` anyway (AWS
  practice), so a blob from another key fails. One key per environment; rotation keeps old backing keys (§5).
- **No encryption context column.** It is rebuilt from `id` (§5).
- **No password hash, KDF parameters or browser payload** (D-177).
- **No raw or reversible NRIC/FIN**, no Singpass `sub`, name or token.

### 4. NRIC/FIN normalisation and the keyed hash

Normalise: Unicode NFKC, remove all white space (leading, trailing and inner), upper-case. Valid iff `^[STFGM][0-9]{7}[A-Z]$` and the
checksum passes (pinned in `packages/contracts`, §2). The same function runs in the browser, the import, and on the ID token's
`identity_number`.

`id_mac = KMS GenerateMac(HMAC_SHA_256, key = alias/pw-<env>-nric-mac, message = "postwoman/singpass/v1:" || normalised)`.
- **Can NRIC and FIN collide?** No. The prefix letter is part of the string (S/T for NRIC, F/G/M for FIN), so one string is never both.
  A Singpass Foreign Account's `identity_number` is a foreign ID in a third namespace that could in principle look like one; the
  login hard-gates on `account_type = 'standard'` and `identity_coi = 'SG'` before hashing (§6), so it never reaches the hash.
- **Known miss:** a FIN holder who later becomes a PR gets a new NRIC; Singpass returns the new one and a file with the old FIN
  doesn't match. Officers must use the current number (copy for UX).
- **Why KMS HMAC and not a Secrets Manager secret.** The NRIC/FIN space is about 10^8 strings. Anyone holding the secret and a DB
  dump reverses every MAC in seconds. A KMS HMAC key never leaves KMS (in the separate key account, §5), so a DB dump plus every
  app secret still needs live, logged KMS calls. Cost: one `GenerateMac` per row and one per login.
- **Rotation.** KMS HMAC keys have neither automatic nor on-demand rotation (infra.md §1.6 a). To rotate, create a new key, give it the next
  `mac_key` number, and use it for new imports; old rows keep theirs. At login the session computes one MAC per active key
  (normally one, at most two during a rotation), so old rows still match. Nothing re-hashes old rows, which is impossible without
  the NRICs anyway.

### 5. KMS (with infra-expert)

Infrastructure detail is infra.md §1.6 (IE-63); this section states what the design depends on.
- **Keys** in two key accounts (`postwoman-keys-nonprod`, `postwoman-keys-prod`), single-Region, AWS-generated material:
  `alias/pw-<env>-msg` (symmetric, yearly automatic rotation; old backing keys stay, so old messages still decrypt) and
  `alias/pw-<env>-nric-mac` (HMAC_256).
- **Encryption context** for message keys: `{ "pw_purpose": "singpass-message", "pw_msg": "<id>" }`, where `id` is the internal
  bigint, never the link id. CloudTrail logs the context in clear in both accounts, so it holds no link id, NRIC or MAC (infra.md
  §1.6 a). A ciphertext or wrapped key moved to another row fails: the context binds `id`, and the AAD binds `id`, `link_id`,
  `mac_key` and the MAC.
- **Who may do what** (D-179; key policies name exact role ARNs; context conditions on the message key only, since HMAC calls take
  no context):

| Role | `pw-<env>-msg` | `pw-<env>-nric-mac` |
|---|---|---|
| `worker-jobs` (import) | `GenerateDataKey` | `GenerateMac` |
| `unlock` (citizen pages, §6) | `Decrypt` | `GenerateMac` (see Disagreements, point 2) |
| `api`, `worker-send`, humans in the app account | none | none |
| Anyone in the app account | never `ReEncrypt*`, `CreateGrant`, `Encrypt`, `PutKeyPolicy`, `DisableKey`, `ScheduleKeyDeletion` | same |
| Anyone else, key-account admins (`keys-deploy-<tier>`, `BreakGlass`) included | **denied** `Decrypt`, `ReEncrypt*`, `GenerateDataKey*` (key-policy `DenyUseExceptAppRoles`) | **denied** `GenerateMac`, `VerifyMac` (same statement) |

The deny names the two role ARNs by `aws:PrincipalArn`, so the key account's `kms:*` root statement can't be used to decrypt
or MAC; only a `PutKeyPolicy`, which pages, could lift it. It denies no management action, so KMS's lockout check still
passes (infra.md §1.6 a, IE-69; SA-73 P1-3).

- **Never deleted, changed on one audited path:** key-policy and SCP deny on `ScheduleKeyDeletion` for everyone; `DisableKey` is
  left to `BreakGlass` in the key account as the reversible kill switch for a compromised `unlock` (infra R2), and the SCP also denies
  `EnableKey` to everyone else, so the kill switch can't be undone from inside the key account (D-215 (1)); policy changes only through the
  `keys` Pulumi project in the IaC repo `pregnantboy/postwoman-infra` (D-213), applied by CI role `keys-deploy-<tier>`, which trusts only
  that repo's `keys-<tier>` Environment on `main`. The one exception is the first apply per key account: a targeted apply by hand
  that creates only that CI role. CI then creates the keys, trail and alarms, and the SCP is attached last (infra.md §1.6 a items 1
  and 7). The SCP blocks key and trail changes for every principal other than `keys-deploy-<tier>` and `BreakGlass`; the `keys-<tier>`
  GitHub Environment keeps a required reviewer as a confirm step, but the owner may approve their own run (D-209, which drops
  D-178's two-person approval); every key change pages, `BreakGlass` included; the key policy's backup is git plus
  CloudTrail's `PutKeyPolicy` records (infra.md §1.6 a, b). This weakens the defence against an outside attacker: one stolen owner
  GitHub login can now change a key policy, and the alert detects that but does not prevent it (D-209 accepts this). It can't
  decrypt or MAC without that change, because of `DenyUseExceptAppRoles`. The alarms themselves are protected: the SCP's
  `AlarmsOnlyThroughCi` statement blocks changes to CloudWatch alarms, Logs filters and log groups, and the SNS topic for every
  principal other than `keys-deploy-<tier>` and `BreakGlass`, every monitoring resource has `protect: true`, and the
  `MonitoringChange` alarm pages on any such change. One case stays open and is accepted under D-209: a single `keys-deploy`
  run, from one commit, that removes an alarm's protection, deletes it and changes a key policy (infra.md §1.6 a, b).
- **Audit.** CloudTrail records every `Decrypt`, `GenerateDataKey` and `GenerateMac` as management events; no trail may exclude
  KMS (Q-I20). One open is exactly one `Decrypt`, and decrypt happens only after a match (§6), so `Decrypt` volume equals
  successful opens. Alarms (infra.md §1.6 b): `Decrypt` ceiling and anomaly band; any `Decrypt` or `ReEncrypt` by another
  principal, denied attempts included; any `GenerateMac` or `VerifyMac` on `nric-mac` by another principal
  (`MacCallsOtherPrincipal`); MAC call volume; every key change; every monitoring change; a silent trail. Both other-principal
  alarms match on the caller's account id or role session, so a CloudTrail record without `userIdentity.arn` still fires;
  `MacCallsUnlock` still needs `arn`. A staging check before S-156 confirms each filter with one `unlock` open and one decrypt
  by another principal (SA-73 P1-5). CloudTrail does not record `GenerateMac`'s `Message` (the NRIC)
  (infra.md §1.6 a), so the NRIC reaches no log. No `audit_log` row per open; the first-open time is §6a's.

**Unlock service: recommended.** Run a fourth ECS service, `unlock`, from the same image as `api`, `worker-send` and `worker-jobs`,
behind ALB path rules for `/p`, `/p/*` and `/.well-known/jwks.json`. It alone holds `Decrypt` on message keys, the Singpass client
keys and `CITIZEN_SESSION_KEY`. Reasons: the api carries the largest attack surface (officer sessions, editor, uploads, API keys); with the split, remote code
execution in the api can't decrypt a message or see one that a citizen opens. The unlock service's own surface is six routes. Cost is one
more task set, one more task role and ALB rules (infra-expert prices it); no new codebase (ADR 0002 still holds: one image, two
deployables, now four services). Rejected alternative: the api decrypts, guarded only by the alarm; that is detection, not prevention, for the
one attacker D-178 names.

- **Switched off at launch (D-211, D-217).** Postwoman can launch with Singpass-verified email off and no key accounts.
  Infra's `singpassVerifiedEmail` stack switch, off, leaves out `unlock`, the `/p` and JWKS rules, the key grants, the `kms`
  endpoint and the KMS env vars. **This depends on S-158**: until it lands, worker-jobs still requires the key ARNs at start
  (`packages/core/src/config.ts`, worker-jobs rules since 30262a6d), so a stack with the switch off can't start worker-jobs.
  With S-158 off, the app starts with no KMS settings and serves none of this section's routes.

### 6. Citizen login and open

**Routes** (`unlock` service, all on `APP_ORIGIN`; plain server-rendered HTML pages as `/unsubscribe` (D-147 (1)), so a citizen
downloads no app bundle; the message frame follows SA-66 §6.3 unchanged: `sandbox="allow-same-origin allow-popups
allow-popups-to-escape-sandbox"`, inner CSP, links `target=_blank rel=noopener noreferrer`, no `allow-scripts`; a small static script
only sizes the frame; it and the page CSS are served by `unlock` under `/p/assets/`, so the ALB rule and `script-src 'self'` cover them):

| Route | Does |
|---|---|
| `GET /p?id=<link_id>` | No citizen session: the "Log in with Singpass" page, **identical for every id** (no lookup). With a session: §6 open. |
| `POST /p/login` (form, `id`) | Rate limit; new login transaction; PAR; 303 to Singpass's authorization URL. POST so link scanners never start a billed login. |
| `GET /p/callback?code&state&iss` or `?error&state&iss` | Checks, token exchange, ID-token checks, session, 303 to `/p?id=`. |
| `POST /p/logout` | Ends the citizen session; back to `/p?id=`. |
| `GET /p/test` | The fixed page test emails link to (§8). |
| `GET /.well-known/jwks.json` | The public halves of every key in `postwoman/<env>/unlock/singpass-keys`, one JWK set with a status per key (active, next, retiring), so rotation is add next, wait out Singpass's cache (about an hour), make it active, retire the old one. |

The id never appears in a path (IE-59): query only, as now. Every page: `Cache-Control: no-store`, `Referrer-Policy: no-referrer`,
`X-Robots-Tag: noindex`, `frame-ancestors 'none'`. The login page's CSP has `form-action 'self' <Singpass origin>`: the form posts to
`/p/login`, whose 303 goes to Singpass, and Chromium checks `form-action` on that redirect too (as built in S-146, d3967ec,
`apps/api/src/protected-page.ts`). The `unlock` pages share one CSP, so all carry it; that's harmless, since only the login form leads off-site.

**Login transaction** (FAPI 2.0, `openid-client` 6.x as Singpass's demo):
1. `POST /p/login`: generate `state`, `nonce` (each 256 bits, base64url), PKCE `code_verifier` (S256 challenge), and an ephemeral
   ES256 DPoP key pair. Seal `{ state, nonce, codeVerifier, dpopPrivateJwk, linkId, exp: now + 10 min }` with AES-256-GCM under
   `CITIZEN_SESSION_KEY` into the binding cookie `__Secure-pw_spl` (`HttpOnly; Secure; SameSite=Lax; Path=/p`). Nothing goes to
   Redis, so nothing the api can write is trusted (Redis holds only the rate-limit counters). PAR with
   `scope=openid user.identity` (nothing else: no name, email or mobile), `authentication_context_type=APP_AUTHENTICATION_DEFAULT`,
   a fixed `authentication_context_message` ("Open a message sent to you through Postman"), `private_key_jwt`, DPoP header.
   Every Singpass call has a 5-second timeout; PAR retries up to 3 times with 0.5, 1 and 2 s backoff on a connection error,
   `server_error`, `temporarily_unavailable` or `upstream_dependency_error` (Singpass's advice; infra.md §1.6); the token exchange
   never retries (single-use code). `server_error`, `temporarily_unavailable`, `upstream_dependency_error` or a timeout: the "Singpass isn't available" page (503).
2. Callback (`GET /p/callback`, which 303s at once to a URL without the code): open the binding cookie and clear it; refuse if it is
   missing, fails to open, has expired, or its `state` differs from the query's (login CSRF); check `iss` equals the discovered
   issuer. A replayed callback fails at Singpass, whose code is single-use and lives 60 s. On `error`: the matching page (below); never echo `error_description`.
3. Token request with the same DPoP key; the library decrypts the JWE with our `enc` key and verifies the JWS with Singpass's JWKS
   (discovery cached and refreshed hourly), `iss`, `aud`, `exp`, `iat`, `nonce`.
4. Our checks, each failing to the "not sent to this account" page except where noted: `sub_type = 'user'`;
   `sub_attributes.account_type = 'standard'`; `identity_coi = 'SG'`; `identity_number` normalises and validates (§4); `acr` is
   `loa:2` or `loa:3` (`loa:1` accepted only when `SINGPASS_ENV` isn't `production`, so locally and in staging; production config refuses `local` for
   `unlock`, and Singpass's production never issues `loa:1` anyway); **`act` absent** (delegation: refused with "Log in with
   your own Singpass account", Q-S4).
5. `GenerateMac` once per active `mac_key`. Set the sealed session cookie; drop everything else from the token.

**What we read and keep from the ID token.** Read: `iss`, `aud`, `exp`, `iat`, `nonce`, `sub_type`, `acr`, `act`,
`sub_attributes.{account_type, identity_coi, identity_number}`. Kept: only the MACs, inside the session. Not kept anywhere: `sub`,
`identity_number`, the tokens. The access token is never used (Login apps parse the ID token; no userinfo call).

**Citizen session: a sealed cookie, not a Redis record.** Cookie `__Secure-pw_cit` (`HttpOnly; Secure; SameSite=Lax; Path=/p`, no
`Domain`, so host-only, and no `Max-Age`) whose value is AES-256-GCM over `{ sid, macs: { <mac_key>: <mac> }, exp, welcomed }` (`sid` 128 random bits, the
per-session rate-limit key) with AAD `"pw-cit-v1"` (the binding cookie uses `"pw-spl-v1"`, so one can't stand in for the other) under
`CITIZEN_SESSION_KEY`, a Secrets Manager secret only the `unlock` role can read. **15 minutes absolute, no sliding, no account.**
Why sealed: the app's Redis user can write any key (infra.md §5, `~* +@all`) and the api shares it, so a Redis-held session could be
forged by code running in the api (read a row's `id_mac`, write a session holding it, ask the unlock service to open the message),
which would undo the unlock-service split. The api can't make a cookie it can't seal. `Path=/p` keeps the cookie off every api
request (`__Host-` would force `Path=/`). Logout clears the cookie; there is no server-side revocation, which the 15-minute cap
bounds. Lax is needed: the callback is a top-level cross-site GET from Singpass. Accepted: `__Secure-` (not `__Host-`) lets a sibling
host under the same parent domain set a cookie of the same name; it can't seal one, so the worst case is a logged-out page. 15 minutes lets a citizen open several messages after one login (a payslip and a
letter) and keeps a shared-device session short. The open page has "Log out".

**Open** (`GET /p?id=` with a session):
1. Rate limit per session (below). Read the row by `link_id` from the writer.
2. Open the session cookie. A seal that fails to open is the logged-out page; a seal that opens with `exp` passed is the same page
   with "You were logged out after 15 minutes" (it says nothing about the message). The session also carries `welcomed`: the first
   page after login shows the one-time "logged in for 15 minutes" line and re-seals the cookie with `welcomed = true` (no query
   parameter). Compare `timingSafeEqual(row.id_mac, session.macs[row.mac_key])`. **Unknown id, malformed id, and a MAC mismatch all render the
   same page with the same status (200): "This message wasn't sent to this Singpass account"**, with "Log out" so another person on
   the same device can log in. The page never names the sender, campaign or recipient. Decrypt is never called on this path.
3. Match and expired (`ciphertext IS NULL`): "This message has expired. Contact the agency that sent it." Shown only to the person it
   was for, so it reveals nothing to anyone else.
4. Match: `Decrypt` (context §5) → AES-GCM open with the AAD of §2 → record the first open (§6a) → re-sanitise (SA-66 §6.3 order)
   → frame. `KMS` failure: "We can't open messages right now. Try again later." (no retry loop).

**States the page must handle:** logged out; Singpass unavailable (PAR failure or `temporarily_unavailable`); login not finished
(any other callback `error`, a missing or used state, or a missing binding cookie; the docs list no cancel error, so all of these get
one page: "You didn't finish logging in", with "Try again", which restarts with the same id); not sent to this account; delegated
login refused; expired; rate limited (429, "Wait a few minutes"); message.

**Rate limits** (Redis fixed windows as the other `rl:*` keys; numbers agreed with infra-expert, R5): per IP `POST /p/login` 300 per
15 min (carrier NAT and agency gateways put many citizens behind one address; each start may be a billed Singpass transaction, so
starts above an anomaly band also notify); per IP failed callbacks 300 per 15 min; per citizen session (`rl:open:sess:<sid>`) 60 opens
per 15 min. No per-message try lock: there is nothing to guess (D-023's lock goes). WAF rate rule in front (infra-expert).

**Metrics:** `singpass_login{result=ok|error|cancelled|refused|unavailable}`, `singpass_open{result=ok|mismatch|expired|kms_error}`.
No ids in labels; no NRIC, MAC, state, code or token in any log line (pino already drops query strings and bodies on citizen routes).

### 6a. Opened status (D-188, S-151; reverses Q-S10's "no record per open")

**What is recorded.** Only the first successful open per message: `singpass_messages.first_opened_at`. Not every open, no
`audit_log` row, no IP, no identity. Chosen over a separate opens table: one nullable column, no join, and it lives and dies with the
row, so retention needs no rule of its own.

**The write.** After `Decrypt` and the AES-GCM open succeed, `unlock` runs
`UPDATE singpass_messages SET first_opened_at = now() WHERE id = $1 AND first_opened_at IS NULL` on the writer. It is idempotent: a
second open changes nothing. If the write fails, the citizen still sees the message (the write is bookkeeping); the failure counts
in `singpass_open_record_failed` and logs no id. `/p/test` never writes.

**`unlock`'s database access: a narrow user, now recommended rather than optional** (infra Q-I22, D-050's two users become three;
the human creates it, as the other two). `unlock_user` gets `SELECT` on `singpass_messages` and `campaigns`, and
`UPDATE (first_opened_at)` on `singpass_messages` (a column-level grant), nothing else: no `INSERT`, no `DELETE`, no other table.
Code running in `unlock` therefore can't change ciphertexts, MACs or any officer data, and the api's `server_user` login isn't
reachable from `unlock`. **Set-once trigger** (infra-expert): `BEFORE UPDATE OF first_opened_at` raises if `OLD.first_opened_at IS NOT
NULL`, so no login, `server_user` included, can rewrite a recorded time; the worst `unlock` code could do is mark an unopened row
opened. The migrations that create the table add the trigger and grants (S-150, S-151). If the human declines the user,
`unlock` uses `server_user` with the same SQL and N9 below becomes a code rule only.

**What the officer sees** (campaign owner only, via `ownCampaign`): a count, "N of M opened", for the message's lifetime; and a list
of email, opened or not, and first-opened time (SGT), on the campaign page and as a column in the delivery report and its download.
Never an NRIC or FIN (D-180), never a link id (D-184).
- **The emails come from the delivery data, which is deleted 30 days after the last run** (D-022, D-190; arch §5.2): the list joins
  `singpass_messages (import_id, row_no)` to `import_rows`/`deliveries`. `singpass_messages` itself keeps no address (§3). So the
  per-person list exists for the same 30 days as the delivery report; after that the owner sees totals and first-open times without
  emails (D-190). Opening never needs the email (only the MAC), so redaction never blocks a citizen.
- The count is `count(*) FILTER (WHERE first_opened_at IS NOT NULL)` over the campaign's messages that were sent, read on demand;
  the denominator is the run's sent count from `campaign_stats_shards`, which outlives the 30-day redaction. Opens after a stop
  count (the message stays openable until expiry).
- **What the owner sees over time:** (1) until 30 days after the last run, the per-email list and the count; (2) then the count only
  (the emails are gone, D-190); (3) when the nightly job deletes a campaign's last tombstones (a year after expiry, §7) it first
  writes the final count to `campaigns.singpass_opened_count`, so "N of M opened" stays for the campaign's life. That column is
  S-151's own migration, not S-150's.
- Times are stored and shown exactly (to the minute in SGT). Rounding would hide little: the person, the campaign and the day are
  already linked within the 30 days, and the human accepted the exposure in D-188.
- `stale:import`, superseded imports and test sends are unaffected: only messages of the import a run sent can be opened.

**Retention.** `first_opened_at` lives as long as the row or its tombstone: expiry (§7) keeps it, and the tombstone's deletion a year
after expiry removes it.

**What a database-only breach now exposes, in addition to §3:** for each message, whether and when it was first opened; joined to
`import_rows`/`deliveries` within the 30 days, which email address opened which campaign's message and when. Still no message content
(KMS), no NRIC or FIN (KMS MAC), no Singpass identity. This is the trade the human accepted in D-188.

### 7. Expiry (D-049 revisited)

D-049 kept password messages forever because their payloads were unreadable to the server. Now the server can read them, and NRIC-
linked personal data kept forever is hard to justify under PDPA. **Decided (D-186): the officer picks how long the message can be opened
when creating the campaign and may change it until sending starts: 30 days, 90 days, 1 year (default) or 2 years**, stored as `campaigns.singpass_retention_days`, counted
from the first run's start. A nightly job (`jobs:redaction`'s schedule) sets `ciphertext`, `wrapped_key` to NULL and `expired_at` on
due rows, in 10k batches. The tombstone (id, MAC) lets the right person see "expired" instead of "not sent to you"; tombstones are
deleted 1 year after expiry. Messages of a draft that is never sent go with the draft's deletion (unchanged). DB backups keep
ciphertexts for the backup retention window, still under KMS. The KMS key is never deleted (D-178): old backing keys are needed for
the backup window and for any message still open. Approved by the human in D-186 (replaces D-049's never-expire).

### 8. Test send

The officer can't open a citizen's message (they log in as themselves), and has no NRIC in the file. **Recommended:** a test email
carries Message A with `protectedlink = <APP_ORIGIN>/p/test`, a fixed page showing what a citizen sees before login, with a note that
Message B was checked in the browser preview (as `/unsubscribe/test`, D-147 (1)). The test-status rule `stale:import` (SA-66 §8, as
built) stays: a new upload marks the last test `changed`. Alternative: the officer types their own NRIC for a test message; rejected
as collecting officer NRICs for little gain. Q-S3.

### 9. Removing the password feature (S-149)

Nothing is removed until the human approves code work (D-177). B2 no longer holds it: the human set B2 aside (D-187), so S-149
follows normal approval like the rest of the epic. The inventory is fullstack-engineer's (sent to the PM 2026-11-24); this section decides what happens to each part.

**Reshape, then delete (my choice, for the PM to log).** The parts Singpass needs are reshaped in place, so their tests and the
reviews already done on them carry over. Only the password-only parts are deleted, once code work is approved. Deleting everything first and rebuilding the shared parts would re-do reviewed work (the frame sandbox, the CSP, the
import hooks) for nothing.

- **Reshape and keep:**
  - The no-React citizen page build: `apps/web/unlock.html`, `vite.unlock.config.ts`, `src/protected/unlock/main.ts` (without the
    derive worker). It now builds the frame-sizing script and CSS that `unlock` serves under `/p/assets/` (§6). Whether the page shell
    stays a Vite entry or becomes server HTML is fullstack-engineer's call, as long as the routes are `unlock`'s. The JS budget gate in
    `unlock.spec.ts` moves to the new citizen e2e.
  - The page CSP (`unlockCsp` in `apps/api/src/protected-page.ts`), moved to the `unlock` role. As built in S-149 (06cb93c) it drops
    `worker-src`, `connect-src` and the client-side files-origin meta (no Worker, no fetch); its `img-src` must still list
    `FILES_PUBLIC_ORIGIN` and the image hosts, because the `srcdoc` frame inherits the page's policy.
  - `packages/templating/src/unlock.ts` (`sanitiseUnlocked`, `frameCsp`), `letter()` and `sanitiseEmailHtml`. `unlock` re-sanitises on
    the server before building `srcdoc` and the frame rules stay as they are.
  - §6's per-IP and per-session limits use the existing fixed-window `check`/`count` in `packages/core/src/identity`.
    `packages/core/src/protected/index.ts` was all password try lock and is deleted whole (S-149, 06cb93c).
  - The import hook points in `packages/core/src/recipients/import.ts`: the `kind` join, `maxRows` switch, `appOrigin` guard
    (`apps/worker/src/main.ts:34` keeps passing it) and `stale:import` stay. As built in S-149, the sealed parsing, the chunked message
    deletes and retention's draft-message delete went with `protected_messages`; S-145 and S-150 re-add them for `singpass_messages`.
    **Fail closed (PM ruling):** S-149 makes a `kind = 'singpass'` import end in an internal error, so no NRIC or message ever lands in
    `import_rows.params` (D-180). It stays `internal` until S-145 replaces the branch with the real import, which uses
    `singpass_format` only for a file whose shape is wrong (PM, after b0e09d0); S-144's create route waits for S-145.
  - Also as built in S-149: the api's `GET /p` and the dev vite `/p` rewrite are gone (`/p` falls through to the SPA until `unlock`
    serves it, S-146); `scripts/protected-timing.html` is deleted. Only untracked build output remains on disk
    (`packages/crypto-protected/dist`, `tsconfig.tsbuildinfo`, git-ignored); deleting the folder is local housekeeping, not a change.
  - Message A rules (`blockers.ts`, `protectedFieldProblems`, `TestBlockerCode` entries, the web `templateCheck.ts`) and the CSV-only
    guard (`lists/index.ts:439`, the `campaigns_protected_import_check`, D-024's rule), renamed for `'singpass'`. `{{protectedlink}}`
    keeps its name (§1).
- **Delete (after code approval):** `packages/crypto-protected` with every reference to it (package.json deps, tsconfig paths and
  references in `apps/api`, `apps/web`, `packages/core`, the lockfile); `derive.worker.ts`; `POST /api/protected/kdf` and
  `/api/protected/unlock`; `ProtectedKdf*` and `ProtectedUnlock*` contracts; `password_hash`, `kdf_params` and every PBKDF2, HKDF or
  verifier piece; `PROTECTED_HEADER`; the `protected_unlock` metric; the tests that exercise only those. Not part of this:
  `uploads/scan.ts`'s password-protected PDFs, the `{{protectedlink}}` parity fixtures, and "unlock" in `delivery/control.ts` and
  `notifications/completion.ts` (a different meaning).
- **Migrations (PM ruling, option A; replaces the single `0018_singpass`).** Forward only; `0000_init.sql`, `0015_protected.sql` and
  their journal and snapshot entries stay; applied migrations are never edited; no squash.
  - **`0018` (S-149):**
    1. **Guard (PM ruling, kept by D-188):** if any `campaigns.kind = 'protected'` row exists, the migration **stops** with an error
       naming the count and this ADR. It never converts them: their payloads are under password keys, so renamed rows would be
       messages nobody can open. The human has real data somewhere and isn't migrating it, so if the guard fires the human deletes
       those rows first.
    2. `campaigns_kind_check` swaps `'protected'` for `'singpass'` (`('standard','singpass')`, a list that can grow, §10);
       `campaigns_protected_import_check` is renamed `campaigns_singpass_import_check` (`kind <> 'singpass' OR target_type = 'import'`).
    3. `DROP TABLE protected_messages`; `imports_error_check` loses `protected_format`. All code that reads either goes in the same
       story (S-149), so nothing dangles.
  - **`0019` (S-150), additive:** `CREATE TABLE singpass_messages` (§3, with `first_opened_at`, D-188) and its set-once trigger (§6a);
    `campaigns.singpass_retention_days`; `imports_error_check` gains `singpass_format`; `import_rows_reason_check` and
    `INVALID_REASONS` (`packages/contracts/src/recipients.ts`) gain `invalid_nric` and `message_too_large`; `CampaignKind` follows;
    the grants for `unlock_user` if the human has created it (§6a).
  - **Create route:** refuses `kind = 'singpass'` until S-144 ships, so no Singpass campaign exists before its import and pages do.
- **Legacy links.** Nothing needs to keep resolving: no legacy data or links were ported (D-045, ADR 0004 superseded). Recorded in
  ADR 0004 and `migration.md`.
- **Tests:** the citizen e2e runs against a local fake Singpass in compose: `oidc-provider` (panva, the same author as
  `openid-client`; its README lists PAR, DPoP and FAPI 2.0), so CI never needs a real Singpass login (QR only). fullstack-engineer
  to confirm it can issue encrypted ID tokens with a custom `sub_attributes` claim; if not, a small fake in `packages/testkit`.

### 9a. KMS stand-in for local dev and CI (no AWS credentials, CLAUDE.md rule 3)

**Recommended: a fake KMS service in `packages/testkit`, as `fake-ses` is** (`packages/testkit/src/fake-ses.ts`, `fake-ses-main.ts`),
not LocalStack. It speaks the slice of the KMS JSON protocol we use (`POST /`, `X-Amz-Target: TrentService.GenerateDataKey`,
`.Decrypt`, `.GenerateMac`), so the app's real `@aws-sdk/client-kms` client and its code path run unchanged against
`KMS_ENDPOINT`. `KMS_ENDPOINT` is local-only and production config refuses it, exactly like `SES_ENDPOINT` and `S3_ENDPOINT`
(`packages/core/src/config.ts`). Rejected: LocalStack adds a heavy container to compose for three calls, and I could not confirm it
models HMAC keys and encryption-context checks faithfully; a fake we own is pinned by our own tests. Also rejected: an in-process
fake behind an app interface, which would leave the SDK wiring (encoding, error mapping, `KeyId`) untested until staging.

**How it works.** Configured from one local value (as the local dev unsubscribe key): a fixed 32-byte master secret per key id, two
key ids matching the real aliases (`alias/pw-local-msg`, `alias/pw-local-nric-mac`) plus a second MAC key for rotation tests.
- `GenerateDataKey`: random 32-byte plaintext; `CiphertextBlob` = key id || IV || AES-256-GCM(master, plaintext, AAD = canonical
  JSON of the encryption context, keys sorted).
- `Decrypt`: a `KeyId` that isn't the blob's key is `IncorrectKeyException` (as real KMS; with one local message key the test
  names a MAC key instead, which real KMS and the fake answer with `InvalidKeyUsageException`); a context that differs from the one bound
  at generation, or a changed byte, is `InvalidCiphertextException`.
- `GenerateMac`: HMAC-SHA256 with that key's secret; `HMAC_SHA_256` only.
- **Per-caller permissions:** each service's KMS client sends its role (`worker-jobs` or `unlock`, fixed by the code path in
  `createSingpassKms`, `packages/core/src/singpass/crypto.ts`) as its access key id. The static credential
  `{ accessKeyId: <role>, secretAccessKey: 'local' }` exists only when `KMS_ENDPOINT` is set, and production refuses `KMS_ENDPOINT`
  (`packages/core/src/config.ts`), so in AWS the client takes no static keys and uses the task role through the default chain (as
  built in S-145, 45b7435; S-146 must add `unlock` to that refusal's service list). The fake answers `AccessDeniedException` to
  anything outside §5's table, so N6 is tested locally, not only in staging.
- Anything else (`Encrypt`, `ReEncrypt*`, key management) is `UnsupportedOperationException`.

**Fidelity rules (infra-expert's review):**
- **Key ids are ARNs.** The fake refuses any `KeyId` that isn't a key or alias ARN (`arn:aws:kms:ap-southeast-1:<acct>:key/...` or
  `:alias/...`) with `NotFoundException`, because a bare alias or key id resolves in the caller's account and fails cross-account in
  prod. App config holds full ARNs for the message key and every `mac_key`.
- **Key-policy conditions, not only roles:** `GenerateDataKey` and `Decrypt` need `pw_purpose = singpass-message` and context keys
  exactly within {`pw_purpose`, `pw_msg`}, else `AccessDeniedException`; `GenerateMac` with anything but `HMAC_SHA_256` is
  `AccessDeniedException`; the canary context `pw_msg = "canary"` passes.
- **Error hooks** over an admin route, like fake-ses's controls: throttle the next N calls (`ThrottlingException`, 400; the import's
  adaptive retry and concurrency bound); a disabled key (`DisabledException`; the app treats it as KMS unavailable, as it would
  `KMSInvalidStateException`); `KMSInternalException` / `DependencyTimeoutException` (500), to prove the app doesn't retry beyond the
  SDK; plus `NotFoundException` and `InvalidCiphertextException`.
- **Response shapes as real KMS:** `KeyId` in responses is always the full key ARN, never an alias; `Plaintext`, `CiphertextBlob` and
  `Mac` are base64 in JSON.
- **Opaque blobs.** The fake's blob format differs from real KMS's; the app never parses a blob or sizes a column to one (`bytea`, no
  length), and a test asserts it.
- **Limits:** `GenerateMac` message ≤ 4,096 bytes; context values are case-sensitive strings compared regardless of order.
- **Recorded contexts:** the fake keeps the context of every call so a test asserts each is exactly {`pw_purpose`, `pw_msg`} and
  `pw_msg` is never a UUID, proving no link id reaches CloudTrail.

**What its tests must prove** (testkit unit tests, then the app tests over it):
1. Round trip: GenerateDataKey then Decrypt with the same key and context returns the same plaintext.
2. Any change to the encryption context (`pw_msg`, `pw_purpose`, an extra or missing key) makes Decrypt fail.
3. A blob made under one key fails to decrypt under another `KeyId`; a flipped byte fails.
4. GenerateMac is deterministic per key and message, and differs across the two MAC keys and across messages.
5. Role table: `api` is denied every call; `worker-jobs` is denied Decrypt; `unlock` is denied GenerateDataKey.
6. App-level, over the fake (S-145, S-146): a row whose `id_mac`, `mac_key`, `id` or `link_id` is changed in the DB fails to open
   (N4); a ciphertext copied to another row fails; a mismatch never calls Decrypt (N3, the fake counts calls per operation).

**Real KMS is first exercised in staging** (agreed with infra-expert), not in CI: before prod and after any `keys` change, the staging
checklist in infra.md §13 runs: the canary and `unlock_selftest`; a 3-row import and one open through staging Singpass; the calls seen
by `MsgDecrypts` and `MacCalls`; a `worker-jobs` Decrypt refused and the `AccessDenied` alarm firing; a no-op `keys` apply firing
`KeyChange`; and, by the human only (real credentials), a Decrypt from outside the VPC refused (`aws:SourceVpce`).

### 10. Contingency: a fallback, only if Singpass refuses onboarding over it (D-181 (3), D-187)

The human set B2 aside (D-187): there is no fallback. This section stays only for one case: Singpass refuses to onboard Postwoman
because Singpass is the only way to open. Nothing here is built unless the human then rules. If a non-Singpass way to open is required, it comes back as
**a second `kind` value** (for example `'singpass_or_password'`), not as a change to `'singpass'`:
- The kind check gains the value; nothing else in the schema moves. A fallback row would carry an extra wrapped copy of the same
  data key under a password-derived key, so the server-side ciphertext stays one per message.
- What would come back from the held code: the PBKDF2 derivation (`crypto-protected`, its vectors), the derive worker, the password
  form state on the citizen page and the per-message try lock (D-023's 5 tries and 15 minutes), and the officer's `password` column.
- What would not come back: browser-side encryption of Message B (the server encrypts under KMS either way, D-178).
If that case arises after §9's deletions, these parts are rebuilt from git history.

## Invariants (checklist section N)

- N1 No NRIC/FIN, MAC, link id, Message B, Singpass code, state, nonce or token in any log line, metric label, audit row,
  `import_rows.params`, `deliveries.params`, download, report or job payload (pino test on every citizen route and the import).
- N2 The import refuses any header but `recipient,nric,message` (`singpass_format`), re-checks every NRIC/FIN, re-sanitises every
  message, and deletes the object after the status commits.
- N3 Unknown id, malformed id and MAC mismatch give byte-identical pages and the same status; no `Decrypt` is called on any of them.
- N4 A ciphertext or wrapped key copied to another row fails to open, and so does a row whose `id_mac` or `mac_key` was changed.
- N5 Login refuses: a missing, unopenable or expired binding cookie, a `state` that differs from the cookie's, wrong `iss`, a bad nonce, `account_type ≠ standard`,
  `identity_coi ≠ SG`, `act` present, `acr` `loa:1` when `SINGPASS_ENV=production`.
- N6 The api task role has no permission on either Singpass key and can't read `CITIZEN_SESSION_KEY`; only `unlock` can `Decrypt`;
  a session record written to Redis by anyone opens nothing (sessions are sealed cookies).
- N7 Expired rows open to "expired" for the matching person and to "not sent to this account" for anyone else.
- N8 The frame rules of SA-66 M12 still hold.
- N9 `unlock` writes only `first_opened_at`, only once per row, only after a successful decrypt; `unlock_user` can't update any
  other column or table; no officer view, download or export shows an NRIC, FIN or link id.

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
- Each login costs one Singpass transaction (government price list on the WOG intranet, not in the public docs) and two KMS calls;
  each imported row costs two KMS calls.
- The officer-facing promise changes from "Postman never stores it" to "stored encrypted and shown only to the person you name"
  (PM plan §3).
- A fourth ECS service (`unlock`) and two key accounts to run.
- Singpass outages make messages unreadable for their duration; no workaround (PM plan 5.4).

## Blockers for the human

- **B1 Singpass onboarding:** a Login app with the `user.identity` scope (NRIC/FIN, "Option 1" of the key principles, needs a
  justification against the PDPC NRIC advisory guidelines), the user-journey submission, staging and production apps, and the
  government price per transaction.
- **B2 Non-Singpass alternative: set aside (D-187).** Singpass's pre-requisites say Singpass "cannot be the only ... authentication
  option"; the human keeps D-177 (no fallback), "contact the agency" is the final wording, and Singpass email doesn't block launch.
  If Singpass refuses onboarding on this ground, §10 applies.
- **B3 Coverage:** accept who can't open (Consequences, first bullet).
- **B4 PDPA and agency policy** on officers uploading NRICs (PM plan 5.5).
- **B5 The key accounts** (`postwoman-keys-nonprod`, `postwoman-keys-prod`); confirm no landing-zone trail excludes KMS events (Q-I20).

## Questions for the PM

Ruled in D-182: Q-S3, Q-S4, Q-S5, Q-S6, Q-S7 and Q-S10 accepted as recommended here; D-181 (1) withdrawn. Q-S2 approved by the human in D-186.

- Q-S2 Expiry default and choices (§7).
- Q-S3 Test send to a fixed page (§8).
- Q-S4 Refuse delegated logins (`act` present) (§6).
- Q-S5 Dedupe on (address, NRIC) for Singpass campaigns (§2).
- Q-S6 Row cap. 10,000 existed only for PBKDF2's cost in the browser (D-164, D-167); the import now does two KMS calls per row.
  Recommend keeping 10,000 for the first release and lifting it after a staging measurement.
- Q-S7 Message B filled in the browser and never stored (§1).
- Q-S10 (reversed by D-188: first-open time recorded and shown, §6a) An `audit_log` row per open (internal id, no IP, no identity), or none (recommended; CloudTrail has it) (§5).
- Q-S8 Answered by D-179. Q-S9 Closed: the context holds the internal id only (§5).

## Verify in staging (not settled by the docs)

- What the callback receives when a citizen cancels or closes the Singpass QR page (the redirect page lists no cancel error).
- Mobile: opening the link from a mail app's in-app browser, logging in through the Singpass app, and whether the callback returns to
  the same browser with the binding cookie. If it doesn't, the "didn't finish logging in" page restarts login in that browser.
- `acr` values returned in staging and production; the `authentication_context_message` as shown in the Singpass app.

## Review

infra-expert's section is infra.md §1.6 (IE-63, be3f0be, 7812be6, e2b597c); I reviewed it and it reviewed this ADR (c400e11, c72f710).

| # | Raised by | Point | Outcome |
|---|---|---|---|
| R1 | infra-expert | AAD must bind `mac_key` and `id_mac`, or DB write access re-points a row | Agreed (c72f710). I extended the same reasoning to sessions: a Redis session could be forged from the api, so sessions and login state are sealed cookies under a key only `unlock` reads |
| R2 | infra-expert | Don't deny `DisableKey` in the key policy; keep it for `BreakGlass` as the reversible kill switch | Agreed: SCP-limited and alarmed, not denied (§5) |
| R3 | infra-expert | One `postwoman-keys-nonprod` account for dev and staging, so staging tests the cross-account path | Agreed (§5) |
| R4 | infra-expert | Lifecycle needs a top-level prefix: `singpass/<campaign_id>/`, 1-day backstop | Agreed (§2) |
| R5 | infra-expert | 300 login starts per IP per 15 min, not 60 (carrier NAT); WAF 1,000 per 5 min on `/p/` | Agreed (§6), plus an anomaly alert on starts for billing |
| A1 | system-architect | Encryption context must not hold the link id | Agreed both ways: internal bigint `id` as `pw_msg`, `link_id` in the URL. Closes Q-S9; D-181 (1)'s exception is no longer needed |
| A2 | system-architect | Unlock service shape: infra's first draft (be3f0be) had the api run the login and relay the encrypted ID token to an internal `unlock` with no DB | Settled for this ADR's shape (infra 7812be6): `unlock` serves `/p/*` and runs the whole login, so the api never sees a token or plaintext and there is no internal hop or pinned certificate |
| A3 | system-architect | `GenerateMac` vs `VerifyMac` on `unlock` | `GenerateMac`, so the session carries MACs, never an NRIC; bounded by infra's `MacCallsUnlock` alarm (500 per 5 min) |
| A4 | system-architect | Trail retention reasoned from "links never expire" | infra-expert moved to 3 years (§7's 2-year maximum plus a year) |
| A5 | system-architect | Does CloudTrail record `GenerateMac`'s message (the NRIC)? | infra-expert (e2b597c): not logged. No pre-hash needed |
| A9 | infra-expert | D-188: column vs opens table; set-once trigger | Agreed: column `first_opened_at` (a table only if every open were wanted), trigger added (§6a) |
| A10 | PM | Which migration drops `protected_messages` and `protected_format` | `0018` (S-149), after the guard, with the kind swap and check rename; `0019` (S-150) only adds (§9) |
| A11 | fullstack-engineer | S-149 as built (06cb93c) departs from §9's keep list | Accepted: limiter from `identity`, `protected/index.ts` deleted, CSP trimmed (keep files origin in `img-src`), sealed import parts re-added by S-145/S-150; api `/p` and dev rewrite gone until S-146; `protected-timing.html` deleted; `crypto-protected` leaves only git-ignored build output; import fails closed (`internal` until S-145 replaces the branch), create route waits for S-145 (PM) |
| A12 | infra-expert | Fake KMS (§9a) fidelity | Agreed, seven additions adopted: ARN key ids, key-policy conditions, error hooks (`DisabledException`, throttling, 500s), real response shapes, opaque blobs, limits, recorded contexts; staging checklist in infra.md §13 |
| A6 | system-architect | Optional third DB user `unlock_user` (SELECT on `singpass_messages`, `campaigns`; INSERT on `audit_log`) | Both agree it is worth offering; the human's call (infra Q-I22, D-050) |
| A7 | infra-expert | PAR retries | Crossed over: settled on 3 retries with backoff (Singpass's advice), token exchange never retried |
| A8 | PM | Migration finding `kind='protected'` rows | Stops, never converts (§9) |

### Disagreements and how they were settled

None left open between infra-expert and me. A2 was the only real disagreement: infra-expert dropped its relay design for this ADR's
shape before the PM was needed. B2 set aside (D-187); Q-S2 to Q-S10 ruled (D-182, D-186; Q-S10 reversed by D-188, §6a). Open with infra-expert: §1.6 for `unlock_user` and the opened write.
