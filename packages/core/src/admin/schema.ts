import { jsonb, pgTable, text } from 'drizzle-orm/pg-core';
import { createdAt, id, ref } from '../db/index.js';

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
