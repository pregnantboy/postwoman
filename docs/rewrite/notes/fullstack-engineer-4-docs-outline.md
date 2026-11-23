# Docs site outline (FE-143, S-103)

Owner: fullstack-engineer-4. Status: draft for ux-designer (UX-73) and `main`. Prose only: no `apps/docs/` code until PM-18.

This is the page list and draft text for the officer guide that FE-146 builds with Fumadocs as `apps/docs`. It covers every
S-103 topic (sign in, create a campaign, recipients file, personalisation fields, test send, sending, status, bounces and
unsubscribes) plus image and attachment upload (S-138, S-036; D-159 (3)). The draft text uses the app's own labels, taken from
the built code on `build/redesign-2` at 472897c, so the guide and the screens say the same thing.

## Who reads it and what they need

The reader is a public officer, usually in communications or operations, sending a campaign a few times a month, often under time
pressure (`apps/web/PRODUCT.md`). They come to the guide with one question, mid-task, from a link in the app or a search. Each page
answers one question in the first lines, then gives the steps. No history, no feature tour.

Rules for every page:

- The heading is the question or the task ("Send a test", not "Test sends").
- The answer or first step comes first. Background, if any, goes last.
- Steps are a numbered list; each step is a full sentence and names the exact button in bold, as the app shows it.
- "Postman" only, never "Postwoman" (D-092). Terms as `PRODUCT.md`: campaign, recipients file, field, test, send, bounced,
  reported as spam, unconfirmed.
- OGP house style: British spelling, sentence case, contractions, Oxford comma, no em dashes, numerals for 10 and above, dates as
  30 June 2026, times as 9:30 am.
- One screenshot per page at most, unless a step can't be found without one. Screenshots never replace the text.
- Every subheading has a fixed anchor, shown as `[#id]` after it (Fumadocs' custom heading id syntax; FE-146 confirms it against
  the installed version). Links from the app target these, so rewording a heading never breaks them. The anchor is never shown.

## Site structure

Home, then four groups in the order an officer does the work. Slugs are the MDX file paths under `apps/docs/content/docs/`.

| Group | Page | Slug | Reader's question |
|---|---|---|---|
| | Home | `index` | What is Postman and where do I start? |
| Get started | Sign in | `sign-in` | How do I get into Postman? |
| Get started | Create a campaign | `create-a-campaign` | How do I start a new email? |
| Write | Write your message | `write-your-message` | How do I write and format the email? |
| Write | Personalise with fields | `fields` | How do I put each person's name (or any column) in the email? |
| Write | Add an image | `add-an-image` | How do I put a picture in the email? |
| Write | Attach a file | `attach-a-file` | How do I send a PDF or other file with the email? |
| Recipients | Your recipients file | `recipients-file` | What should my CSV look like, and how do I upload it? |
| Recipients | Who won't get your email | `left-out` | Why is my count lower than the rows in my file? |
| Send | Send a test | `send-a-test` | How do I check the email before everyone gets it? |
| Send | Send your campaign | `send` | How do I send it, and what happens when I do? |
| Send | Sending status and report | `status` | Did it arrive? What do these numbers mean? |
| Send | Bounces, spam and unsubscribes | `bounces-and-unsubscribes` | Why did some emails fail, and what happens to those people next time? |
| Recipients | Mailing lists | `mailing-lists` | How do I keep one list of people and reuse it? |
| Send | Schedule a send | `schedule` | How do I send it later, or change the time? |
| Send | Stop and resume sending | `stop-and-resume` | How do I stop a send, and what happens if Postman stops it? |
| Write | Password-protected email | `protected-email` | How do I send something private, like a result or a letter? |
| Get started | Rename, duplicate or delete a campaign | `manage-campaigns` | How do I tidy up or reuse a campaign? |
| For developers | API keys | `api/keys` | How do I let my agency's system send email through Postman? |
| For developers | Send email with the API | `api/transactional` | What request do I send, and what comes back? |

"Write your message" is not in the S-103 list but the fields, image and attachment pages hang off it; it stays short.

## Pages added after review

`main` added six pages to S-103's scope (2026-11-23): mailing lists, schedule, and stop and resume now, since they're built;
API keys and the transactional API as their own "For developers" group, since their reader is an integrator, not an officer
sending campaigns; protected email with S-072 and rename, duplicate or delete with S-022. Direction C's "Use the API" link
(UX-69) goes to `api/keys`. The new rows sit in the table above in their groups; their drafts follow the S-103 pages below.

## Draft text per page

Bold text is a label as the app shows it. `[Placeholder: ...]` marks a fact not ruled yet; FE-146 fills it from the ruling,
never by guessing.

### Home (`index`)

Structure (ux-designer, 2026-11-23): the wordmark, one line on what Postman is, then the groups as links. No hero; UX-73
fits the look to the picked landing direction.

**Postman guide**

Postman lets public officers email large groups of people from a CSV file. You need a `.gov.sg` email address.

- **Get started**: [Sign in](sign-in), [Create a campaign](create-a-campaign), [Rename, duplicate or delete a campaign](manage-campaigns)
- **Write**: [Write your message](write-your-message), [Personalise with fields](fields), [Add an image](add-an-image),
  [Attach a file](attach-a-file), [Password-protected email](protected-email)
- **Recipients**: [Your recipients file](recipients-file), [Who won't get your email](left-out), [Mailing lists](mailing-lists)
- **Send**: [Send a test](send-a-test), [Send your campaign](send), [Schedule a send](schedule), [Sending status and report](status),
  [Stop and resume sending](stop-and-resume), [Bounces, spam and unsubscribes](bounces-and-unsubscribes)
- **For developers**: [API keys](api/keys), [Send email with the API](api/transactional)

Something wrong? [Contact us](https://go.gov.sg/postman-contact-us).

Screenshot: none. The landing page (S-100) is the visual entry; this page is text.

### Sign in (`sign-in`)

**Sign in to Postman**

You sign in with a one-time code sent to your `.gov.sg` work email. There's no password.

1. Go to postman.gov.sg and enter your work email, for example name@agency.gov.sg.
2. Select **Get code**.
3. Open the email from Postman and copy the 8-character code.
4. Enter the code and select **Sign in**.

The first time you sign in, Postman creates your account.

**If the code doesn't arrive [#no-code]**

Check your junk folder. If you ask again too soon, Postman says **Code already sent**: use the code you already have. A code stops
working once it expires or has been tried too many times; ask for a new one.

**Why was I signed out? [#signed-out]**

Postman signs you out after 30 minutes without use, or 12 hours after you signed in, whichever comes first. It warns you 2 minutes
before. Your drafts are saved, so sign in again and carry on.

Screenshot: `docs-shots.spec.ts: sign-in-code` (the code step, with the address filled in).

Source: `apps/web/src/auth/LoginPage.tsx`; session limits D-052, README "Sign in".

### Create a campaign (`create-a-campaign`)

**Create a campaign**

A campaign is one email to one group of people. Everything for it is on one page, as a checklist: **To**, **From**, **Message**
and **Test**, then **Send**.

1. On **Campaigns**, select **Create campaign**.
2. Give it a name. Only you see this name; citizens don't.
3. Select **Create campaign**.

Your campaign is saved as a draft as you go. You can leave and come back to it from **Campaigns** at any time.

**Set who it's from [#sender]**

Under **From**, select **Add sender** and enter the sender name. Recipients see it as "*sender name* via Postman". Use letters,
numbers, spaces, dashes and underscores only. **Replies go to** is your own email unless you change it.

Screenshot: `docs-shots.spec.ts: campaign-checklist` (a new campaign page with all four rows to do).

Source: `apps/web/src/campaigns/CreateCampaignDialog.tsx`, `FromSection.tsx`, `CampaignPage.tsx`; one-page checklist D-090,
D-095.

### Write your message (`write-your-message`)

**Write your message**

1. Under **Message**, select **Write message**.
2. Enter a **Subject**. **Preview text** is optional: it's the line some inboxes show after the subject.
3. Write the email. You can use headings, bold, italics, lists, links, text colour and tables, or paste from Word.

The **Preview** beside the checklist shows the email as citizens will see it, including the gov.sg banner and the footer with
the unsubscribe link. Postman adds those for you.

To use a column from your file, like each person's name, see [Personalise with fields](fields).

Screenshot: `docs-shots.spec.ts: editor` (the editor with a short message and one field).

Source: `apps/web/src/campaigns/MessageView.tsx`, `apps/web/src/editor/`.

### Personalise with fields (`fields`)

**Put each person's details in the email**

A field is a column from your recipients file, written with two curly brackets on each side, like `{{name}}`. When Postman sends,
it replaces the field with that person's value from the file.

1. In the message, type `{{`.
2. Choose a column from the list, or type the column name and close it with `}}`.

For example, with a file that has a `name` column, "Dear {{name}}," becomes "Dear Tan Ah Kow," for that row. Field names aren't
case-sensitive: `{{Name}}` and `{{name}}` are the same.

You can use a field in the subject too.

**Links from your file [#links]**

A column whose name ends in `_url` or `_link` turns into a link when you use it as a field. [Placeholder: confirm the exact
auto-link behaviour wording with fullstack-engineer-2 against `packages/templating/` and the S-032 fixtures.]

**If a field isn't in your file [#missing-field]**

Postman won't send until every field in the message has a column. It shows "Message uses {{clinic}}, which isn't in your
recipients". Add the column to your file and upload it again, or take the field out of the message.

**If some rows are empty [#fallbacks]**

Add a fallback after a bar: `{{name|there}}`. Anyone whose `name` is empty sees "there" instead, so "Dear {{name|there}}," becomes
"Dear there,". Everyone else sees their own value. The fallback can have spaces and commas, like `{{name|valued resident}}`.

A field that only ever has a fallback doesn't need a column in your file. If you also use it without one somewhere, like a plain
`{{name}}` in the subject, the column is needed as usual.

Fallbacks work in text only, not in a link or image address. If you put one there, Postman tells you which link to fix and holds
the test and send until you remove it.

The preview shows exactly what each recipient will get, fallback included.

[Later, with the PM-18 screens (UX-72): the recipients review lists fallback-only fields with how many rows will see the
fallback, and the field chip shows `{{name|there}}`. Add a line and the review screenshot then.]

Screenshot: `docs-shots.spec.ts: field-menu` (the `{{` menu open in the editor).

Source: `apps/web/src/campaigns/MessageView.tsx`, `templateCheck.ts`; templating parity S-032 (`legacy/shared/src/templating/template-client.ts`
and the S-032 fixtures); fallback D-025, S-038, D-160, built in 66f2f6b.

### Add an image (`add-an-image`)

Draft pending SA-67 (uploads note) and UX-72 (editor mockups). Every fact below in brackets waits on their ruling.

**Add an image to your email**

1. In the message, put the cursor where the image should go.
2. [Placeholder: upload control label from UX-72.] Choose an image from your computer, or drag it into the message.
3. Postman checks the image. [Placeholder: what the officer sees while it's scanned, and roughly how long, from SA-67 and UX-72.]
4. When the check finishes, the image appears in the message and the preview.

Images can be [placeholder: types, for example PNG, JPG or GIF] up to [placeholder: size limit]. Add alt text so people using
screen readers know what the image shows.

**Using an image link instead [#image-links]**

You can still add an image by its web address, but only from these sites, over https: file.go.gov.sg, file.for.sg,
file.for.edu.sg, postman.gov.sg or api.postman.gov.sg. If an image comes from anywhere else, Postman saves your draft but won't
test or send it until you remove the image, and it tells you which site is the problem (S-033, D-134).

[Placeholder: how long an uploaded image stays online after sending (URL lifetime), from SA-67. Citizens open emails days or weeks
later, so this matters to officers.]

Screenshot: `docs-shots.spec.ts: image-upload` [placeholder: state to capture, once UX-72 is approved].

Source: legacy took images by URL only (`legacy/frontend/src/components/common/rich-text-editor/controls/ImageControl.tsx`, guide
`link.guideEmailImageUrl` at `legacy/frontend/src/locales/en/messages.po:219-220`); allow-list `apps/web/src/editor/flagged-image.ts`,
D-134; S-138 new in D-159 (2).

### Attach a file (`attach-a-file`)

Draft pending SA-67 and UX-72.

**Attach a file to your email**

Postman puts a download link in the email; it doesn't attach the file to the email itself. Every recipient gets the same file.

1. In the message, put the cursor where the link should go.
2. [Placeholder: attachment control label from UX-72.] Choose the file.
3. Postman checks the file for viruses before the link works. [Placeholder: what the officer sees meanwhile, and what happens if
   the check fails.]

Files can be up to 50 MB (D-006). [Placeholder: allowed file types from SA-67.]

[Placeholder: how long the link works after sending, from SA-67.]

Screenshot: `docs-shots.spec.ts: attachment-link` [placeholder: state, once UX-72 is approved].

Source: `legacy/frontend/src/components/common/rich-text-editor/controls/InlineAttachmentControl.tsx`,
`legacy/backend/src/core/routes/common-attachment.routes.ts`; S-036 AC.

### Your recipients file (`recipients-file`)

**Prepare and upload your recipients file**

Your recipients file is a CSV with one row per person. It needs a column called `recipient` with each email address. Any other
column can be used as a field in the message.

```csv
recipient,name,clinic
tan.ah.kow@example.com,Tan Ah Kow,Bedok Polyclinic
siti.nur@example.com,Siti Nur,Tampines Polyclinic
```

Not sure which columns you need? On the campaign page, select **Add recipients** and download the sample file: it has a column for
every field already in your message.

**Save it as CSV from Excel [#save-as-csv]**

In Excel, choose **File** > **Save As** and pick **CSV UTF-8**. Other formats, like `.xlsx`, won't upload.

**Upload it [#upload]**

1. Under **To**, select **Add recipients**.
2. Choose **A CSV file, for this campaign only**.
3. Choose the file, or drag it onto the box. Keep the page open until the upload finishes.
4. Postman checks every row. When it's done, you see how many people **Will receive** the email.

A file can have up to 1,000,000 rows and be up to 200 MB.

**If the upload fails [#upload-errors]**

Postman tells you what to fix: for example, no `recipient` column, a file that isn't CSV, or too many columns. Fix the file and
select **Upload a different file**.

Screenshot: `docs-shots.spec.ts: recipients-review` (the review after a small upload, with one invalid address).

Source: `apps/web/src/campaigns/UploadDialog.tsx`, `apps/web/src/recipients/`; limits `packages/contracts/src/recipients.ts`
(`UPLOAD_MAX_BYTES`, `IMPORT_MAX_ROWS`, D-022, D-083).

### Who won't get your email (`left-out`)

**Why fewer people will get your email than your file has rows**

After the upload, Postman lists everyone it's leaving out, and why, under **Left out**:

- **Invalid addresses**: not valid email addresses. Fix them in your file and upload it again, or send without them. Select
  **View** to see which rows; row 1 is the header.
- **Repeated addresses removed**: each person gets one email. If every row is a different message (say, one row per child for the
  same parent), tick **Keep repeated addresses** to send one email per row.
- **Unsubscribed**: they unsubscribed from an email you sent before.
- **Bounced or spam before**: an earlier government email to them bounced or was reported as spam.

Postman checks unsubscribes and bounces again when sending starts, so the count can drop a little between now and then.

Screenshot: none (the `recipients-review` shot on the previous page shows the same panel).

Source: `apps/web/src/campaigns/ReviewPanel.tsx`; suppression at send start S-053, D-013.

### Send a test (`send-a-test`)

**Send yourself a test first**

A test sends the real email, with one recipient's fields filled in, to up to 5 addresses you choose. It's recommended, not
required.

1. Select **Send a test**.
2. Pick the row to test with: use the arrows, or enter a row number or email address and select **Find**.
3. Under **Send the test to**, your own address is filled in. Select **Add another address** to add more, up to 5.
4. Select **Send test of row** *n*.

Not there in a minute? Check junk.

If you change the message after a test, Postman asks you to send another one before you send.

Screenshot: `docs-shots.spec.ts: test-dialog` (**Preview and test** with a row picked).

Source: `apps/web/src/campaigns/TestDialog.tsx`, `testAddresses.ts`; test recommended D-106; re-test after changes D-022.

### Send your campaign (`send`)

**Send your campaign**

When **To**, **From** and **Message** are done, **Send** is ready. If something is missing, Postman lists it above the button.

1. Select **Send**.
2. Check the summary: the campaign, the subject, how many people it goes to, and your last test.
3. Under **When to send**, choose **Now**, or a time you pick (see [Schedule a send](schedule)).
4. Select **Send to** *n* **recipients**.

Sending starts in a few seconds. You can leave the page; sending carries on.

Once sending starts, emails already sent can't be taken back. Nobody gets the email twice, even if you select **Try again** after
a connection problem.

Screenshot: `docs-shots.spec.ts: send-summary` (the **Send this campaign?** summary).

Source: `apps/web/src/campaigns/SendDialog.tsx`; exactly-once D-152.

### Sending status and report (`status`)

**Check what happened to your emails**

Open the campaign from **Campaigns** to see its status. While it sends, it shows **Sending** and counts so far. When it finishes,
it shows **Sent to** *n* **of** *total*.

Each email ends up in one of these:

- **Delivered**: the recipient's email provider accepted it.
- **Waiting for a result**: handed over for delivery; the recipient's email provider hasn't replied yet.
- **Waiting to send**: waiting its turn (only while sending).
- **Not sent**: held when sending stopped. **Resume** sends these.
- **Bounced**: the address doesn't exist or the mailbox refused it. Postman won't email this address again.
- **Reported as spam**: delivered, then the recipient marked it as spam. Postman won't email them again.
- **Failed**: Postman couldn't send it, or the email service refused it. **Resume** tries these again.
- **Unconfirmed**: handed over, but no result came back, so it may have arrived. Postman doesn't send these again, so nobody gets
  it twice.
- **Not sent to**: left out when sending started: invalid addresses, and people who unsubscribed or whose earlier email bounced
  or was reported as spam.

[Placeholder: check each label and line against `apps/web/src/campaigns/RunStatus.tsx` when the page is written; S-064 and S-065
change this screen in this wave.]

Results can arrive for a few hours, so numbers may still change.

**Download the report [#report]**

Select **Download report** for a CSV with every recipient, their status, the reason and the time. It's available for 30 days after
sending, until the date shown; then Postman deletes the recipient data (D-022).

**If it says "Sent with problems" or "Halted" [#problems]**

"Sent with problems" means some emails bounced, failed, were reported as spam, or are unconfirmed. "Halted" means Postman stopped
the send by itself: it does this when more than 10 emails,
and more than 1 in 20, bounce. This usually means the file has a lot of old addresses. Download the report and filter **Status** for
**Bounced**. If the rest of your file is right, resume: bounced addresses are skipped. If not, leave the campaign stopped and send
a new one with a corrected file.

Screenshot: `docs-shots.spec.ts: status-sent` (a finished send with one bounce, report button visible).

Source: `apps/web/src/campaigns/RunStatus.tsx`, `RunControl.tsx`; report S-062; halt threshold
`packages/core/src/delivery/control.ts` (`HALT_MIN_HARD_BOUNCES`, `HALT_HARD_BOUNCE_ONE_IN`), D-147 (5).

### Bounces, spam and unsubscribes (`bounces-and-unsubscribes`)

**What happens when emails bounce, or people unsubscribe**

Postman protects citizens, and your agency's reputation, by not emailing people who can't or don't want to get your emails.

**Bounces and spam reports [#bounces]**

If an email to someone bounces permanently, or they report it as spam, no government email from Postman goes to them again. You'll
see them under **Bounced or spam before** the next time they're in a recipients file.

**Unsubscribes [#unsubscribes]**

Every email has an unsubscribe link in the footer. When someone unsubscribes from your email, they won't get your future campaigns
from Postman. Other officers' campaigns aren't affected. If they unsubscribed from a mailing list, they're only left out of that
list.

They can change their mind: the unsubscribe page has a link to subscribe again.

You don't need to remove these people from your file. Postman leaves them out for you, and the report lists them.

Screenshot: `docs-shots.spec.ts: unsubscribe-page` (the citizen's unsubscribe page; it's what officers are asked about most).

Source: global blacklist S-063, `apps/web/src/campaigns/ReviewPanel.tsx`; unsubscribe scopes S-070, D-013, D-022; citizen page
`apps/web/e2e/unsubscribe.spec.ts`.

### Mailing lists (`mailing-lists`)

**Keep a mailing list and reuse it**

A mailing list is a group of people you email again and again, like a newsletter's subscribers. Only you see your lists.

1. Go to **Mailing lists** and select **Create a list**.
2. Give it a name, then upload a CSV file (the same format as a [recipients file](recipients-file)), or select **Paste email
   addresses** and paste one per line. Pasted recipients have no fields.
3. Postman checks the addresses and shows who'll be added before anything is saved.

A list can have up to 1,000,000 recipients.

**Change who's on it [#change-members]**

Open the list and select **Update the list**. You can **Add recipients**, **Remove recipients** or **Replace all recipients**.
Postman shows what will change before it saves. Replacing all recipients can't be undone.

**Use it for a campaign [#use-a-list]**

Under **To**, select **Add recipients**, then **A mailing list**. Postman sends to whoever is on the list when sending starts.

People who unsubscribe from a list stay unsubscribed from it, even if you upload them again.

You can't delete a list while a scheduled or sending campaign uses it.

Screenshot: `docs-shots.spec.ts: list-page` (a list with members and its **Update the list** button).

Source: `apps/web/src/lists/`; S-042, S-043; `packages/contracts/src/lists.ts` (`LIST_MAX_MEMBERS`); D-155.

### Schedule a send (`schedule`)

**Send your campaign later**

1. Select **Schedule** (or **Send**, then **At a time I choose** under **When to send**).
2. Pick the date and time. Times are Singapore time (SGT), and it must be in the future.
3. Confirm. The campaign shows when it will start.

Until it starts, you can **Change the send time** or **Cancel schedule**. Cancelling makes it a draft again. To edit the email,
cancel the schedule first.

If it sends to a mailing list, it goes to whoever is on the list when sending starts. Anyone who unsubscribes before then is left
out.

Screenshot: `docs-shots.spec.ts: scheduled` (a scheduled campaign with its start time and both buttons).

Source: `apps/web/src/campaigns/Scheduled.tsx`, `SendDialog.tsx`; S-054.

### Stop and resume sending (`stop-and-resume`)

**Stop a send that's under way**

Select **Stop sending**, then confirm. No new emails go out. Emails already handed over finish in a few seconds. Emails already
sent can't be taken back.

The status page shows **Not sent** for everyone still waiting.

**Resume [#resume]**

Select **Resume sending**. Postman sends to everyone not sent yet, and retries emails that failed. It skips anyone who
unsubscribed, bounced or reported spam since sending started. Nobody gets the email twice.

**If Postman stopped it ("Halted") [#halted]**

Postman halts a send by itself when too many emails bounce: more than 10, and more than 1 in 20. See
[Sending status and report](status) for what to do next.

Screenshot: `docs-shots.spec.ts: stopped` (a stopped send with **Resume sending**).

Source: `apps/web/src/campaigns/RunControl.tsx`, `RunStatus.tsx`; S-055, S-057; halt threshold D-147 (5),
`packages/core/src/delivery/control.ts`.

### Password-protected email (`protected-email`)

Written with S-072, after SA-66 is ruled and UX-71 approved. Legacy's guide is the starting point for what officers ask
(`link.guideEmailPasswordProtectedUrl`, `legacy/frontend/src/locales/en/messages.po:223-224`; flow in
`legacy/frontend/src/components/dashboard/create/email/ProtectedEmailRecipients.tsx`). Must cover, from D-159 (a): turning it on
when creating the campaign; the `recipient,password` CSV and that mailing lists can't be used; the link field `{{protectedlink}}` in
the email everyone gets; that Postman never sees the passwords; what citizens see on the unlock page, including the 5-try
lockout. [Placeholder: labels and steps from UX-71.]

Screenshot: `docs-shots.spec.ts: protected-recipients` [placeholder: state, once UX-71 is approved].

### Rename, duplicate or delete a campaign (`manage-campaigns`)

Written with S-022, after SA-68 is ruled and UX-72 approved. Must cover: rename from the campaign page; duplicate copies the
message as "Copy of …" and not the recipients [placeholder: confirm against SA-68]; delete, and that a scheduled or sending
campaign can't be deleted. [Placeholder: labels from UX-72.]

### API keys (`api/keys`)

**Let your agency's system send email through Postman**

An API key lets a system (say, your agency's appointment booking system) send single emails through Postman without anyone
signing in.

1. Go to **API keys** and select **Create an API key**.
2. Name the system and where it runs, and add who looks after it (up to 10 contacts, one per line).
3. Select **Create key**, then copy the key. This is the only time you'll see it.

Postman shows each key's last 5 characters and when it was last used.

**Change a key before it expires [#rotate]**

Keys expire 6 months after they're created. To change keys, create a new one, switch your system to it, then delete the old one. Deleting a key stops the system using it straight
away. [Placeholder: expiry reminder emails, S-081, once FE-127 lands.]

Source: `apps/web/src/settings/`; S-080; key format and expiry D-155, `system-architect-wave2-api.md`.

### Send email with the API (`api/transactional`)

**Send an email from your system**

Draft scope only; FE-146 writes it from the contract fixtures, not from memory:

- `POST /v1/transactional/email/send` with the key as a bearer token; request fields, limits (cc and bcc up to 49 each),
  responses and errors exactly as the legacy contract (`legacy/backend/src/email/routes/email-transactional.routes.ts`, fixtures
  in `legacy/backend/src/email/routes/tests/`), since existing integrators already use it.
- `GET /v1/transactional/email/:emailId` and `GET /v1/transactional/email` to check what happened.
- Blacklisted recipients are refused; the rate limit; bodies kept 30 days (D-022).
- No attachments yet (S-090).

One example request and response, copied from the fixtures. [Placeholder: whether to render the OpenAPI spec with Fumadocs'
OpenAPI integration or write it by hand; decide in FE-146 once the spec's shape is known.]

Source: `apps/api/src/` `/v1` routes; S-082; `docs/rewrite/notes/system-architect-wave2-api.md`.

## Screenshots

All guide images come from one new stack spec, `apps/web/e2e-stack/docs-shots.spec.ts`, gated like `screenshots.spec.ts`
(`DOCS_SHOTS=1`), so they're redone in one run whenever the screens change. Differences from the existing review shots:

- They're written to `apps/docs/public/images/guide/<name>.png` and committed. The review shots go to the gitignored
  `apps/web/ux-review/`.
- They use a fixed, plausible officer (for example `tan_ah_kow@agency.gov.sg`, seeded for the run) and fixed campaign names and
  recipients. Today's shots show the throwaway e2e address in the top bar (`shots-1793461821108@open.gov.sg`), which must not reach
  the guide.
- 1280 px only, cropped to the part the step talks about where a full page would hide it. The 320 px and forced-colours shots
  remain review artefacts.
- Times frozen with Playwright's clock, so dates in shots don't change between runs.

| Shot | Page | State |
|---|---|---|
| `sign-in-code` | Sign in | Code step, address filled |
| `campaign-checklist` | Create a campaign | New campaign, four rows to do |
| `editor` | Write your message | Short message with `{{name}}` |
| `field-menu` | Personalise with fields | The `{{` menu open |
| `image-upload` | Add an image | After UX-72 |
| `attachment-link` | Attach a file | After UX-72 |
| `recipients-review` | Your recipients file | Review with one invalid address |
| `test-dialog` | Send a test | Row 2 picked, own address filled |
| `send-summary` | Send your campaign | The send summary |
| `status-sent` | Sending status and report | Finished, one bounce |
| `unsubscribe-page` | Bounces, spam and unsubscribes | Citizen unsubscribe page |
| `list-page` | Mailing lists | A list with members |
| `scheduled` | Schedule a send | Scheduled campaign |
| `stopped` | Stop and resume sending | Stopped send, Resume visible |
| `protected-recipients` | Password-protected email | After UX-71 |

Each image gets alt text that says what the step needs from it, written in the MDX, not "screenshot of".

## Links from the app to the guide

Legacy linked to topic guides from the screens where officers got stuck (`legacy/frontend/src/config.ts:65-74`). The new app's
guide link (S-101, FE-145) goes to the home page; these deep links are a short proposal for FE-145 and UX-73:

| Where in the app | Links to |
|---|---|
| Top bar **Guide** | `index` |
| Recipients upload dialog, under the file box | `recipients-file#upload` |
| Recipients upload errors (not CSV, wrong encoding) | `recipients-file#save-as-csv`; other upload errors `recipients-file#upload-errors` |
| Review panel **What these mean** | `left-out` (one page, one topic; the panel's own disclosure stays) |
| Editor `{{` field menu, and the missing-field blocker | `fields`; the blocker goes to `fields#missing-field` |
| Fallback hint (S-038, UX-72) | `fields#fallbacks` |
| Editor image control (S-138) | `add-an-image`; the "image from another site" hold goes to `add-an-image#image-links` |
| Editor attachment control (S-036) | `attach-a-file` |
| Status page **What each status means** | `status` |
| Status page, Sent with problems or Halted | `status#problems` |
| **Download report** | `status#report` |
| **Stop sending** dialog | `stop-and-resume` |
| Recipients step, **A mailing list** | `mailing-lists#use-a-list` |
| Sign-in "signed out" notice | `sign-in#signed-out` |
| API key expiry reminder emails (S-081, worker) | `api/keys#rotate` (as `${GUIDE_URL}/api/keys/#rotate`) |
| Protected email controls (S-072, UX-71) | `protected-email` [anchors once the page is written] |

A page's own top is the link when the page covers one control; an anchor when it covers several. Each is one link, added where a help line already exists, so it doesn't add copy (D-156 (3)).

## Open questions

1. Answered: `main` added six pages (see "Pages added after review").
2. Answered: plain text, no hero; deep links point at heading anchors (ux-designer, 2026-11-23).
3. infra-expert (IE-58): the docs site's host name (for example `guide.postman.gov.sg`). Legacy's guide was
   `https://postman-v1.guides.gov.sg/` (`legacy/frontend/src/locales/en/messages.po:255-256`); the guide link and the sitemap need
   the new one.
4. The guide link targets an external site, so it opens in a new tab with "(opens in a new tab)" as the app's other external links
   do. FE-145 to confirm with UX-73.
