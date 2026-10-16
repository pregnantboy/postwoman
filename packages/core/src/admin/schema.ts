import { jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import { createdAt, id, ref, tstz } from '../db/index.js';
import { users } from '../identity/schema.js';

// F-91, F-92. Columns proposed here; architecture.md §5.1 leaves them open.
export const notices = pgTable('notices', {
  id: id(),
  title: text().notNull(),
  body: text().notNull(),
  startsAt: tstz().notNull(),
  endsAt: tstz(),
  createdBy: ref(),
  createdAt: createdAt(),
});

export const noticeDismissals = pgTable(
  'notice_dismissals',
  {
    noticeId: ref()
      .notNull()
      .references(() => notices.id, { onDelete: 'cascade' }),
    userId: ref()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    dismissedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.noticeId, t.userId] })],
);

// Insert-only (architecture.md §8.3). Actor ids are plain columns so deleting a user never blocks.
export const auditLog = pgTable('audit_log', {
  id: id(),
  at: createdAt(),
  actorUserId: ref(),
  actorApiKeyId: ref(),
  actorIp: text(),
  action: text().notNull(),
  resourceType: text(),
  resourceId: text(),
  details: jsonb(),
});
