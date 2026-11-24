import { startPostgres, type TestPostgres } from '@postwoman/testkit';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createWriterDb } from './client.js';
import { runMigrations } from './migrate.js';

// 0019_singpass (S-150, ADR 0006 §3, §6a): the table's checks, the retention rule and the set-once first open, as
// server_user (the app's login), so the trigger is proven to bind every login, not only the owner.

let pgc: TestPostgres;
let migrator: pg.Pool;
let server: pg.Pool;
const ends: (() => Promise<unknown>)[] = [];

beforeAll(async () => {
  pgc = await startPostgres();
  const m = createWriterDb({ DATABASE_URL: pgc.url('migrator_user'), DB_POOL_MAX: 2 });
  await runMigrations(m.db);
  const s = createWriterDb({ DATABASE_URL: pgc.url('server_user'), DB_POOL_MAX: 2 });
  ({ pool: migrator } = m);
  ({ pool: server } = s);
  ends.push(m.end, s.end);
});

afterAll(async () => {
  for (const end of ends) await end();
  await pgc?.container.stop();
});

const q = async (sql: string, params: unknown[] = []) => (await server.query(sql, params)).rows;
const mac = Buffer.alloc(32, 7);

let campaign: string;
let importId: string;
beforeAll(async () => {
  const [{ id: owner }] = await q(`INSERT INTO users (email) VALUES ('a@moh.gov.sg') RETURNING id`);
  [{ id: campaign }] = await q(`INSERT INTO campaigns (owner_user_id, name, kind, singpass_retention_days) VALUES ($1, 'Pay', 'singpass', 365) RETURNING id`, [owner]);
  [{ id: importId }] = await q(`INSERT INTO imports (campaign_id, s3_key, filename, status, columns) VALUES ($1, 'k', 'f.csv', 'ready', '{recipient,protectedlink}') RETURNING id`, [campaign]);
});

const message = (rowNo: number, extra = '') =>
  q(`INSERT INTO singpass_messages (link_id, campaign_id, import_id, row_no, id_mac, mac_key, ciphertext, wrapped_key${extra ? ', expired_at' : ''})
     VALUES (gen_random_uuid(), $1, $2, $3, $4, 1, ${extra || "'\\x01', '\\x02'"}) RETURNING id`, [campaign, importId, rowNo, mac]);

describe('campaigns (ADR 0006 §7)', () => {
  it('a Singpass-verified campaign needs one of the four retention choices; a standard one needs none', async () => {
    const [{ id: owner }] = await q(`SELECT owner_user_id AS id FROM campaigns WHERE id = $1`, [campaign]);
    await expect(q(`INSERT INTO campaigns (owner_user_id, name, kind) VALUES ($1, 'x', 'singpass')`, [owner])).rejects.toMatchObject({ constraint: 'campaigns_singpass_retention_required_check' });
    await expect(q(`INSERT INTO campaigns (owner_user_id, name, kind, singpass_retention_days) VALUES ($1, 'x', 'singpass', 60)`, [owner])).rejects.toMatchObject({ constraint: 'campaigns_singpass_retention_check' });
    for (const days of [30, 90, 365, 730]) await q(`INSERT INTO campaigns (owner_user_id, name, kind, singpass_retention_days) VALUES ($1, 'x', 'singpass', $2)`, [owner, days]);
    await q(`INSERT INTO campaigns (owner_user_id, name) VALUES ($1, 'standard')`, [owner]);
  });
});

describe('singpass_messages (ADR 0006 §3, §6a)', () => {
  it('server_user writes it; one message per import row; a 32-byte MAC; ciphertext, key and expiry go together', async () => {
    await message(2);
    await expect(message(2)).rejects.toMatchObject({ constraint: 'singpass_messages_import_row_key' });
    await expect(q(`INSERT INTO singpass_messages (link_id, campaign_id, import_id, row_no, id_mac, mac_key, ciphertext, wrapped_key) VALUES (gen_random_uuid(), $1, $2, 3, '\\x01', 1, '\\x01', '\\x02')`, [campaign, importId]))
      .rejects.toMatchObject({ constraint: 'singpass_messages_mac_check' });
    await expect(q(`INSERT INTO singpass_messages (link_id, campaign_id, import_id, row_no, id_mac, mac_key, ciphertext) VALUES (gen_random_uuid(), $1, $2, 3, $3, 1, '\\x01')`, [campaign, importId, mac]))
      .rejects.toMatchObject({ constraint: 'singpass_messages_expiry_check' });
    await message(4, `NULL, NULL, now()`); // a tombstone
  });

  it('first_opened_at is set once, for every login: the idempotent write leaves a set row alone and a rewrite raises', async () => {
    const [{ id }] = await message(10);
    const open = () => q(`UPDATE singpass_messages SET first_opened_at = now() WHERE id = $1 AND first_opened_at IS NULL RETURNING first_opened_at`, [id]);
    const [{ first_opened_at: first }] = await open();
    expect(await open()).toEqual([]);
    await expect(q(`UPDATE singpass_messages SET first_opened_at = now() - interval '1 day' WHERE id = $1`, [id])).rejects.toThrow(/set once/);
    await expect(migrator.query(`UPDATE singpass_messages SET first_opened_at = NULL WHERE id = $1`, [id])).rejects.toThrow(/set once/);
    // Expiry (§7) never names the column, so it keeps the first open with the tombstone.
    await q(`UPDATE singpass_messages SET ciphertext = NULL, wrapped_key = NULL, expired_at = now() WHERE id = $1`, [id]);
    expect(await q(`SELECT first_opened_at FROM singpass_messages WHERE id = $1`, [id])).toEqual([{ first_opened_at: first }]);
  });
});
