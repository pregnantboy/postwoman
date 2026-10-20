import type { Express } from 'express';
import { z } from 'zod';
import { UPLOAD_FILENAME_MAX, UPLOAD_MAX_BYTES, type RecipientsState, type StartedImport, type UploadUrl } from '@postwoman/contracts';
import { AppError, campaigns, recipients, type DbWriter, type JobsQueue, type Uploads } from '@postwoman/core';
import { idParam, ownCampaign } from './access.js';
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

/** Recipients change only on drafts (legacy canEditCampaign, campaign.middleware.ts:28-44). */
async function requireDraft(db: DbWriter, campaignId: number, ownerId: number) {
  const draft = await campaigns.getDraft(db, campaignId, ownerId);
  if (!draft) throw new AppError(404, 'not_found', 'Not found');
  if (draft.status !== 'draft') throw new AppError(409, 'not_editable', 'Only drafts can be edited');
}

export function recipientRoutes(app: Express, { db, uploads, jobs }: { db: DbWriter; uploads: Uploads; jobs: JobsQueue }) {
  // The Recipients step and its "N checked so far" poll, on the writer (arch §5.4). Polling isn't
  // officer activity, so it never extends the session (D-054 (3)).
  route(app, {
    method: 'get', path: '/api/campaigns/:campaignId/recipients', auth: 'session', access: ownCampaign, touch: false,
    params: idParam('campaignId'), query: noQuery, body: noBody,
    handler: async ({ params }, _req, res) => {
      const [imports, fields] = await Promise.all([recipients.importState(db, params.campaignId), campaigns.messageFields(db, params.campaignId)]);
      const state: RecipientsState = { ...imports, fields: fields.filter((f) => f !== 'recipient') };
      res.set('Cache-Control', 'no-store').json(state);
    },
  });

  route(app, {
    method: 'post', path: '/api/campaigns/:campaignId/upload', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: uploadBody,
    handler: async ({ params, body }, req, res) => {
      await requireDraft(db, params.campaignId, req.user!.id);
      // An empty file has no rows, which is the J3 error the officer sees, not the size one (D-082).
      if (body.size === 0) throw new AppError(400, 'empty_file', 'Your file has no rows');
      const key = recipients.newUploadKey(params.campaignId);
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
      await requireDraft(db, params.campaignId, req.user!.id);
      if (!recipients.isUploadKeyFor(body.key, params.campaignId)) throw new AppError(400, 'invalid_upload', 'Upload the file again');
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
}
