# Legacy screen audit (UX-1)

Owner: ux-designer. Status: done (UX-1).
Source: `opengovsg/postmangovsg@a06cbe6` (see `decisions.md` D-005), read-only clone in `legacy/`.
All paths below are relative to `legacy/frontend/src/` unless written in full.

Scope: every route, screen and modal in the officer-facing frontend and the two citizen-facing
pages, with fields, validations and states, the step order of each channel's create flow, and the
places where officers get stuck or can make costly mistakes. This is a description of what exists,
not a design. Fixes go in `journeys.md` (UX-2).

No usage analytics were available. Anything about "how often" is inferred from code and copy.

---

## 1. Route map

From `App.tsx` and `components/dashboard/Dashboard.tsx`.

| Route | Auth | Component | Purpose |
|---|---|---|---|
| `/` | public | `components/landing/Landing.tsx` | Marketing page; redirects to `/campaigns` if signed in |
| `/login` | public | `components/login/Login.tsx` → `login-input/LoginInput.tsx` | Email OTP sign-in, optional one.gov.sg |
| `ONE_GOV_SG_START_PATH` | public | `components/login/OneGovSgStart.tsx` | Redirects to backend `/auth/one-gov-sg/login` |
| `ONE_GOV_SG_CALLBACK_PATH` | public | `Login.tsx` (callback branch in `LoginInput.tsx:111-138`) | Exchanges OIDC code, then `/campaigns` |
| `/p/:version/:id` | public (citizen) | `components/protected/Protected.tsx` | Password-protected email viewer |
| `/unsubscribe/:version` | public (citizen) | `components/unsubscribe/Unsubscribe.tsx` | Email unsubscribe with reason |
| `/test/crypto/*`, `/test/template/*` | public | `components/test-utils/*` | Developer tooling, not officer UI |
| `/campaigns` | signed in | `components/dashboard/campaigns/Campaigns.tsx` | Campaign list (home) |
| `/campaigns/:id/*` | signed in | `components/dashboard/create/Create.tsx` | Create flow (Draft) or detail/report (any other status) |
| `/settings/api` | signed in | `settings/api-key/ApiKey.tsx` | API keys |
| `/settings/email` | signed in, only if >1 from-address | `settings/custom-from-address/CustomFromAddress.tsx` | Custom from addresses |
| `/settings/sms` | signed in | `settings/credentials/Credentials.tsx` | Twilio credentials |
| `/settings/telegram` | signed in | `settings/credentials/Credentials.tsx` | Telegram bot credentials |
| anything else (signed in) | signed in | `components/error/Error.tsx` | "Page Not Found!" |

Global chrome on every signed-in page (`Dashboard.tsx`):
- `common/info-banner/InfoBanner.tsx`: env-configured banner text (`INFO_BANNER`, colour primary/warning/danger), sticks on scroll.
- `common/nav-bar/NavBar.tsx`: Campaigns, Create (opens Create modal from any page), Guide (external), Settings, Feature Request (external), Contact Us (external), signed-in email, Sign out.
- `login/OneGovSgLogoutToast.tsx`: 6 s toast after sign-out of a one.gov.sg session, "To log out from one.gov.sg, visit https://one.gov.sg".

There is **no team, role, workspace or shared-ownership concept anywhere in the frontend** (grep for
`team|role|workspace|admin` outside tests finds only copy strings in `services/upload.service.ts:82`,
`CustomFromAddress.tsx:117` and `CreateUpdateModal.tsx:143`). Every campaign, credential and API key
belongs to one signed-in email. "Manage teams" in UX-2 is net-new scope.

---

## 2. Campaign status model

Defined in `classes/Campaign.ts`.

| Status | How the frontend derives it | Where it renders |
|---|---|---|
| Draft | No job, or no job in a sending state (`getStatus`, `Campaign.ts:91-113`) | `*Create.tsx` step flow with `ProgressPane` |
| Scheduled | Jobs exist and every job's `visible_at` is in the future (`Campaign.ts:100-106`) | `*Detail.tsx` → `common/CampaignScheduledInfo/CampaignScheduledInfo.tsx` + `common/schedule-details/ScheduleDetails.tsx` |
| Sending | Job status in READY/ENQUEUED/SENDING/SENT/STOPPED and not all future | `*Detail.tsx` header "Your campaign is being sent out now!" or "Other campaigns are queued ahead" (if `waitTime`) + `ProgressDetails` |
| Sent | Job status LOGGED | `*Detail.tsx` header "Your campaign has been sent!" + `ProgressDetails` |
| Halted | `input.halted` true (`Campaign.ts:62-64`) | `ProgressDetails` title "Halted" + "Too many of your emails bounced. Contact us" (`ProgressDetails.tsx:50-63`) |

Note the code's own warning: `// TODO: frontend and backend are misaligned in how they determine if a
campaign has been sent` (`Campaign.ts:94`). The status the officer sees is computed in the browser.

`StatusFilter` on the list offers only Draft, Sent, Scheduled (`Campaign.ts:18-22`). An officer cannot
filter for Sending or Halted campaigns.

Detail pages poll stats every 2 s until Sent (`components/custom-hooks/use-poll-campaign-stats.ts:23-46`).
Scheduled campaigns load once and stop polling.

---

## 3. Screens

Template per screen: entry, fields and validation, states, actions, notes.

### 3.1 Landing — `components/landing/Landing.tsx`
- Entry: `/` when signed out.
- Content: hero "Reach out to citizens in minutes", live "N messages sent" counter (`getLandingStats`), Sign in, "Need help? Talk to us", agency logos (MOH, MOM, MOE), channel blurbs (Email incl. password-protected, SMS, Telegram; no WhatsApp), "Why use Postman?", testimonial, footer (Guide, Contribute, Privacy, Terms, Report Vulnerability).
- States: counter hidden until stats load (`sentMessages !== '0'`). IE11 fallback image instead of Lottie.
- Sub-components: `landing/banner/Banner.tsx` (gov.sg masthead), `landing/nav-bar/Navbar.tsx`.

### 3.2 Login — `components/login/login-input/LoginInput.tsx`, `LoginTemplate.tsx`
- Fields: email (`type=email`, placeholder "e.g. postman@agency.gov.sg", button disabled if empty); then OTP (text, button disabled if empty).
- Validation: server-side only. Mapped errors in `services/auth.service.ts:24-25`: 400 "Invalid OTP format, enter an 8-character code", 401 "Invalid OTP".
- States: idle, "Sending OTP...", OTP entry, "Verifying OTP...", "Resend?" enabled after 30 s (`RESEND_WAIT_TIME`, line 41) with no visible countdown, "Resending OTP...", error modal "Unable to sign in" (`ConfirmModal` with failure image), one.gov.sg callback spinner.
- Actions: Get OTP, Sign In, Resend, "Log in with one.gov.sg" (if `ONE_GOV_SG_ENABLED`).
- No "change email" link once the OTP is sent; officer must reload.

### 3.3 Campaigns list (home) — `components/dashboard/campaigns/Campaigns.tsx`
- Title "Welcome, {name}" where name is derived from the email local part (`getNameFromEmail`, line 109).
- Primary action: "Create new campaign" → Create modal.
- Table columns: Mode (channel icon + lock icon if password-protected; header is a channel filter dropdown), Name (link; inline rename input when renaming), Created At (sortable), Sent At (sortable; blank for drafts and future-scheduled), Status (filter dropdown: All/Draft/Sent/Scheduled), Actions (`actions-button/ActionsButton.tsx`).
- Search: "Search for a campaign", debounced 300 ms, name only.
- Pagination: 10 per page (`common/pagination/Pagination.tsx`).
- Sub-title: "{n} past campaigns" (includes drafts and scheduled, line 631).
- States:
  - Loading: spinner until first fetch.
  - Empty (new user): "We are excited to have you here! There are 3 channels for you to try: Email, SMS and Telegram. Email is always free and no set up is required." (lines 555-570).
  - No match: "Sorry, no matches found. Search a new word or go back to campaign list" (lines 587-610).
  - Demo bar: "We have stopped supporting Demo Campaigns as of 21 Aug 2025" (`demo/demo-bar/DemoBar.tsx:22-23`), shown if user setting `demo.isDisplayed`.
  - Announcement modal on first visit after a new announcement version (`announcement-modal/AnnouncementModal.tsx`; current copy in `locales/en/messages.po:93-118` is a WhatsApp interest survey).
- Row actions (`ActionsButton.tsx`):
  - Duplicate (split button, left half) → Duplicate modal, or Create Demo modal for demo campaigns; disabled when demo quota is 0.
  - Menu (chevron): "Reschedule or cancel" (Scheduled only, navigates to detail), Report (export, or "Report expired" if `redacted`), Rename, Delete (always shown, any status).
- Delete confirm: "Are you absolutely sure? Deleting a campaign is irreversible." Buttons Yes / Cancel (lines 180-197). Campaign name not shown.
- Rename: inline text input with a tick button; no cancel, no empty-name check (lines 199-212, 372-390).

### 3.4 Create flow container — `components/dashboard/create/Create.tsx`
- Validates `:id` is a positive integer, else `Error` page; fetch failure also shows `Error`.
- Title bar: campaign name + "Finish this later" (Draft) or "Back to campaigns" (other). For WhatsApp non-draft: tabs Report / Messages (`common/CampaignHeaderTabs/CampaignHeaderTabs.tsx`).
- "Finish this later" opens `save-draft-modal/SaveDraftModal.tsx` only if the current step registered one (message step); otherwise navigates straight to `/campaigns`.
- Demo campaigns show `demo/demo-info-banner/DemoInfoBanner.tsx` "DEMO: This demo campaign will be sent to a maximum of 20 recipients."
- Left rail `common/progress-pane/ProgressPane.tsx`: numbered steps; a step is clickable only if `index <= progress` and the CSV is not processing. While a CSV is processing the officer is forced onto the Upload step.
- Non-draft campaigns render `*Detail.tsx` instead of the steps.

### 3.5 Channel create flows: step order

| Channel | Step 1 | Step 2 | Step 3 | Step 4 | File |
|---|---|---|---|---|---|
| Email | Create message (`EmailTemplate`) | Upload recipients (`EmailRecipients`) | Send test message (`EmailCredentials`) | Preview and send (`EmailSend`) | `create/email/EmailCreate.tsx:18-23` |
| Password-protected email | Create message A (`EmailTemplate`, protect mode) | Message B + upload (`ProtectedEmailRecipients`) | Send test message | Preview and send | `EmailCreate.tsx:42-45` |
| SMS | Create message (`common/BodyTemplate`) | Upload recipients (`SMSRecipients`) | Insert credentials + test SMS (`SMSCredentials`) | Preview and send (`SMSSend`) | `create/sms/SMSCreate.tsx:23-28` |
| Telegram | Create message (`BodyTemplate`) | Upload recipients (`TelegramRecipients`) | Insert credentials (`TelegramCredentials`), optional test | Preview and send (`TelegramSend`) | `create/telegram/TelegramCreate.tsx:25-30` |
| Gov.sg WhatsApp (experimental users only) | Pick a template (`GovsgPickTemplate`) | Upload recipients and send (`GovsgRecipients`) or Add recipient and send (`GovsgSingleRecipient`) | — | — | `create/govsg/GovsgCreate.tsx:16` |

Gating between steps:
- Email step 1 → 2: Next disabled unless from name, from address, subject and body are filled (`EmailTemplate.tsx:414-417`). Next saves the template.
- SMS/Telegram step 1 → 2: Next disabled if body empty or over the hard limit (`BodyTemplate.tsx:200-203`).
- Step 2 → 3: Next disabled until `numRecipients > 0` and not processing.
- Email step 3 → 4: Next disabled until one test email has succeeded (`hasCredential`, `EmailCredentials.tsx:92-96`).
- SMS step 3 → 4: Next only appears after credentials validate via a test SMS.
- Telegram step 3 → 4: Next appears after "Validate credentials" succeeds; the test message is optional.

### 3.6 Create campaign modal — `create/create-modal/CreateModal.tsx`
- Entry: "Create new campaign" on list, "Create" in nav bar (from any page, `NavBar.tsx:29-31`).
- Fields: campaign name (required; button disabled if empty, no other validation); channel radio: Email (default), Password Protected Email, SMS, Telegram, Gov.sg WhatsApp (only if `experimentalData.GOVSG`). Each selected radio shows a one-line hint and "Learn more" link.
- Copy: "Choosing a channel is irreversible for a given campaign." (lines 75-77)
- States: idle, server error in `ErrorBlock`. No loading state on the button.
- Note: Telegram is offered even though new Telegram credentials cannot be added (see 3.12).

### 3.7 Email — Step 1 Create message — `create/email/EmailTemplate.tsx`
- From: sender name text input (placeholder "e.g. Ministry of Health"), with a "via Postman" badge when the name differs from the verified name (`mailVia`, lines 212-232); from address dropdown (disabled if only the default `info@mail.postman.gov.sg` exists); "BCC to me" checkbox (saves immediately with optimistic update, lines 234-246, unlike every other field which saves on Next).
- Email subject: single-row highlighted text area, "Keep it short, specific and personalised. Try to use less than 10 words." Keywords in `{{ }}` are highlighted.
- Logo: toggle show/hide if the agency has a logo, else info block "Your agency's logo has not been uploaded... fill up this form". Note "Logos may not be visible in government email inboxes."
- Message: rich text editor (`common/rich-text-editor/RichTextEditor.tsx`: bold/italic/underline, colour, Normal/H1/H2/H4, alignment, lists to depth 4, links, images, tables, inline attachments). Guidance on `{{ keyword }}` matching CSV headers and a suggested signature. Placeholder sample from MOH.
- Protected mode ("Message A"): instructions for `{{ recipient }}` (optional) and `{{ protectedlink }}` (required).
- Replies: reply-to text input, "If left blank, replies will be directed to {officer email}". No client-side email validation.
- States: idle; server error `ErrorBlock` below Next (e.g. "Error saving template" or backend message).

### 3.8 Email — Step 2 Upload recipients — `create/email/EmailRecipients.tsx`, `common/csv-upload/CsvUpload.tsx`
- Instructions: "Only CSV format files are allowed. If you have an Excel file... Save As > CSV". Required columns: `recipient`, (protected) `password`, and every template keyword.
- Warning (only before the first upload, `!csvFilename`): "We do not remove duplicates... Learn how from our guide." (lines 183-198)
- Actions: Upload File (`common/file-input/FileInput.tsx`, `accept=.csv`), or "Download a sample .csv file" (`common/sample-csv/SampleCsv.tsx`, headers from template params, one row filled with `abc`).
- States:
  - Uploading: button "Uploading" with spinner.
  - Processing: "{filename} is being processed. You may leave this page and check back later." Poll every 2 s.
  - CSV error: `ErrorBlock` titled with the filename, dismissible (dismiss also deletes the stored error).
  - Upload error: e.g. "Please make sure you are uploading a file in CSV format." or "Please try again. Error uploading file. Please contact the Postman team if this problem persists." (`services/upload.service.ts:82,195-197`).
  - Done: Summary block "{n} recipients" + filename, then "Message preview" of the **first row only** (`EmailPreviewBlock`).
- Re-upload replaces the list; there is no recipient table, no invalid-row count and no duplicate count before sending.

### 3.9 Password-protected email — Step 2 — `create/email/ProtectedEmailRecipients.tsx`
Internal phases READY → VALIDATING → PREVIEW → UPLOADING → PROCESSING → DONE (lines 37-44).
- READY: "Message B" rich text editor (content behind the password), "Remove empty lines" checkbox, then the CSV upload block (upload disabled until Message B has content).
- Warning copy: "For security reasons, we do not store password protected messages. You will lose the content below if you refresh your tab or go back to Step 1 to edit." (lines 163-166)
- VALIDATING: CSV parsed and encrypted **in the browser** (`services/validate-csv.service.ts`); errors "Missing params: ...", "Invalid recipient", or a preview-generation error (lines 76-78, 130-133).
- PREVIEW: "Confirm password protected message", recipients count + filename, rendered Message B for row 1, Previous / Confirm ("Protecting Messages" spinner while uploading).
- DONE: Upload summary, "Edit Message" (back to READY; must re-upload) and Next.
- Finish later shows "Draft cannot be saved. Drafts for encrypted messages are not saved." (`SaveDraftModal.tsx:45-50`).

### 3.10 Email — Step 3 Send test message — `create/email/EmailCredentials.tsx`, `EmailValidationInput.tsx`
- Field: email (`validator/isEmail`; button "Send test email" disabled until valid). Loading "Sending...".
- Protected mode adds an explanation of unlocking the test with a CSV password.
- Success: "Email credentials have been validated. You may continue to send test messages." (lines 84-85)
- Error: `ErrorBlock` ("Send preview message failed" or backend message).
- Test email goes to any address the officer types; nothing tells them which recipient row's data was used.

### 3.11 SMS — Step 1 Create message — `create/common/BodyTemplate/BodyTemplate.tsx`
- Field: message text area with keyword highlighting; example "Reminder: Dear {{ name }}...". Note "Recipient (mobile number) is a required column".
- Live meter: "This SMS will cost approximately SGD x.xxxx... {chars} characters | {segments} message segment(s) | {encoding} encoding" (lines 24-54), using `costPerMessage` or fallback SGD 0.0553.
- Limits: warn over 1000 chars, block over 1600 (`services/sms.service.ts:7-8`). Copy explains both.
- The cost is per message for the template only; the send step never shows a total (segments x recipients).

### 3.12 Telegram — Step 1 Create message — same `BodyTemplate.tsx`
- Character count only. Warn over 3000, block over 4096 (`services/telegram.service.ts:6-7`).
- Page-wide warning banner on every Telegram campaign: "Postman no longer supports the addition of new Telegram credentials as of 12-09-2023" (`constants.tsx:1-2`, `TelegramCreate.tsx:68-71`).

### 3.13 SMS / Telegram / WhatsApp — Step 2 Upload recipients — `SMSRecipients.tsx`, `TelegramRecipients.tsx`, `GovsgRecipients.tsx`
Same pattern as 3.8, with:
- `recipient` column of mobile numbers; sample CSV uses `81234567`.
- Demo campaigns: "Limited to 20 recipients... Only the first 20 rows in your CSV file will be taken." (silent truncation).
- WhatsApp: sample CSV adds `language` column (default `English`) if the template has languages; drops `passcode` (generated).
- WhatsApp step 2 is also the send step: "Send campaign now" sits on this page (`GovsgRecipients.tsx:230-237`). No test send and no scheduling for WhatsApp.

### 3.14 SMS — Step 3 Insert credentials — `create/sms/SMSCredentials.tsx`, `TwilioCredentialsInput.tsx`, `SMSValidationInput.tsx`
- Two modes: select stored credential (dropdown, defaults to first label) or "Input credentials manually".
- Manual fields: credential name (`common/cred-label-input/CredLabelInput.tsx`, inline error "Please enter a credential name"), Account SID, API Key SID, API Secret, Messaging Service ID; each label links to a guide. All required; no format checks. Secret is a plain text input, not masked.
- Validate by test send: mobile number matching `^\+?\d+$` (`SMSValidationInput.tsx:14-16`), "Send test SMS".
- Already validated: "Your current credentials have already been validated. Entering new credentials will overwrite the previous validated one. This action is irreversible." with "Enter new credentials".
- Demo: only `Postman_SMS_Demo`, dropdown and manual entry disabled.
- The step never says which credential label is attached once validated.

### 3.15 Telegram — Step 3 Insert credentials — `create/telegram/TelegramCredentials.tsx`
- Select stored bot (dropdown) or "Add new credentials" (label + "Telegram Bot Token"), then "Validate credentials" (no test message needed to validate).
- After validation: "Optional: Send a test message" to a phone number that must already be subscribed to the bot.
- Contradiction: "Add new credentials" is still offered (lines 247-253) under the banner saying new credentials are no longer supported.

### 3.16 Step 4 Preview and send — `EmailSend.tsx`, `SMSSend.tsx`, `TelegramSend.tsx`
- Header "Your campaign is ready to be sent!"
- Shows: "Number of recipients" (bare number), "Message" preview (first row; Email shows From/Subject/Body/Replies).
- SMS/Telegram: collapsible "Send rate (optional)" (`common/send-rate/SendRate.tsx`): digits only, max 3 chars; SMS default 10/s, Telegram 30/s.
- Actions: "Send campaign now" and "Schedule for later".
- Send confirm (`common/confirm-modal/ConfirmModal.tsx`): "Are you absolutely sure? Sending out a campaign is irreversible." / "Confirm send now". On confirm, the modal is replaced by a FormSG feedback iframe (`common/feedback-modal/FeedbackModal.tsx`, `ConfirmModal.tsx:53-65`).

### 3.17 Schedule modal — `create/scheduling-modal/SchedulingModal.tsx`
- Title 'Schedule your campaign "{name}"'. Native `<input type=date>` (min today, max 2999-12-31) and `<input type=time>`.
- Validation: both required and in the future; inline "Select a **future time** to schedule your campaign." Button disabled otherwise.
- On API error: `window.location.reload()` (lines 48-50), no message.
- Reschedule reuses this modal from `CampaignScheduledInfo`.

### 3.18 Scheduled detail — `common/CampaignScheduledInfo/CampaignScheduledInfo.tsx`
- "Your campaign has been scheduled! ...to be sent on {LLL date}." Note larger campaigns take time.
- Actions: "Cancel scheduling" → `cancel-scheduling-modal/CancelSchedulingModal.tsx` ("Cancel Scheduling? Your campaign will be saved as a draft", single "Cancel scheduling" button), "Reschedule Campaign".
- Table: Scheduled date, Total messages, Status "Scheduled" (`ScheduleDetails.tsx`).

### 3.19 Sending / Sent / Halted detail — `EmailDetail.tsx`, `SMSDetail.tsx`, `TelegramDetail.tsx`, `GovsgDetail.tsx`, `common/progress-details/ProgressDetails.tsx`
- Header variants: queued ("Other campaigns are queued ahead of this campaign. ...start in approximately N minutes"), sending, sent (with retry/export explanation).
- Template preview, then summary table (Sent date, Total messages, Status), progress title (Progress / Sending completed / Halted), progress bar (`numRecipients - unsent` of `numRecipients`).
- "Retry/Resume sending" button whenever `error > 0 || unsent > 0` (`ProgressDetails.tsx:66-73`), which includes normal in-progress sending.
- Export (`common/export-recipients/ExportRecipients.tsx`): "Delivery report will expire 30 days after sending is completed." Button states Unavailable (while sending) / Loading (first 60 s after status change) / Exporting / Ready; explanation only in a `title` tooltip. CSV generated client-side with a 2-line disclaimer; email columns recipient, status, unsubscribeReason, errorCode, updatedAt. Redacted: "Delivery report has expired and is no longer available for download."
- Stats table: Error (Could not be sent), Unsent (In the queue), Sent, Delivered (WhatsApp only), Invalid (Recipient does not exist), Unsubscribers (email only). Email adds "Remove unsubscribers from your recipient list" notice.
- "Stats last retrieved on {date}" when Sent.
- Demo SMS/Telegram: `demo/completed-demo-modal/CompletedDemoModal.tsx` pops on Sent.
- Error code copy in `locales/en/messages.po:145-188` (hard/soft bounce, blacklist, complaint, invalid format, Telegram blocked / not subscribed).

### 3.20 Gov.sg WhatsApp screens — `create/govsg/*`
- Pick template (`GovsgPickTemplate.tsx`): radio list of templates sorted by name, each with a read-only preview and language chips (`common/ChipGroup/LanguageChipGroup.tsx`); "More templates coming soon..."; then "How many people to send to": One recipient / Many recipients (CSV). Loading spinner; errors "No templates available. Please contact your administrator..." or "Something went wrong while loading the available templates."
- Single recipient (`GovsgSingleRecipient.tsx`): Recipient Mobile Number (validated on send: `^(8|9)\d{7}$` or `^\+\d+$`, error "Invalid recipient. Phone number must be a Singapore one or include country code with a leading + sign"), Language radio, one text field per template param with a display name, live preview with unfilled params highlighted; "Send campaign now" disabled until all fields filled.
- Messages tab (`GovsgMessages.tsx`): searchable ("by recipient name or mobile number"), paginated table: Recipient name, mobile, message data (pretty JSON), passcode (if any), status, sent, sent by, Resend. Resend confirm names the person: 'Resend message to {name} ({mobile})?' (lines 96-106). Empty: "There are no messages."

### 3.21 Duplicate campaign modal — `create/duplicate-campaign-modal/DuplicateCampaignModal.tsx`
- Name prefilled "Copy of {name}" (not doubled). Channel radios shown but all disabled. "Duplicate campaign" → opens the new draft.
- What is copied (template, recipients, credentials) is not stated anywhere in the UI.

### 3.22 Save draft modal — `create/save-draft-modal/SaveDraftModal.tsx`
- Saveable: "Would you like to save your draft?" Save draft / Skip saving draft. On save error the button becomes "Edit draft".
- Protected: "Draft cannot be saved" / "Back to campaigns".

### 3.23 Settings — `components/dashboard/settings/Settings.tsx`
- Title "Settings", Telegram warning banner on every settings page, side nav (`common/side-nav/SideNav.tsx`): API Keys, Email (only if custom from-addresses exist), SMS, Telegram. Default route `/settings/api`.
- Loading spinner. Empty state if no key, no creds and no custom from: "There's nothing to show yet!" with "Add credentials" and "Generate API key".

#### API keys — `settings/api-key/ApiKey.tsx`, `CreateUpdateModal.tsx`, `CopyModal.tsx`, `add-api-key-modal/AddApiKeyModal.tsx`
- Table: Key Label, Last 5 Digits, Contacts, Expires At, edit / delete icon buttons. No empty-state copy when the list is empty (only help text).
- Create: Key Label (required; "permanent and cannot be changed"), Contact Emails (1+, regex-validated, de-duplicated, add/remove rows). Errors auto-hide after 5 s (`CreateUpdateModal.tsx:23-29`).
- Copy modal: "Your API key has been successfully created", copy button ("Copied" for 3 s), "will only be shown once".
- Update: label disabled, contacts editable.
- Delete: 'Are you sure you want to delete API key "{label}"?' with rotation advice. Good pattern.

#### Email from addresses — `settings/custom-from-address/CustomFromAddress.tsx` and modals
- No custom address: explanation, "Fill in request form" (FormSG), "Check verification status". Manual process, "Wait for us to contact you within 5 working days".
- With addresses: table of labels with Verify (send test email) and Update display name (disabled on last row).
- `verify-custom-from-address-modal/VerifyCustomFromAddressModal.tsx`: email input → success "We sent your message from {label}. Check your inbox" or failure.
- `update-custom-from-address-modal/UpdateCustomFromAddressModal.tsx`: display name (letters, numbers, spaces, dashes, underscores; validated on blur) + recipient email.
- `add-custom-from-address-modal/AddCustomFromAddressModal.tsx`: wrapper around `CustomFromAddress`; no caller found in the routes above.

#### SMS / Telegram credentials — `settings/credentials/Credentials.tsx`, `add-credential-modal/AddCredentialModal.tsx`, `verify-credential-modal/VerifyCredentialModal.tsx`
- Table of labels with Verify and Delete icons. Empty: "There's nothing to show yet!"
- Add (steps SelectType → Input → Validate → Success / Failure): pick SMS or Telegram; label + Twilio fields or bot token; SMS validates by test SMS; Telegram stores token first, then "Subscribe to your bot, then validate credentials" with test number. Failure offers "Edit Credentials" or "Try again".
- Verify: test number → "Your credentials are working well." / "Sorry, something went wrong."
- Delete: "Confirm deletion of {label}? This cannot be undone."
- No indication of which campaigns use a credential, when it was last verified, or who added it.

### 3.24 Demo campaigns (retired) — `components/dashboard/demo/*`
- `create-demo-modal/CreateDemoModal.tsx`: auto-named, SMS or Telegram, "You have N/3 ... demo campaigns left", "Watch the video", "Create demo campaign".
- `demo-video-modal/DemoVideoModal.tsx`: video player, walkthrough link, Dismiss / create.
- `completed-demo-modal/CompletedDemoModal.tsx`, `demo-info-banner/DemoInfoBanner.tsx`, `demo-bar/DemoBar.tsx` (retirement notice).
- Still reachable through Duplicate on an old demo campaign (`ActionsButton.tsx:110-121`).

### 3.25 Citizen pages
- Protected email viewer (`components/protected/Protected.tsx`): "You've got mail", password input (masked), "Access Mail" / "Decrypting your mail", inline error. After unlock: "ONLY trust links that ends with .gov.sg and do not circulate the link to this page with anyone.", decrypted HTML (`common/protected-preview/ProtectedPreview.tsx`), "Delivered by Postman".
- Unsubscribe (`components/unsubscribe/Unsubscribe.tsx`): "Let us know your reason" radios (4 reasons + Other with free text, required); "Proceed to unsubscribe"; success "Unsubscribe request successful... Subscribe me back"; "Excellent choice!" after resubscribe; error "Invalid unsubscribe request" / "Something went wrong. Please try again". `version === 'test'` (from a test email) skips the API and fakes success.

### 3.26 Error page — `components/error/Error.tsx`
- "Page Not Found!" / "The link you followed may be broken, or the page may not exist." "Go back to previous page" / "Go to dashboard". Also used for any campaign that fails to load (including network errors and campaigns you don't own), so a transient failure looks like a missing campaign.

### 3.27 Minor and internal pieces (listed for completeness)

| Piece | Path | Note |
|---|---|---|
| Announcement modals | `dashboard/campaigns/announcement-modal/{GraphicAnnouncementModal,VideoAnnouncementModal,AnnouncementModalOptions}.tsx` | Config-driven image or video, primary/secondary button |
| Feedback modal | `common/feedback-modal/FeedbackModal.tsx` | FormSG iframe after every send/schedule confirm |
| Generic modal shell | `common/modal/Modal.tsx` | Background click and close button; title optional |
| Preview blocks | `common/preview-block/PreviewBlock.tsx`, `common/email-preview-block/EmailPreviewBlock.tsx` | "Loading preview..." when empty; body rendered as HTML |
| Status text | `common/StatusIconText/StatusIconText.tsx`, `common/StyledText/{PasscodeBadge,PrettyJson}.tsx` | WhatsApp messages table |
| Blocks | `common/{error-block,warning-block,info-block,detail-block,message-block,banner}/*` | Inline feedback surfaces |
| Inputs | `common/{text-input,text-area,text-input-with-button,checkbox,toggle-switch,dropdown,Radio,ChipGroup,cred-label-input}/*` | Form controls |
| Buttons | `common/{primary-button,text-button,next-button,action-button,close-button,button-group}/*`, `action-button/ResendButton.tsx` | |
| Layout | `common/{title-bar,step-header,step-section,body-wrapper,side-nav,pagination,progress-bar,tooltip,LoadingSpinner}/*` | |
| Dev tooling | `components/test-utils/{CryptoTest,TemplateTest}.tsx` | Public `/test/*` routes; not officer UI |
| Visual tokens | `styles/base/_colours.scss` etc. | Primary blue `#2c2cdc`, success teal `#007c8f`, error `#e75760`, warning `#fbdd75` |

---

## 4. Pain points

Ordered by cost of the mistake. Each has evidence from code or copy.

### 4.1 Wrong recipients

1. **The send confirmation says nothing about who will receive it.** Every channel uses the same "Are you absolutely sure? Sending out a campaign is irreversible." with no campaign name, channel, recipient count or file name (`EmailSend.tsx:67-78`, `SMSSend.tsx:61-72`, `TelegramSend.tsx:61-72`, `GovsgRecipients.tsx:157-167`, `GovsgSingleRecipient.tsx:122-130`). The same wording is used for deleting a campaign (`Campaigns.tsx:184-192`), so it becomes noise. The WhatsApp Resend confirm (`GovsgMessages.tsx:99`) shows the better pattern: it names the person.
2. **Duplicates are not removed, and the warning disappears after the first upload** (`EmailRecipients.tsx:183-198` and the same in SMS/Telegram/WhatsApp). On re-upload there is no warning and no duplicate count.
3. **No recipient review before sending.** The officer sees only "{n} recipients" and a file name (`CsvUpload.tsx:31-47`). Invalid or blacklisted addresses surface only after sending, as "Invalid" in the stats table (`ProgressDetails.tsx:207-216`).
4. **Preview shows only the first row, unlabelled** (`EmailRecipients.tsx:227-238`, send-step previews). An officer cannot spot that row 200 has a blank `{{ name }}`.
5. **Demo campaigns silently drop rows after 20** (`SMSRecipients.tsx:192-199`). Retired feature, but still reachable through Duplicate.
6. **Excel conversion is left to the officer** ("File > Save As > CSV", `EmailRecipients.tsx:164-167`). A common source of wrong encoding and stray columns.

### 4.2 Wrong content

7. **Password-protected Message B is lost on refresh or going back to step 1** (`ProtectedEmailRecipients.tsx:163-166`), and "Finish this later" cannot save it (`SaveDraftModal.tsx:45-50`). A long sensitive message can vanish with one click.
8. **Test send is inconsistent across channels**: required for Email (`EmailCredentials.tsx:92-96`), required and doubling as credential validation for SMS (`SMSCredentials.tsx:200-215`), optional for Telegram (`TelegramCredentials.tsx:346`), absent for WhatsApp. The Email copy says "Email credentials have been validated" (`EmailCredentials.tsx:84-85`), a concept officers never configured.
9. **SMS cost is shown per message, never in total** (`BodyTemplate.tsx:36-52`). Nothing on the send step says "about SGD X for N recipients".
10. **Send rate is ignored when scheduling.** `SchedulingModal.tsx:37-43` always passes `sendRate: 0`, while the send-rate field sits right above the "Schedule for later" button (`SMSSend.tsx:94-115`).
11. **Two save models on one page.** "BCC to me" saves instantly (`EmailTemplate.tsx:234-246`); every other field saves only on Next. Navigating via the step rail does not save.
12. **Keyword mismatches are found late.** The template and CSV are checked only after upload (backend `csvError`), and for protected email only in the browser at validate time (`validate-csv.service.ts:130-133`).

### 4.3 Unclear send state

13. **"Your campaign has been sent!" flashes for a campaign that is still sending.** Stats start empty (`use-poll-campaign-stats.ts:10`) so the header falls through to the Sent branch (`EmailDetail.tsx:67-79`, same in SMS/Telegram/WhatsApp detail) until the first poll returns. This is the first thing the officer sees after confirming send.
14. **Send errors are swallowed.** `onModalConfirm` calls `void confirmSendCampaign(...)` (`EmailSend.tsx:58-65`, `SMSSend.tsx:52-59`, `TelegramSend.tsx:52-59`, `GovsgRecipients.tsx:148-156`), so `ConfirmModal` never sees a failure and moves on to the feedback form. `GovsgSingleRecipient.tsx:101-109` catches and only logs to the console. A failed send can look like a successful one.
15. **The feedback form interrupts the most important moment.** Right after "Confirm send now" the modal turns into a FormSG iframe (`ConfirmModal.tsx:53-58`) instead of showing that sending started.
16. **"Retry/Resume sending" is shown during normal sending** (`ProgressDetails.tsx:66-73`, condition `!isComplete`), which invites double-clicking a scary button with no explanation.
17. **Halted is a dead end**: "Too many of your emails bounced. Contact us for details." (`ProgressDetails.tsx:50-63`), no reason, no next step, and the list filter cannot find Halted or Sending campaigns (`Campaign.ts:18-22`).
18. **Status is computed in the browser and the code admits it can disagree with the backend** (`Campaign.ts:94`).
19. **Scheduling has no timezone and fails silently.** The time is the browser's local time with no "SGT" label; an API error reloads the page (`SchedulingModal.tsx:48-50`). The prefilled values use `moment().format('yyyy-M-DD')` and `toLocaleTimeString()` (lines 21-26, 97), which do not match the `YYYY-MM-DD` / `HH:mm` formats native date and time inputs expect, so reschedule may open blank and the `min` date may not apply.
20. **Delivery report availability is explained only in a hover tooltip** (`ExportRecipients.tsx:160-171`): not available while sending, "Loading" for the first minute, and it expires after 30 days.

### 4.4 Dead ends and confusing affordances

21. **Verify/update modals end in failure with no way forward**: "Sorry, something went wrong." and no retry or back button (`VerifyCredentialModal.tsx:113-120`, `VerifyCustomFromAddressModal.tsx:78-85`, `UpdateCustomFromAddressModal.tsx:147-154`).
22. **Telegram is half-retired.** Officers can still create a Telegram campaign (`CreateModal.tsx:169-194`) and see "Add new credentials" (`TelegramCredentials.tsx:247-253`) under a banner saying new credentials are unsupported (`constants.tsx:1-2`).
23. **Delete is available on every campaign in any status** (`ActionsButton.tsx:184-192`), including Scheduled, with a confirmation that does not name the campaign.
24. **Any load failure on a campaign shows "Page Not Found!"** (`Create.tsx:49-58`), so a network blip looks like a deleted campaign.
25. **Create opens from the nav bar in the middle of a draft** (`NavBar.tsx:29-31`) with no "unsaved changes" check.
26. **Empty-state copy is stale**: "3 channels... Email, SMS and Telegram" (`Campaigns.tsx:565`) while Telegram is frozen and WhatsApp exists for some users.
27. **Credential secrets are typed into plain text fields** (`TwilioCredentialsInput.tsx:64-69`, `TelegramCredentialsInput.tsx:30-35`) and the stored credential attached to a campaign is never named on later screens.
28. **No shared ownership.** If the officer who owns a campaign or credential is away, nobody else can see or stop it (no team model, section 1).

### 4.5 Accessibility issues spotted in passing (UX-5 will cover this properly)

- `DropdownFilter.tsx:84-107`: clickable `div role=listbox` / `role=option`, no keyboard support or focus management.
- `ProgressPane.tsx:19-27`: steps are `div role=menuitem` with `onClick`, not focusable.
- `Credentials.tsx:78-95`, `CustomFromAddress.tsx:72-94`: verify/delete/edit are `<i onClick>` icons with no accessible name.
- `SendRate.tsx:71-75`: `div role=button` with no key handler. `ExportRecipients.tsx:196-213`: `div onClick`, state only in `title`.
- `Modal.tsx`: no focus trap, no Escape handling, no `role=dialog` labelling.
- `EmailRecipients.tsx:168-180`: `<li>` inside `<p>` without a list.
- Login resend timer is invisible; CreateUpdateModal errors auto-hide after 5 s (WCAG 2.2.1 timing).

---

## 5. Inputs for UX-2

- Every channel's flow ends at a confirm that needs to show campaign name, channel, recipient count, file name, sender/credential and (SMS) total cost.
- The flows differ in step order for no officer-visible reason (WhatsApp sends from step 2; test send is required, optional or absent). A single shared step model is the obvious simplification.
- Teams/roles, recipient review, a total-cost line and a timezone-labelled scheduler are all net-new.
- Telegram and demo campaigns need a PM disposition before they are designed.
