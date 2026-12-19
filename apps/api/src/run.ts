import type { Express } from 'express';
import { z } from 'zod';
import { OPENS_FILTERS, reportFilename, type CampaignRunStatus, type OpensPage } from '@postwoman/contracts';
import { admin, AppError, delivery, recipients, singpass, withTx, type Db, type DbWriter, type JobsQueue } from '@postwoman/core';
import { idParam, ownCampaign } from './access.js';
import { noBody, noQuery, route } from './route.js';

const rowNo = z.coerce.number().int().min(1).max(10_000_000);
const opensQuery = z.strictObject({ filter: z.enum(OPENS_FILTERS).optional(), q: z.string().max(254).optional(), after: rowNo.optional(), before: rowNo.optional() });
/** "2026-11-25 08:14" in SGT, to the minute (D-188: exact, no rounding). */
const sgt = (d: Date) => new Date(new Date(d).getTime() + 8 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ');

// Run status (S-051, D-098 (2); SA-30 E15): the campaign page polls it after Send. Owner only; a
// campaign with no run (a draft) is a 404 like a missing one. Stop, Resume and the report (S-055, S-062;
// SA-54 §3, §4, §6 as ruled in D-147).
const REPORT_STREAMS = 2; // per api task, so one officer can't hold the reader pool (IE-47 item 6)
let streams = 0;

/** `singpass`: Singpass-verified email is on (S-158); off, its opens routes aren't registered, so they answer 404. */
export function runRoutes(app: Express, { db, dbRead, jobs, singpass: e14 = false }: { db: DbWriter; dbRead: Db; jobs?: JobsQueue; singpass?: boolean }) {
  const current = async (campaignId: number): Promise<CampaignRunStatus> => {
    const run = await delivery.runStatus(db, campaignId);
    if (!run) throw new AppError(404, 'not_found', 'Not found');
    return run;
  };

  route(app, {
    method: 'get', path: '/api/campaigns/:campaignId/run', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: noBody,
    // Polling isn't activity: an open status tab must not keep the session alive (D-054 (3)).
    touch: false,
    handler: async ({ params }, _req, res) => {
      res.json(await current(params.campaignId));
    },
  });

  // The delivery report as CSV (S-062), a plain link: streamed page by page, stopping when the officer cancels.
  route(app, {
    method: 'get', path: '/api/campaigns/:campaignId/report.csv', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: noBody,
    handler: async ({ params }, req, res) => {
      if (streams >= REPORT_STREAMS) throw new AppError(429, 'rate_limited', 'Too many reports are downloading. Try again in a minute.', undefined, { retryAfterSeconds: 60 });
      streams++;
      try {
        const found = await delivery.report(db, dbRead, { campaignId: params.campaignId, owner: req.user!, ip: req.ip ?? null });
        const name = reportFilename(found.name, found.asOf);
        res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' });
        const line = (cells: string[]) => cells.map(recipients.csvCell).join(',') + '\r\n';
        res.write(line(delivery.REPORT_COLUMNS));
        let closed = false;
        res.once('close', () => (closed = true));
        for await (const page of found.pages) {
          if (closed) break;
          if (!res.write(page.map((r) => line(delivery.reportCells(r))).join(''))) {
            await new Promise((resolve) => {
              res.once('drain', resolve);
              res.once('close', resolve);
            });
          }
        }
        if (!closed) res.end();
      } finally {
        streams--;
      }
    },
  });

  // Who opened a Singpass-verified message (S-151, ADR 0006 §6a, UX-74): the count, and the list while the emails exist.
  // Owner only; polled with the status page, so not activity.
  if (e14) route(app, {
    method: 'get', path: '/api/campaigns/:campaignId/opens', auth: 'session', access: ownCampaign, touch: false,
    params: idParam('campaignId'), query: opensQuery, body: noBody,
    handler: async ({ params, query }, _req, res) => {
      const page: OpensPage | null = await singpass.opens(db, params.campaignId, query);
      if (!page) throw new AppError(404, 'not_found', 'Not found');
      res.set('Cache-Control', 'no-store').json(page);
    },
  });

  // "Download this list (CSV)": email, opened, first opened (SGT) only (UX-74); audited, as the report export is.
  if (e14) route(app, {
    method: 'get', path: '/api/campaigns/:campaignId/opens.csv', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: z.strictObject({ filter: z.enum(OPENS_FILTERS).optional() }), body: noBody,
    handler: async ({ params, query }, req, res) => {
      const pages = await singpass.opensRows(db, params.campaignId, query.filter);
      if (!pages) throw new AppError(410, 'list_deleted', 'The list of who opened is deleted 30 days after sending');
      await withTx(db, (tx) => admin.audit(tx, { action: 'campaign.opens_exported', actorUserId: req.user!.id, actorIp: req.ip ?? null, resourceType: 'campaign', resourceId: params.campaignId, details: { filter: query.filter ?? 'everyone' } }));
      res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="who-opened.csv"', 'Cache-Control': 'no-store' });
      const line = (cells: string[]) => cells.map(recipients.csvCell).join(',') + '\r\n';
      res.write(line(['email', 'opened', 'first_opened_sgt']));
      let closed = false;
      res.once('close', () => (closed = true));
      for await (const page of pages) {
        if (closed) break;
        res.write(page.map((r) => line([r.email, r.firstOpenedAt ? 'yes' : 'no', r.firstOpenedAt ? sgt(r.firstOpenedAt) : ''])).join(''));
      }
      if (!closed) res.end();
    },
  });

  if (!jobs) return;

  // Stop (S-055): 202 when this stopped it, 200 for a run already stopped or halted. The stop job is added
  // after the commit; if that's lost, the reconciler re-adds it within a minute (SA-54 §3.3).
  route(app, {
    method: 'post', path: '/api/campaigns/:campaignId/stop', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: noBody,
    handler: async ({ params }, req, res) => {
      const { runId, stopped } = await delivery.stopCampaign(db, { campaignId: params.campaignId, owner: req.user!, ip: req.ip ?? null });
      if (stopped) await delivery.enqueueStop(jobs, runId).catch((err: unknown) => req.log.error({ err, runId }, 'could not enqueue jobs:stop-run'));
      res.status(stopped ? 202 : 200).json(await current(params.campaignId));
    },
  });

  // Resume and retry (S-055, S-056; D-146 (d), SA-68 §6): a retry run over the unsent and failed rows, and the
  // unconfirmed ones when asked; materialise is added after the commit.
  route(app, {
    method: 'post', path: '/api/campaigns/:campaignId/resume', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: z.union([z.undefined(), z.strictObject({ includeUnconfirmed: z.boolean().optional() })]),
    handler: async ({ params, body }, req, res) => {
      const { runId } = await delivery.resumeCampaign(db, { campaignId: params.campaignId, owner: req.user!, ip: req.ip ?? null, includeUnconfirmed: body?.includeUnconfirmed });
      await delivery.enqueueMaterialise(jobs, runId).catch((err: unknown) => req.log.error({ err, runId }, 'could not enqueue jobs:materialise'));
      res.status(202).json(await current(params.campaignId));
    },
  });
}
