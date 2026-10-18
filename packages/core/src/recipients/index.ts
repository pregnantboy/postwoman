// Public interface of the recipients module. Other modules import only this file (lint rule postwoman/module-boundaries).
import { and, eq, isNull } from 'drizzle-orm';
import type { DbWriter } from '../db/index.js';
import { mailingLists } from './schema.js';

/** True if the officer owns this mailing list and it isn't deleted. Pass the writer (arch §5.4). */
export async function ownsList(db: DbWriter, id: number, userId: number): Promise<boolean> {
  const rows = await db
    .select({ id: mailingLists.id })
    .from(mailingLists)
    .where(and(eq(mailingLists.id, id), eq(mailingLists.ownerUserId, userId), isNull(mailingLists.deletedAt)));
  return rows.length === 1;
}
