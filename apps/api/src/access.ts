import type { Request } from 'express';
import { z } from 'zod';
import { AppError, campaigns, identity, recipients, type Db } from '@postwoman/core';
import { type AccessPolicy, ownerPolicy } from './route.js';

// S-013, owner-only access (F-06). Legacy checked campaigns in
// legacy/backend/src/core/middlewares/campaign.middleware.ts#isCampaignOwnedByUser, answered 403
// for someone else's campaign, and forgot the check on /campaigns/:id/cancel. Here the route
// helper refuses an owned route without one of these policies, and another officer's resource is
// a 404, the same as a missing one, so ids can't be probed. ponytail: owner only; team_id
// (D-014) joins the check when teams land.

type Lookup = (db: Db, id: number) => Promise<number | null>;

function ownedBy(param: string, lookup: Lookup): AccessPolicy {
  return ownerPolicy(async ({ params }, req: Request) => {
    const id = (params as Record<string, number>)[param]!;
    const owner = await lookup(req.app.get('db') as Db, id);
    if (owner === null || owner !== req.user?.id) throw new AppError(404, 'not_found', 'Not found');
    return true;
  });
}

export const ownCampaign = ownedBy('campaignId', campaigns.campaignOwner);
export const ownList = ownedBy('listId', recipients.listOwner);
export const ownApiKey = ownedBy('keyId', identity.apiKeyOwner);

/** `{ [name]: positive integer }` from the path, for owned routes. */
export const idParam = <N extends string>(name: N) => z.strictObject({ [name]: z.coerce.number().int().positive() } as Record<N, z.ZodCoercedNumber>);
