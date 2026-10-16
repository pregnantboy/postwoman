import { type SQL, sql } from 'drizzle-orm';
import { type AnyPgColumn, bigint, timestamp } from 'drizzle-orm/pg-core';

/**
 * First id for tables that keep legacy integer ids (users, campaigns, transactional_emails):
 * legacy max id + 10,000,000, so pilot-created rows never collide with legacy rows created
 * meanwhile (architecture.md §5, migration.md §1). PLACEHOLDER: the legacy max is unknown until the
 * export. The legacy import inserts explicit ids, then resets each sequence to max(id) + 10,000,000.
 */
export const LEGACY_ID_START = 10_000_000;

export const id = () => bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity();
export const legacyId = () =>
  bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity({ startWith: LEGACY_ID_START });
export const ref = () => bigint({ mode: 'number' });
export const tstz = () => timestamp({ withTimezone: true });
export const createdAt = () => tstz().notNull().defaultNow();

/** `col IN (...)` for CHECKs on status-like columns (text + CHECK, not enums). */
export const isIn = (col: AnyPgColumn, values: readonly string[]): SQL =>
  sql`${col} IN (${sql.raw(values.map((v) => `'${v}'`).join(', '))})`;
