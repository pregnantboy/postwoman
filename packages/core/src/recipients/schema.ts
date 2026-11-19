import { sql } from 'drizzle-orm';
import { type AnyPgColumn, boolean, check, index, integer, jsonb, pgTable, primaryKey, text, uniqueIndex } from 'drizzle-orm/pg-core';
import { IMPORT_ERRORS, INVALID_REASONS } from '@postwoman/contracts';
import { createdAt, id, isIn, ref, tstz } from '../db/index.js';
import { campaigns } from '../campaigns/schema.js';
import { users } from '../identity/schema.js';

/** The unsubscribe page's reason codes (UX-57 radios; SA-53 §5). The PM owns the words. */
export const UNSUBSCRIBE_REASONS = ['none', 'never', 'inappropriate', 'spam', 'other'] as const;

// architecture.md §5.1 Lists and suppression; ADR 0003; scopes per D-022, D-036.
export const mailingLists = pgTable(
  'mailing_lists',
  {
    id: id(),
    ownerUserId: ref().notNull().references(() => users.id),
    teamId: ref(), // reserved for teams (G-01, D-014)
    name: text().notNull(),
    memberCount: integer().notNull().default(0),
    // SA-59 §4: bumped by every apply, so a diff computed against an older list is refused (L7).
    version: integer().notNull().default(1),
    // Union of members' param keys, and members with each blank or absent, for the field check (S-032).
    columns: text().array().notNull().default(sql`'{}'::text[]`),
    emptyCounts: jsonb().$type<Record<string, number>>().notNull().default({}),
    updatedAt: createdAt(),
    createdAt: createdAt(),
    deletedAt: tstz(),
  },
  (t) => [
    check('mailing_lists_name_check', sql`char_length(${t.name}) BETWEEN 1 AND 100`),
    index('mailing_lists_owner_idx').on(t.ownerUserId, t.createdAt.desc()).where(sql`${t.deletedAt} IS NULL`),
  ],
);

export const imports = pgTable(
  'imports',
  {
    id: id(),
    campaignId: ref().references(() => campaigns.id),
    mailingListId: ref().references(() => mailingLists.id),
    // Null only on a list campaign's snapshot, which has no file (SA-59 §3).
    s3Key: text(),
    sourceListId: ref().references((): AnyPgColumn => mailingLists.id), // set only on snapshots
    etag: text(),
    filename: text().notNull(),
    status: text().notNull().default('processing'),
    rowCount: integer().notNull().default(0),
    invalidCount: integer().notNull().default(0),
    duplicateCount: integer().notNull().default(0),
    // Blacklisted and unsubscribed counts are joined live at review and send, never stored (SA-23 P-3).
    // Normalised headers and empty values per header (non-invalid rows), for the field check (P-1).
    columns: text().array().notNull().default(sql`'{}'::text[]`),
    emptyCounts: jsonb().$type<Record<string, number>>().notNull().default({}),
    error: text(),
    // List uploads (SA-59 §6): the list version the diff was computed against, the diff, and the applied mode.
    listVersion: integer(),
    listDiff: jsonb(),
    listMode: text(),
    createdAt: createdAt(),
  },
  (t) => [
    check('imports_status_check', isIn(t.status, ['processing', 'ready', 'failed', 'superseded', 'applying', 'applied'])),
    check('imports_list_mode_check', isIn(t.listMode, ['add', 'replace', 'remove'])),
    check('imports_source_check', sql`num_nonnulls(${t.s3Key}, ${t.sourceListId}) = 1`),
    // A snapshot belongs to its campaign, never to the list (SA-59 §4).
    check('imports_snapshot_check', sql`${t.sourceListId} IS NULL OR ${t.campaignId} IS NOT NULL`),
    check('imports_error_check', isIn(t.error, IMPORT_ERRORS)),
    check('imports_target_check', sql`num_nonnulls(${t.campaignId}, ${t.mailingListId}) = 1`),
    // One upload starts one import: the worker deletes the CSV when its import ends (infra.md §1.1).
    uniqueIndex('imports_s3_key_key').on(t.s3Key),
  ],
);

export const importRows = pgTable(
  'import_rows',
  {
    importId: ref()
      .notNull()
      .references(() => imports.id, { onDelete: 'cascade' }),
    rowNo: integer().notNull(),
    recipientNormalised: text().notNull(),
    params: jsonb().notNull().default({}),
    problem: text(),
    reason: text(), // set only when problem = 'invalid'
  },
  (t) => [
    primaryKey({ columns: [t.importId, t.rowNo] }),
    check('import_rows_problem_check', isIn(t.problem, ['invalid', 'duplicate', 'blacklisted', 'unsubscribed'])),
    check('import_rows_reason_check', sql`(coalesce(${t.problem}, '') = 'invalid') = (${t.reason} IS NOT NULL) AND ${isIn(t.reason, INVALID_REASONS)}`),
  ],
);

export const mailingListMembers = pgTable(
  'mailing_list_members',
  {
    listId: ref()
      .notNull()
      .references(() => mailingLists.id, { onDelete: 'cascade' }),
    recipientNormalised: text().notNull(),
    params: jsonb().notNull().default({}),
    addedAt: createdAt(),
    sourceImportId: ref().references(() => imports.id, { onDelete: 'set null' }),
  },
  (t) => [
    primaryKey({ columns: [t.listId, t.recipientNormalised] }),
    // Members page, newest first, keyset (UX-62, SA-59 §4).
    index('mailing_list_members_added_idx').on(t.listId, t.addedAt.desc(), t.recipientNormalised),
  ],
);

export const suppressions = pgTable(
  'suppressions',
  {
    id: id(),
    scopeType: text().notNull(),
    scopeId: ref().notNull(), // list id or officer (user) id, so no FK
    recipientNormalised: text().notNull(),
    sourceCampaignId: ref().references(() => campaigns.id),
    reason: text(), // optional, asked after unsubscribing (D-022)
    reasonDetail: text(), // only for `other`, trimmed (SA-53 §5)
    via: text().notNull(),
    createdAt: createdAt(),
    digestSentAt: tstz(),
    liftedAt: tstz(),
  },
  (t) => [
    check('suppressions_scope_type_check', isIn(t.scopeType, ['list', 'officer'])),
    check('suppressions_via_check', isIn(t.via, ['link', 'one_click'])),
    check('suppressions_reason_check', isIn(t.reason, UNSUBSCRIBE_REASONS)),
    check('suppressions_reason_detail_check', sql`char_length(${t.reasonDetail}) <= 500`),
    // One active suppression per scope and address.
    uniqueIndex('suppressions_active_key')
      .on(t.scopeType, t.scopeId, t.recipientNormalised)
      .where(sql`${t.liftedAt} IS NULL`),
  ],
);

// Seeded by migration, changed only by audited migration (D-033).
export const suppressionPolicy = pgTable(
  'suppression_policy',
  {
    campaignTargetType: text().primaryKey(),
    recordsScope: text().notNull(),
    enforced: boolean().notNull(),
  },
  (t) => [
    check('suppression_policy_target_check', isIn(t.campaignTargetType, ['list', 'import'])),
    check('suppression_policy_scope_check', isIn(t.recordsScope, ['list', 'officer'])),
  ],
);

// Global; includes complaints (D-006).
export const emailBlacklist = pgTable(
  'email_blacklist',
  {
    recipientNormalised: text().primaryKey(),
    reason: text().notNull(),
    sourceEventId: text(),
    createdAt: createdAt(),
  },
  (t) => [check('email_blacklist_reason_check', isIn(t.reason, ['hard_bounce', 'complaint', 'manual']))],
);
