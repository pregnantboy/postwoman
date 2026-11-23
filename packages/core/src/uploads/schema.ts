import { sql } from 'drizzle-orm';
import { bigint, check, index, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { campaigns } from '../campaigns/schema.js';
import { createdAt, isIn, ref, tstz } from '../db/index.js';
import { users } from '../identity/schema.js';

// Uploaded images and attachments (S-036, S-138; SA-67 §5, §9, D-164). Was common_attachments, never written
// (F-22, F-58). The row is made at presign, `pending`, so a scan result arriving seconds after the PUT finds it.
export const files = pgTable(
  'files',
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerUserId: ref().notNull().references(() => users.id),
    originalName: text().notNull(),
    contentType: text().notNull(),
    size: bigint({ mode: 'number' }).notNull(),
    status: text().notNull().default('pending'),
    s3Key: text().notNull(),
    createdAt: createdAt(),
    kind: text().notNull(),
    // The draft it was uploaded from; a duplicate or another campaign may still reference its URL (SA-67 §8).
    campaignId: ref().notNull().references(() => campaigns.id),
    statusAt: tstz(),
  },
  (t) => [
    check('files_status_check', isIn(t.status, ['pending', 'ready', 'infected', 'unsupported', 'scan_failed', 'wrong_type', 'abandoned', 'removed'])),
    check('files_kind_check', isIn(t.kind, ['image', 'attachment'])),
    check('files_size_check', sql`${t.size} BETWEEN 1 AND 52428800`),
    check('files_name_check', sql`char_length(${t.originalName}) BETWEEN 1 AND 255`),
    uniqueIndex('files_s3_key_key').on(t.s3Key),
    // The reconciler's scan of uploads still waiting (SA-67 §3 step 4).
    index('files_pending_idx').on(t.createdAt).where(sql`${t.status} = 'pending'`),
  ],
);
