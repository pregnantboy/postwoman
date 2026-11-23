import type { Express, Request } from 'express';
import { z } from 'zod';
import type { FileState, FileUpload } from '@postwoman/contracts';
import { AppError, uploads, type DbWriter, type FileUploads, type Redis } from '@postwoman/core';
import { idParam, ownCampaign } from './access.js';
import { noBody, noQuery, ownerPolicy, publicAccess, route } from './route.js';

// S-036 attachments and S-138 images (SA-67 §3, §6; D-163, D-164). The browser PUTs straight to the attachments
// bucket; nothing here touches a file's bytes. Legacy took the whole file through the api with no type check or scan
// and served it back inline under the officer's type (legacy/backend/src/core/routes/common-attachment.routes.ts,
// legacy/backend/src/core/middlewares/file-attachment.middleware.ts).

const fileBody = z.strictObject({
  kind: z.enum(['image', 'attachment']),
  filename: z.string().min(1).max(1000),
  size: z.number().int(),
  contentType: z.string().max(255),
});
const fileParam = z.strictObject({ fileId: z.uuid() });

/** The officer's own file, not taken down; another officer's is the same 404 as a missing one (S-013). */
const ownFile = ownerPolicy(async ({ params }, req: Request) => {
  const { fileId } = params as { fileId: string };
  if (!req.user || !(await uploads.ownsFile(req.app.get('db') as DbWriter, fileId, req.user.id))) throw new AppError(404, 'not_found', 'Not found');
  return true;
});

export function fileRoutes(app: Express, deps: { db: DbWriter; redis: Redis; files: FileUploads; origins: uploads.Origins }) {
  // Presign (SA-67 §3): drafts only, checked and counted, then a `pending` row and a 300 s PUT with type and length signed.
  route(app, {
    method: 'post', path: '/api/campaigns/:campaignId/files', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: fileBody,
    handler: async ({ params, body }, req, res) => {
      const upload: FileUpload = await uploads.createFile(
        { db: deps.db, redis: deps.redis, uploads: deps.files, origins: deps.origins },
        { campaignId: params.campaignId, owner: req.user!, request: body, ip: req.ip ?? null },
      );
      res.status(201).json(upload);
    },
  });

  // Polled every 2 s while the scan runs; not activity, so waiting on a scan never keeps a session alive.
  route(app, {
    method: 'get', path: '/api/files/:fileId', auth: 'session', access: ownFile, touch: false,
    params: fileParam, query: noQuery, body: noBody,
    handler: async ({ params }, _req, res) => {
      const file: FileState | null = await uploads.getFile(deps.db, params.fileId, deps.origins);
      if (!file) throw new AppError(404, 'not_found', 'Not found');
      res.json(file);
    },
  });

  // Citizens' attachment links (SA-67 §6, M16): a ready one is a 302 to a 5-minute octet-stream download; the id only
  // in the path (WAF logs keep paths), never the name. 404 for pending, unknown or an image; 410 once refused.
  route(app, {
    method: 'get', path: '/a/:id', auth: 'public', access: publicAccess,
    params: z.strictObject({ id: z.string().max(64) }), query: z.object({}), body: noBody,
    handler: async ({ params }, _req, res) => {
      const out = await uploads.attachmentDownload(deps.db, deps.files, params.id);
      res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' });
      if (out === 404 || out === 410) res.status(out).type('text/plain').send(out === 404 ? 'This file isn’t available.' : 'This file has been removed.');
      else res.redirect(302, out.url);
    },
  });
}
