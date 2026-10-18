// Public interface of the campaigns module. Other modules import only this file (lint rule postwoman/module-boundaries).
import { and, eq, isNull } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { campaigns } from './schema.js';

/** True if the officer owns this campaign and it isn't deleted. Pass the writer (arch §5.4). */
export async function ownsCampaign(db: Db, id: number, userId: number): Promise<boolean> {
  const rows = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(and(eq(campaigns.id, id), eq(campaigns.ownerUserId, userId), isNull(campaigns.deletedAt)));
  return rows.length === 1;
}
