import type { Express } from 'express';
import { z } from 'zod';
import type { SendStarted } from '@postwoman/contracts';
import { campaigns, delivery, type Allowlist, type DbWriter, type JobsQueue } from '@postwoman/core';
import { idParam, ownCampaign } from './access.js';
import { logImageBlocker } from './metrics.js';
import { noQuery, route } from './route.js';

// Send now (S-052a, S-051; SA-30 P-2). The send commits first; the job that writes the deliveries
// is added after (arch §6.5).
const sendBody = z.strictObject({ version: z.number().int().positive(), sendWithoutTest: z.boolean().optional() });

export function sendRoutes(app: Express, { db, jobs, allowlist }: { db: DbWriter; jobs: JobsQueue; allowlist: Allowlist | null }) {
  route(app, {
    method: 'post', path: '/api/campaigns/:campaignId/send', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: sendBody,
    handler: async ({ params, body }, req, res) => {
      const started: SendStarted = await campaigns
        .startSend(db, { campaignId: params.campaignId, owner: req.user!, ip: req.ip ?? null, version: body.version, sendWithoutTest: body.sendWithoutTest, allowlist })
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
}
