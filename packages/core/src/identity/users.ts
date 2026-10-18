import { and, eq, isNull, sql } from 'drizzle-orm';
import * as admin from '../admin/index.js';
import { type Db, type DbWriter, withTx } from '../db/index.js';
import { AppError } from '../errors.js';
import { apiKeys, users } from './schema.js';

export interface User {
  id: number;
  email: string;
}

/**
 * After a correct code: creates the user on first login, in the same transaction as the
 * login audit row, on the writer (arch §5.1, §5.4, §8.3). An account ops disabled by SQL
 * (users.disabled_at) can't log in (D-058 (2)); the page shows the server-failure copy.
 */
export function loginUser(db: DbWriter, { email, ip }: { email: string; ip: string }): Promise<User> {
  return withTx(db, async (tx) => {
    await tx.execute(sql`INSERT INTO users (email) VALUES (${email}) ON CONFLICT (lower(email)) DO NOTHING`);
    const [user] = await tx
      .select({ id: users.id, email: users.email, disabledAt: users.disabledAt })
      .from(users)
      .where(sql`lower(${users.email}) = ${email}`);
    if (!user || user.disabledAt) throw new AppError(403, 'account_disabled', 'This account is disabled');
    await admin.audit(tx, { action: 'auth.login', actorUserId: user.id, actorIp: ip, resourceType: 'user', resourceId: user.id });
    return { id: user.id, email: user.email };
  });
}

/** Per request, from the writer, so ops SQL that disables a user takes effect at once (SA F19, D-058). */
export async function activeUser(db: Db, id: number): Promise<User | null> {
  const [user] = await db.select({ id: users.id, email: users.email }).from(users).where(and(eq(users.id, id), isNull(users.disabledAt)));
  return user ?? null;
}

/** True if the officer owns this API key and it isn't deleted. Pass the writer (arch §5.4). */
export async function ownsApiKey(db: DbWriter, id: number, userId: number): Promise<boolean> {
  const rows = await db
    .select({ id: apiKeys.id })
    .from(apiKeys)
    .where(and(eq(apiKeys.id, id), eq(apiKeys.userId, userId), isNull(apiKeys.deletedAt)));
  return rows.length === 1;
}
