import { eq, sql } from 'drizzle-orm';
import * as admin from '../admin/index.js';
import { type Db, type DbWriter, withTx } from '../db/index.js';
import { AppError } from '../errors.js';
import { users } from './schema.js';

export interface User {
  id: number;
  email: string;
}

/**
 * After a correct code: creates the user on first login, in the same transaction as the
 * login audit row, on the writer (arch §5.1, §5.4, §8.3). No disabled-account state in MVP (D-058).
 */
export function loginUser(db: DbWriter, { email, ip }: { email: string; ip: string }): Promise<User> {
  return withTx(db, async (tx) => {
    await tx.execute(sql`INSERT INTO users (email) VALUES (${email}) ON CONFLICT (lower(email)) DO NOTHING`);
    const [user] = await tx
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(sql`lower(${users.email}) = ${email}`);
    if (!user) throw new AppError(500, 'internal_server', 'User row missing after insert');
    await admin.audit(tx, { action: 'auth.login', actorUserId: user.id, actorIp: ip, resourceType: 'user', resourceId: user.id });
    return { id: user.id, email: user.email };
  });
}

/** Per request, from the writer (arch §5.4); a deleted row ends the session. */
export async function activeUser(db: Db, id: number): Promise<User | null> {
  const [user] = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, id));
  return user ?? null;
}
