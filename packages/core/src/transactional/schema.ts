import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, primaryKey, text, uniqueIndex } from 'drizzle-orm/pg-core';
import { createdAt, id, isIn, ref, tstz } from '../db/index.js';
import { apiKeys, users } from '../identity/schema.js';

// Same fields as legacy/backend/src/email/models/email-message-transactional.ts, values kept
// upper-case because the /v1 API returns them.
export const transactionalEmails = pgTable(
  'transactional_emails',
  {
    id: id(),
    userId: ref().notNull().references(() => users.id),
    from: text(),
    recipient: text().notNull(),
    params: jsonb().notNull(),
    attachmentsMetadata: jsonb().array(),
    status: text().notNull(),
    errorCode: text(),
    errorSubType: text(),
    acceptedAt: tstz(),
    sentAt: tstz(),
    deliveredAt: tstz(),
    openedAt: tstz(),
    classification: text(),
    tag: text(),
    bodyDeletedAt: tstz(), // bodies deleted after 30 days (D-022)
    createdAt: createdAt(),
    updatedAt: createdAt(),
    // S-082 (SA-61 §4.5, §6): the key that sent it, and the optional Idempotency-Key with a hash of the request.
    apiKeyId: ref().references(() => apiKeys.id),
    idempotencyKey: text(),
    requestHash: text(),
  },
  (t) => [
    uniqueIndex('transactional_emails_idem_key').on(t.userId, t.idempotencyKey).where(sql`${t.idempotencyKey} IS NOT NULL`),
    index('transactional_emails_user_created_idx').on(t.userId, t.createdAt.desc()),
    index('transactional_emails_body_due_idx').on(t.createdAt).where(sql`${t.bodyDeletedAt} IS NULL`),
    check(
      'transactional_emails_status_check',
      isIn(t.status, ['UNSENT', 'ACCEPTED', 'SENT', 'BOUNCED', 'DELIVERED', 'OPENED', 'COMPLAINT']),
    ),
    check('transactional_emails_classification_check', isIn(t.classification, ['URGENT', 'FOR_ACTION', 'FOR_INFO'])),
  ],
);

// legacy/backend/src/email/models/email-message-transactional-cc.ts
export const transactionalEmailRecipients = pgTable(
  'transactional_email_recipients',
  {
    emailId: ref()
      .notNull()
      .references(() => transactionalEmails.id, { onDelete: 'cascade' }),
    email: text().notNull(),
    kind: text().notNull(),
    errorCode: text(),
  },
  (t) => [
    primaryKey({ columns: [t.emailId, t.email, t.kind] }),
    check('transactional_email_recipients_kind_check', isIn(t.kind, ['cc', 'bcc'])),
  ],
);
