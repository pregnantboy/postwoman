import { sql, type SQL } from 'drizzle-orm';
import type pg from 'pg';
import type { CampaignMessage } from '@postwoman/contracts';
import { allows, type Allowlist } from '../allowlist.js';
import * as campaigns from '../campaigns/index.js';
import type { DbWriter } from '../db/index.js';
import { runHasProblems, runStatus } from '../delivery/index.js';
import type { Mail, Mailer } from '../providers/index.js';
import * as recipients from '../recipients/index.js';
import { systemMail, when } from './mail.js';

// System emails to the campaign's owner (S-058 completion, S-035 BCC me option B; SA-68 §5, §7 as ruled in D-164).
// A Postgres marker per item and a poll every minute, never an after-commit job: a crash or a Redis flush can't
// lose an email. Send, then mark (the digest's order), so a crash repeats at most one. Legacy emailed only for
// scheduled or halted campaigns (legacy/worker/src/core/loaders/message-worker/index.ts sendFinalizedNotification).

export const NOTIFY_JOB = 'notify';
const LOCK_NOTIFY = 4003; // one tick at a time across worker-jobs tasks (namespaces: recipients/import.ts)
const GIVE_UP = sql`interval '2 days'`;

export interface NotifyDeps {
  db: DbWriter;
  /** The writer pool: the tick's session lock lives on one dedicated client, held across its SES calls. */
  pool: pg.Pool;
  mailer: Mailer;
  appOrigin: string;
  /** RECIPIENT_ALLOWLIST outside production (D-147 (8)); an owner off it is marked without sending. */
  allowlist: Allowlist | null;
  /** FILES_PUBLIC_ORIGIN: the BCC copy keeps uploaded images, as the citizens' email does (S-138). */
  filesOrigin?: string;
}

export interface NotifyResult {
  /** False when another tick held the lock. */
  ran: boolean;
  sent: number;
  /** Marked without sending: off the allowlist, or blacklisted. */
  skipped: number;
  /** SES refused or was busy; left for the next tick. */
  failed: number;
  /** Still failing 2 days on: marked, never sent (`notify_gave_up`). */
  gaveUp: number;
}

interface Item {
  to: string;
  stale: boolean;
  mail: () => Promise<Mail>;
  mark: SQL;
}

const n = (x: number) => x.toLocaleString('en-SG');
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** One tick of jobs:notify: every due item, under the session lock. Never throws for one item's SES failure. */
export async function notifyTick(deps: NotifyDeps): Promise<NotifyResult> {
  const out: NotifyResult = { ran: false, sent: 0, skipped: 0, failed: 0, gaveUp: 0 };
  const lock = await deps.pool.connect();
  try {
    const { rows } = await lock.query<{ ok: boolean }>('SELECT pg_try_advisory_lock($1, 0) AS ok', [LOCK_NOTIFY]);
    if (!rows[0]?.ok) return out;
    out.ran = true;
    try {
      for (const item of [...(await bccCopies(deps)), ...(await finishedRuns(deps)), ...(await failedStarts(deps))]) await settle(deps, item, out);
    } finally {
      await lock.query('SELECT pg_advisory_unlock($1, 0)', [LOCK_NOTIFY]).catch(() => undefined);
    }
  } finally {
    lock.release();
  }
  return out;
}

async function settle(deps: NotifyDeps, item: Item, out: NotifyResult) {
  if (item.stale) {
    await deps.db.execute(item.mark);
    out.gaveUp++;
    return;
  }
  if (!allows(deps.allowlist, item.to) || (await recipients.blacklisted(deps.db, [item.to])).size) {
    await deps.db.execute(item.mark);
    out.skipped++;
    return;
  }
  const ok = await item.mail().then((mail) => deps.mailer.send(mail)).then(
    () => true,
    () => false,
  );
  if (!ok) {
    out.failed++;
    return;
  }
  await deps.db.execute(item.mark);
  out.sent++;
}

/**
 * Trigger 1 and 2 (SA-68 §7): a run `done` (initial or retry, Sent to 0 included) or halted. Stopped runs never
 * email: the officer just pressed Stop (D-164 Q-A2). Counts as the status page shows them.
 */
async function finishedRuns(deps: NotifyDeps): Promise<Item[]> {
  const { rows } = await deps.db.execute(sql`
    SELECT r.id, r.campaign_id, r.status, coalesce(r.finished_at, r.stopped_at) AS at, coalesce(r.finished_at, r.stopped_at) < now() - ${GIVE_UP} AS stale, c.name, u.email,
      s.h - r.halt_base_hard AS halt_hard, s.s - r.halt_base_sent AS halt_sent
    FROM campaign_runs r JOIN campaigns c ON c.id = r.campaign_id JOIN users u ON u.id = c.owner_user_id
    CROSS JOIN LATERAL (SELECT coalesce(sum(hard_bounced), 0)::int AS h, coalesce(sum(accepted + delivered + opened + bounced + complained + rejected), 0)::int AS s
      FROM campaign_stats_shards WHERE campaign_id = r.campaign_id) s
    WHERE r.notified_at IS NULL AND r.status IN ('done', 'halted') ORDER BY r.id`);
  type Row = { id: string; campaign_id: string; status: 'done' | 'halted'; at: string; stale: boolean; name: string; email: string; halt_hard: number; halt_sent: number };
  return (rows as Row[]).map((r) => ({
    to: r.email,
    stale: r.stale,
    mark: sql`UPDATE campaign_runs SET notified_at = now() WHERE id = ${r.id}`,
    mail: async () => {
      const href = `${deps.appOrigin}/campaigns/${r.campaign_id}`;
      const tags = { kind: 'completion', campaign: r.campaign_id, run: r.id };
      // Counts are the campaign's (every run's rows); the halt and the outcome are this run's, even once a retry is the latest.
      const s = (await runStatus(deps.db, Number(r.campaign_id)))!;
      const c = s.counts;
      const at = when(new Date(r.at));
      const total = s.recipientCount - c.skippedBlacklisted - c.skippedUnsubscribed;
      const sentTo = `Sent to ${n(c.accepted + c.delivered + c.opened + c.complained)} of ${n(total)}.`;
      if (r.status === 'halted') {
        const why = `: ${n(r.halt_hard)} of the first ${n(r.halt_sent)}`;
        return systemMail(r.email, `Halted: ${r.name}`, [
          `Your campaign ${r.name} stopped itself on ${at}, because too many emails bounced${why}.`,
          `${sentTo} The rest weren't sent.`,
          { intro: 'See what to do next:', href },
        ], tags);
      }
      if (!total) {
        return systemMail(r.email, `Nothing sent: ${r.name}`, [
          `Your campaign ${r.name} finished on ${at}. Everyone unsubscribed or bounced before sending started, so nothing was sent.`,
          { href },
        ], tags);
      }
      const failed = c.failed + c.rejected;
      const counts = [sentTo, failed && `Failed: ${n(failed)}.`, c.unsent && `Not sent: ${n(c.unsent)}.`].filter(Boolean).join(' ');
      const problems = runHasProblems({ status: 'done', recipientCount: s.recipientCount, counts: c });
      return systemMail(r.email, `${problems ? 'Sent with problems' : 'Sent'}: ${r.name}`, [
        `Your campaign ${r.name} finished sending on ${at}.`,
        counts,
        { intro: s.retryable.failedOrUnsent ? 'You can retry the failed emails from the campaign:' : 'See delivery, bounces and spam reports:', href },
      ], tags);
    },
  }));
}

/**
 * Trigger 3 (D-164 Q-A3): still `scheduled` 15 minutes after its time. The marker is compared with the time, so a
 * reschedule (a later time) or cancel-and-schedule-again can email again without anything resetting it.
 */
async function failedStarts(deps: NotifyDeps): Promise<Item[]> {
  const { rows } = await deps.db.execute(sql`
    SELECT c.id, c.name, c.scheduled_at, c.scheduled_at < now() - ${GIVE_UP} AS stale, u.email
    FROM campaigns c JOIN users u ON u.id = c.owner_user_id
    WHERE c.status = 'scheduled' AND c.deleted_at IS NULL AND c.scheduled_at < now() - interval '15 minutes'
      AND (c.schedule_failed_notified_at IS NULL OR c.schedule_failed_notified_at < c.scheduled_at)
    ORDER BY c.id`);
  return (rows as { id: string; name: string; scheduled_at: string; stale: boolean; email: string }[]).map((c) => ({
    to: c.email,
    stale: c.stale,
    mark: sql`UPDATE campaigns SET schedule_failed_notified_at = now() WHERE id = ${c.id}`,
    mail: async () =>
      systemMail(c.email, `Didn't start: ${c.name}`, [
        `Your campaign ${c.name} was scheduled for ${when(new Date(c.scheduled_at))}, but it hasn't started. Nothing was sent.`,
        "We're looking into it. You can change the time or cancel the schedule from the campaign.",
        { href: `${deps.appOrigin}/campaigns/${c.id}` },
      ], { kind: 'completion', campaign: c.id }),
  }));
}

/**
 * BCC me, option B (D-164 Q-A1, SA-68 §5): once per campaign, the owner gets one copy of the first receiving
 * row's email, rendered as a test send (the fixed test unsubscribe page, no live token). Initial runs only, never
 * a retry; none for a run that sends nobody. Tagged `bcc_copy` with no delivery id, so its SES events can't
 * touch a citizen's row (IE-59).
 */
async function bccCopies(deps: NotifyDeps): Promise<Item[]> {
  const { rows } = await deps.db.execute(sql`
    SELECT r.id, r.campaign_id, r.created_at < now() - ${GIVE_UP} AS stale, u.email, c.name,
      t.subject, t.preview_text, t.body_html, t.from_name, t.reply_to,
      (SELECT jsonb_build_object('recipient', d.recipient, 'params', d.params) FROM deliveries d
        WHERE d.first_run_id = r.id AND d.queued_at = r.created_at AND d.chunk_no >= 0 ORDER BY d.import_row_no LIMIT 1) AS row
    FROM campaign_runs r JOIN campaigns c ON c.id = r.campaign_id JOIN users u ON u.id = c.owner_user_id
    LEFT JOIN email_templates t ON t.campaign_id = c.id
    WHERE r.kind = 'initial' AND r.bcc_copy_sent_at IS NULL AND c.bcc_me AND r.status IN ('running', 'done') AND r.queued_count > 0
    ORDER BY r.id`);
  type Row = { id: string; campaign_id: string; stale: boolean; email: string; name: string; subject: string | null; preview_text: string | null; body_html: string | null; from_name: string | null; reply_to: string | null; row: { recipient: string; params: Record<string, string> } | null };
  return (rows as Row[]).map((r) => ({
    to: r.email,
    stale: r.stale,
    mark: sql`UPDATE campaign_runs SET bcc_copy_sent_at = now() WHERE id = ${r.id}`,
    mail: async () => {
      const message: CampaignMessage = { subject: r.subject, previewText: r.preview_text, bodyHtml: r.body_html, fromName: r.from_name, replyTo: r.reply_to };
      const themed = campaigns.themedFor(message, { ...r.row!.params, recipient: r.row!.recipient }, deps.appOrigin, undefined, undefined, deps.filesOrigin);
      // UX-72 `bcc`: one line above the body says what this copy is.
      const note = `Your copy of ${r.name}: the email sent to its first recipient when sending started.`;
      return {
        to: r.email,
        subject: themed.subject,
        html: themed.html.replace(/<body[^>]*>/, (tag) => `${tag}<p style="margin:0 0 16px;font:14px/1.5 Arial,sans-serif;color:#555555;">${esc(note)}</p>`),
        text: `${note}\n\n${themed.text}`,
        fromName: message.fromName,
        replyTo: message.replyTo || r.email,
        tags: { kind: 'bcc_copy', campaign: r.campaign_id },
      };
    },
  }));
}
