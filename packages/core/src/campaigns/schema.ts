import { sql } from 'drizzle-orm';
import { bigint, boolean, check, index, integer, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, isIn, ref, tstz } from '../db/index.js';
import { users } from '../identity/schema.js';
import { imports, mailingLists } from '../recipients/schema.js';

// architecture.md §5.1 Campaigns. No `cancelled` status: cancelling a schedule returns to draft (S-054).
export const campaigns = pgTable(
  'campaigns',
  {
    id: id(),
    ownerUserId: ref().notNull().references(() => users.id),
    teamId: ref(), // reserved for teams (G-01, D-014); no teams table yet
    name: text().notNull(),
    kind: text().notNull().default('standard'),
    status: text().notNull().default('draft'),
    targetType: text().notNull().default('import'),
    mailingListId: ref().references(() => mailingLists.id),
    bccMe: boolean().notNull().default(false),
    keepDuplicates: boolean().notNull().default(false), // D-008: duplicates removed unless the officer opts out (SA-23 P-2)
    scheduledAt: tstz(),
    lastTestSentHash: text(),
    // The last test as Review shows it ("10:42 am to ian@…, using row 2"); display only, the send gate is the hash (SA-23 P-15).
    lastTestSentAt: tstz(),
    lastTestTo: text().array(),
    lastTestRowNo: integer(), // null: the message had no fields
    // Optimistic concurrency for autosave: a draft write must carry the version it read (arch §5.1).
    version: integer().notNull().default(1),
    updatedAt: createdAt(),
    sentAt: tstz(), // set when sending starts; the list sorts by it (S-020)
    deletedAt: tstz(),
    // Recipient data deleted 30 days after the last run finished (S-062, SA-54 §7); the digest's marker.
    redactedAt: tstz(),
    reportExpiryNotifiedAt: tstz(),
    createdAt: createdAt(),
  },
  (t) => [
    check('campaigns_kind_check', isIn(t.kind, ['standard', 'protected'])),
    check('campaigns_status_check', isIn(t.status, ['draft', 'scheduled', 'sending', 'stopped', 'halted', 'sent'])),
    check('campaigns_target_type_check', isIn(t.targetType, ['list', 'import'])),
    check('campaigns_target_list_check', sql`(${t.targetType} = 'list') = (${t.mailingListId} IS NOT NULL)`),
    // D-024: protected campaigns take recipients from a one-off CSV only.
    check('campaigns_protected_import_check', sql`${t.kind} <> 'protected' OR ${t.targetType} = 'import'`),
    // A scheduled campaign has its time; one way only, so scheduled_at stays as history once it starts (D-155 (2)).
    check('campaigns_scheduled_check', sql`${t.status} <> 'scheduled' OR ${t.scheduledAt} IS NOT NULL`),
    // The campaign list: one officer's rows, newest first (S-020). Filters and the sent sort run over those.
    index('campaigns_owner_created_idx').on(t.ownerUserId, t.createdAt.desc()).where(sql`${t.deletedAt} IS NULL`),
    // The 15 s poll for due scheduled campaigns (SA-60 §3).
    index('campaigns_scheduled_due_idx').on(t.scheduledAt).where(sql`${t.status} = 'scheduled'`),
    // Lists in use: delete is blocked while one is scheduled or sending (SA-59 §8).
    index('campaigns_list_active_idx').on(t.mailingListId).where(sql`${t.status} IN ('scheduled', 'sending') AND ${t.deletedAt} IS NULL`),
  ],
);

// Mail goes from the one Postwoman sender address; from_name is the display name only (D-052).
export const emailTemplates = pgTable('email_templates', {
  campaignId: ref()
    .primaryKey()
    .references(() => campaigns.id, { onDelete: 'cascade' }),
  subject: text(),
  // The inbox preview line, plain text with fields (D-091); null: derived from the body (P-16).
  previewText: text(),
  bodyHtml: text(),
  fromName: text(),
  replyTo: text(),
  params: text().array().notNull().default(sql`'{}'`),
});

// F-28, D-023; v2 per SA-66 §5, §9. Written by the import of a protected file, one per row; no recipient (an address
// kept forever would outlive D-022's 30 days). Kept forever once sent (D-049); a superseded import's are deleted with it.
export const protectedMessages = pgTable(
  'protected_messages',
  {
    id: uuid().primaryKey().defaultRandom(),
    campaignId: ref().notNull().references(() => campaigns.id),
    importId: ref().notNull().references(() => imports.id),
    payload: text().notNull(),
    /** base64url SHA-256 of K_auth (SA-66 §5). */
    passwordHash: text().notNull(),
    /** { alg: 'PBKDF2-SHA256', iterations, salt } */
    kdfParams: jsonb().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('protected_messages_import_idx').on(t.importId),
    check('protected_messages_payload_check', sql`${t.payload} LIKE 'v2.%'`),
    check('protected_messages_kdf_check', sql`${t.kdfParams}->>'alg' = 'PBKDF2-SHA256' AND (${t.kdfParams}->>'iterations')::int >= 600000`),
  ],
);

// F-22, F-58.
export const commonAttachments = pgTable(
  'common_attachments',
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerUserId: ref().notNull().references(() => users.id),
    originalName: text().notNull(),
    contentType: text().notNull(),
    size: bigint({ mode: 'number' }).notNull(),
    sha256: text().notNull(),
    scanStatus: text().notNull().default('pending'),
    s3Key: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [check('common_attachments_scan_status_check', isIn(t.scanStatus, ['pending', 'clean', 'infected']))],
);
