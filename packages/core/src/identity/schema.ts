import { sql } from 'drizzle-orm';
import { check, index, integer, jsonb, pgTable, smallint, text, unique, uniqueIndex } from 'drizzle-orm/pg-core';
import { createdAt, id, isIn, ref, tstz } from '../db/index.js';

// architecture.md §5.1 Identity; legacy/backend/src/core/models/user/user.ts. No agencies, domain
// whitelist or admin flag: any .gov.sg address may log in (D-052).
export const users = pgTable(
  'users',
  {
    id: id(),
    email: text().notNull(),
    rateLimitPerS: integer().notNull().default(10),
    createdAt: createdAt(),
    disabledAt: tstz(),
  },
  (t) => [uniqueIndex('users_email_lower_key').on(sql`lower(${t.email})`)],
);

export const apiKeys = pgTable(
  'api_keys',
  {
    id: id(),
    userId: ref().notNull().references(() => users.id),
    label: text().notNull(),
    clientId: text().notNull(),
    secretHash: text().notNull(),
    lastFive: text().notNull(),
    validUntil: tstz().notNull(), // created + 6 months (SA-61 §6)
    notificationContacts: text().array().notNull().default(sql`'{}'`),
    lastUsedAt: tstz(),
    createdAt: createdAt(),
    deletedAt: tstz(),
    // The last expiry reminder stage sent: 28, 14, 3 or 1 days (S-081, SA-68 §8).
    remindedDays: smallint(),
  },
  // Keys are pw_<clientId>_<secret>, looked up by client_id (architecture.md §5.1).
  (t) => [
    uniqueIndex('api_keys_client_id_key').on(t.clientId),
    index('api_keys_user_idx').on(t.userId, t.createdAt.desc()).where(sql`${t.deletedAt} IS NULL`),
    check('api_keys_label_check', sql`char_length(${t.label}) BETWEEN 1 AND 255`),
    check('api_keys_reminded_days_check', sql`${t.remindedDays} IN (28, 14, 3, 1)`),
  ],
);

export const featureFlags = pgTable(
  'feature_flags',
  {
    key: text().notNull(),
    scope: text().notNull(),
    scopeId: ref(),
    value: jsonb().notNull(),
  },
  (t) => [
    check('feature_flags_scope_check', isIn(t.scope, ['global', 'user'])),
    unique('feature_flags_key_scope_key').on(t.key, t.scope, t.scopeId).nullsNotDistinct(),
  ],
);
