import type { Express } from 'express';
import { AppError, delivery, type DbWriter } from '@postwoman/core';
import { idParam, ownCampaign } from './access.js';
import { noBody, noQuery, route } from './route.js';

// Run status (S-051, D-098 (2); SA-30 E15): the campaign page polls it after Send. Owner only; a
// campaign with no run (a draft) is a 404 like a missing one.
export function runRoutes(app: Express, db: DbWriter) {
  route(app, {
    method: 'get', path: '/api/campaigns/:campaignId/run', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: noBody,
    // Polling isn't activity: an open status tab must not keep the session alive (D-054 (3)).
    touch: false,
    handler: async ({ params }, _req, res) => {
      const run = await delivery.runStatus(db, params.campaignId);
      if (!run) throw new AppError(404, 'not_found', 'Not found');
      res.json(run);
    },
  });
}
