import { type SQL, sql } from 'drizzle-orm';
import { type AnyPgColumn, bigint, timestamp } from 'drizzle-orm/pg-core';

export const id = () => bigint({ mode: 'number' }).primaryKey().generatedByDefaultAsIdentity();
export const ref = () => bigint({ mode: 'number' });
export const tstz = () => timestamp({ withTimezone: true });
export const createdAt = () => tstz().notNull().defaultNow();

/** `col IN (...)` for CHECKs on status-like columns (text + CHECK, not enums). */
export const isIn = (col: AnyPgColumn, values: readonly string[]): SQL =>
  sql`${col} IN (${sql.raw(values.map((v) => `'${v}'`).join(', '))})`;
