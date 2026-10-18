// Public interface of the recipients module. Other modules import only this file (lint rule postwoman/module-boundaries).
import { eq } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { mailingLists } from './schema.js';

/** Owner of a mailing list, or null if there is none (deleted counts as none). On the writer (arch §5.4). */
export async function listOwner(db: Db, id: number): Promise<number | null> {
  const [row] = await db.select({ owner: mailingLists.ownerUserId, deletedAt: mailingLists.deletedAt }).from(mailingLists).where(eq(mailingLists.id, id));
  return row && !row.deletedAt ? row.owner : null;
}
