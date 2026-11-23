import { sql } from 'drizzle-orm';
import { allows, type Allowlist } from '../allowlist.js';
import type { DbWriter } from '../db/index.js';
import type { Mailer } from '../providers/index.js';
import { due } from './retention.js';

// The weekly digest of reports about to be deleted (S-062, F-95; SA-54 §7, D-146 (e), D-147 (8)). Legacy
// recomputed a 7-14 day window each week (legacy/sst/packages/functions/src/cron-jobs/redaction-digest/helper.ts:16-17,42-62),
// so a missed or retried run skipped a campaign or emailed twice; here a marker on the campaign says it was named.

export const REPORT_DIGEST_JOB = 'report-digest';
const DIGEST_DAYS = 14;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const day = (d: Date) => new Intl.DateTimeFormat('en-SG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Singapore' }).format(d);

/**
 * jobs:report-digest, Mondays: one email per officer listing their campaigns whose reports are deleted in the
 * next 14 days and that no digest has named yet, then marks them. A crash between the send and the mark
 * gives at most one repeat. Through RECIPIENT_ALLOWLIST outside production (D-147 (8)); an officer outside
 * it is skipped and not marked. One officer's failed send (SES busy, a bad address) is counted and left
 * unmarked for next week; the others still get theirs (SA-57).
 */
export async function sendReportDigest(deps: { db: DbWriter; mailer: Mailer; appOrigin: string; allowlist: Allowlist | null }): Promise<{ sent: number; failed: number }> {
  const { rows } = await deps.db.execute(sql`
    SELECT d.id, d.name, d.deletes_at, u.email FROM (${due(DIGEST_DAYS)}) d JOIN users u ON u.id = d.owner_user_id
    JOIN campaigns c ON c.id = d.id WHERE c.report_expiry_notified_at IS NULL AND c.deleted_at IS NULL ORDER BY u.email, d.deletes_at, d.id`);
  const byOfficer = new Map<string, { id: number; name: string; deletesAt: Date }[]>();
  for (const r of rows as { id: string; name: string; deletes_at: string; email: string }[]) {
    byOfficer.set(r.email, [...(byOfficer.get(r.email) ?? []), { id: Number(r.id), name: r.name, deletesAt: new Date(r.deletes_at) }]);
  }
  let sent = 0;
  let failed = 0;
  for (const [email, list] of byOfficer) {
    if (!allows(deps.allowlist, email)) continue;
    const lines = list.map((c) => ({
      html: `<li><a href="${deps.appOrigin}/campaigns/${c.id}">${esc(c.name)}</a>: deleted on ${day(c.deletesAt)}</li>`,
      text: `- ${c.name}: deleted on ${day(c.deletesAt)} (${deps.appOrigin}/campaigns/${c.id})`,
    }));
    const intro = "Postman deletes a campaign's recipient data 30 days after it finishes sending. Download the delivery reports you need before then:";
    const ok = await deps.mailer.send({
      to: email,
      subject: 'Your Postman delivery reports will be deleted soon',
      displayName: 'Postman',
      html: `<p>${intro}</p>\n<ul>${lines.map((l) => l.html).join('')}</ul>\n<p>Postman</p>`,
      text: [intro, ...lines.map((l) => l.text), 'Postman'].join('\n\n'),
      tags: { kind: 'report_digest' },
    }).then(
      () => true,
      () => false,
    );
    if (!ok) {
      failed++;
      continue;
    }
    await deps.db.execute(sql`UPDATE campaigns SET report_expiry_notified_at = now() WHERE id IN (${sql.join(list.map((c) => sql`${c.id}`), sql`, `)})`);
    sent++;
  }
  return { sent, failed };
}
