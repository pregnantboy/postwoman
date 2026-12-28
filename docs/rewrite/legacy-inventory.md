# Legacy feature inventory (Postman → Postwoman)

Owner: product-manager. Status: **v1 complete** (PM-1). Human decisions of 2026-10-15 applied (D-010 to D-015, D-022 in `decisions.md`).
Source: `opengovsg/postmangovsg@a06cbe6`, cloned read-only in `legacy/`. Paths below are relative
to the repo root. `FE` = `legacy/frontend/src`, `BE` = `legacy/backend/src`, `WK` = `legacy/worker/src`.

Supporting surveys (full file lists, line refs):
- Frontend: `docs/rewrite/notes/product-manager-frontend-survey.md`
- Backend/worker/crons: `docs/rewrite/notes/system-architect-legacy-survey.md`
- Hosting: `docs/rewrite/notes/infra-expert-legacy-survey.md`
- Screens + pain points: `docs/rewrite/ux/legacy-screen-audit.md`
- Parity risks: `docs/rewrite/notes/fullstack-engineer-risks.md`

## How to read this

- **Channel** is the legacy channel(s) the feature served. Postwoman is **email only** (D-015), so
  any SMS/Telegram/GovSG part of a kept feature is dropped.
- **ID**: `F-NN`. Other docs (backlog, UX, architecture) refer to features by this ID.
- **Weight** (how much it matters to officers or citizens). No usage analytics exist yet (Q-002), so
  every weight is a PM assumption from the code and `legacy/README.md`:
  - **H**: on the main send path of most campaigns, a headline feature in `legacy/README.md`, or
    something citizens hit on every message.
  - **M**: used by a meaningful subset of officers, or needed for compliance/safety.
  - **L**: niche, onboarding-only, internal tooling, or retired.
- **Disposition**: `rebuild` (same behaviour), `change` (rebuild differently; reason given),
  `drop` (human-approved; decision ID given), `new` (not in legacy; decision ID given).

## 1. Access and accounts

| ID | Feature | Channel | Legacy code path | Weight | Disposition | Notes |
|---|---|---|---|---|---|---|
| F-01 | Email OTP login (8-char OTP, 4 tries, 10 min, 30 s resend; domain whitelist) | all | `FE/components/login/Login.tsx`, `FE/components/login/login-input/LoginInput.tsx`, `BE/core/routes/auth.routes.ts`, `BE/core/services/auth.service.ts` | H | rebuild | Same rules; whitelist bypass for hand-inserted users must become an explicit admin action. |
| F-02 | one.gov.sg OIDC login (flag `ONE_GOV_SG_CLIENT_ID`) + central-logout toast | all | `FE/components/login/OneGovSgStart.tsx`, `FE/components/login/one-gov-sg-callback.ts`, `FE/components/login/OneGovSgLogoutToast.tsx`, `BE/core/services/one-gov-sg.service.ts` | M | rebuild | Keep behind config. |
| F-03 | Session, logout, auto-logout on 401 | all | `FE/contexts/auth.context.tsx`, `BE/core/middlewares/auth.middleware.ts` | H | rebuild | |
| F-04 | Per-user feature flags (`user_experimental`, returned by `/auth/userinfo`) | all | `BE/core/middlewares/experiment.middleware.ts`, `BE/core/services/experiment.service.ts`, `FE/contexts/auth.context.tsx` | L | change | Replace with a general feature-flag mechanism; today it only gates GovSG. |
| F-05 | Officer whitelisting + GovSG access via ops scripts | all | `BE/scripts/whitelisting/*.ts`, `BE/scripts/insert_experimental_govsg_user.ts` | M | change | Ops-only today (scripts run by hand). Becomes an admin function. |
| F-06 | Owner-only access (no teams or roles) | all | `BE/core/middlewares/campaign.middleware.ts` | H | change | Legacy has no sharing. "Teams" is **net-new** scope (see §13, G-01). |

## 2. Campaign list and lifecycle

| ID | Feature | Channel | Legacy code path | Weight | Disposition | Notes |
|---|---|---|---|---|---|---|
| F-10 | Campaign list: 10/page, search by name, filter by channel/status, sort by created/sent | all | `FE/components/dashboard/campaigns/Campaigns.tsx`, `FE/components/dashboard/campaigns/dropdown-filter/DropdownFilter.tsx`, `BE/core/routes/campaign.routes.ts` | H | rebuild | No legacy data is ported; officers start with an empty list (D-045). |
| F-11 | Create campaign (name + irreversible channel choice incl. "password protected email") | all | `FE/components/dashboard/create/create-modal/CreateModal.tsx`, `BE/core/routes/campaign.routes.ts` | H | rebuild | |
| F-12 | Rename, delete (soft) campaign | all | `FE/components/dashboard/campaigns/Campaigns.tsx`, `BE/core/routes/campaign.routes.ts` | M | rebuild | |
| F-13 | Duplicate campaign (template only, "Copy of …") | all | `FE/components/dashboard/create/duplicate-campaign-modal/DuplicateCampaignModal.tsx`, `BE/*/routes/*-campaign.routes.ts` (`/duplicate`) | M | rebuild | |
| F-14 | Step-by-step create flow with progress pane; save draft / "finish this later" | all | `FE/components/common/progress-pane/ProgressPane.tsx`, `FE/components/dashboard/create/save-draft-modal/SaveDraftModal.tsx`, `FE/contexts/finish-later.modal.context.tsx`, `FE/classes/*Campaign.ts` | H | change | Auto-save drafts instead of a modal (UX-1 pain points). |
| F-15 | One-shot campaigns (a sent campaign cannot be re-sent; retry only errored/unsent) | all | `BE/*/routes/*-campaign.routes.ts` (`/retry`), `legacy/docs/sending.md` | H | rebuild | |

## 3. Message content

| ID | Feature | Channel | Legacy code path | Weight | Disposition | Notes |
|---|---|---|---|---|---|---|
| F-20 | Email template: from name, from address, subject, rich-text body, reply-to | email | `FE/components/dashboard/create/email/EmailTemplate.tsx`, `BE/email/routes/email-campaign.routes.ts`, `BE/email/services/email-template.service.ts` | H | rebuild | |
| F-21 | Rich-text editor: bold/italic/underline, colours, H1/H2/H4, align, nested lists, links (variables allowed), images by URL from allowed hosts, tables, Word paste | email | `FE/components/common/rich-text-editor/**` | H | change | draft-js is unmaintained (FE-1). Rebuild on a maintained editor; **enforce allowed image hosts on the server too** (today browser-only, FE-1). |
| F-21b | Image upload in the editor (not in legacy: legacy takes images by URL from allowed hosts only, so officers host them on go.gov.sg or file.go.gov.sg first) | email | none; nearest is the image control in `FE/components/common/rich-text-editor/**` (by URL) | M | new | Added by the human 2026-11-23 (D-159 (2)); backlog S-138. Pairs with F-22, which Postwoman also keeps as an in-app upload. |
| F-22 | Inline file attachment link (≤ 50 MB, public UUID link) | email | `FE/components/common/rich-text-editor/controls/InlineAttachmentControl.tsx`, `BE/core/routes/common-attachment.routes.ts`, `BE/core/middlewares/file-attachment.middleware.ts` | M | change | Keep the feature; add content-type checks and malware scanning (SA-1 §6, FE-1). |
| F-23 | Templating: `{{keyword}}` case-insensitive, `_url`/`_link` auto-link, `\n` → newline, per-channel HTML sanitisation | all | `legacy/shared/src/templating/*.ts` | H | rebuild | Byte-level parity required so existing templates render the same (FE-1). |
| F-24 | Email theme: agency logo toggle, `.gov.sg` masthead, preheader, footer + unsubscribe link | email | `legacy/shared/src/theme/index.ts`, `BE/email/services/email-template.service.ts` | H | rebuild | |
| F-25 | BCC me | email | `FE/components/dashboard/create/email/EmailTemplate.tsx`, `BE/core/routes/campaign.routes.ts` | L | change | Apply at send time, not baked in at upload (SA-1 §5.7). |
| F-26 | SMS template (plain text, warn > 1000, block > 1600 chars, segment + SGD cost estimate) | sms | `FE/components/dashboard/create/common/BodyTemplate/BodyTemplate.tsx`, `BE/sms/services/sms.service.ts` | H | **drop** (D-015) | |
| F-27 | Telegram template (warn > 3000, block > 4096) | telegram | same `BodyTemplate.tsx`, `BE/telegram/routes/telegram-campaign.routes.ts` | L | **drop** (D-010) | |
| F-28 | Password-protected email: Message A with `{{protectedlink}}`, Message B encrypted in the browser per recipient (PBKDF2 + AES-GCM), citizen unlock page `/p/:version/:id` | email | `FE/components/dashboard/create/email/ProtectedEmailRecipients.tsx`, `FE/services/protect-csv.service.ts`, `FE/services/crypto.service.ts`, `FE/components/protected/Protected.tsx`, `BE/core/services/protected.service.ts` | M | drop | Unlock page for already-sent `v1` links must keep working (byte-compatible). New campaigns: stronger KDF as `v2` (FE-1: only 4000 iterations). Password mechanism dropped (D-177); its replacement, Singpass-verified email, was removed too (D-241). Not rebuilt. |

## 4. Recipients

| ID | Feature | Channel | Legacy code path | Weight | Disposition | Notes |
|---|---|---|---|---|---|---|
| F-30 | CSV upload via presigned S3 + async processing with status polling; `recipient` column + template keywords required; sample CSV download | all | `FE/components/common/csv-upload/CsvUpload.tsx`, `FE/services/upload.service.ts`, `BE/core/services/upload.service.ts`, `BE/core/services/parse-csv.service.ts`, `BE/core/loaders/upload-queue.loader.ts` | H | change | Add pre-send recipient review: valid/invalid/duplicate counts, file and row caps (none today), validation at upload not at send (FE-1, UX-1). |
| F-31 | Duplicates not removed ("We do not remove duplicates") | all | `FE/components/dashboard/create/email/EmailRecipients.tsx` | H | change | Show duplicates and let the officer choose; default to de-duplicate. Behaviour change; logged in `decisions.md`. |
| F-32 | Recipient validation per channel (email, SG mobile pattern, Telegram number) | email, sms | `WK/email/...email.class.ts`, `BE/sms/...`, `legacy/shared/src/utils/` | H | rebuild | Same rules, run at upload. |
| F-33 | Protected-email recipients (`recipient,password` CSV, client-side validation and encryption) | email | `FE/components/dashboard/create/email/ProtectedEmailRecipients.tsx`, `FE/services/validate-csv.service.ts` | M | drop | Part of F-28; dropped with it (D-177, D-241). |

## 5. Credentials, test send, sending

| ID | Feature | Channel | Legacy code path | Weight | Disposition | Notes |
|---|---|---|---|---|---|---|
| F-40 | Test email before send | email | `FE/components/dashboard/create/email/EmailCredentials.tsx`, `BE/email/routes/email-campaign.routes.ts` (`/credentials`) | H | rebuild | |
| F-41 | Twilio credentials per agency: enter/save with label, validate by test SMS, reuse | sms | `FE/components/dashboard/create/sms/SMSCredentials.tsx`, `FE/components/dashboard/create/sms/TwilioCredentialsInput.tsx`, `BE/sms/routes/sms-settings.routes.ts`, `BE/core/services/credential.service.ts` | H | **drop** (D-015) | Secrets in AWS Secrets Manager (IE-1). |
| F-42 | Telegram bot credentials + bot webhook hosting | telegram | `FE/components/dashboard/create/telegram/TelegramCredentials.tsx`, `BE/telegram/services/telegram.service.ts`, `BE/telegram/middlewares/telegram.middleware.ts` | L | **drop** (D-010) | New credentials frozen since 12-09-2023 (`FE/constants.tsx`). |
| F-43 | Saved credentials management (list, verify, delete) | sms, telegram | `FE/components/dashboard/settings/credentials/Credentials.tsx`, `FE/components/dashboard/settings/add-credential-modal/AddCredentialModal.tsx`, `FE/components/dashboard/settings/verify-credential-modal/VerifyCredentialModal.tsx` | M | **drop** (D-015) | Deleting a label leaves the secret in Secrets Manager today; fix. |
| F-44 | Preview first recipient + send now | all | `FE/components/dashboard/create/*/…Send.tsx`, `BE/*/routes/*-campaign.routes.ts` (`/preview`, `/send`) | H | change | Confirm dialog must show name, channel, count, file (UX-1: generic "Are you absolutely sure?"); surface send errors (today swallowed). |
| F-45 | Send rate: email fixed 225/s; SMS officer-set (default 10/s, no max); Telegram ≤ 30/s; one campaign per credential at a time | email, sms, telegram | `FE/components/common/send-rate/SendRate.tsx`, `BE/sms/routes/sms-campaign.routes.ts`, `legacy/docs/sending.md` | M | **drop** (D-015) for SMS/Telegram; email rate becomes the account-wide SES limiter (D-028) | Email was fixed at 225/s in legacy. |
| F-46 | Schedule, reschedule, cancel scheduled campaign (returns to draft) | email, sms, telegram | `FE/components/dashboard/create/scheduling-modal/SchedulingModal.tsx`, `FE/components/common/CampaignScheduledInfo/CampaignScheduledInfo.tsx`, `BE/core/routes/campaign.routes.ts` (`/cancel`) | M | change | Show timezone (SGT); keep custom send rate on scheduled sends (today forced to 0). Built in P0 wave 2 (S-054, D-155 (2)): set from the send sheet in SGT, at most a year ahead; to edit, cancel and it returns to draft. |
| F-47 | Queue wait estimate when a credential is busy ("queued ahead, ~N min") | sms, telegram | `FE/components/common/progress-details/ProgressDetails.tsx` | L | **drop** (D-015) | |
| F-48 | Auto-halt on bounces (> 10 and > 10% hard bounces) | email | `WK/core/loaders/message-worker/*`, `legacy/docs/sending.md` | M | change | Keep the safety valve; give officers a next step instead of the "contact us" dead end (UX-1). Built in P0 wave 1 (S-057): halts at > 10 and > 5% (D-147 (5)), with next steps on the status page. |
| F-49 | Completion/halt notification email (scheduled or halted campaigns only) | all | `WK/core/loaders/message-worker/index.ts#finalize` | M | rebuild | |

## 6. Tracking and reports

| ID | Feature | Channel | Legacy code path | Weight | Disposition | Notes |
|---|---|---|---|---|---|---|
| F-50 | Live progress and stats (sent / error / unsent / invalid / delivered / unsubscribed), polled every 2 s | all | `FE/components/custom-hooks/use-poll-campaign-stats.ts`, `FE/components/common/progress-details/ProgressDetails.tsx`, `BE/*/routes/*-campaign.routes.ts` (`/stats`) | H | change | Fix the false "has been sent" state before first poll (UX-1). Built in P0 wave 2 (S-061): no Sent state before the first update; Failed counts only emails Postwoman tried to send, skipped rows sit in their own table (D-155 (3)). |
| F-51 | Retry / resume errored and unsent messages | all | `FE/components/common/progress-details/ProgressDetails.tsx`, `BE/*/routes/*-campaign.routes.ts` (`/retry`) | M | rebuild | |
| F-52 | Delivery report CSV export; expires 30 days after sending (redaction) | all | `FE/components/common/export-recipients/ExportRecipients.tsx`, `BE/core/middlewares/campaign.middleware.ts#isCampaignRedacted` | H | rebuild | 30-day retention is a data-protection rule; keep. Legacy reports are not ported (D-045). Built in P0 wave 1 (S-062): streamed CSV, plain-word statuses (D-149 (4)). |
| F-53 | Provider delivery callbacks: SES via SNS, SendGrid (fallback), Twilio, Telegram bot, WhatsApp | all | `BE/email/routes/email-callback.routes.ts`, `BE/email/utils/callback/parsers/ses.ts`, `BE/sms/routes/sms-callback.routes.ts`, `BE/telegram/routes/telegram-callback.routes.ts`, `BE/govsg/routes/govsg-callback.routes.ts` | H | change | Postwoman: SES events only, via SNS → SQS with no public callback endpoint (D-006); fix complaint → blacklist bug (`ses.ts:221-229`, FE-1). Twilio, Telegram, WhatsApp and SendGrid callbacks dropped (D-010, D-011, D-015). |
| F-54 | Email blacklist (hard bounces + complaints suppress future sends globally) | email | `BE/email/utils/callback/query.ts`, enqueue SQL in `BE/database/migrations/` | H | rebuild | Built in P0 wave 1 (S-063); test sends to a blacklisted address are refused (D-147 (3)). |

## 7. Citizen-facing

| ID | Feature | Channel | Legacy code path | Weight | Disposition | Notes |
|---|---|---|---|---|---|---|
| F-55 | Unsubscribe page with reason + "subscribe me back"; `List-Unsubscribe` header; HMAC links | email | `FE/components/unsubscribe/Unsubscribe.tsx`, `BE/core/routes/unsubscriber.routes.ts`, `BE/core/services/unsubscriber.service.ts` | H | change | Links in already-sent emails must keep working. **Today unsubscribing does not stop future sends** (only the blacklist does). Human direction (D-013): unsubscribe is per **mailing list** (new feature M-01) and stops future sends to that list; add RFC 8058 one-click. Built in P0 wave 1 (S-070): one-click, no-JS citizen page, officer scope until lists land (D-146, D-147). |
| F-56 | Weekly unsubscribe digest to officers ("use your judgment") | email | `legacy/sst/packages/functions/src/cron-jobs/unsub-digest/*` | M | change | Becomes a per-list unsubscribe digest (D-013). |
| F-57 | Telegram subscriber bot (`/start`, share contact, `/updatenumber`, `/help`) | telegram | `BE/telegram/utils/callback/handlers/*.ts`, `BE/telegram/services/telegram-callback.service.ts` | L | **drop** (D-010) | |
| F-58 | Public common-attachment download links | email | `BE/core/routes/common-attachment.routes.ts` | M | change | Links in sent emails must keep resolving; serve as download with safe content type. |

## 8. Channels with an uncertain future

| ID | Feature | Channel | Legacy code path | Weight | Disposition | Notes |
|---|---|---|---|---|---|---|
| F-60 | **Telegram channel** (campaigns, credentials, bot, subscribers) | telegram | `BE/telegram/**`, `WK/telegram/**`, `FE/components/dashboard/create/telegram/**` | L | **drop** (D-010) | New bot credentials frozen since 12-09-2023 (`FE/constants.tsx` `TELEGRAM_CREDENTIAL_BANNER_MESSAGE`, `TELEGRAM_DISABLE_NEW_CREDENTIALS`). Human chose to drop entirely: Telegram ends when legacy is switched off; agencies get notice (migration.md). Covers F-27, F-42, F-57 and the Telegram parts of F-43, F-45, F-47. |
| F-61 | **GovSG WhatsApp channel**: OGP templates (multilingual), single-recipient send, bulk CSV, call-verification passcode, per-message list + resend, inbound auto-reply, transactional API | govsg | `BE/govsg/**`, `FE/components/dashboard/create/govsg/**`, `legacy/shared/src/clients/whatsapp-client.class`, `legacy/shared/src/clients/flamingo-db-client.class` | M (flag-gated) | **drop** (D-011) | Built on the WhatsApp On-Premises API on self-hosted clients plus an external "Flamingo" DB. Human chose to drop entirely (not rebuilt later). Covers F-74. |
| F-62 | Demo campaigns (SMS/Telegram, Postman-owned credentials, 20 recipients, 3 per user) | sms, telegram | `FE/components/dashboard/demo/**`, `BE/core/services/campaign.service.ts#createDemoCampaign` | L | **drop** (D-012) | Retired 21 Aug 2025 (`FE/components/dashboard/demo/demo-bar/DemoBar.tsx`); backend already rejects new demos (`BE/core/routes/campaign.routes.ts`). Replace with a sandbox/test-send story. |

## 9. Programmatic API

| ID | Feature | Channel | Legacy code path | Weight | Disposition | Notes |
|---|---|---|---|---|---|---|
| F-70 | API keys: create (label + notification contacts, shown once), list (last 5), edit contacts, delete; 6-month expiry | email, sms | `FE/components/dashboard/settings/api-key/ApiKey.tsx`, `BE/core/routes/api-key.routes.ts`, `BE/core/services/credential.service.ts#generateApiKey` | H | change | Existing keys must keep working through migration (bcrypt with one global salt; FE-1). Legacy keys don't carry over (D-045, S-125). Built in P0 wave 2 (S-080) at Settings, API keys. |
| F-71 | API key expiry reminders (28/14/3/1 days) | email, sms | `legacy/sst/packages/functions/src/cron-jobs/api-key-expiry/*` | M | rebuild | |
| F-72 | Transactional email API (send, list, get; cc/bcc ≤ 49; attachments ≤ 10 MB with extension allowlist; classification; tag; disable_tracking; per-user rate limit) | email | `BE/email/routes/email-transactional.routes.ts`, `BE/email/services/email-transactional.service.ts`, `BE/core/services/file-extensions.service.ts` | H | rebuild | Request/response contract kept so agency integrations don't break. Add idempotency keys (FE-1). Built in P0 wave 2 (S-082). No attachments and no sending from an agency's own address until S-090 (D-155 (4), Q-A6); integrators must be told before cutover. |
| F-73 | Transactional SMS API (send with saved credential label, list, get) | sms | `BE/sms/routes/sms-transactional.routes.ts` | M | **drop** (D-015) | Add per-user/credential rate limit (none today). |
| F-74 | Transactional GovSG API | govsg | `BE/govsg/routes/govsg-transactional.routes.ts` | L | **drop** (D-011) | |
| F-75 | Campaign API via API key (create, upload, send for email/SMS/Telegram) | email, sms | `BE/core/routes/index.ts` (API key on campaign routes) | M | rebuild | Officers may depend on it (SA-1). |

## 10. Settings and branding

| ID | Feature | Channel | Legacy code path | Weight | Disposition | Notes |
|---|---|---|---|---|---|---|
| F-80 | Custom from address: list, verify (DKIM in SES + DNS), edit display name; " via Postman" suffix; adding is a FormSG request to OGP | email | `FE/components/dashboard/settings/custom-from-address/CustomFromAddress.tsx`, `BE/email/routes/email-settings.routes.ts`, `BE/email/services/custom-domain.service.ts` | M | change | Keep; add an admin flow for OGP ops instead of a manual FormSG + backend config step. |
| F-81 | Agency logo (from `domains → agencies`) | email | `BE/email/services/email-template.service.ts`, `legacy/shared/src/theme/index.ts` | M | rebuild | Upload today via a FormSG link. |
| F-82 | Settings shell (API keys, email, SMS, Telegram tabs) | all | `FE/components/dashboard/settings/Settings.tsx` | M | change | Tabs follow channel decisions. |

## 11. Communication and help

| ID | Feature | Channel | Legacy code path | Weight | Disposition | Notes |
|---|---|---|---|---|---|---|
| F-90 | Landing page (marketing copy, live "N messages sent" counter, guide/contact links) | all | `FE/components/landing/Landing.tsx`, `BE/core/routes/stats.routes.ts` | M | change | Simpler page; keep counter if cheap. |
| F-91 | Global info banner (env-driven, colour) | all | `FE/components/common/info-banner/InfoBanner.tsx`, `FE/config.ts` | M | rebuild | Used for downtime notices. Admin-set instead of an env var. |
| F-92 | In-app announcement modal (per-user dismissal) | all | `FE/components/dashboard/campaigns/announcement-modal/*`, `BE/core/routes/settings.routes.ts` (`/announcement-version`), `legacy/docs/creating-announcements.md` | L | change | Merge with F-91 into one admin-managed notice mechanism. |
| F-93 | Post-send FormSG feedback modal | email, sms, telegram | `FE/components/common/feedback-modal/FeedbackModal.tsx` | L | change | Opens even when the send failed (UX-1). Show only after a confirmed successful send. |
| F-94 | Navigation, guide, feature request, contact-us links | all | `FE/components/common/nav-bar/NavBar.tsx`, `FE/locales/en/messages.po` (`link.*`) | M | rebuild | |
| F-95 | Weekly redaction digest (reports expiring in 7–14 days) | all | `legacy/sst/packages/functions/src/cron-jobs/redaction-digest/*` | M | rebuild | Built in P0 wave 1 (D-149 (5)); kept in its own commit while its wave is open. |
| F-96 | Error page | all | `FE/components/error/Error.tsx` | L | rebuild | Also fix unknown dashboard routes rendering blank (`FE/components/dashboard/Dashboard.tsx`). |

## 12. Not carried over (not officer features)

| ID | Item | Legacy code path | Disposition | Why |
|---|---|---|---|---|
| F-97 | Developer test pages `/test/crypto`, `/test/template` (publicly routed in prod) | `FE/components/test-utils/*` | **drop** (D-012) | Developer tooling, exposed publicly with no gate. Template preview is covered by the editor preview. |
| F-98 | Analytics (GA, Sentry, Datadog RUM) | `FE/services/ga.service.ts`, `FE/index.tsx` | change | Observability choice belongs to infra-expert; officer-facing behaviour unaffected. |
| F-99 | English-only i18n catalogue used as a config store for URLs, allowed image hosts, default from address | `FE/locales/en/messages.po`, `FE/config.ts` | change | Move config out of the copy catalogue. |

Already dead in legacy (no decision needed): managed lists (`BE/database/migrations/20230710095720-remove-managed-list.js`),
`AddCustomFromAddressModal`, Telegram-specific upload endpoints, GovSG `getPreviewMessage`, force
stats refresh, `PUT /settings/demo`. Evidence: `notes/product-manager-frontend-survey.md` list 3 and
`notes/system-architect-legacy-survey.md` §7.

## 13. Gaps and new scope (not in legacy today)

| ID | Item | Evidence | Disposition |
|---|---|---|---|
| G-01 | Teams / shared campaigns / roles | Owner-only checks in `BE/core/middlewares/campaign.middleware.ts`; UX-1 | New scope, **post-MVP** (D-014). |
| M-01 | **Mailing lists**: officers keep named recipient lists; campaigns can target a list; citizens unsubscribe per list | Legacy had managed lists and removed them (`BE/database/migrations/20230710095720-remove-managed-list.js`) | New scope from the human (D-013). Open details in Q-008. Built in P0 wave 2 (S-042, S-043, D-155 (1)): add, replace all or remove members from a file or paste, each shown as a counted change before it saves. |
| G-02 | Admin console for OGP ops (whitelist, from addresses, logos, banners, flags) | Done by scripts and FormSG today (F-05, F-80, F-81, F-91) | New scope. |
| G-03 | Halt / pause a sending campaign | No UI; only "Halted" display (`FE/components/common/progress-details/ProgressDetails.tsx`); unused GA event `PAUSE_SENDING` | New scope, **in MVP** (D-022); officers cannot stop a wrong send today. Built in P0 wave 1 (S-055): Stop and Resume (D-147 (6)). |

## Summary by weight

- **H (must be in MVP unless the human says otherwise):** F-01, F-03, F-06, F-10, F-11, F-14, F-15,
  F-20, F-21, F-23, F-24, F-26, F-30, F-31, F-32, F-40, F-41, F-44, F-50, F-52, F-53, F-54, F-55,
  F-70, F-72.
- **Dropped (human-approved 2026-10-15):** F-60 Telegram (with F-27, F-42, F-57), F-61 GovSG
  WhatsApp (with F-74), F-62 demo campaigns, F-97 test pages.
- **Dropped later the same day:** SMS/Twilio (D-015): F-26, F-41, F-43, F-45, F-47, F-73 and the SMS parts of F-75; SendGrid fallback.
- **Postwoman channel:** email only, via Amazon SES.
- **Added:** officer "stop sending" (G-03, D-022) and mailing lists (M-01) are in MVP.
