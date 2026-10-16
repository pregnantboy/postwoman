import { sql } from 'drizzle-orm';
import { boolean, check, integer, jsonb, pgTable, text, unique, uniqueIndex } from 'drizzle-orm/pg-core';
import { createdAt, id, isIn, legacyId, ref, tstz } from '../db/index.js';

// architecture.md §5.1 Identity; legacy/backend/src/core/models/user/user.ts.
export const agencies = pgTable('agencies', {
  id: id(),
  name: text().notNull(),
  logoS3Key: text('logo_s3_key'), // explicit: snake_case casing would give logo_s_3_key
  sesTenant: text(), // Q-018: SES tenants per agency, later, without a schema change
});

export const domains = pgTable('domains', {
  id: id(),
  pattern: text().notNull().unique(),
  agencyId: ref().references(() => agencies.id),
});

export const users = pgTable(
  'users',
  {
    id: legacyId(),
    email: text().notNull(),
    domainId: ref().references(() => domains.id),
    rateLimitPerS: integer().notNull().default(10),
    isAdmin: boolean().notNull().default(false),
    createdAt: createdAt(),
    disabledAt: tstz(),
  },
  (t) => [uniqueIndex('users_email_lower_key').on(sql`lower(${t.email})`)],
);

export const allowedEmails = pgTable('allowed_emails', {
  email: text().primaryKey(),
  addedBy: ref(),
  reason: text(),
  createdAt: createdAt(),
});

export const apiKeys = pgTable(
  'api_keys',
  {
    id: id(),
    userId: ref().notNull().references(() => users.id),
    label: text().notNull(),
    scheme: text().notNull(),
    clientId: text(),
    secretHash: text().notNull(),
    lastFive: text().notNull(),
    validUntil: tstz(),
    notificationContacts: text().array().notNull().default(sql`'{}'`),
    lastUsedAt: tstz(),
    createdAt: createdAt(),
    deletedAt: tstz(),
  },
  (t) => [
    check('api_keys_scheme_check', isIn(t.scheme, ['v1', 'v2'])),
    // ADR 0004: v2 keys are looked up by client_id.
    uniqueIndex('api_keys_client_id_key').on(t.clientId).where(sql`${t.scheme} = 'v2'`),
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
    check('feature_flags_scope_check', isIn(t.scope, ['global', 'user', 'agency'])),
    unique('feature_flags_key_scope_key').on(t.key, t.scope, t.scopeId).nullsNotDistinct(),
  ],
);
