import { check, jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import { createdAt, isIn, legacyId, ref, tstz } from '../db/index.js';
import { users } from '../identity/schema.js';

// Same fields as legacy/backend/src/email/models/email-message-transactional.ts, values kept
// upper-case because the /v1 API returns them.
export const transactionalEmails = pgTable(
  'transactional_emails',
  {
    id: legacyId(),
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
  },
  (t) => [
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
