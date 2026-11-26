import { sql } from 'drizzle-orm';
import { allows, type Allowlist } from '../allowlist.js';
import type { DbWriter } from '../db/index.js';
import type { Mailer } from '../providers/index.js';
import * as recipients from '../recipients/index.js';
import { systemMail, when } from './mail.js';

// API key expiry reminders (S-081; SA-68 §8, infra.md §1.5 item 9). Legacy's Lambda matched keys whose expiry day was
// exactly 28, 14, 3 or 1 days away and sent through the public API with a key, so a missed day lost that reminder
// and a re-run sent it twice (legacy/sst/packages/functions/src/cron-jobs/api-key-expiry/cron.ts, helper.ts). Here
// `api_keys.reminded_days` holds the last stage sent: a missed day sends the current stage late, a re-run nothing.

export const API_KEY_EXPIRY_JOB = 'api-key-expiry';
const STAGES = [1, 3, 14, 28] as const;
export type Stage = (typeof STAGES)[number];

/** The smallest stage at or above the days left (1 to 28): 20 days left is the 28-day reminder, 2 days the 3-day one. */
export const stageOf = (daysLeft: number): Stage => STAGES.find((s) => s >= daysLeft) ?? 28;

export interface ExpiryDeps {
  db: DbWriter;
  mailer: Mailer;
  appOrigin: string;
  allowlist: Allowlist | null;
  /** GUIDE_URL: "How to change keys"; its api/keys/#rotate page once the docs site has it (S-103). */
  guideUrl: string;
  now?: () => Date;
}

/**
 * jobs:api-key-expiry, daily at 08:00 SGT. Each live key expiring within 28 days whose stage is lower than the one
 * last sent: one email per address (its notification contacts, or the owner when it has none), then the mark. If
 * any address failed, the key stays unmarked and tomorrow sends the stage to all of them again, so no contact
 * silently misses one. Addresses off the allowlist or blacklisted are skipped, not failed. Internal: never the API.
 */
export async function sendExpiryReminders(deps: ExpiryDeps): Promise<{ sent: Partial<Record<Stage, number>>; failed: number }> {
  const now = (deps.now ?? (() => new Date()))().toISOString();
  const { rows } = await deps.db.execute(sql`
    SELECT k.id, k.label, k.last_five, k.valid_until, k.notification_contacts, k.reminded_days, u.email AS owner,
      ceil(extract(epoch FROM k.valid_until - ${now}::timestamptz) / 86400)::int AS days_left
    FROM api_keys k JOIN users u ON u.id = k.user_id
    WHERE k.deleted_at IS NULL AND k.valid_until > ${now}::timestamptz AND k.valid_until <= ${now}::timestamptz + interval '28 days'
    ORDER BY k.id`);
  type Key = { id: string; label: string; last_five: string; valid_until: string; notification_contacts: string[]; reminded_days: number | null; owner: string; days_left: number };
  const sent: Partial<Record<Stage, number>> = {};
  let failed = 0;
  for (const k of rows as Key[]) {
    const stage = stageOf(k.days_left);
    if (k.reminded_days !== null && k.reminded_days <= stage) continue;
    const to = k.notification_contacts.length ? k.notification_contacts : [k.owner];
    const black = await recipients.blacklisted(deps.db, to);
    let ok = true;
    for (const address of to) {
      if (!allows(deps.allowlist, address) || black.has(address)) continue;
      const mail = systemMail(
        address,
        stage === 1 ? 'Last reminder: your Postman API key expires tomorrow' : `Your Postman API key expires in ${stage} days`,
        [
          `Your API key ${k.label} (ending ${k.last_five}) expires on ${when(new Date(k.valid_until))}. After that, emails sent with it are refused.`,
          { intro: `Create a new key and switch your system to it ${stage === 1 ? 'now' : 'before then'}:`, href: `${deps.appOrigin}/settings/api-keys` },
          // The guide's rotation section (S-103 outline, FE-143: `${GUIDE_URL}/api/keys/#rotate`; UX-72 key-28).
          { intro: 'How to change keys:', href: `${deps.guideUrl}/api/keys/#rotate` },
          `Key owner: ${k.owner}`,
          ...(stage === 1 ? ['This is the last reminder.'] : []),
        ],
        { kind: 'api_key_expiry', key: k.id, stage: String(stage) },
      );
      const done = await deps.mailer.send(mail).then(
        () => true,
        () => false,
      );
      if (done) sent[stage] = (sent[stage] ?? 0) + 1;
      else ok = false;
    }
    if (!ok) {
      failed++;
      continue;
    }
    await deps.db.execute(sql`UPDATE api_keys SET reminded_days = ${stage} WHERE id = ${k.id} AND (reminded_days IS NULL OR reminded_days > ${stage})`);
  }
  return { sent, failed };
}
