// Public interface of the suppression module. Other modules import only this file (lint rule postwoman/module-boundaries).
import { sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import * as admin from '../admin/index.js';
import { type DbWriter, withTx } from '../db/index.js';
import { hit } from '../identity/index.js';
import * as recipients from '../recipients/index.js';
import type { UnsubscribeToken } from './token.js';

export { mintToken, parseTokenKeys, readToken, type TokenKeys, type UnsubscribeToken } from './token.js';

// What the unsubscribe page and one-click write (S-070, SA-53 §5, ADR 0003). One transaction per
// action with its audit row; details never hold the address (arch §8.3).

/** The one URL for the footer link, the List-Unsubscribe header, the page and one-click (SA-53 §4). */
export const unsubscribeUrl = (appOrigin: string, token: string) => `${appOrigin}/unsubscribe?t=${token}`;

/** RFC 8058 headers for one campaign email; value well under SES's 995 characters (IE-50). */
export const listUnsubscribeHeaders = (url: string): Record<string, string> => ({
  'List-Unsubscribe': `<${url}>`,
  'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
});

const scope = (t: UnsubscribeToken) => sql`scope_type = ${t.scopeType} AND scope_id = ${t.scopeId} AND recipient_normalised = ${t.recipient}`;
const details = (t: UnsubscribeToken) => ({ campaignId: t.campaignId, deliveryId: t.deliveryId, scopeType: t.scopeType });

/** Whether the token's address is unsubscribed in its scope now (the page's `already`). */
export async function isUnsubscribed(db: DbWriter, t: UnsubscribeToken): Promise<boolean> {
  const { rows } = await db.execute(sql`SELECT 1 FROM suppressions WHERE ${scope(t)} AND lifted_at IS NULL`);
  return rows.length > 0;
}

/** Writes the suppression; `already` when one is active (no audit row then). The token's scope is recorded whatever the policy enforces (ADR 0003 §4). */
export function unsubscribe(db: DbWriter, t: UnsubscribeToken, via: 'link' | 'one_click', ip: string | null): Promise<'unsubscribed' | 'already'> {
  return withTx(db, async (tx) => {
    const { rows } = await tx.execute(sql`
      INSERT INTO suppressions (scope_type, scope_id, recipient_normalised, source_campaign_id, via)
      VALUES (${t.scopeType}, ${t.scopeId}, ${t.recipient}, ${t.campaignId}, ${via})
      ON CONFLICT (scope_type, scope_id, recipient_normalised) WHERE lifted_at IS NULL DO NOTHING
      RETURNING id`);
    const id = (rows[0] as { id: string } | undefined)?.id;
    if (!id) return 'already';
    await admin.audit(tx, {
      action: via === 'link' ? 'citizen.unsubscribed' : 'citizen.one_click_unsubscribed',
      actorIp: ip,
      resourceType: 'suppression',
      resourceId: id,
      details: details(t),
    });
    return 'unsubscribed';
  });
}

export const UNSUBSCRIBE_REASONS = recipients.UNSUBSCRIBE_REASONS;
export type UnsubscribeReason = (typeof UNSUBSCRIBE_REASONS)[number];

/** The optional reason after (D-022): replaces an earlier one; data, not an action, so no audit row. */
export async function setReason(db: DbWriter, t: UnsubscribeToken, reason: UnsubscribeReason, detail: string | null): Promise<'saved' | 'not_unsubscribed'> {
  const { rows } = await db.execute(sql`
    UPDATE suppressions SET reason = ${reason}, reason_detail = ${reason === 'other' ? detail : null}
    WHERE ${scope(t)} AND lifted_at IS NULL RETURNING id`);
  return rows.length ? 'saved' : 'not_unsubscribed';
}

/** "Subscribe me back": lifts the active suppression; nothing to lift is fine (a repeat). Only the citizen can (ADR 0003 §8). */
export function resubscribe(db: DbWriter, t: UnsubscribeToken, ip: string | null): Promise<void> {
  return withTx(db, async (tx) => {
    const { rows } = await tx.execute(sql`UPDATE suppressions SET lifted_at = now() WHERE ${scope(t)} AND lifted_at IS NULL RETURNING id`);
    const id = (rows[0] as { id: string } | undefined)?.id;
    if (id) await admin.audit(tx, { action: 'citizen.resubscribed', actorIp: ip, resourceType: 'suppression', resourceId: id, details: details(t) });
  });
}

const WINDOW_MS = 15 * 60_000;
/** The page's own form POSTs, per IP (SA-53 §6). Valid one-click POSTs are never limited. */
export const limitPageAction = (redis: Redis, ip: string) => hit(redis, `rl:unsub:ip:${ip}`, 300, WINDOW_MS);
/** Invalid tokens, on the page and on one-click (SA-53 §6). */
export const limitBadToken = (redis: Redis, ip: string) => hit(redis, `rl:unsub:bad:ip:${ip}`, 30, WINDOW_MS);

/** The campaign's From name for the page's sentences, or null when blank or gone (D-148 (2)). */
export async function senderName(db: DbWriter, campaignId: number): Promise<string | null> {
  const { rows } = await db.execute(sql`SELECT from_name FROM email_templates WHERE campaign_id = ${campaignId}`);
  return (rows[0] as { from_name: string | null } | undefined)?.from_name?.trim() || null;
}
