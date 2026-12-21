import { sql } from 'drizzle-orm';
import { loadConfig } from '../config.js';
import { createWriterDb, withTx, type DbWriter } from '../db/index.js';

// The Vercel demo's sample data (S-164, SA-72 §5.3): run by the worker Daemon's command in vercel.json after migrate, on
// every start, so the nightly reset's restart brings it back. Replaces db/seed.ts there, which seeds a real-domain officer.

/** The address testers can sign in as to see the sample data (owner-only, as every officer's data is). */
export const DEMO_SEED_OFFICER = 'demo@example.gov.sg';

/** Sample data for a fresh demo, safe to run on every start: one officer, a mailing list and a draft that uses it. */
export async function seedDemo(db: DbWriter): Promise<void> {
  await db.execute(sql`INSERT INTO users (email) VALUES (${DEMO_SEED_OFFICER}) ON CONFLICT (lower(email)) DO NOTHING`);
  const owner = ((await db.execute(sql`SELECT id FROM users WHERE lower(email) = ${DEMO_SEED_OFFICER}`)).rows as { id: string }[])[0]!.id;
  if ((await db.execute(sql`SELECT 1 FROM mailing_lists WHERE owner_user_id = ${owner}`)).rows.length) return; // seeded already
  const members = ['tan.mei', 'lim.wei', 'siti.nur'].map((n) => ({ email: `${n}@example.gov.sg`, name: n.split('.').map((p) => p[0]!.toUpperCase() + p.slice(1)).join(' ') }));
  await withTx(db, async (tx) => {
    const list = ((await tx.execute(sql`INSERT INTO mailing_lists (owner_user_id, name, member_count, columns) VALUES (${owner}, 'Sample list', ${members.length}, '{name}') RETURNING id`)).rows as { id: string }[])[0]!.id;
    for (const m of members) await tx.execute(sql`INSERT INTO mailing_list_members (list_id, recipient_normalised, params) VALUES (${list}, ${m.email}, ${JSON.stringify({ name: m.name })}::jsonb)`);
    const campaign = ((await tx.execute(sql`INSERT INTO campaigns (owner_user_id, name, target_type, mailing_list_id) VALUES (${owner}, 'Sample campaign', 'list', ${list}) RETURNING id`)).rows as { id: string }[])[0]!.id;
    await tx.execute(sql`
      INSERT INTO email_templates (campaign_id, subject, body_html, from_name, reply_to, params)
      VALUES (${campaign}, 'Your flu jab is due', '<p>Dear {{name}},</p><p>Your flu jab is due this month. Book a slot at your nearest clinic.</p>', 'Demo agency', ${DEMO_SEED_OFFICER}, '{name}')`);
  });
}

if (import.meta.main) {
  // As server_user (the app's DATABASE_URL): plain inserts. Only ever in the demo.
  const config = loadConfig(process.env, 'migrate');
  if (!config.DEMO_MODE) throw new Error('The demo seed runs only with DEMO_MODE=true');
  const { db, end } = createWriterDb(config);
  await seedDemo(db);
  await end();
  console.log(`demo seed done; sample officer: ${DEMO_SEED_OFFICER}`);
}
