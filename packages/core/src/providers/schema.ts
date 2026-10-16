import { pgTable, text } from 'drizzle-orm/pg-core';
import { ref, tstz } from '../db/index.js';

// architecture.md §5.1; F-80.
export const fromAddresses = pgTable('from_addresses', {
  email: text().primaryKey(),
  displayName: text(),
  verifiedAt: tstz(),
  verifiedBy: ref(),
});
