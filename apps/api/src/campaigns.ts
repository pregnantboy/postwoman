import type { Express } from 'express';
import { z } from 'zod';
import {
  CAMPAIGN_NAME_MAX,
  CAMPAIGN_PAGE_SIZE,
  CAMPAIGN_SORTS,
  CAMPAIGN_STATUSES,
  type CampaignListPage,
  type CreatedCampaign,
} from '@postwoman/contracts';
import { campaigns, type Db, type DbWriter } from '@postwoman/core';
import { type AccessPolicy, noParams, noQuery, route } from './route.js';

// S-021 create, S-020 list. Both act only on the signed-in officer's own campaigns, so their
// policy is the session itself; routes with a :campaignId use the owner policies (access.ts).
const signedIn: AccessPolicy = (_i, req) => !!req.user;

// D-065: name 1 to 100 characters after trimming (legacy allowed 255, campaign.routes.ts:31).
const createBody = z.strictObject({
  name: z.string().trim().min(1).max(CAMPAIGN_NAME_MAX),
  kind: z.enum(['standard', 'protected']),
});
const listQuery = z.strictObject({
  q: z.string().max(200).optional(),
  status: z.enum([...CAMPAIGN_STATUSES, 'attention']).optional(),
  sort: z.enum(CAMPAIGN_SORTS).default('created_desc'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

export function campaignRoutes(app: Express, { db, dbRead }: { db: DbWriter; dbRead: Db }) {
  route(app, {
    method: 'post', path: '/api/campaigns', auth: 'session', access: signedIn,
    params: noParams, query: noQuery, body: createBody,
    handler: async ({ body }, req, res) => {
      const created: CreatedCampaign = await campaigns.createCampaign(db, { owner: req.user!, ...body, ip: req.ip ?? null });
      res.status(201).json(created);
    },
  });

  // The list is lag-tolerant, so it reads the replica (arch §5.4).
  route(app, {
    method: 'get', path: '/api/campaigns', auth: 'session', access: signedIn,
    params: noParams, query: listQuery, body: z.undefined(),
    handler: async ({ query }, req, res) => {
      const page: CampaignListPage = await campaigns.listCampaigns(dbRead, req.user!.id, { ...query, pageSize: CAMPAIGN_PAGE_SIZE });
      res.json(page);
    },
  });
}
