import type { Express } from 'express';
import { z } from 'zod';
import type { CampaignScheduled, ScheduleCancelled, SendStarted } from '@postwoman/contracts';
import { campaigns, delivery, type Allowlist, type DbWriter, type JobsQueue, type uploads } from '@postwoman/core';
import { idParam, ownCampaign } from './access.js';
import { logImageBlocker } from './metrics.js';
import { noBody, noQuery, route } from './route.js';

// Send now (S-052a, S-051; SA-30 P-2) and schedule (S-054). The send commits first; the job that writes the deliveries
// is added after (arch §6.5).
const sendBody = z.strictObject({ version: z.number().int().positive(), sendWithoutTest: z.boolean().optional() });
// Schedule (S-054, SA-60 §5): ISO 8601 with an offset, so no browser's zone leaks in; one without is 400.
const at = z.iso.datetime({ offset: true });
const scheduleBody = sendBody.extend({ scheduledAt: at });
const rescheduleBody = z.strictObject({ scheduledAt: at });

export function sendRoutes(app: Express, { db, jobs, allowlist, origins }: { db: DbWriter; jobs: JobsQueue; allowlist: Allowlist | null; origins: uploads.Origins }) {
  route(app, {
    method: 'post', path: '/api/campaigns/:campaignId/send', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: sendBody,
    handler: async ({ params, body }, req, res) => {
      const started: SendStarted = await campaigns
        .startSend(db, { campaignId: params.campaignId, owner: req.user!, ip: req.ip ?? null, version: body.version, sendWithoutTest: body.sendWithoutTest, allowlist, origins })
        .catch((err: unknown) => {
          logImageBlocker(req, params.campaignId, err);
          throw err;
        });
      // The send is committed, so a lost job is not a failed send: the reconciler re-adds it within a
      // minute (P-10). Telling the officer it failed would be false.
      await delivery.enqueueMaterialise(jobs, started.runId).catch((err: unknown) => req.log.error({ err, runId: started.runId }, 'could not enqueue jobs:materialise'));
      res.status(202).json(started);
    },
  });

  // Schedule: every Send-now check, then the time on the database clock. The poller in worker-jobs starts it.
  route(app, {
    method: 'post', path: '/api/campaigns/:campaignId/schedule', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: scheduleBody,
    handler: async ({ params, body }, req, res) => {
      const { scheduledAt, ...send } = body;
      const scheduled: CampaignScheduled = await campaigns
        .scheduleSend(db, { campaignId: params.campaignId, owner: req.user!, ip: req.ip ?? null, ...send, scheduledAt, allowlist, origins })
        .catch((err: unknown) => {
          logImageBlocker(req, params.campaignId, err);
          throw err;
        });
      res.json(scheduled);
    },
  });

  route(app, {
    method: 'put', path: '/api/campaigns/:campaignId/schedule', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: rescheduleBody,
    handler: async ({ params, body }, req, res) => {
      const scheduled: CampaignScheduled = await campaigns.reschedule(db, { campaignId: params.campaignId, owner: req.user!, ip: req.ip ?? null, scheduledAt: body.scheduledAt });
      res.json(scheduled);
    },
  });

  route(app, {
    method: 'delete', path: '/api/campaigns/:campaignId/schedule', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: noBody,
    handler: async ({ params }, req, res) => {
      const cancelled: ScheduleCancelled = await campaigns.cancelSchedule(db, { campaignId: params.campaignId, owner: req.user!, ip: req.ip ?? null });
      res.json(cancelled);
    },
  });
}
