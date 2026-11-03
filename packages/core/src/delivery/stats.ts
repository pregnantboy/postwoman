import { randomInt } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { Tx } from '../db/index.js';

// Campaign counts (SA-30 P-9): each campaign_stats_shards column counts the campaign's rows now in that
// status. Every statement that changes deliveries.status passes the old and new status of the rows it
// actually changed (RETURNING), and this adds +1 new / −1 old on one random shard of 16, in the same
// transaction. A replay changes no rows, so it can't double count. `queued` and `sending` aren't
// counted: not finished = campaign_runs.recipient_count − the counted sum.

const COUNTED = new Set([
  'accepted',
  'delivered',
  'opened',
  'bounced',
  'complained',
  'rejected',
  'failed',
  'unsent',
  'skipped_blacklisted',
  'skipped_unsubscribed',
  'invalid',
  'unconfirmed',
]);
const SHARDS = 16;

export interface StatusChange {
  old: string | null;
  new: string;
}

/** Net change per counted status (column name → delta), zeros dropped. */
export function statusDeltas(changes: StatusChange[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of changes) {
    if (c.old === c.new) continue;
    if (c.old && COUNTED.has(c.old)) out[c.old] = (out[c.old] ?? 0) - 1;
    if (COUNTED.has(c.new)) out[c.new] = (out[c.new] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(out).filter(([, n]) => n !== 0));
}

/**
 * One upsert on a random shard for one statement's changed rows; nothing when nothing counted moved.
 * `hardBounced` adds to the event counter behind the auto-halt (SA-54 §5), which no status can tell apart.
 */
export async function applyStatusDeltas(tx: Tx, campaignId: number, changes: StatusChange[], hardBounced = 0): Promise<void> {
  const deltas = Object.entries({ ...statusDeltas(changes), ...(hardBounced ? { hard_bounced: hardBounced } : {}) });
  if (!deltas.length) return;
  // Column names come only from COUNTED, never from input.
  const cols = sql.raw(deltas.map(([c]) => c).join(', '));
  const values = sql.join(deltas.map(([, n]) => sql`${n}`), sql`, `);
  const sets = sql.raw(deltas.map(([c]) => `${c} = campaign_stats_shards.${c} + EXCLUDED.${c}`).join(', '));
  await tx.execute(sql`
    INSERT INTO campaign_stats_shards (campaign_id, shard, ${cols}) VALUES (${campaignId}, ${randomInt(SHARDS)}, ${values})
    ON CONFLICT (campaign_id, shard) DO UPDATE SET ${sets}`);
}
