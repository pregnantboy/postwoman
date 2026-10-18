import type { Request } from 'express';
import { z } from 'zod';
import { AppError, campaigns, identity, recipients, type DbWriter } from '@postwoman/core';
import { type AccessPolicy, ownerPolicy } from './route.js';

// S-013, owner-only access (F-06). Legacy checked campaigns in
// legacy/backend/src/core/middlewares/campaign.middleware.ts#isCampaignOwnedByUser, answered 403
// for someone else's campaign, and forgot the check on /campaigns/:id/cancel. Here the route
// helper refuses an owned route without one of these policies, and another officer's resource is
// a 404, the same as a missing one, so ids can't be probed. ponytail: owner only; team_id
// (D-014) joins the check when teams land.

type Owns = (db: DbWriter, id: number, userId: number) => Promise<boolean>;

function ownedBy(param: string, owns: Owns): AccessPolicy {
  return ownerPolicy(async ({ params }, req: Request) => {
    const id = (params as Record<string, number>)[param]!;
    if (!req.user || !(await owns(req.app.get('db') as DbWriter, id, req.user.id))) throw new AppError(404, 'not_found', 'Not found');
    return true;
  });
}

export const ownCampaign = ownedBy('campaignId', campaigns.ownsCampaign);
export const ownList = ownedBy('listId', recipients.ownsList);
export const ownApiKey = ownedBy('keyId', identity.ownsApiKey);

/** `{ [name]: positive integer }` from the path, for owned routes; a huge id is a 400, not a 500 (SA G6). */
export const idParam = <N extends string>(name: N) =>
  z.strictObject({ [name]: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER) } as Record<N, z.ZodCoercedNumber>);
