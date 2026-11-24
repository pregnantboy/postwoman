import { sql } from 'drizzle-orm';
import { boolean, check, customType, index, integer, pgTable, smallint, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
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
    // How long a Singpass-verified campaign's messages can be opened, counted from the first run's start (ADR 0006 §7).
    singpassRetentionDays: smallint(),
    // The final opened count, written by the expiry job before a campaign's last tombstones go (ADR 0006 §6a, S-151).
    singpassOpenedCount: integer(),
    deletedAt: tstz(),
    // Recipient data deleted 30 days after the last run finished (S-062, SA-54 §7); the digest's marker.
    redactedAt: tstz(),
    reportExpiryNotifiedAt: tstz(),
    // The "didn't start" email (S-058, D-164 Q-A3): sent again only for a later scheduled_at (SA-68 §7).
    scheduleFailedNotifiedAt: tstz(),
    createdAt: createdAt(),
  },
  (t) => [
    check('campaigns_kind_check', isIn(t.kind, ['standard', 'singpass'])),
    check('campaigns_status_check', isIn(t.status, ['draft', 'scheduled', 'sending', 'stopped', 'halted', 'sent'])),
    check('campaigns_target_type_check', isIn(t.targetType, ['list', 'import'])),
    check('campaigns_target_list_check', sql`(${t.targetType} = 'list') = (${t.mailingListId} IS NOT NULL)`),
    // D-024 (ADR 0006 §9): Singpass-verified campaigns take recipients from a one-off CSV only.
    check('campaigns_singpass_import_check', sql`${t.kind} <> 'singpass' OR ${t.targetType} = 'import'`),
    check('campaigns_singpass_retention_check', sql`${t.singpassRetentionDays} IN (30, 90, 365, 730)`),
    check('campaigns_singpass_retention_required_check', sql`${t.kind} <> 'singpass' OR ${t.singpassRetentionDays} IS NOT NULL`),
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

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

// ADR 0006 §3 (S-150): one row per Singpass-verified message, written by the import (S-145). No address, no NRIC or FIN
// (only its KMS MAC), no key id, no encryption context. Ciphertext and wrapped key go at expiry; the row stays a tombstone
// (id, MAC, first open) for a year (§7). first_opened_at is set once by `unlock` (§6a); a trigger in 0019 enforces once.
export const singpassMessages = pgTable(
  'singpass_messages',
  {
    id: id(), // the KMS encryption context's pw_msg (§5), reserved before encrypting
    linkId: uuid().notNull(), // the link's ?id=; never in a log or the KMS context
    campaignId: ref().notNull().references(() => campaigns.id),
    importId: ref().notNull().references(() => imports.id),
    rowNo: integer().notNull(),
    idMac: bytea().notNull(),
    macKey: smallint().notNull(),
    encV: smallint().notNull().default(1),
    ciphertext: bytea(),
    wrappedKey: bytea(),
    expiredAt: tstz(),
    firstOpenedAt: tstz(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('singpass_messages_link_id_key').on(t.linkId),
    uniqueIndex('singpass_messages_import_row_key').on(t.importId, t.rowNo),
    index('singpass_messages_campaign_idx').on(t.campaignId),
    check('singpass_messages_mac_check', sql`octet_length(${t.idMac}) = 32`),
    check(
      'singpass_messages_expiry_check',
      sql`(${t.ciphertext} IS NULL) = (${t.wrappedKey} IS NULL) AND (${t.ciphertext} IS NULL) = (${t.expiredAt} IS NOT NULL)`,
    ),
  ],
);
