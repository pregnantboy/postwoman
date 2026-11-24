import type { Express } from 'express';
import { z } from 'zod';
import { LIST_NAME_MAX, UPLOAD_FILENAME_MAX, UPLOAD_MAX_BYTES, type ListDetail, type ListImport, type ListMembersPage, type ListSummary, type ListUnsubscribesPage, type StartedImport, type UploadUrl } from '@postwoman/contracts';
import { AppError, lists, recipients, type DbWriter, type JobsQueue, type Uploads } from '@postwoman/core';
import { idParam, ownList } from './access.js';
import { noBody, noParams, noQuery, route, type AccessPolicy } from './route.js';

// Mailing lists (S-042; SA-59 §5, §6, §8, D-155). Officer-owned: every :listId route uses ownList, so
// another officer's list is the same 404 as a missing one (L8). Uploads go browser → S3 like campaign
// uploads, a paste included (the page turns it into a one-column CSV), so no list body ever reaches the
// api or the WAF's 8 KB body rule (infra.md §1.4 item 1).

const signedIn: AccessPolicy = (_i, req) => !!req.user;
const noNul = (s: string) => !s.includes('\u0000');
const nameBody = z.strictObject({ name: z.string().trim().min(1).max(LIST_NAME_MAX).refine(noNul, 'List names cannot contain NUL characters') });
const filename = z
  .string()
  .trim()
  .min(1)
  .max(UPLOAD_FILENAME_MAX)
  .refine(noNul, 'File names cannot contain NUL characters')
  .refine((s) => s.toLowerCase().endsWith('.csv'), 'Upload a .csv file');
const uploadBody = z.strictObject({ filename, size: z.number().int().min(0).max(UPLOAD_MAX_BYTES, 'Files can be up to 200 MB') });
const importBody = z.strictObject({ key: z.string().max(200), filename });
const applyBody = z.strictObject({ mode: z.enum(['add', 'replace', 'remove']), version: z.number().int().min(1) });
const cursor = z.string().min(1).max(2000);
const membersQuery = z
  .strictObject({ after: cursor.optional(), before: cursor.optional(), q: z.string().trim().min(1).max(254).refine(noNul).optional() })
  .refine((x) => [x.after, x.before, x.q].filter((v) => v !== undefined).length <= 1, 'Use one of after, before or q');
const unsubQuery = z.strictObject({ after: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional() });
const REASON_TEXT = { invalid_email: 'Not a valid email address', missing_recipient: 'No email address', field_count: 'Wrong number of columns', invalid_nric: "The NRIC or FIN isn't in the right format", message_too_large: 'The message is over 256 KB once filled in' } as const;
const listImportParams = z.strictObject({ ...idParam('listId').shape, ...idParam('importId').shape });

export function listRoutes(app: Express, { db, uploads, jobs }: { db: DbWriter; uploads: Uploads; jobs: JobsQueue }) {
  route(app, {
    method: 'get', path: '/api/lists', auth: 'session', access: signedIn,
    params: noParams, query: noQuery, body: noBody,
    handler: async (_i, req, res) => {
      const body: ListSummary[] = await lists.listLists(db, req.user!.id);
      res.set('Cache-Control', 'no-store').json(body);
    },
  });

  route(app, {
    method: 'post', path: '/api/lists', auth: 'session', access: signedIn,
    params: noParams, query: noQuery, body: nameBody,
    handler: async ({ body }, req, res) => {
      res.status(201).json(await lists.createList(db, { ownerId: req.user!.id, name: body.name, ip: req.ip ?? null }));
    },
  });

  route(app, {
    method: 'get', path: '/api/lists/:listId', auth: 'session', access: ownList,
    params: idParam('listId'), query: noQuery, body: noBody,
    handler: async ({ params }, _req, res) => {
      const body: ListDetail | null = await lists.getList(db, params.listId);
      if (!body) throw new AppError(404, 'not_found', 'Not found');
      res.set('Cache-Control', 'no-store').json(body);
    },
  });

  route(app, {
    method: 'put', path: '/api/lists/:listId/name', auth: 'session', access: ownList,
    params: idParam('listId'), query: noQuery, body: nameBody,
    handler: async ({ params, body }, req, res) => {
      await lists.renameList(db, { listId: params.listId, ownerId: req.user!.id, name: body.name, ip: req.ip ?? null });
      res.json(body);
    },
  });

  route(app, {
    method: 'get', path: '/api/lists/:listId/members', auth: 'session', access: ownList,
    params: idParam('listId'), query: membersQuery, body: noBody,
    handler: async ({ params, query }, _req, res) => {
      const body: ListMembersPage = await lists.members(db, params.listId, query);
      res.set('Cache-Control', 'no-store').json(body);
    },
  });

  route(app, {
    method: 'get', path: '/api/lists/:listId/unsubscribed', auth: 'session', access: ownList,
    params: idParam('listId'), query: unsubQuery, body: noBody,
    handler: async ({ params, query }, _req, res) => {
      const body: ListUnsubscribesPage = await lists.unsubscribes(db, params.listId, query.after);
      res.set('Cache-Control', 'no-store').json(body);
    },
  });

  route(app, {
    method: 'delete', path: '/api/lists/:listId', auth: 'session', access: ownList,
    params: idParam('listId'), query: noQuery, body: noBody,
    handler: async ({ params }, req, res) => {
      await lists.deleteList(db, { listId: params.listId, ownerId: req.user!.id, ip: req.ip ?? null });
      // After the commit; a lost job leaves members of a deleted list, which nothing reads. Logged, not fatal.
      await lists.enqueuePurge(jobs, params.listId).catch((err: Error) => req.log.error({ err }, 'could not enqueue jobs:list-purge'));
      res.status(204).end();
    },
  });

  route(app, {
    method: 'post', path: '/api/lists/:listId/upload', auth: 'session', access: ownList,
    params: idParam('listId'), query: noQuery, body: uploadBody,
    handler: async ({ params, body }, _req, res) => {
      if (body.size === 0) throw new AppError(400, 'empty_file', 'Your file has no rows');
      const key = lists.newListUploadKey(params.listId);
      const { url, expiresAt } = await uploads.presignPut(key, body.size);
      res.json({ url, key, expiresAt: expiresAt.toISOString() } satisfies UploadUrl);
    },
  });

  route(app, {
    method: 'post', path: '/api/lists/:listId/imports', auth: 'session', access: ownList,
    params: idParam('listId'), query: noQuery, body: importBody,
    handler: async ({ params, body }, req, res) => {
      if (!lists.isListUploadKeyFor(body.key, params.listId)) throw new AppError(400, 'invalid_upload', 'Upload the file again');
      const started: StartedImport = await lists.startListImport(db, { listId: params.listId, key: body.key, filename: body.filename });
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

  // Polled while the file is checked, then while it is applied (SA-59 §5).
  route(app, {
    method: 'get', path: '/api/lists/:listId/imports/:importId', auth: 'session', access: ownList, touch: false,
    params: listImportParams, query: noQuery, body: noBody,
    handler: async ({ params }, _req, res) => {
      const body: ListImport | null = await lists.getListImport(db, params.listId, params.importId);
      if (!body) throw new AppError(404, 'not_found', 'Not found');
      res.set('Cache-Control', 'no-store').json(body);
    },
  });

  // The summary's "Download invalid rows (CSV)", with a reason column, formula cells defused (as S-041's downloads).
  route(app, {
    method: 'get', path: '/api/lists/:listId/imports/:importId/invalid', auth: 'session', access: ownList,
    params: listImportParams, query: noQuery, body: noBody,
    handler: async ({ params }, _req, res) => {
      const found = await lists.invalidRows(db, params.listId, params.importId);
      if (!found) throw new AppError(404, 'not_found', 'Not found');
      const base = found.filename.replace(/\.csv$/i, '').replace(/[^\w.-]+/g, '-');
      res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${base}-invalid.csv"`, 'Cache-Control': 'no-store' });
      const line = (cells: string[]) => cells.map(recipients.csvCell).join(',') + '\r\n';
      res.write(line(['row', ...found.columns, 'reason']));
      for await (const page of found.pages) res.write(page.map((r) => line([String(r.rowNo), ...found.columns.map((c) => r.params[c] ?? ''), REASON_TEXT[r.reason as keyof typeof REASON_TEXT] ?? r.reason])).join(''));
      res.end();
    },
  });

  route(app, {
    method: 'post', path: '/api/lists/:listId/imports/:importId/apply', auth: 'session', access: ownList,
    params: listImportParams, query: noQuery, body: applyBody,
    handler: async ({ params, body }, req, res) => {
      await lists.acceptApply(db, { listId: params.listId, importId: params.importId, mode: body.mode, version: body.version, ownerId: req.user!.id, ip: req.ip ?? null });
      try {
        await lists.enqueueApply(jobs, params.importId);
      } catch (err) {
        req.log.error({ err }, 'could not enqueue jobs:list-apply');
        await lists.abandonApply(db, params.importId);
        throw new AppError(503, 'unavailable', 'We couldn’t save your changes. Try again.');
      }
      res.status(202).json({ status: 'applying' });
    },
  });
}
