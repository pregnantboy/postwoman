import { sql } from 'drizzle-orm';
import * as admin from '../admin/index.js';
import { type Db, type DbWriter, withTx } from '../db/index.js';
import { AppError } from '../errors.js';

// The delivery report (S-062; SA-54 §6, D-147 (7)): every recipient row of the campaign as CSV, streamed
// by the api from the reader in keyset pages, no stored copy. Legacy streamed JSON pages and built the CSV in
// the browser, writing UNSUBSCRIBED over the status (legacy/backend/src/core/services/stats.service.ts:297-350,
// legacy/frontend/src/components/common/export-recipients/ExportRecipients.tsx:85-123); here the status stays
// true and unsubscribes get their own columns. Invalid and dropped repeated rows aren't recipients, so aren't here.

const PAGE = 10_000;
const RETRIES = 3;

export const REPORT_COLUMNS = ['Row', 'Recipient', 'Status', 'Reason', 'Time (SGT)', 'Unsubscribed', 'Unsubscribe reason'];

/** The status page's words (RunStatus.tsx rows), per delivery status. */
const STATUS_WORDS: Record<string, string> = {
  queued: 'Waiting to send',
  sending: 'Waiting to send',
  accepted: 'Sent',
  delivered: 'Delivered',
  opened: 'Opened',
  bounced: 'Bounced',
  complained: 'Reported as spam',
  rejected: 'Failed',
  failed: 'Failed',
  unsent: 'Not sent',
  skipped_blacklisted: 'Skipped: bounced or reported as spam before',
  skipped_unsubscribed: 'Skipped: unsubscribed',
  invalid: 'Not sent: invalid address',
  unconfirmed: 'Unconfirmed',
};
/** UX-57's reasons (unsubscribe.html), by code (SA-53 §5). */
const UNSUB_WORDS: Record<string, string> = {
  none: "I don't want these emails any more",
  never: 'I never signed up for these emails',
  inappropriate: 'The emails are inappropriate',
  spam: 'The emails look like spam',
  other: 'Another reason',
};
const FAILED_WORDS: Record<string, string> = {
  rejected_permanent: 'The email service refused it',
  not_allowlisted: 'Not on the test allowlist',
  not_sent_transient: "Couldn't reach the email service",
};

export interface ReportRow {
  row_no: number;
  recipient: string;
  status: string;
  error_class: string | null;
  error_code: string | null;
  error_detail: string | null;
  at: string;
  unsub_reason: string | null;
  unsub_detail: string | null;
  unsubscribed: boolean;
}

/**
 * Plain words for the Reason column, with SES's own type in brackets for support (PM copy ruling); never SES
 * free text, which might hold an address.
 */
export function reasonOf(r: Pick<ReportRow, 'status' | 'error_class' | 'error_code' | 'error_detail'>): string {
  const detail = r.error_detail?.split('/').at(-1);
  const type = (s: string | null | undefined) => (s ? ` (${s})` : '');
  if (r.error_code === 'hard_bounce') return `Address can't receive email${type(detail)}`;
  if (r.error_code === 'soft_bounce') return `${detail === 'MailboxFull' ? 'Mailbox full' : 'Temporary problem'}, may work later${type(detail)}`;
  if (r.error_code === 'complaint') return `Reported as spam${type(r.error_detail)}`;
  if (r.status === 'rejected') return 'The email service rejected it';
  if (r.status === 'failed') return FAILED_WORDS[r.error_class ?? ''] ?? 'Postman couldn\'t send it';
  if (r.status === 'unconfirmed') return 'No answer from the email service';
  if (r.status === 'unsent') return 'Sending was stopped';
  return '';
}

/** One CSV row's cells, before csvCell. */
export function reportCells(r: ReportRow): string[] {
  const unsub = r.unsub_reason ? `${UNSUB_WORDS[r.unsub_reason] ?? r.unsub_reason}${r.unsub_detail ? `: ${r.unsub_detail}` : ''}` : '';
  return [String(r.row_no), r.recipient, STATUS_WORDS[r.status] ?? r.status, reasonOf(r), r.at, r.unsubscribed ? 'yes' : '', unsub];
}

/**
 * The report for a campaign the caller owns: 404 with no run, 410 `report_deleted` after the 30 days. The
 * audit row is written before the first byte. `pages` reads the reader, one short query per page on the
 * unique key (first_run_id, import_row_no, queued_at), retrying a page that a replica conflict cancels (40001).
 */
export async function report(db: DbWriter, reader: Db, input: { campaignId: number; owner: { id: number }; ip: string | null }) {
  // queued_at as text keeps its microseconds, so the partition key matches exactly.
  const head = (
    await db.execute(sql`
      SELECT c.name, c.redacted_at, f.id AS first_run_id, f.created_at::text AS queued_at, now() AS as_of
      FROM campaigns c JOIN campaign_runs f ON f.campaign_id = c.id AND f.kind = 'initial'
      WHERE c.id = ${input.campaignId} AND c.owner_user_id = ${input.owner.id} AND c.deleted_at IS NULL`)
  ).rows[0] as { name: string; redacted_at: Date | null; first_run_id: string; queued_at: string; as_of: Date } | undefined;
  if (!head) throw new AppError(404, 'not_found', 'Not found');
  if (head.redacted_at) throw new AppError(410, 'report_deleted', 'This report was deleted 30 days after sending');
  const runId = Number(head.first_run_id);
  const queuedAt = head.queued_at;
  await withTx(db, (tx) =>
    admin.audit(tx, { action: 'campaign.report_exported', actorUserId: input.owner.id, actorIp: input.ip, resourceType: 'campaign', resourceId: input.campaignId, details: { runId } }),
  );
  async function* pages(): AsyncGenerator<ReportRow[]> {
    for (let after = 0; ; ) {
      const page = await readPage(reader, input.campaignId, input.owner.id, runId, queuedAt, after);
      if (!page.length) return;
      yield page;
      after = page.at(-1)!.row_no;
    }
  }
  return { name: head.name, asOf: new Date(head.as_of), pages: pages() };
}

async function readPage(reader: Db, campaignId: number, ownerId: number, runId: number, queuedAt: string, after: number): Promise<ReportRow[]> {
  for (let attempt = 1; ; attempt++) {
    try {
      const { rows } = await reader.execute(sql`
        SELECT d.import_row_no AS row_no, d.recipient, d.status, d.error_class, d.error_code, d.error_detail,
          to_char(coalesce(d.status_at, d.sent_at, d.queued_at) AT TIME ZONE 'Asia/Singapore', 'YYYY-MM-DD HH24:MI:SS') AS at,
          s.reason AS unsub_reason, s.reason_detail AS unsub_detail, s.id IS NOT NULL AS unsubscribed
        FROM deliveries d
        LEFT JOIN suppressions s ON s.scope_type = 'officer' AND s.scope_id = ${ownerId} AND s.recipient_normalised = d.recipient
          AND s.lifted_at IS NULL AND s.source_campaign_id = ${campaignId}
        WHERE d.first_run_id = ${runId} AND d.queued_at = ${queuedAt}::timestamptz AND d.import_row_no > ${after}
        ORDER BY d.import_row_no LIMIT ${PAGE}`);
      return (rows as unknown as ReportRow[]).map((r) => ({ ...r, row_no: Number(r.row_no) }));
    } catch (err) {
      if ((err as { code?: string }).code !== '40001' || attempt >= RETRIES) throw err;
    }
  }
}
