// Public interface of the campaigns module. Other modules import only this file (lint rule postwoman/module-boundaries).
import { eq } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { campaigns } from './schema.js';

/** Owner of a campaign, or null if there is none (deleted counts as none). On the writer (arch §5.4). */
export async function campaignOwner(db: Db, id: number): Promise<number | null> {
  const [row] = await db.select({ owner: campaigns.ownerUserId, deletedAt: campaigns.deletedAt }).from(campaigns).where(eq(campaigns.id, id));
  return row && !row.deletedAt ? row.owner : null;
}
