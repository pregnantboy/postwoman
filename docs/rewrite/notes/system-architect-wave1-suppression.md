# Wave 1 suppression note: unsubscribe v2, global blacklist, skipped rows (SA-53)

Owner: system-architect. Cross-review: infra-expert (IE-48). Rules on: `main` (PM-7). Builds: fullstack-engineer-2 (FE-100..FE-105).
Stories: S-070, S-063, S-053 (report half). Inputs: ADR 0003, D-013, D-022, D-098 (4)(5), D-146 (a)(c), infra.md §1.3 (IE-47 draft).
Status: **draft for ruling.** Open choices are in §10 with a recommendation each. ADR 0003 §7 is amended only after the ruling (§9).

## 1. What legacy did

- **Link.** `<unsubscribeUrl>/unsubscribe/<version>?c=<campaignId>&r=<recipient>&h=<hex HMAC("campaignId.recipient")>`
  (`legacy/worker/src/core/loaders/message-worker/email.class.ts:92-114`). The address is in the URL.
- **Header.** `List-Unsubscribe: <link>` only, with no `List-Unsubscribe-Post`, so it is not one-click
  (`legacy/shared/src/clients/mail-client.class/index.ts:76-80`).
- **Page.** The page made the citizen pick a reason before "Proceed to unsubscribe", then offered "Subscribe me back"
  (`legacy/frontend/src/components/unsubscribe/Unsubscribe.tsx:95-178`). A `test` version made no API call (`:48-50`).
- **API.** `PUT` and `DELETE /unsubscribe/:campaignId/:recipient` with `{v, h, reason}` in the body
  (`legacy/backend/src/core/routes/unsubscriber.routes.ts:73-126`). The service upserts or destroys a per-campaign
  `unsubscribers` row (`legacy/backend/src/core/services/unsubscriber.service.ts:39-69`). Nothing rate-limits it
  (`legacy/backend/src/core/routes/index.ts:191`).
- **Effect.** None on future sends. The enqueue only skips `email_blacklist`, and marks those rows `INVALID_RECIPIENT`
  (`legacy/backend/src/database/migrations/20210501133459-create-enqueue-messages-email-function.js:20-25,63`).
  Unsubscribes feed the report and a weekly digest (`legacy/sst/packages/functions/src/cron-jobs/unsub-digest/helper.ts`).
- **Blacklist.** Hard bounces (`Permanent`) and complaints other than `not-spam` were meant to blacklist
  (`legacy/backend/src/email/utils/callback/parsers/ses.ts:117-133`). But the addresses came from
  `bounce.bouncedRecipients` for both (`:221-229`), so complaints were never blacklisted. Postwoman already fixed this
  (S-060, `packages/core/src/delivery/events.ts:87-94`).

## 2. Postwoman today

- The schema is in place (`packages/core/src/recipients/schema.ts:81-128`): `suppressions` (scope, `via`, `reason`,
  `lifted_at`, a unique partial index on active rows), `suppression_policy` (`import -> officer`, enforced) and
  `email_blacklist`.
- Review and send already apply both, through one classification: `invalid > blacklisted > unsubscribed > duplicate > ok`
  (`packages/core/src/recipients/review.ts:16-39`). Materialise inserts only `eligibleRecipients`
  (`packages/core/src/delivery/materialise.ts:93-98`), so skipped recipients leave no row (SA-35 note in ADR 0003 §5).
- The ingest already blacklists hard bounces and complaints, from campaign, test and OTP mail (`events.ts:81-94,160-167`).
- Every email carries the placeholder link `${APP_ORIGIN}/unsubscribe/test` and no List-Unsubscribe headers
  (`packages/core/src/campaigns/test-send.ts:105`; `packages/core/src/delivery/send.ts:151-153`; D-098 (5)).
- The audit actions exist (`packages/core/src/admin/index.ts:32-34`): `citizen.unsubscribed`, `citizen.resubscribed`,
  `citizen.one_click_unsubscribed`.

## 3. Token (S-070)

**Format.** A stateless AES-256-GCM token, as in ADR 0003 §7. There is no token table.

```
token = base64url( keyId (1 byte) | iv (12 random bytes) | ciphertext | tag (16 bytes) )
plaintext = JSON {"s":"officer","i":<scopeId>,"c":<campaignId>,"d":<deliveryId>,"r":"<recipient_normalised>"}
AAD = "pw-unsub"
```

- **Opaque, per delivery.** Each email gets its own token: a random IV, and the delivery id inside. Nothing in the URL
  is readable without the key, and the URL carries no address.
- **No table, on purpose.** `deliveries` rows are deleted 30 days after sending (arch §5.2). A token that pointed at a row
  would die on day 31, while links live in inboxes for years (infra.md §1.3 item 5). A stored random token would also
  mean one row per email kept forever: 1M rows for each 1M campaign.
- **Lifetime: none.** The link works for as long as its key is kept. Gmail and Yahoo expect a working link, and the only
  thing a token can do is unsubscribe or resubscribe one address for one officer.
- **Keys.** `UNSUBSCRIBE_TOKEN_KEYS` (Secrets Manager, infra.md §5) holds `<id>:<base64 32 bytes>` pairs, comma-separated.
  The highest id mints new tokens; every listed id still verifies. Rotating means adding a new id and keeping the old
  one, because removing an id kills every link minted with it. Production config refuses to start api or worker
  without it (as `OTP_HMAC_KEY` does, arch §8.2).
- **Mint and read.** The worker mints one token per row in `sendOne` (`send.ts:148`), so the run query gains
  `c.owner_user_id`. The scope is the `records_scope` that `suppression_policy` gives the campaign's `target_type`.
  In wave 1 that is always `('officer', owner_user_id)` (D-146 (a)). The api decrypts. One module,
  `packages/core/src/suppression/token.ts`, holds `mintToken` and `readToken`, with a unit test: round trip, a tampered
  byte, an unknown key id and a truncated token.
- **Size.** About 110 bytes plus the address, so roughly 150 base64url characters for a typical address. That is well
  under SES's 995-character header limit (infra.md §1.3 item 5).

## 4. URLs, headers and who serves them

**Recommended: one URL** for the footer link, the header and the one-click POST:
`${APP_ORIGIN}/unsubscribe?t=<token>`.

| Request | Served by | Does |
|---|---|---|
| `GET /unsubscribe?t=` | SPA fallback (`apps/api/src/spa.ts`), lazy route `apps/web/src/unsubscribe/` | Shows the landing page. **Changes nothing**: link scanners and safe-link proxies GET every link (RFC 8058 §3.1) |
| `POST /unsubscribe?t=` | api `route()` outside `/api/`, `auth: 'public'`, registered before `serveSpa` | RFC 8058 one-click. Acts on the token, whatever the body (`List-Unsubscribe=One-Click` form or multipart). No cookie, no CSRF header, no JS. Answers 200 `text/plain`, never a redirect. A repeat is 200 |
| `GET /api/unsubscribe?t=` | api, JSON | The page's state: `{ unsubscribed: boolean, senderName }` (`senderName` is the campaign's `from_name`, which UX-57 shows: "the Ministry of Health team") |
| `POST /api/unsubscribe` `{t}` | api, JSON + CSRF header | The page's Unsubscribe button (`via='link'`) |
| `PUT /api/unsubscribe/reason` `{t, reason, detail?}` | api | The optional reason (§5) |
| `POST /api/unsubscribe/resubscribe` `{t}` | api | "Subscribe me back" (§5) |
| `GET /unsubscribe/test` | SPA | The test-email state (UX-57 `test`); no API call, as legacy (`Unsubscribe.tsx:48-50`) |

- **Why one URL.** Some clients open the `List-Unsubscribe` URL in a browser (a GET) instead of POSTing. With one URL,
  they land on the page. IE-47 drafted `POST /unsubscribe/one-click?t=`, which works too, but then the SPA must also
  route a GET of `/unsubscribe/one-click` to the page. Host and path are IE-47's call; SA-55 raises this there.
- **Outside `/api/`.** route.ts enforces the CSRF header only under `/api/` (`apps/api/src/route.ts:98`), and the form
  body is already parsed app-wide (`apps/api/src/app.ts:75`). No change to the CSRF rule.
- **Token in the query, not the path.** The app logger and WAF logs drop the query (infra.md §1.3 items 1 and 4). UX-57's
  `/u/<short>` action is illustrative only.
- **Headers on every campaign email**, through `buildEmail`'s `Content.Simple.Headers` (`packages/core/src/providers/mail.ts:73`):
  - `List-Unsubscribe: <https://…/unsubscribe?t=…>`
  - `List-Unsubscribe-Post: List-Unsubscribe=One-Click`

  The HTML footer and the text part use the same URL. `themedFor` takes the link as a parameter: test send and preview
  pass `${APP_ORIGIN}/unsubscribe/test`, and the worker passes the real link. Test, OTP and (later) transactional mail
  get no List-Unsubscribe headers: they are not bulk mail.
- **DKIM.** Whether SES Easy DKIM signs both headers is unverified (infra.md §1.3 item 8). IE-50 confirms it on a
  staging send before production opens `RECIPIENT_ALLOWLIST` to `*`, which is the D-098 (5) gate.

## 5. What each action writes

All writes run on the writer (arch §5.4) in one `withTx`, with the audit row in the same transaction. Audit `details`
hold `{ campaignId, deliveryId, scopeType }` and never the address (§8.3); `resource_type='suppression'`, and
`resource_id` is the row id. `actor_ip` is the citizen's `req.ip`.

- **Unsubscribe** (page `via='link'`, one-click `via='one_click'`):
  `INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, source_campaign_id, via) VALUES (…)
  ON CONFLICT (scope_type, scope_id, recipient_normalised) WHERE lifted_at IS NULL DO NOTHING RETURNING id`.
  - A new row writes an audit row: `citizen.unsubscribed` or `citizen.one_click_unsubscribed`.
  - No row means the address was already unsubscribed: the page shows `already`, no audit row is written, and one-click
    answers 200.
  - The write uses the token's scope even if the policy's `enforced` is later false: the policy decides what applies,
    not what is recorded (ADR 0003 §4).
- **Reason (optional, after; D-022).** It updates the active row for the token's scope and address.
  - `reason` is one code from a closed set: `none`, `never`, `inappropriate`, `spam` or `other`. These are UX-57's
    radio values (`docs/rewrite/ux/redesign/envelope/unsubscribe.html`); the PM owns the words.
  - `reason_detail` is free text of at most 500 characters, only for `other`, and is stored trimmed. It is
    citizen-supplied, so every CSV cell that shows it goes through `csvCell` (`review.ts:194`).
  - A later reason replaces an earlier one. With no active row, the API answers 409 `not_unsubscribed`. No audit row:
    a reason is data, not an action.
- **Subscribe me back.** `UPDATE suppressions SET lifted_at = now() WHERE <scope, address> AND lifted_at IS NULL
  RETURNING id`, then audit `citizen.resubscribed`. Unsubscribing again inserts a new row; the partial unique index
  allows that. Only the citizen can lift a suppression (ADR 0003 §8).
- **Timing.** An unsubscribe affects campaigns materialised after it. A campaign that is already sending keeps its rows,
  as in legacy. The citizen has already received that campaign's email, which is the one they are unsubscribing from.
- **Errors.** A token that fails to decrypt gives 400 `invalid_link` (UX-57 `invalid`). There is no `expired` state,
  because tokens don't expire.

## 6. Per-IP limits (S-070)

The limits reuse `hit()` (`packages/core/src/identity/limits.ts:21`) with `rl:` keys. A 429 carries `Retry-After`, the
existing `rate_limited` code and the `unsubscribe_rate_limited` metric (infra.md §1.3 item 9).

| Key | Limit | Counts |
|---|---|---|
| `rl:unsub:ip:<ip>` | 300 per 15 min | Every `/api/unsubscribe*` call. Loose enough for citizens behind mobile-carrier NAT after a large campaign |
| `rl:unsub:bad:ip:<ip>` | 30 per 15 min | Invalid tokens only, on the page API **and** on one-click |

- **Valid one-click POSTs are never per-IP limited.** Gmail and Yahoo POST from shared egress IPs, so a tight limit
  would silently drop real unsubscribes (infra.md §1.3 item 3).
- Guessing a token is not a threat: an AES-GCM tag can't be forged. The limits protect the database from floods.
- Page loads are static and never limited.

## 7. Global blacklist (S-063)

- **What blacklists** (built, keep as is): permanent bounces, including SES suppression-list bounces (`Permanent/Suppressed`,
  `OnAccountSuppressionList`), and complaints with any feedback type except `not-spam`, from every kind of mail
  (`events.ts:81-94`, D-101 (3)(4)). The first reason wins.
- **Soft bounces never blacklist**, however many there are. They are transient (full mailbox, out of office), legacy didn't
  blacklist them (`parsers/ses.ts:126-127`), and SES's own account-level list takes only BOUNCE and COMPLAINT
  (infra.md §6). An address that keeps soft-bouncing eventually gets a permanent bounce.
- **Campaign sends:** already skipped at materialise; §8 adds the rows.
- **Review panel:** unchanged. It already counts `blacklisted` live (`review.ts:24`).
- **Test sends (new):** refuse a blacklisted address before calling SES, per address, like `not_allowlisted`
  (`test-send.ts:172-174`). The API answers 400 `blacklisted` on `body.to.N`. Sending again would re-bounce or re-complain,
  which hurts the shared domain. The copy and a dialog state are open (§10 Q3). Ops can delete an officer's own address
  from `email_blacklist` by audited SQL.
- **Transactional API:** waits for S-082 (D-146 (c)).

## 8. Skipped rows at materialise (S-053)

Materialise writes one `deliveries` row for **every** row it would send **and** for every `blacklisted` or `unsubscribed`
row, in the same 10k batch and the same statement. Statuses are `skipped_blacklisted` and `skipped_unsubscribed`. Invalid
rows, and duplicates that won't be sent, get no row: they are not recipients, and Review's downloads already list them.

```sql
INSERT INTO deliveries (campaign_id, first_run_id, active_run_id, chunk_no, import_row_no, recipient, params, status, queued_at)
SELECT …,
  CASE WHEN c.status IN <receives> THEN (<queued_count> + count(*) FILTER (WHERE c.status IN <receives>) OVER (ORDER BY row_no) - 1) / <C>
       ELSE -1 END,
  …,
  CASE c.status WHEN 'blacklisted' THEN 'skipped_blacklisted' WHEN 'unsubscribed' THEN 'skipped_unsubscribed' ELSE 'queued' END,
  <run created_at>
FROM (SELECT * FROM (<classifiedRows>) c WHERE status IN (<receives>, 'blacklisted', 'unsubscribed') AND row_no > <last>
      ORDER BY row_no LIMIT 10000) c
RETURNING status
```

- **Chunks count only rows to send.** Skipped rows get `chunk_no = -1`, which no chunk job ever claims, so chunks stay
  full and the limiter's pacing holds (arch §6.2).
- **Two counters on the run.**
  - `campaign_runs.recipient_count` (the Total, the denominator for counts and finish) counts every row written,
    skipped ones included. Then `recipient_count − counted` still means "not finished" (`send.ts:232-244`,
    `run-status.ts:47-56`), and skipped rows sit in the Failed row as D-124 (9) says.
  - A new `campaign_runs.queued_count` counts only queued rows. It drives `chunk_no` continuity across batches and
    `chunk_count = ceil(queued_count / C)`, replacing `recipient_count` at `materialise.ts:96,109-110`.
  - A run with `queued_count = 0` and skipped rows ends `done` and the campaign `sent`, as today's empty case.
- **Counters.** The same transaction calls `applyStatusDeltas` with `{old: null, new: 'skipped_*'}` for the skipped rows
  it inserted (`packages/core/src/delivery/stats.ts:44`).
- **Classification is unchanged**, so the skipped rows match what Review showed at send time, unless someone unsubscribed
  or bounced in the meantime. That difference is the point of writing the rows (ADR 0003 §5, SA-35).
- **Resume (SA-54)** re-classifies `unsent`/`failed` rows in the same way, so a row can become `skipped_*` at resume too.

## 9. Migration `0010` (fullstack-engineer-2)

| Change | Why |
|---|---|
| `suppressions.reason` CHECK in (`none`, `never`, `inappropriate`, `spam`, `other`) | §5; the column exists and is always NULL today |
| `suppressions.reason_detail text`, CHECK `char_length(reason_detail) <= 500` | §5 |
| `campaign_runs.queued_count integer NOT NULL DEFAULT 0`, then `UPDATE campaign_runs SET queued_count = recipient_count` | §8; existing runs have no skipped rows |

- **No token table** (§3). `email_blacklist` and the `via` values need no change, and the `skipped_*` statuses and shard
  columns already exist (`packages/core/src/delivery/schema.ts:57-58,127-128`).
- **No new index.** The review join and the report join use `suppressions_active_key` (the scope plus address, partial
  on `lifted_at IS NULL`). Materialise joins the `email_blacklist` primary key.
- After the ruling, ADR 0003 §7 is amended: one URL, the token gains `deliveryId` and a key id, and there is no expiry.

## 10. Open choices for `main`

| # | Question | Options | Recommendation |
|---|---|---|---|
| Q1 | One-click URL | (a) one URL, `/unsubscribe?t=` for GET page and POST; (b) IE-47's `/unsubscribe/one-click?t=` for the POST and the header | **(a)**: a client that GETs the header URL lands on the page; one SPA route. (b) is fine if the SPA also routes `/unsubscribe/one-click`. IE-47 owns host and path |
| Q2 | Test-email link | (a) keep `/unsubscribe/test`, no headers (legacy); (b) a real token flagged `test` | **(a)**: UX-57 already draws `test`; no new token kind |
| Q3 | Test send to a blacklisted address | (a) refuse per address, 400 `blacklisted`, copy e.g. "Postman can't email this address: it bounced or reported spam before."; (b) send anyway | **(a)**: a second bounce or complaint hurts the shared domain. Adds one dialog state (ux-designer). `packages/core/src/campaigns/test-send.ts` is in neither engineer's D-146 split: **who owns it?** |
| Q4 | Q-032: legacy's SES suppression list | (a) import addresses and reason into Postwoman's **SES** account-level list (`CreateImportJob`) before the first citizen send, not into our tables; (b) start empty | **(a)**, if the human accepts it against D-045. SES then drops sends to those addresses, and the bounce enters `email_blacklist` lazily through the ingest. It is the human's call (open since 2026-10-28). It interacts with the halt count: see SA-54 Q-E3 |
| Q5 | What the page names | (a) `senderName` (the campaign's From name), as UX-57 draws; (b) nothing | **(a)**: it is already in the email the citizen holds |
