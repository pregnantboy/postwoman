# Migration and cutover plan (SA-5)

Owner: system-architect. Status: **draft v4 (2026-10-16)**: applies **D-043 (no legacy campaigns, templates,
recipients or delivery history are migrated; Postwoman starts with an empty campaign list)**. v3 (2026-10-15) applies D-029 (pilot on, rulings),
D-032 (IE-5 rulings) and all 14 IE-5 findings (infra.md §15). Written against `architecture.md` v3
and `infra.md` v0.4. Awaiting infra-expert feasibility review (IE-5).

Inputs: `docs/rewrite/architecture.md` (sections 5, 9), ADR 0003, ADR 0004, `docs/rewrite/infra.md`
(§2 accounts, §5 secrets, §6 SES, §8 backup/DR, §9 scaling/quota, §11 residency and hostnames), `docs/rewrite/decisions.md`
(D-007, D-010, D-011, D-015, D-022; Q-001, Q-009, Q-011, Q-013), SA-1 notes. Legacy paths refer to
`opengovsg/postmangovsg@a06cbe6`.

Nothing in this plan writes to `opengovsg/postmangovsg` (the code repository). Steps that touch legacy
**infrastructure** (its database, DNS, SNS subscriptions) are operations for OGP's legacy owners, and
each one is marked **[legacy ops]**.

---

## 1. Principles

1. **A pilot, then one cutover for officers; continuity for citizens and integrators.** 2-3 pilot
   agencies first (D-029), then one cutover moment for every other officer's logins and new sends. Every artefact already in the wild keeps working: unsubscribe
   links, `/p/1/:id`, attachment links, API keys, the transactional API base URL (D-007).
2. **Rehearse, then repeat.** The migration is a set of idempotent scripts. They run end to end at
   least twice against a restored copy of the prod snapshot, in an isolated VPC with no SES access
   (infra.md §8 "restore drill"), before the real run.
3. **Copy, don't transform, where links depend on bytes.** Protected payloads, attachment keys and
   ids move byte-for-byte (FE-1 7).
4. **Migrate officers and what citizens' links need, nothing else (D-043).** Officers, agencies,
   domains, from-addresses, API key hashes, the blacklist and unsubscribes move. Campaigns, templates,
   recipients and delivery history do not. Already-sent links keep working through three things kept
   only for them and never shown as campaigns: protected payloads, attachment objects, and a
   `legacy_campaigns(id, owner_user_id, name)` map for `/unsubscribe/v1` (ADR 0004).
5. **Keep legacy ids, and keep id spaces apart.** User ids, legacy campaign ids (in the map) and
   protected-message and attachment UUIDs keep their legacy values. Postwoman's `users`, `campaigns`
   and `transactional_emails` sequences start at legacy max + 10,000,000 (architecture §5). The gap
   covers legacy rows created during the pilot and by slow-DNS API clients after the switch (IE-5 #4a),
   and means a stale legacy campaign or transactional id held by an API client or bookmark can never
   resolve to a new Postwoman row of the same owner.
6. **Legacy stays restorable during hypercare** (rollback, section 8).

## 2. What moves, and how

Source: legacy Postgres (models in `legacy/backend/src/**/models/`). Target: Postwoman schema
(architecture §5.1).

| Legacy | Postwoman | Rule |
|---|---|---|
| `users` (`legacy/backend/src/core/models/user/user.ts`) | `users` | All rows; same id and email. `rate_limit` becomes `rate_limit_per_s`. Users whose email does not match the domain whitelist (hand-inserted, SA-1 §4) also get an `allowed_emails` row, so they can still log in (F-01, F-05). |
| `domains`, `agencies` | `domains`, `agencies` | All rows. Each `agencies.logo_uri` (embedded as-is in legacy emails, `legacy/backend/src/email/services/email.service.ts:93`) is fetched by `migrate` and written to the `attachments` bucket at `logos/<agency_id>/<sha256>.<ext>`, becoming `logo_s3_key` (it is scanned like any upload). New emails use the stable Postwoman logo URL (architecture §4.2). **Already-sent emails keep pointing at the legacy `logo_uri` hosts**: the T-90d sweep (section 10, Q-001) must find where they are hosted, and if any are in a legacy-account bucket, that bucket is kept public-readable for logos instead of being deleted at decommission (section 9 step 6). |
| `user_experimental`, `user_features`, `user_demos` | — | Not migrated: GovSG-only flags, announcement dismissals (notices restart) and demos (D-011, D-012). |
| `api_keys` (`legacy/backend/src/core/models/user/api-key.ts`) | `api_keys` (`scheme='v1'`) | Non-deleted keys with `valid_until > now`. Copy legacy `hash` (the full `name_v1_<bcrypt minus salt>` string, `legacy/backend/src/core/services/api-key.service.ts#getApiKeyHash`) into `secret_hash`, plus `last_five`, `label`, `valid_until` and `notification_contacts`. `client_id` stays null: **v1 lookup is equality on that full string**, recomputed with migrated `API_KEY_SALT_V1` (ADR 0004). Only v2 keys use `client_id`. They expire naturally within 6 months; reminders (F-71) tell owners to rotate to v2. |
| `email_from_address` | `from_addresses` | All rows. Each must be re-verified in the new SES account before it can be used (section 4). |
| `email_blacklist` | `email_blacklist` | All rows, `reason='hard_bounce'` (legacy doesn't record a reason), recipient lowercased. Re-run at T0 and T+14d to pick up late bounces. |
| `unsubscribers` (`legacy/backend/src/core/models/unsubscriber.ts`) | `suppressions` | **D-022:** each non-deleted row becomes an enforced **officer-scope** suppression: `scope_id` = the legacy campaign's `user_id`, `source_legacy_campaign_id` = the legacy campaign id (`source_campaign_id` null), recipient lowercased, `via='migrated'`, keeping `reason`, `created_at`, `sent_at` → `digest_sent_at`. Soft-deleted rows (citizen re-subscribed) are not migrated. Duplicates collapse by `(officer, recipient)`. Officers are told at cutover (section 6.3). |
| `campaigns` (type `EMAIL` only) | `legacy_campaigns(id, owner_user_id, name)` | **Not migrated as campaigns (D-043).** Only the id, owner and name of every EMAIL campaign, including deleted ones (their links are still in inboxes), so `/unsubscribe/v1?c=` can find the officer scope and the weekly digest (F-56) can name the campaign, as legacy does (`legacy/sst/packages/functions/src/cron-jobs/unsub-digest/helper.ts`). Never listed or opened in the officer UI. Legacy drafts and still-scheduled sends are not carried (D-043 supersedes D-029 (3)); see section 5.1. |
| `email_templates`, `email_messages`, `statistics`, `job_queue` history | — | **Not migrated (D-043).** No bodies, recipients, delivery reports or counts. Officers are told to send, or export reports, from legacy before T0 (section 6.3). |
| `protected_messages` (`legacy/backend/src/core/models/protected_message.ts`) | `protected_messages` (`version=1`) | **All rows**, byte-for-byte, with `legacy_campaign_id` set (and `campaign_id` null). `/p/1/:id` links must keep working indefinitely (D-007). |
| `common_attachments` + S3 objects (`COMMON_ATTACHMENT_BUCKET_NAME`) | `common_attachments` + `attachments` bucket | All rows (`legacy/backend/src/email/models/common-attachment.ts`, owner = `user_id`). Objects are copied with the **same UUID keys** by **S3 Batch Operations** (Copy, with an S3 Inventory manifest and a completion report for the audit trail) at **T-14d**, then a `CopyObject` delta at T0 for objects newer than the manifest (IE-5 #9). Copies **replace tags with an empty set**, so a copied scan tag can't pre-approve a file (only GuardDuty may set it, infra.md §1). Copies fire `ObjectCreated`, so GuardDuty scans them; scanning finishes long before T0, and links to unscanned objects fail closed. Rehearsal 1 must verify that Batch Ops copies trigger scans. Prerequisites **[legacy ops]**: confirm the legacy bucket's **region** (residency, as Q-001) and encryption (grant the Batch Ops role decrypt if it's a CMK), and add a source bucket policy allowing the Postwoman Batch Ops role `GetObject`/`GetObjectVersion`. Legacy files found infected will return 410; tell their owners. |
| `email_messages_transactional` (+ `_cc`) | — | **Not migrated** (delivery history; D-043, D-044). `GET /v1/transactional/email/:id` for a message sent before T0 returns 404 after the switch; announced to API-key contacts in the T-14d notice. |
| `email_ops`, `job_queue`, `workers` | — | Not migrated. Legacy is drained before the final copy (section 5, T0). |
| SMS / Telegram / GovSG tables, `credentials`, `user_credentials`, `managed_list_campaigns` | — | Not migrated (D-010, D-011, D-015; `managed_list_campaigns` is unused, SA-1 §7). Archived with the legacy snapshot (section 9). |

**Volumes are unknown** (Q-002, Q-012). The scripts stream with `COPY` in chunked transactions
(architecture §5.2), so they don't depend on volume. The rehearsal measures run time, which sets the
length of the T0 window.

### 2.1 Secrets and keys to carry over

| Legacy secret | Postwoman | Why |
|---|---|---|
| `UNSUBSCRIBE_HMAC_ALGO_V1`, `UNSUBSCRIBE_HMAC_KEY_V1` (`legacy/backend/src/core/config.ts`) | Secrets Manager, protected per infra.md §5 | Validates every unsubscribe link already sent (ADR 0004). |
| `API_KEY_SALT_V1` | Secrets Manager | Verifies v1 API keys until the last one expires. |
| one.gov.sg client registration (`ONE_GOV_SG_CLIENT_ID`, private key, redirect URI) | Reuse if the hostname stays the same; otherwise register a new redirect URI with one.gov.sg | F-02. |
| Twilio and Telegram secrets in legacy Secrets Manager | **Not migrated**; deleted at decommission (section 9) | D-015, D-010. |
| `EMAIL_CALLBACK_HASH_SECRET`, `CALLBACK_SECRET`, `TWILIO_CALLBACK_SECRET`, `SESSION_SECRET`, `JWT_SECRET` | Not migrated | No equivalent in Postwoman. Sessions are not migrated, so officers log in again. |

The imported keys are read once from legacy Secrets Manager by ops **[legacy ops]** and written into
the new prod account's secrets. Nobody on the team handles their values.

## 3. Sequence overview

```mermaid
gantt
  dateFormat  YYYY-MM-DD
  axisFormat  %d %b
  title PLACEHOLDER dates - only the offsets from T0 matter (T0 shown as 1 Apr); do not reuse in comms
  section Notices
  Sunset notice SMS, Telegram, GovSG (T-90)   :n1, 2027-01-01, 1d
  Reminders T-30, T-7, T-1                    :n2, 2027-03-02, 30d
  section Preparation
  New accounts, SES prod access, quota        :p1, 2027-01-01, 30d
  SES sending authorization from legacy (Q-019) :p2, 2027-01-15, 30d
  Agencies republish DKIM (months, after T0)    :p4, 2027-04-02, 120d
  DNS/ACM validation, TTL lowering (Q-009)    :p3, 2027-02-15, 30d
  section Rehearsals
  Rehearsal 1 (restored prod snapshot)        :r1, 2027-02-15, 3d
  Pilot: 2-3 agencies on Postwoman (>= 14 d)  :r2, 2027-02-25, 28d
  Rehearsal 2 + timing                        :r3, 2027-03-20, 2d
  section Cutover
  Freeze + T0 migration + DNS switch          :c1, 2027-04-01, 1d
  Hypercare (rollback possible to T+3d)       :c2, 2027-04-02, 14d
  Legacy decommission                         :d1, 2027-04-16, 14d
```

## 4. SES, DKIM and sender reputation (Q-011, Q-019)

**Finding (infra-expert, infra.md §6):** SES identities and Easy DKIM tokens are per identity, **per AWS
account** and per region. Postwoman runs in **new accounts** (infra.md §2), so none of legacy's verified
identities carry over, even if legacy already sends from `ap-southeast-1`. Legacy verifies custom From
domains with Easy DKIM CNAMEs (`legacy/backend/src/email/services/custom-domain.service.ts`).

**Plan (recommended; Q-019 with the human): sending authorization first, republish later.**

| When | Step | Owner |
|---|---|---|
| T-90d | Confirm which legacy SES regions hold the identities (`BACKEND_SES_HOST` / `WORKER_SES_HOST`, Q-011). Sending authorization works only within one region, so the legacy identities must be verified in **`ap-southeast-1`**. If an identity exists only in another region, it goes straight to path (b) below. | [legacy ops] |
| T-90d | Find out the legacy RDS **engine version** (local compose suggests PG11). If it's past RDS standard support, a restored copy may be enrolled in paid Extended Support or forced to upgrade; plan the rehearsal restores accordingly (IE-5 #2). | [legacy ops] |
| T-75d | **(a) Sending authorization.** On each legacy identity in `ap-southeast-1` (system sender `mail.postman.gov.sg` and every agency custom From domain in `email_from_address`), add an identity policy allowing the Postwoman prod account to `ses:SendEmail` / `ses:SendRawEmail`. Postwoman sends with `FromEmailAddressIdentityArn` = the legacy identity ARN. Mail stays DKIM-signed by the legacy identity, so **no agency DNS change is needed for cutover**. Confirmed by infra-expert (SES docs, delegate-sender notifications): the delegate sets up event publishing on its **own** configuration set, so events reach Postwoman's `provider-events`, and bounces and complaints count toward Postwoman's metrics and reputation. The rehearsal and pilot still check this end to end. | [legacy ops] + infra-expert |
| T-75d | Pilot and staging tests send through authorization from the start (the pilot also proves the mode). | team |
| T0 | Cutover happens on authorized identities. | — |
| T+1d to ~T+120d | **(b) Republish.** For each domain, create the identity in the Postwoman prod account and send the agency its 3 new Easy DKIM CNAMEs. They use different selectors, so they coexist with the legacy CNAMEs. Postwoman's verification job checks DNS and shows status in the admin console (useSend-style, architecture §10). When a domain verifies, Postwoman switches it to its own identity. Remind agencies monthly. | team + agencies |
| After the last domain switches | Remove the authorization policies and retire the legacy account's SES identities, then the account. | [legacy ops] |

Sending authorization also covers agencies that miss the republish deadline (IE-5 #6). Last resort: a domain that is neither authorized nor republished by T0 falls back to the default From
with the display name kept "via Postman" (`legacy/backend/src/email/services/email-template.service.ts#storeTemplate`),
and the officer is told. Consequence: **the legacy AWS account (SES identities only) stays alive for
months after cutover**, which is noted in the decommission plan (section 9).

Also in this section:
1. **MAIL FROM (IE-5 #7).** Under sending authorization the MAIL FROM stays the legacy identity's, so
   this applies **at republish time**. If legacy uses a custom MAIL FROM subdomain, its MX points at one
   region's SES feedback endpoint. Postwoman gets its **own** MAIL FROM subdomain (e.g.
   `bounce.mail.postman.gov.sg`) so the two never share an MX. The same applies to agency domains
   that set one (asked during republish).
2. **SES production access and quota** for **prod and staging** (staging needs ≥ 500/s for the
   load test, infra.md §9), both requested at T-90d. A new account may be granted a modest quota that
   rises with sending history, so don't assume 500/s on day one. The limiter rate is config, set to
   whatever is granted (D-028). **Go/no-go criterion: granted prod quota ≥ legacy's real peak (Q-012).**
3. **Reputation.** Under sending authorization, the reputation that matters is the sending account's
   (Postwoman's), which starts with no history. Ramp: the pilot first (section 5.1), then transactional
   traffic at T0, then campaigns. Strict bounce and complaint alarms for the first month (infra.md §7: 4 % / 0.08 %).
   On shared SES IPs, "warm-up" is mostly about keeping those rates low.
   The migrated `email_blacklist` stops known-bad addresses from day one. The account-level SES
   suppression list is on (architecture §12, IE-4 v2 #11); legacy's list can't be transferred, and the
   app blacklist covers it.

## 5. Running side by side, and the cutover

### 5.1 Before T0

- **T-90d:** notices out (section 6). SES production access requested for prod and staging (section
  4). Accounts and infra built by the human (Pulumi). Hostname decision Q-009 needed, including
  **Postwoman's final hostname**, because the pilot uses it (D-032). Legacy engine version and SES
  regions confirmed (section 4). Multi-region resource sweep of the legacy account (section 10, Q-001).
- **T-75d:** SES sending-authorization policies on the legacy identities (section 4).
- **T-60d (no later than T-40d, before the pilot): migration network path (IE-5 #3).** VPC peering between the legacy prod VPC
  (`vpc-0e71dfc6b3c022b7a`, `legacy/sst/stacks/MyStack.ts`) and the Postwoman prod VPC, with routes
  limited to the legacy RDS subnets and the Postwoman `migrate` task. infra-expert picks the
  Postwoman CIDR after reading legacy's, so they don't overlap (infra.md §3). A password-auth
  **read-only legacy DB user** for the migration **[legacy ops]**. Used by the pilot sync and at T0.
  Removed at T+14d.
- **T-45d:** **Rehearsal 1** on a restored snapshot in an isolated VPC with no SES and no internet
  (infra.md §8). Snapshot path (IE-5 #2): RDS can't share snapshots encrypted with the default
  `aws/rds` key, so if legacy uses it, ops first copy the snapshot in the legacy account re-encrypted
  with a customer-managed key **[legacy ops]**. They share it with the Postwoman prod account,
  granting `kms:Decrypt`/`DescribeKey`/`CreateGrant` on that key. Postwoman then copies the shared
  snapshot under its own `data` key (no lingering dependency on a legacy key) and restores it, in the
  same region. Run all scripts and the verification suite (section 7). Measure the time. Verify that
  Batch Ops copies trigger GuardDuty scans.
- **Pilot, ON (D-029, D-032, backlog S-114): T-35d to T-7d, at least 14 days of real sends.** 2-3
  volunteer agencies send new campaigns from Postwoman while legacy stays primary for everyone else.
  - **Hostname:** the legacy hostnames still point at legacy until T0, so Postwoman needs its **own
    primary hostname** (e.g. `app.postman.gov.sg`; the human decides under Q-009). The pilot and every
    new v2 link use it, it is served forever, and the legacy names become aliases at T0 (D-032, IE-5 #5).
  - **Logins:** only users already present from the sync can log in during the pilot (the synced set
    is the whitelist), and the sync upserts users **by email, keeping the legacy id**. A pilot officer
    can then never get a Postwoman-only id that later collides.
  - **SES:** the Postwoman prod account needs production access and a working quota **by T-35d**
    (the pilot sends via sending authorization), so the quota gate moves from T0 to T-35d. Its task
    role needs `ses:SendEmail` on the legacy identity ARNs (cross-account; infra.md §4.3).
  - **Seed:** before the pilot, a partial migration loads reference data with legacy ids: users,
    domains, agencies, `from_addresses`, `email_blacklist`, the `legacy_campaigns` map, and unsubscribes
    as officer-scope suppressions. Postwoman's id sequences start at **legacy max + 10,000,000**.
  - **Sync:** one way, legacy → Postwoman, nightly (users, blacklist, `legacy_campaigns`, unsubscribes), over the
    peering path with the read-only user. There is no reverse sync. Pilot unsubscribes live in
    Postwoman only, which is acceptable: legacy's own hard-bounce blacklist still protects its sends.
  - **API keys:** pilot officers keep using legacy's API host until T0. The pilot covers the officer
    UI and campaigns.
  - **Exit criteria** (go/no-go input): no unexplained `unconfirmed` rows; bounce and complaint rates
    within alarm thresholds; delegated (sending-authorization) sends produce events; officers complete
    the create → review → test → send → report journey without support; any defects are fixed or
    accepted by the PM.
- **T-14d:** final notice to all officers and API-key contacts (section 6.3). It covers: the date;
  that officers must export anything they need from legacy before T0, as legacy is not readable after
  it (D-044);
  the expected officer outage (from rehearsal timing); that API keys and the API URL don't change;
  that API-driven campaigns now get duplicate removal and invalid/suppressed-row skipping
  automatically (D-029); that unsubscribes will now be enforced; and that, because no history is migrated
  (D-043, D-044), legacy campaign ids return 404 on the campaign API and `GET /v1/transactional/email/:id`
  returns 404 for messages sent before T0.
  DNS preparation **[DNS owner]**, which needs **Q-009 answered**:
  - TTLs on `postman.gov.sg`, `legacy.postman.gov.sg` and `api.postman.gov.sg` lowered to 60 s, and
    kept there until the rollback window closes at T+3d.
  - ACM certificates for those names issued in the Postwoman account, with DNS validation CNAMEs
    published and **left in place permanently** for renewal.
  - Attachment Batch Operations copy (section 2).
- **T-7d:** **Rehearsal 2** on a fresh snapshot; go/no-go review (includes the quota criterion,
  section 4). **Legacy callback hostname (IE-5 #1):** SNS HTTPS subscriptions need a trusted
  certificate that matches the hostname, and none can be had for `*.elasticbeanstalk.com`. So ops
  **[legacy ops]**:
  1. Create `legacy-callback.postman.gov.sg`, CNAMEd to the legacy callback environment's load
     balancer, with an ACM certificate (DNS-validated) on its HTTPS listener.
  2. Subscribe `https://<CALLBACK_SECRET>@legacy-callback.postman.gov.sg/v1/callback/email` to the
     legacy topic.
  3. Confirm it by hand. Legacy only logs the `SubscribeURL` and returns 202
     (`legacy/backend/src/email/middlewares/email-callback.middleware.ts#printConfirmSubscription`).
  4. Check that events arrive, then remove the old subscription.

  The URL still embeds `CALLBACK_SECRET` (the pattern D-006 removes), and it stays that way for the
  14 days legacy keeps ingesting. Doing this at T-7d leaves slack if the certificate or the
  confirmation goes wrong.
- **T-1d:** **legacy SMS, Telegram and GovSG sending stops** (D-032, IE-5 #11). Their campaigns are
  blocked and their transactional endpoints are switched off in legacy, so the last provider status
  callbacks finish on legacy before `api.postman.gov.sg` moves. Legacy banner (F-91 env var)
  announces the window.
- **Scheduled legacy campaigns (D-043; replaces D-029 (3)).** Nothing is migrated, so a legacy email
  campaign scheduled for T0 or later **never sends**. At T-14d and again at T-1d, a read-only query
  **[legacy ops]** lists EMAIL campaigns with a `READY` job whose `visible_at` ≥ T0, and their owners
  are emailed: bring the send forward in legacy, or re-create the campaign in Postwoman after T0
  (only pilot officers can log in to Postwoman before T0). At T0 step 2 those jobs stay `READY` and are discarded with legacy.

### 5.2 T0 (cutover window)

| Step | Action | Owner |
|---|---|---|
| 1 | Legacy officer UI shows a maintenance page (Cloudflare Worker, as in `legacy/docs/downtime-procedure/index.md`). Citizen routes (`/unsubscribe`, `/p/`) and the API stay up. | [legacy ops] |
| 2 | Wait until legacy `job_queue` has no `ENQUEUED`/`SENDING`/`SENT` jobs (everything `LOGGED` or future `READY`), then scale legacy sender and logger to 0. Future `READY` jobs never run; their owners were told (5.1). | [legacy ops] |
| 3 | Confirm the `legacy-callback.postman.gov.sg` SNS subscription (T-7d) is still delivering, and keep that environment running. | [legacy ops] |
| 4 | **Migrate from the legacy primary over the peering path** with the read-only user (IE-5 #3), not from a restored snapshot: the restore takes hours and would set the outage. A snapshot is still taken now, for rollback and the archive. Run the scripts (section 2). `CopyObject` delta for attachments newer than the T-14d manifest. | migration runner |
| 5 | Run the verification suite (section 7). Go/no-go. | team + PM |
| 6 | Switch DNS (Q-009 default; infra.md §11 item 9). `legacy.postman.gov.sg`, `api.postman.gov.sg` and `postman.gov.sg` point at the Postwoman ALB with **CNAME/ALIAS, never A records** (ALB IPs change). If the records are **proxied by Cloudflare, switch them to DNS-only**; otherwise traffic and TLS would terminate at Cloudflare, outside AWS and Singapore. The **apex `postman.gov.sg` can't CNAME to an ALB**: it needs a Route 53 ALIAS (zone delegated) or Cloudflare CNAME flattening, to be confirmed with the zone owner under Q-009 (IE-5 #10). | DNS owner |
| 7 | Smoke tests: officer login, test send, transactional send with a v1 key, a legacy unsubscribe link, a legacy `/p/1/` link, a legacy attachment link. | team |
| 8 | The legacy API environment stays up, reachable by clients with cached DNS, **until T+24h**. Its transactional sends happen in legacy and are picked up by the deltas (IE-5 #4c). Then it is scaled to 1 and kept warm for rollback. | [legacy ops] |

**Deltas (IE-5 #4b).** A 60 s TTL is not a 60 s cutover: some clients cache DNS longer (JVM
defaults, resolvers that ignore TTL). Delta copies of `campaigns` (into `legacy_campaigns`, for
campaigns created through the legacy API after the switch), `unsubscribers`, `email_blacklist` and any
other migrated table run at **T0+15 min, T0+1 h and
T0+24 h**. They are keyed on **legacy id > the previous high-water mark** (plus `updated_at` for rows
that change), not on `updated_at` alone. The +10,000,000 id gap means no Postwoman row can take an id
a delta still needs.

### 5.3 After T0

- **T+0 to T+14d (hypercare).** The legacy callback environment keeps ingesting SES events for mail
  sent before T0. Daily one-way delta of legacy `email_blacklist` and `unsubscribers` → Postwoman.
  Late unsubscribes from legacy v1 links already go to Postwoman directly after step 6, because
  `legacy.postman.gov.sg` now points at Postwoman.
- **T+3d:** rollback window closes. TTLs raised. Before relying on rollback, check the Amplify domain
  status: Amplify's managed certificate for `legacy.postman.gov.sg` may flag the domain once DNS points
  away, which is fine within 3 days (IE-5).
- **T+14d:** final delta. Legacy callback environment stopped. Legacy SNS subscription deleted.
  Migration peering removed **[legacy ops]**.

## 6. Sunset of SMS, Telegram and GovSG (D-010, D-011, D-015)

### 6.1 Who gets notice

Identified from the legacy DB at T-90d by a read-only query **[legacy ops]**:

| Audience | How to find them |
|---|---|
| Officers with SMS or Telegram campaigns in the last 12 months | `campaigns.type IN ('SMS','TELEGRAM','GOVSG')` joined to `users` |
| Officers with saved SMS/Telegram credentials | `user_credentials` |
| API-key holders using SMS or GovSG transactional | `sms_messages_transactional.user_id`, `govsg_messages_transactional.user_id`, plus API access logs for `/v1/transactional/sms`, `/v1/transactional/govsg` |
| Telegram bot owners | `user_credentials` of type `TELEGRAM` (bot ids in `credentials`) |
| GovSG template users | `govsg_templates_access` |

### 6.2 What they're told (T-90d, reminders at T-30d, T-7d, T-1d)

- The date SMS, Telegram and WhatsApp (GovSG) sending stops: **T-1d** (D-032). That is one day before
  the email cutover, so provider status callbacks finish on legacy.
- Before T-1d, download any SMS/Telegram/GovSG delivery reports they need. They are not migrated, and
  the legacy export already expires 30 days after sending.
- **SMS:** agencies keep their own Twilio accounts. Postman's copy of their credentials is deleted
  at decommission, and agencies are advised to rotate their Twilio API keys afterwards.
- **Telegram:** at decommission, ops call `deleteWebhook` for every stored bot token, so bots stop
  pointing at Postman, then delete the tokens. Agencies are advised to revoke or rotate them with
  BotFather. Citizens subscribed to an agency bot (`bot_subscribers`) stop receiving Postman messages;
  agencies may want to announce this to them.
- **Transactional SMS/GovSG API:** switched off in legacy at T-1d. From T0 the same paths on Postwoman return `410 Gone` with a message
  pointing at the notice (architecture §4.2).
- Email campaigns, transactional email and API keys continue unchanged.

### 6.3 Behaviour changes officers are told about at cutover

- **Unsubscribes are now enforced** (D-013, D-022). Recipients who unsubscribed from any of an
  officer's past campaigns are no longer sent that officer's one-off campaigns. List campaigns use
  per-list unsubscribes.
- Recipients are de-duplicated by default and reviewed before send (D-008).
- Delivery data is deleted 30 days after sending (it was hidden before).
- Officers can stop a campaign; resuming is a retry.
- **Postwoman starts with an empty campaign list (D-043, D-044).** Past campaigns, templates, recipient
  lists and delivery reports are not carried over. **Export anything you need from legacy before T0:
  legacy is not readable after T0**, when its officer screens close and its hostname moves to Postwoman.
  Legacy links in citizens' inboxes (unsubscribe, protected email, attachments) keep working.

## 7. Verification suite (run in rehearsals and at T0)

| Check | Pass condition |
|---|---|
| Row counts per migrated table | Equal to the legacy query with the same filters; mismatches listed |
| Checksums | `md5` of ordered `(id, payload, password_hash)` for `protected_messages` matches legacy |
| Legacy campaign map | Count of `legacy_campaigns` equals legacy EMAIL campaigns incl. deleted; no row appears in `campaigns`; every `protected_messages.legacy_campaign_id` resolves |
| Unsubscribe v1 | 20 links generated from legacy data with the legacy formula (`legacy/worker/src/core/loaders/message-worker/email.class.ts#generateUnsubLink`) validate in Postwoman and create officer-scope suppressions; a tampered `h` returns 400 |
| Protected v1 | Known-answer fixtures (legacy-encrypted, FE-1 7) decrypt in the new unlock page |
| API key v1 | A key created in legacy **staging** just before rehearsal authenticates against Postwoman staging; prod verified with a canary key created by OGP ops in legacy **before the T-7d rehearsal snapshot**, so it is migrated |
| Attachments | Sample of 100 UUIDs: `GET /v1/attachments/:id/:name` returns 302 to a working presigned URL after the scan |
| Suppressions | Count of officer-scope suppressions equals the distinct `(campaign.user_id, lower(recipient))` over non-deleted `unsubscribers` |
| Blacklist | Count equal; a materialise dry run skips a blacklisted address |
| Ids | `users`, `campaigns`, `transactional_emails` sequences = legacy max + 10,000,000 (campaign and transactional max taken from legacy, though their rows aren't migrated); a new campaign gets an id above every `legacy_campaigns.id`; delta high-water marks recorded |

## 8. Rollback

| When | How | Data created in Postwoman |
|---|---|---|
| Before DNS switch (T0 steps 1-5) | Abort: scale legacy workers back up and remove the maintenance page. The `legacy-callback` subscription can stay | None exposed |
| T0 to T+3d | Point DNS back to legacy (TTLs held at 60 s; the legacy callback name is unaffected); scale legacy up | A **reverse export** script writes new `email_blacklist` entries and new transactional records into legacy tables **[legacy ops]**. Postwoman `suppressions` are written back as `unsubscribers` rows on the officer's most recent campaign **with `sent_at = now()`**, so the legacy weekly digest (`legacy/sst/packages/functions/src/cron-jobs/unsub-digest/helper.ts`, which emails `sent_at IS NULL` rows) doesn't tell officers about a campaign the citizen never unsubscribed from. Legacy doesn't enforce them anyway, so this only preserves the record. Campaigns created in Postwoman are not ported back; officers are told to recreate them. |
| After T+3d | Roll forward only | — |

The 3-day rollback window is decided (D-029). It is short because, every day after cutover,
more Postwoman-only data (lists, v2 links in citizens' inboxes) would break under rollback. v2
unsubscribe links sent by Postwoman don't resolve on legacy, which is the main reason to keep the
window short.

## 9. Decommission (order per IE-5 #13)

1. **T+3d** (rollback window closed): revoke legacy CI static keys and SMTP credentials (IE-1 §6);
   scale the legacy API to 0; raise TTLs.
2. **T+14d:** stop the callback environment; delete the SNS subscription and the migration peering.
3. **Archive only a redacted copy** (D-032, IE-5 #12). The final legacy snapshot holds unredacted
   recipient data for **all** history: legacy only hides it after 30 days. So:
   - restore it in isolation;
   - delete recipient-level rows older than 30 days (`email_messages`, `sms_messages`,
     `telegram_messages`, `govsg_messages`, ops tables, transactional bodies, and the
     SMS/Telegram/GovSG tables per the records policy);
   - snapshot that, and copy it to the Postwoman log-archive/backup account (cross-account, same
     region, re-encrypted, Vault Lock);
   - delete the original snapshots, so the legacy account can close.
   Retention of the archive is for the human (Q-016, audit retention; Q-I5 on backups).
4. Delete the legacy EB environments, ECS services, ElastiCache, SST crons, Amplify app (remove its
   custom-domain association first), Grafana EC2, jumphost and RDS **[legacy ops]**.
5. Secrets Manager: Twilio and Telegram secrets, after `deleteWebhook` on every bot (7-30 day
   recovery window). Imported keys (unsubscribe HMAC v1, API key salt v1) stay in legacy until
   verified working in Postwoman.
6. S3: upload buckets after Q-001 is resolved; the attachments bucket read-only for 90 days, then deleted.
7. **Keep the legacy SES identities** and sending-authorization policies until every agency domain
   has republished DKIM for Postwoman (section 4).
8. Close the legacy account, or retain it per policy.

## 10. Open items this plan depends on

| # | Item | Default in this plan | Needed by |
|---|---|---|---|
| Q-009 | Hostnames and DNS ownership (`postman.gov.sg` zone: Cloudflare/GovTech). **Must also name Postwoman's own primary hostname** (e.g. `app.postman.gov.sg`), needed by the pilot at T-35d and served forever | Postwoman gets its own primary hostname for all new links, and at T0 also takes over `legacy.postman.gov.sg`, `api.postman.gov.sg` and `postman.gov.sg` on its ALB (infra.md §11 item 9), with the DNS rules in section 5.2 step 6 (CNAME/ALIAS, DNS-only, apex). **Fallback:** keep legacy DNS and put a redirect layer (Cloudflare Worker) in front: `/unsubscribe/v1*` and `/p/*` 301 to the Postwoman host with path and query kept; `/v1/attachments/*` 302 to Postwoman. **The transactional API can't rely on redirects** (POST clients often don't follow 307/308), so under the fallback agencies must change their API base URL. That needs T-90d notice and breaks D-007 for integrators who don't act. Strongly prefer the default. | T-90d |
| Q-011 / Q-019 | Legacy SES regions; custom From domains at cutover | SES sending authorization from the legacy account at cutover, then agencies republish DKIM over the following months (section 4) | T-90d |
| Q-001 | Were recipient CSVs ever stored in Tokyo (`postmangovsg-{dev,prod}-upload` in `ap-northeast-1`, `legacy/customHttp.yml:21-22`)? | Method (IE-5 #14) **[legacy ops]**: `ListBuckets` is global, so list all buckets and run `GetBucketLocation` on each, especially `postmangovsg-{dev,prod}-upload`. If those names exist but not in the legacy account (`HeadBucket` with expected-bucket-owner), the CSP was allowing **someone else's bucket**: a security finding. Read the prod secret's `AWS_REGION`; the S3 client defaults to `ap-southeast-1` (`legacy/backend/src/core/config.ts`), so Tokyo presigned URLs would only have worked with `AWS_REGION=ap-northeast-1`. Broaden this to a multi-region resource sweep of the legacy account (Resource Explorer / Tag Editor), which also answers Q-011. If Tokyo objects exist: inventory them, **do not migrate**, delete securely with the data owner's approval, and record it in the residency sign-off. Otherwise record that the CSP entry was stale. | T-90d |
| Q-013 | BullMQ Pro licence for production | Licence in place before the first prod deploy | T-30d |
| Q-014 | Legacy MOM deployment (`api-mom.postman.gov.sg`, Amplify branch `momgovsg`, `legacy/amplify.yml`) | Out of scope until answered (D-029). If it's a separate stack with its own DB, it needs its own run of this plan (same scripts, a separate target or tenant decision) | T-90d |
| D-043 | Scheduled legacy campaigns (D-029 (3) superseded) | Not migrated; owners of sends due at or after T0 emailed at T-14d and T-1d (5.1) | T-14d |
| D-044 | Transactional status lookups for pre-T0 messages | Not migrated; 404 after T0, in the T-14d integrator notice (decided) | T-14d |
| D-029 | API-driven campaigns (F-75) | D-008 defaults auto-applied; **announced to integrators in the T-14d notice** (decided) | T-14d |
| D-029, D-032 | Pilot | **On**: 2-3 agencies, ≥ 14 days, final hostnames (section 5.1) | T-35d |
| D-029 | Rollback window | 3 days (decided) | — |
| D-032 | SMS/Telegram/GovSG stop date | T-1d (decided) | T-90d notice |
| Q-020 | Protected-message retention | Kept until a policy is set (D-029) | — |
| Q-I5 / Q-016 | Backups keep redacted data up to 14 days beyond 30 days (infra.md §8); archive retention (section 9) | State it in the privacy notice | T-14d |

## 11. Backlog mapping (backlog.md v1.0)

| Plan part | Stories |
|---|---|
| Accounts, config, reference data (section 2: users, domains, agencies, keys, from addresses, blacklist, suppressions) | S-110a |
| Link payloads only (D-043): `legacy_campaigns` map, protected messages, attachments | S-110b (scope shrinks; PM to update) |
| T0 runbook, deltas, rollback (sections 5, 8) | S-111 |
| Sunset notices (section 6) | S-112 |
| Custom domain DKIM: sending authorization, then republish (section 4; Q-019) | S-113 (backlog text to be updated by the PM for the per-account finding, as infra-expert also noted) |
| Pilot (section 5.1) | S-114 |
| Legacy-compatible links and keys used at cutover | S-070..S-073, S-080 |

## 12. Review log

| Date | Reviewer | Concern | Outcome |
|---|---|---|---|
| 2026-10-15 | infra-expert IE-5 #1 | SNS HTTPS needs a trusted certificate; EB hostnames can't get one | `legacy-callback.postman.gov.sg` + ACM, at T-7d (5.1) |
| 2026-10-15 | IE-5 #2 | Cross-account snapshot with the default KMS key; engine version | CMK re-encrypt, share, copy under our key; version check at T-90d (4, 5.1) |
| 2026-10-15 | IE-5 #3 | Snapshot restore on the critical path | T0 reads the legacy primary over peering with a read-only user; the snapshot is kept for rollback/archive (5.1, 5.2) |
| 2026-10-15 | IE-5 #4 | Id collisions; DNS caching; slow clients | +10M id gap; deltas at T0+15m/+1h/+24h by id high-water mark; legacy API up to T+24h (5.2) |
| 2026-10-15 | IE-5 #5 | Pilot on a temporary hostname | Final hostnames (D-032) |
| 2026-10-15 | IE-5 #6 | Sending-authorization fallback | Primary path for cutover, and covers late agencies; verify delegated events in rehearsal/pilot (4) |
| 2026-10-15 | IE-5 #7 | MAIL FROM MX conflict | Own MAIL FROM subdomain (4) |
| 2026-10-15 | IE-5 #8 | Quota on day one; staging access | Quota as config; go/no-go ≥ legacy peak; staging prod access at T-90d (4) |
| 2026-10-15 | IE-5 #9 | Attachment copy | Batch Ops at T-14d, tags replaced, scan check, region/encryption prerequisites (2) |
| 2026-10-15 | IE-5 #10 | Cloudflare proxying, apex, A records, TTLs, ACM records | T0 step 6; TTLs held to T+3d (5) |
| 2026-10-15 | IE-5 #11 | Last SMS callbacks would hit Postwoman | SMS/Telegram/GovSG stop at T-1d (D-032; 5.1, 6) |
| 2026-10-15 | IE-5 #12 | Unredacted legacy snapshot kept for years | Redacted archive only (D-032; 9) |
| 2026-10-15 | IE-5 #13 | Decommission order | Adopted (9) |
| 2026-10-15 | IE-5 #14 | Tokyo check method | Adopted, plus the multi-region sweep (10) |
| 2026-10-15 | infra-expert IE-5 (on v2) | Delegated-send events; pilot sync path, own hostname, user-id collision, SES gate at T-35d; MAIL FROM at republish | All applied (4, 5.1); peering by T-40d at the latest |
| 2026-10-15 | infra-expert IE-6 | Stale infra.md § numbers | Fixed (§2→§2, §6 SES, §7 alarms, §8 backup, §9 quota, §11 residency/hostnames) |
| 2026-10-16 | product-manager (D-043) | No campaigns, templates, recipients or history migrated | Applied (v4): `legacy_campaigns` map for v1 unsubscribes and digests; protected payloads and attachments kept for links only; scheduled sends never fire, owners emailed; offsets kept so stale ids never resolve to new rows (1, 2, 5, 6.3, 7, 10, 11) |
| 2026-10-16 | human (D-044) | Transactional history; legacy readability | Not migrated, 404 announced at T-14d; officers export before T0, legacy unreadable after T0 (2, 5.1, 6.3, 10) |
| 2026-10-16 | infra-expert IE-12 #2 | Logo bucket/prefix unnamed | `attachments` bucket, `logos/<agency_id>/<sha256>.<ext>`; `migrate` needs PutObject there; legacy logo hosts checked in the T-90d sweep (2) |
