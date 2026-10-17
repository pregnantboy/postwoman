import { sql } from 'drizzle-orm';
import { bigint, boolean, check, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, isIn, ref, tstz } from '../db/index.js';
import { users } from '../identity/schema.js';
import { mailingLists } from '../recipients/schema.js';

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
    scheduledAt: tstz(),
    lastTestSentHash: text(),
    deletedAt: tstz(),
    createdAt: createdAt(),
  },
  (t) => [
    check('campaigns_kind_check', isIn(t.kind, ['standard', 'protected'])),
    check('campaigns_status_check', isIn(t.status, ['draft', 'scheduled', 'sending', 'stopped', 'halted', 'sent'])),
    check('campaigns_target_type_check', isIn(t.targetType, ['list', 'import'])),
    check('campaigns_target_list_check', sql`(${t.targetType} = 'list') = (${t.mailingListId} IS NOT NULL)`),
    // D-024: protected campaigns take recipients from a one-off CSV only.
    check('campaigns_protected_import_check', sql`${t.kind} <> 'protected' OR ${t.targetType} = 'import'`),
  ],
);

// Mail goes from the one Postwoman sender address; from_name is the display name only (D-052).
export const emailTemplates = pgTable('email_templates', {
  campaignId: ref()
    .primaryKey()
    .references(() => campaigns.id, { onDelete: 'cascade' }),
  subject: text(),
  bodyHtml: text(),
  fromName: text(),
  replyTo: text(),
  params: text().array().notNull().default(sql`'{}'`),
});

// F-28, D-023. One format; kdf_params carries the iteration count. Kept forever (D-049).
export const protectedMessages = pgTable('protected_messages', {
  id: uuid().primaryKey().defaultRandom(),
  campaignId: ref().notNull().references(() => campaigns.id),
  recipient: text().notNull(),
  payload: text().notNull(),
  passwordHash: text().notNull(),
  kdfParams: jsonb().notNull(),
  createdAt: createdAt(),
});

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
