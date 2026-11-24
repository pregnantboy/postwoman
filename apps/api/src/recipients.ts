import type { Express } from 'express';
import { z } from 'zod';
import {
  DOWNLOAD_KINDS,
  UPLOAD_FILENAME_MAX,
  UPLOAD_MAX_BYTES,
  type RecipientRowsPage,
  type RecipientsReview,
  type RecipientsState,
  type StartedImport,
  type UploadUrl,
} from '@postwoman/contracts';
import { AppError, campaigns, lists, recipients, type DbWriter, type JobsQueue, type Uploads } from '@postwoman/core';
import { idParam, ownCampaign } from './access.js';
import { listRoutes } from './lists.js';
import { noBody, noQuery, route } from './route.js';

// S-040 CSV upload, straight to S3 (arch §6.1 step 1; legacy took the same two steps,
// legacy/backend/src/core/services/upload.service.ts getUploadParameters + the upload-complete route).
// `.csv` only in MVP (J3; .xlsx is S-121). Postgres text can't hold NUL, so it's a 400 (SA-20).
const filename = z
  .string()
  .trim()
  .min(1)
  .max(UPLOAD_FILENAME_MAX)
  .refine((s) => !s.includes('\u0000'), 'File names cannot contain NUL characters')
  .refine((s) => s.toLowerCase().endsWith('.csv'), 'Upload a .csv file');
const uploadBody = z.strictObject({
  filename,
  size: z.number().int().min(0).max(UPLOAD_MAX_BYTES, 'Files can be up to 200 MB'),
});
const importBody = z.strictObject({ key: z.string().max(200), filename });

const DOWNLOAD_NAMES = { invalid: 'invalid', duplicate: 'repeated', unsubscribed: 'unsubscribed', blacklisted: 'bounced-or-spam', empty: 'empty', not_sent: 'not-sent' } as const;
/** not_sent's reason for each row that isn't invalid, in the Singpass review's words (UX-73 `review`). */
const STATUS_TEXT = { duplicate: 'Repeated (same email and NRIC or FIN)', unsubscribed: 'Unsubscribed', blacklisted: 'An earlier email to this address bounced or was marked as spam' } as const;
const downloadQuery = z.strictObject({ kind: z.enum(DOWNLOAD_KINDS), field: z.string().min(1).max(200).optional() }).refine((q) => (q.kind === 'empty') === !!q.field, 'field goes with kind=empty only');
const rowNo = z.coerce.number().int().min(1).max(10_000_000);
const rowsQuery = z
  .strictObject({
    q: z.string().trim().min(1).max(254).refine((s) => !s.includes('\u0000')).optional(),
    after: rowNo.optional(),
    before: rowNo.optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
  })
  .refine((x) => [x.q, x.after, x.before].filter((v) => v !== undefined).length <= 1, 'Use one of q, after or before');
const settingsBody = z.strictObject({ keepDuplicates: z.boolean() });
const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const targetBody = z.union([z.strictObject({ type: z.literal('import') }), z.strictObject({ type: z.literal('list'), listId: id })]);

/** The download's reason column, in the words the review shows. */
const REASON_TEXT = { invalid_email: 'Not a valid email address', missing_recipient: 'No email address', field_count: 'Wrong number of columns', invalid_nric: "The NRIC or FIN isn't in the right format", message_too_large: 'The message is over 256 KB once filled in' } as const;

/** Recipients change only on drafts (legacy canEditCampaign, campaign.middleware.ts:28-44). */
async function requireDraft(db: DbWriter, campaignId: number, ownerId: number) {
  const draft = await campaigns.getDraft(db, campaignId, ownerId);
  if (!draft) throw new AppError(404, 'not_found', 'Not found');
  if (draft.status !== 'draft') throw new AppError(409, 'not_editable', 'Only drafts can be edited');
  return draft;
}

export function recipientRoutes(app: Express, { db, uploads, jobs }: { db: DbWriter; uploads: Uploads; jobs: JobsQueue }) {
  // The Recipients step and its "N checked so far" poll, on the writer (arch §5.4). Polling isn't
  // officer activity, so it never extends the session (D-054 (3)).
  route(app, {
    method: 'get', path: '/api/campaigns/:campaignId/recipients', auth: 'session', access: ownCampaign, touch: false,
    params: idParam('campaignId'), query: noQuery, body: noBody,
    handler: async ({ params }, _req, res) => {
      const [imports, target, fields] = await Promise.all([
        recipients.importState(db, params.campaignId),
        lists.targetOf(db, params.campaignId),
        campaigns.messageFields(db, params.campaignId),
      ]);
      const state: RecipientsState = { ...imports, target, fields: fields.filter((f) => f !== 'recipient') };
      res.set('Cache-Control', 'no-store').json(state);
    },
  });

  route(app, {
    method: 'post', path: '/api/campaigns/:campaignId/upload', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: uploadBody,
    handler: async ({ params, body }, req, res) => {
      const { kind } = await requireDraft(db, params.campaignId, req.user!.id);
      // An empty file has no rows, which is the J3 error the officer sees, not the size one (D-082).
      if (body.size === 0) throw new AppError(400, 'empty_file', 'Your file has no rows');
      const key = recipients.newUploadKey(params.campaignId, kind);
      const { url, expiresAt } = await uploads.presignPut(key, body.size);
      res.json({ url, key, expiresAt: expiresAt.toISOString() } satisfies UploadUrl);
    },
  });

  // After the browser's PUT. The api can't read uploads (no s3:GetObject, infra.md §1.1): S3 enforced
  // the signed length, and jobs:import fails the import if the object is missing or over the cap.
  route(app, {
    method: 'post', path: '/api/campaigns/:campaignId/imports', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: importBody,
    handler: async ({ params, body }, req, res) => {
      const { kind } = await requireDraft(db, params.campaignId, req.user!.id);
      if (!recipients.isUploadKeyFor(body.key, params.campaignId, kind)) throw new AppError(400, 'invalid_upload', 'Upload the file again');
      const started: StartedImport = await recipients.startCampaignImport(db, {
        campaignId: params.campaignId,
        actorUserId: req.user!.id,
        ip: req.ip ?? null,
        key: body.key,
        filename: body.filename,
      });
      // After the commit (arch §6.5). No job means nothing would ever check the file, so the import
      // fails rather than staying `processing` (SA-23 R2).
      try {
        await recipients.enqueueImport(jobs, started.id);
      } catch (err) {
        req.log.error({ err }, 'could not enqueue jobs:import');
        await recipients.failImport(db, started.id, 'internal');
        throw new AppError(503, 'unavailable', 'We couldn’t start checking your file. Try again.');
      }
      res.status(201).json(started);
    },
  });

  // S-041 review: counts, field check, the first invalid rows and the first recipients (on the writer, R17).
  route(app, {
    method: 'get', path: '/api/campaigns/:campaignId/recipients/review', auth: 'session', access: ownCampaign, touch: false,
    params: idParam('campaignId'), query: noQuery, body: noBody,
    handler: async ({ params }, req, res) => {
      const [keepDuplicates, messageFields] = await Promise.all([campaigns.keepsDuplicates(db, params.campaignId), campaigns.messageFields(db, params.campaignId)]);
      const body: RecipientsReview | null = await recipients.review(db, { campaignId: params.campaignId, keepDuplicates, messageFields });
      if (!body) throw new AppError(404, 'no_recipients', 'No checked recipients yet');
      res.set('Cache-Control', 'no-store').json(body);
    },
  });

  // Rows that will receive the email (FE-32): Find on the Recipients step and the test-send row picker.
  route(app, {
    method: 'get', path: '/api/campaigns/:campaignId/recipients/rows', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: rowsQuery, body: noBody,
    handler: async ({ params, query }, req, res) => {
      const keepDuplicates = await campaigns.keepsDuplicates(db, params.campaignId);
      const page: RecipientRowsPage | null = await recipients.recipientRows(db, { campaignId: params.campaignId, keepDuplicates, ...query });
      if (!page) throw new AppError(404, 'no_recipients', 'No checked recipients yet');
      res.set('Cache-Control', 'no-store').json(page);
    },
  });

  // Problem rows as CSV, streamed page by page, with a reason column for invalid rows (S-041).
  route(app, {
    method: 'get', path: '/api/campaigns/:campaignId/recipients/download', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: downloadQuery, body: noBody,
    handler: async ({ params, query }, req, res) => {
      const found = await recipients.downloadRows(db, { campaignId: params.campaignId, kind: query.kind, field: query.field });
      if (!found) throw new AppError(404, 'no_recipients', 'No checked recipients yet');
      const base = found.filename.replace(/\.csv$/i, '').replace(/[^\w.-]+/g, '-');
      const name = `${base}-${DOWNLOAD_NAMES[query.kind]}${query.field ? `-${query.field.replace(/[^\w.-]+/g, '-')}` : ''}.csv`;
      res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' });
      const reason = query.kind === 'invalid' || query.kind === 'not_sent';
      const why = (r: { status: string; reason?: keyof typeof REASON_TEXT | null }) =>
        r.status === 'invalid' || query.kind === 'invalid' ? REASON_TEXT[r.reason ?? 'invalid_email'] : (STATUS_TEXT[r.status as keyof typeof STATUS_TEXT] ?? '');
      const line = (cells: string[]) => cells.map(recipients.csvCell).join(',') + '\r\n';
      res.write(line(['row', ...found.columns, ...(reason ? ['reason'] : [])]));
      // A cancelled download closes the socket: stop reading pages then, and never wait on a drain that won't come.
      let closed = false;
      res.once('close', () => (closed = true));
      for await (const page of found.pages) {
        if (closed) break;
        const chunk = page.map((r) => line([String(r.rowNo), ...found.columns.map((c) => r.params[c] ?? ''), ...(reason ? [why(r)] : [])])).join('');
        if (!res.write(chunk)) {
          await new Promise((resolve) => {
            res.once('drain', resolve);
            res.once('close', resolve);
          });
        }
      }
      if (!closed) res.end();
    },
  });

  route(app, {
    method: 'put', path: '/api/campaigns/:campaignId/recipients/settings', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: settingsBody,
    handler: async ({ params, body }, req, res) => {
      await campaigns.setKeepDuplicates(db, { id: params.campaignId, ownerId: req.user!.id, keepDuplicates: body.keepDuplicates });
      res.json(body);
    },
  });

  // A list or the campaign's own CSV (S-043, SA-59 §7): drafts only, an absolute value, no version bump.
  route(app, {
    method: 'put', path: '/api/campaigns/:campaignId/recipients/target', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: targetBody,
    handler: async ({ params, body }, req, res) => {
      await lists.setTarget(db, { campaignId: params.campaignId, ownerId: req.user!.id, ip: req.ip ?? null, target: body });
      res.json(body);
    },
  });

  listRoutes(app, { db, uploads, jobs });

  // "Keep <old file>": a failed replacement is set aside on the server, so its error stays gone (D-087).
  route(app, {
    method: 'post', path: '/api/campaigns/:campaignId/imports/:importId/dismiss', auth: 'session', access: ownCampaign,
    params: z.strictObject({ ...idParam('campaignId').shape, ...idParam('importId').shape }), query: noQuery, body: noBody,
    handler: async ({ params }, req, res) => {
      await requireDraft(db, params.campaignId, req.user!.id);
      if (!(await recipients.dismissFailedImport(db, params.campaignId, params.importId))) throw new AppError(404, 'not_found', 'Not found');
      res.status(204).end();
    },
  });
}
