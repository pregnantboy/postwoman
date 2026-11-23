# Wave 3 uploads note: attachments (S-036) and images in the editor (S-138) (SA-67)

Owner: system-architect. Cross-review: infra-expert (IE-59). Rules on: `main` (PM-16). Builds: fullstack-engineer-3 (FE-136,
FE-138, FE-139, FE-140). Stories: S-036, S-138. Inputs: D-006, D-022, D-134, D-159 (2); ADR-0005; `notes/system-architect-s033.md`;
`infra.md` §1, §1.1, §1.5 (IE-58 at 6300e44, 53128a8). Status: **draft for PM-16.**

IE-58 already set out the infra side (§1.5 items 1-6). This note accepts most of it and disagrees on one point (retention, §8).

## 1. What legacy did

- **Attachments (F-22).** The editor's "Embed attachment" control uploads one file (≤ 50 MB, `react-dropzone`) and inserts a
  link `<IMG_SERVER>/attachments/<id>/<original name>` into the body
  (`legacy/frontend/src/components/common/rich-text-editor/controls/InlineAttachmentControl.tsx`,
  `legacy/frontend/src/services/attachment.service.ts`). The api takes the whole file in memory (express-fileupload), writes
  a `common_attachments` row with the browser's MIME type, and PUTs it to S3 with that type
  (`legacy/backend/src/core/middlewares/file-attachment.middleware.ts#storeCampaignEmbed`, cap
  `COMMON_ATTACHMENT_MAX_SIZE` 50 MiB, `legacy/backend/src/core/config.ts:745-751`). **No type check, no scan.** Download
  `GET /attachments/:id/:fileName` (no auth) streams the object back `inline` with the stored type and the raw name in the
  header (`file-attachment.middleware.ts:140-155`; route `legacy/backend/src/core/routes/common-attachment.routes.ts`). A file
  uploaded as `text/html` would run on the api's origin.
- The legacy extension allowlist (`legacy/backend/src/core/services/file-extensions.service.ts`) is used by the transactional
  API only, never for these uploads.
- **Images (S-138 is new).** Legacy took images by URL from the allowed hosts only (F-21,
  `legacy/frontend/src/components/common/rich-text-editor/`); officers hosted them on file.go.gov.sg first.

## 2. Postwoman today

- `common_attachments(id uuid, owner_user_id, original_name, content_type, size, sha256, scan_status 'pending'|'clean'|'infected', s3_key)`
  exists and nothing writes it (`0000_init.sql:36-46`, `packages/core/src/campaigns/schema.ts:81-94`).
- CSV uploads are a presigned PUT with a signed `Content-Length` (`packages/core/src/providers/uploads.ts#presignPut`); the
  browser's `putFile` (XHR with progress) is in the main entry (infra.md §1.2 (16)).
- The image rule is one predicate, `isAllowedImageSrc` (`packages/contracts/src/images.ts:27`), over a code constant
  `IMAGE_HOSTS`, used by the save-time flag in the editor, the test and send blocker (`packages/core/src/campaigns/blockers.ts`)
  and the renderer (ADR-0005). The app CSP adds those hosts to `img-src` (`apps/api/src/app.ts:74`).
- `messageHash` reserves a list of attachment hashes, empty so far (`packages/core/src/campaigns/test-send.ts:25-32`).

## 3. Upload flow (both kinds): presigned PUT, as CSVs

**Agreed with IE-58 §1.5 item 3.** No file crosses the ALB or an api task.

1. The editor checks size and type, then `POST /api/campaigns/:campaignId/files { kind: 'image' | 'attachment', filename, size, contentType }`
   (`auth: 'session'`, `ownCampaign`, draft only, as `POST …/upload`).
2. The api validates (§4), checks the officer's daily limits (§3.1), and in one transaction inserts the `files` row
   (`status = 'pending'`, `owner_user_id`, `campaign_id`, `kind`, `original_name`, `size`, `content_type`, `s3_key`) and audits
   `file.uploaded`. Then it presigns a PUT, 300 s, with `Content-Length` **and** `Content-Type` signed: images with the
   accepted image type, attachments always `application/octet-stream` (IE-58). Answer: `{ fileId, url, headers, expiresAt }`.
   The row is made at presign (unlike a CSV import) because the scan result is keyed by the object and may arrive within
   seconds of the PUT; the row must already be there.
3. The browser PUTs (the existing `putFile`, given a type parameter; IE-60).
4. GuardDuty scans the object; the result reaches worker-jobs through SQS `scan-results` (IE-58 item 4). The handler finds the
   row by `s3_key` and applies §5. A reconciler step reads `GetObjectTagging` for rows `pending` over 5 minutes (IE-58) and
   applies a tag it finds; a row whose object exists but still has no result **15 minutes after it arrived** becomes
   `scan_failed` (D-163: a missing scan is not clean; otherwise a GuardDuty outage shows "Checking for viruses…" for ever);
   a row whose object never arrived (`NoSuchKey` an hour after presign) becomes `abandoned`. The reconciler needs
   `s3:ListBucket`, or a missing object answers 403 instead of `NoSuchKey` (IE-59).
5. The editor polls `GET /api/files/:fileId` (new `ownFile` policy: `id`, `owner_user_id`, `status <> 'removed'`; same 404
   rule as the other policies; `touch: false` like the other polls, so waiting on a scan doesn't keep a session alive) every 2 s while `pending`, then shows the result. Locally, with `SCANNER=fake` (production refuses it), a
   fake scanner polls every second, `HeadObject` on the objects of `pending` rows, and when one appears writes the tag and
   sends the GuardDuty-shaped event to `scan-results` (EICAR → `THREATS_FOUND`, a name containing "unsupported" →
   `UNSUPPORTED`), so the stack runs the same path with no app hook (IE-59).

Keys are built from ids, never the filename (CloudTrail keeps keys): images `images/<uuid>.<png|jpg|gif>`, attachments
`files/<uuid>` in the `attachments` bucket (IE-58). The api's IAM grant moves from `attachments/incoming/*` to these two
prefixes (IE-58 §13).

### 3.1 Per-officer limits (abuse: a stolen session as free public hosting)

**Agreed with IE-58:** 100 images and 20 attachments per officer per rolling 24 h, and at most 1 GiB declared size in the same
window, counted at presign in Redis (the test-send rolling-window script, `test-send.ts#TAKE_TESTS`, keys `rl:files:img:user:<id>`,
`rl:files:att:user:<id>`, `rl:files:bytes:user:<id>`). Over: 429 `rate_limited` with `retryAt`, nothing created.

## 4. Size and type

| | Image (S-138) | Attachment (S-036) |
|---|---|---|
| Size | 1 byte .. **5 MiB** (Q-U1) | 1 byte .. **50 MiB** (`50 * 1024 * 1024`, legacy's cap, S-036 AC) |
| Declared at presign | `contentType` one of `image/png`, `image/jpeg`, `image/gif` | Extension of `filename` in the list below |
| Checked after the scan (worker reads `Range: bytes=0-4095`) | Magic number matches the declared type: PNG `89 50 4E 47 0D 0A 1A 0A`, JPEG `FF D8 FF`, GIF `GIF87a`/`GIF89a` | Magic number matches the extension's family (below) |
| Served as | Its image type, `inline` | `application/octet-stream`, `attachment` |

No SVG (can carry script), no WebP (Outlook for Windows doesn't show it), as IE-58.

Attachment types: legacy's list (`file-extensions.service.ts:3-37`), each checked against a small table of signatures written in
`packages/core/src/uploads/` (no new dependency; the list is short):

| Family | Extensions | Check on the first bytes |
|---|---|---|
| PDF | pdf | `%PDF-` |
| Office Open XML and OpenDocument (zip) | docx, xlsx, pptx, odb, odf, odg, ods, sxc, sxd, sxi, sxw | `50 4B 03 04` |
| OLE compound | mpp | `D0 CF 11 E0 A1 B1 1A E1` |
| Images | png, jpg, jpeg, gif, bmp, tif, tiff | PNG, JPEG, GIF as above; `BM`; `49 49 2A 00` or `4D 4D 00 2A` |
| RTF | rtf | `{\rtf` |
| CAD | dwg | `AC10` |
| Video | avi, wmv, mpeg, mpg | `RIFF`....`AVI `; ASF GUID `30 26 B2 75 8E 66 CF 11`; `00 00 01 BA` or `00 00 01 B3` |
| Text | csv, txt, asc, dxf | the 4 KiB read is valid UTF-8 with no NUL byte |

`dgn`, `dwf` and `ent` have no signature to check; Q-U2 proposes dropping them. Since every attachment is served as an
`application/octet-stream` download, the check is about refusing mislabelled files early, not about what the browser runs.

The officer's name for the file: NUL and control characters removed, path separators replaced by `_`, trimmed, at most 255
characters (else 400 `fields`). It is stored only in Postgres (IE-58: never in a key or a URL).

## 5. Status: one state machine

`files.status`: `pending` → on the scan result:
- `NO_THREATS_FOUND`: the worker reads the first 4 KiB and checks §4 → `ready`, or `wrong_type` (object deleted).
- `THREATS_FOUND` → `infected`: audit `file.infected` (system), then every version deleted (IE-58 item 5).
- `UNSUPPORTED` → `unsupported` (for example a password-protected archive: it can't be scanned, so it is never served; fail
  closed, IE-58). `FAILED`, `ACCESS_DENIED` → `scan_failed` (alarmed, IE-58).
- No object an hour after presign → `abandoned`.
No result 15 minutes after the object arrived → `scan_failed`. Ops takedown sets `removed` (runbook, IE-58 item 5).
Metric `upload_scan{result=ready|wrong_type|infected|unsupported|scan_failed|abandoned}`; alarms on `infected` > 0 and
`scan_failed` > 0 in 15 minutes (IE-58 §13). Only `ready` is usable. Every state but `pending` is final; the handler
updates only `WHERE status = 'pending'`, so a replayed event changes nothing.

What the officer sees (UX-72 words it): while the PUT runs, progress; `pending` "Checking for viruses…" (an image shows a
placeholder of its size, not the picture: its public URL answers 403 until it is clean, IE-58's error TTL 0 keeps that
uncached); `ready` the image, or the attachment link; `infected` "This file has a virus. It was deleted."; `unsupported`
"This file couldn't be checked for viruses, so it can't be used. Password-protected files can't be checked.";
`scan_failed` and `abandoned` "Upload it again."; `wrong_type` "This file isn't a <type>."; too big or a type not allowed is
refused in the browser before upload and by the api (400 `fields`).

## 6. Public URLs and serving

**Agreed with IE-58 items 1, 2 and 6.**
- **Images:** `<FILES_PUBLIC_ORIGIN>/images/<uuid>.<ext>`, served by CloudFront from the bucket, which the bucket policy
  lets read only `images/*` tagged `NO_THREATS_FOUND`. The app doesn't serve them and doesn't check status per fetch: the tag
  gate is the check. So the **public gate is the scan tag, not `status`**: CloudFront serves an image as soon as GuardDuty
  tags it clean, a moment before the worker's signature check sets `ready` or `wrong_type`. That window is safe because of
  IE-58's response headers (`nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, the signed image type);
  `pending` only stops the officer using the file. The editor may put the URL into the draft as soon as the upload starts; it leaves the
  officer's browser only through a test or a send, which need `ready`, so no copy can be cached unclean or as `wrong_type`
  except by the uploader, and no CloudFront invalidation is needed (IE-59). The editor shows a placeholder, never fetches
  the URL, until `ready`. One reason this beats a 302 from the api (which I'd first sketched): the email's image URL never
  touches the api, so Apple Mail's delivery-time fetches at the send rate (IE-58: about 350 a second during a big send) can't
  compete with officers or trip the site-wide per-IP WAF rule.
- **Attachments:** `<APP_ORIGIN>/a/<uuid>`, no filename in the path (paths aren't masked in WAF logs; IE-58). `auth: 'public'`.
  The api reads the row (writer, arch §5.4): `ready` → 302 to a 5-minute presigned GET with
  `response-content-type=application/octet-stream` and `response-content-disposition=attachment; filename="<ASCII fallback>"; filename*=UTF-8''<RFC 5987 encoded name>`;
  the 302 itself carries `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`.
  `pending`, unknown or malformed id → 404; `infected`, `unsupported`, `wrong_type`, `scan_failed`, `abandoned`, `removed` → 410.
  An image id under `/a/` is 404 (attachments only), and the renderer never accepts a `/files/` key as an image.
- The link in the body is a plain `<a href>` with the file name as its text (legacy), inserted by the editor; the officer can
  edit the text.
- Arch §4.2's `/attachments/:id/:fileName` becomes `/a/:id`; legacy's path is not served (D-045).

### 6.1 Allow-list (S-033) and CSP

- **`isAllowedImageSrc(src, { field, filesOrigin })`** gains one case: `new URL(src).origin === filesOrigin` and the path matches
  `^/images/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|gif)$`. `IMAGE_HOSTS` doesn't change.
  `filesOrigin` comes from config `FILES_PUBLIC_ORIGIN` on the server (api and both workers; the renderer passes it, ADR-0005
  row R) and from the api at run time in the browser (IE-58 item 6; FE-138 picks the field or `<meta>`). An origin match, not
  a host match, so local `http://localhost:8333/…` works and production refuses an `http:` value (IE-58).
  **As built (FE-138, ef28ef0, accepted):** `FILES_PUBLIC_ORIGIN` is a prefix, because path-style SeaweedFS puts the bucket in
  the path locally (`http://localhost:8333/attachments`); in AWS it is the bare CloudFront origin, and production config
  refuses anything but a bare `https:` origin. The match (`contracts/src/images.ts#isUploadedImageSrc`) is
  `src.startsWith(prefix + '/')` with the rest exactly `^/images/<uuid>\.(png|jpg|gif)$` (lower-case, no query, fragment, `..`
  or extra segment), **and `new URL(src).href === src`**, so the string judged is exactly what the browser fetches (no tab,
  newline, backslash or percent-encoding the URL parser would rewrite).
- The flag copy (`IMAGE_HOSTS_RULE`) adds "or upload it here" (UX-72).
- **App CSP:** `img-src` adds `FILES_PUBLIC_ORIGIN`; `connect-src` adds the attachments bucket's regional origin, derived from
  the presigner at start-up like `uploadsOrigin` (`apps/api/src/app.ts:73`). **Preview CSP** (`apps/api/src/campaigns.ts`) and
  the **unlock page CSP** (SA-66 §6.3) add `FILES_PUBLIC_ORIGIN` to `img-src`. Attachment links need no CSP change.
- Protected Message B may use uploaded images; the browser applies the same predicate before encrypting, and refuses to
  encrypt until each one is `ready`, since no server blocker can see Message B (SA-66 §3.3).

## 7. Test and send

- `draftBlockers` reads the file ids in the stored body with the S-033 parse (`img src` and, new, `a href`; the xss-parser
  pass in `blockers.ts`, not a regex): images by §6.1's pattern, attachments by `<APP_ORIGIN>/a/<uuid>`. One query over
  `files` for those ids where `owner_user_id` is the campaign's owner. New blockers in `TestBlockerCode`:
  - `file_checking { name }`: a referenced file is `pending`.
  - `file_unusable { name?, reason: 'infected' | 'unsupported' | 'wrong_type' | 'scan_failed' | 'abandoned' | 'removed' | 'not_found' }`.
    `not_found` covers an unknown id and another officer's file (one answer, as the 404 rule), so pasting a colleague's file
    link asks the officer to upload their own copy.
  Both carry `fileId` (FE-139, accepted): the id is already in the officer's own body, so the page names each file from its
  link text or alt text; for `not_found` it is only the pasted id echoed back, with no name or status.
- A field value holding a files URL (a per-recipient image) is judged by the renderer's pattern only; if that file isn't clean,
  CloudFront answers 403 and the image doesn't show, as with any broken image.
- `messageHash` is unchanged. The body holds each file's URL, every upload is a new id, and an object is never overwritten,
  so a changed attachment is a changed body. The reserved attachment list and the `sha256` column go (§9).

### 7.1 Never served, linked or sent before clean (D-163)

Three independent gates: (1) the bucket policy denies `GetObject` without the `NO_THREATS_FOUND` tag, a missing tag
included, so CloudFront and presigned GETs both fail; (2) `/a/<id>` redirects only a `ready` row; (3) test and send are blocked
while any referenced file isn't `ready`. A campaign whose image or attachment fails the scan can't be tested, sent or
scheduled until the officer removes or replaces it (`file_unusable` names the file); one already scheduled or sending can't
hold such a file, because the blockers ran before it left draft and a file's status never goes back to `ready`. A per-recipient
image from a field (§7) isn't blocked but is still never served unclean (gate 1).

## 8. Retention: keep uploads (IE-58 item 5 withdrawn in IE-59)

IE-58 proposes deleting uploads that no saved message references 7 days after upload. I recommend **no automatic deletion in
wave 3**, for these reasons:
- "Referenced" can't be computed for protected campaigns: Message B is encrypted in the browser, so an image used only there is
  invisible to the server and would be deleted while citizens can still unlock the message (SA-66).
- A draft saved, left for two weeks, then tested and sent would have its images deleted under it unless every autosave records
  references, which puts a write on the hottest path or a body scan in a nightly job.
- A wrong deletion breaks images in emails already in citizens' inboxes, with no way back. Keeping costs about $12 a month per
  500 GB (IE-58), and the daily limits (§3.1) bound what one session can add.
- Abuse is handled by the limits, `file.uploaded` audit rows, and the takedown runbook.

So: deleting or duplicating a campaign never touches files; a duplicate references the same URLs (SA-68). Infected objects are
deleted at once. A cleanup of never-used uploads can be its own later story, designed with a recorded reference (marked at test
send and send, plus a list the browser declares for Message B). Q-U3.

## 9. Migration `0016` (fullstack-engineer-3, after `0015`)

The table is empty and unused (only a schema object and a comment refer to it), so it is renamed and reshaped now:

```sql
ALTER TABLE common_attachments RENAME TO files;
ALTER TABLE files DROP COLUMN sha256;                       -- the api never sees the bytes; the URL is the identity (§7)
ALTER TABLE files DROP CONSTRAINT common_attachments_scan_status_check;
ALTER TABLE files RENAME COLUMN scan_status TO status;
ALTER TABLE files ADD CONSTRAINT files_status_check CHECK (status IN ('pending', 'ready', 'infected', 'unsupported',
  'scan_failed', 'wrong_type', 'abandoned', 'removed'));
ALTER TABLE files ADD COLUMN kind text NOT NULL CHECK (kind IN ('image', 'attachment'));
ALTER TABLE files ADD COLUMN campaign_id bigint NOT NULL REFERENCES campaigns(id); -- the draft it was uploaded from
ALTER TABLE files ADD COLUMN status_at timestamptz;
ALTER TABLE files ADD CONSTRAINT files_size_check CHECK (size BETWEEN 1 AND 52428800);
ALTER TABLE files ADD CONSTRAINT files_name_check CHECK (char_length(original_name) BETWEEN 1 AND 255);
CREATE UNIQUE INDEX files_s3_key_key ON files (s3_key);
CREATE INDEX files_pending_idx ON files (created_at) WHERE status = 'pending';
```

(Rename the FK constraint to `files_owner_user_id_users_id_fk` too, so drizzle-kit's next diff is clean.) `0016` also carries
SA-68's campaign-action changes if any. `AUDIT_ACTIONS` gains `file.uploaded` (`{ fileId, kind, campaignId, filename, size }`,
as `campaign.recipients_imported` keeps the CSV's name) and `file.infected` (system, `{ fileId }`).

## 10. Editor (UX-72, FE-139, FE-140)

- Image: toolbar button, file input and drag-and-drop onto the body (no `react-dropzone`: native events). Attachment: a
  toolbar button that inserts the link at the cursor. "Images by URL" stays as built.
- Chunk budget: editor 142.5 of 150 kB. Controls and drop handler inline (about 1-2 kB, IE-60); the upload state machine in
  a module the editor `import()`s on first use; FE-139 states the chunk size before building.
- One upload at a time per control is enough for wave 3 (legacy took one file).

## 11. Invariants (checklist section M)

- M14 A presign with a size over the cap, an image type other than PNG, JPEG or GIF, or an attachment extension off the list is
  400 and creates no row; a PUT with another length or `Content-Type` than signed is refused by S3 (SeaweedFS test, as §1.1).
- M15 A file is usable only when `ready`; `ready` needs a clean scan result **and** a matching signature; a replayed scan event
  changes nothing.
- M16 `/a/<id>` answers 302 only for a `ready` attachment, with `attachment` disposition and `application/octet-stream`; every
  other state 404 or 410; the 302 is `no-store`.
- M17 Test and send are blocked while a referenced file is `pending` (`file_checking`) or unusable, including another officer's
  file (`not_found`).
- M18 `isAllowedImageSrc` accepts `<FILES_PUBLIC_ORIGIN>/images/<uuid>.<ext>` and nothing else on that origin (not `/files/…`,
  not another path), in the editor, the blocker and the renderer.
- M19 The 101st image or the 21st attachment presign in 24 h for one officer is 429 and creates no row.
- M20 No S3 key, URL or metric contains the officer's file name.
- M21 Deleting or duplicating a campaign changes no `files` row or object.
- M22 A `THREATS_FOUND` result leaves the row `infected`, an audit row, and no object version.
- M22a Never before clean: an object with no tag, or any tag but `NO_THREATS_FOUND`, is refused by the bucket policy
  (staging check through CloudFront and a presigned GET; locally the fake's tag is checked by the app gates); `/a/<id>`
  redirects only `ready`; test and send are blocked for any referenced file not `ready`.
- M22b An object with no scan result 15 minutes after it arrived becomes `scan_failed`; a presign never used becomes
  `abandoned` after an hour.

## Questions for PM

- **Q-U1** Image size cap: **5 MiB** (recommended, IE-58 agrees; email images are usually well under 1 MB), or another number.
- **Q-U2** Attachment types: legacy's transactional list without `dgn`, `dwf` and `ent` (recommended; they have no signature
  to check and are rare), or keep them on extension alone.
- **Q-U3** Retention of uploads: keep every upload in wave 3 (recommended, §8), or IE-58's deletion of never-referenced
  uploads after 7 days (needs reference tracking, and can't see images used only in protected Message B).
- **Q-U4** Password-protected PDFs and other files GuardDuty can't open are refused (`unsupported`, fail closed, IE-58). Agencies
  sometimes attach password-protected PDFs. Accept the refusal (recommended: an unscanned file on a government link is the
  risk D-006 exists for), or allow them with a warning?
