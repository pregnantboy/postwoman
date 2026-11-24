import { sql, type SQL } from 'drizzle-orm';
import type { OpensFilter, OpensPage, OpensRow } from '@postwoman/contracts';
import type { DbWriter } from '../db/index.js';

// Who opened a Singpass-verified message (S-151, ADR 0006 §6a, D-188, D-190, D-191; UX-74 singpass-opens.html). An open
// is `singpass_messages.first_opened_at`, set once by unlock after a match and decrypt. The count lasts the campaign's
// life (the tombstones keep the time; after they go, campaigns.singpass_opened_count); the per-email list exists only
// while the delivery data does, 30 days after the last run, since no address is kept on a message. Never an NRIC, FIN,
// link id or message here.

/** Handed to SES and accepted: what "Sent to" and "of 4,800" count (the status page's sent statuses). */
const SENT = ['accepted', 'delivered', 'opened', 'bounced', 'complained'];
const sentIn = sql.raw(SENT.map((s) => `'${s}'`).join(', '));
export const OPENS_PAGE = 20;

/** The run's messages, by row: the import the initial run sent (later runs send its rows again). */
const runImport = (campaignId: number) => sql`(SELECT import_id FROM campaign_runs WHERE campaign_id = ${campaignId} AND kind = 'initial')`;

/** The people the email went to, one row each, with their first open; while the delivery data exists. */
const people = (campaignId: number) => sql`
  SELECT d.import_row_no AS row_no, d.recipient, m.first_opened_at
  FROM (SELECT DISTINCT ON (import_row_no) import_row_no, recipient FROM deliveries
        WHERE campaign_id = ${campaignId} AND status IN (${sentIn}) ORDER BY import_row_no, queued_at DESC) d
  LEFT JOIN singpass_messages m ON m.import_id = ${runImport(campaignId)} AND m.row_no = d.import_row_no`;

const where = (filter: OpensFilter, q?: string): SQL => {
  const f = filter === 'opened' ? sql`first_opened_at IS NOT NULL` : filter === 'not_opened' ? sql`first_opened_at IS NULL` : sql`TRUE`;
  return q ? sql`${f} AND lower(recipient) = ${q.trim().toLowerCase()}` : f;
};

/**
 * The Opened section for the campaign's owner (the caller checks ownership). Null for a campaign that isn't
 * Singpass-verified or hasn't sent.
 */
export async function opens(db: DbWriter, campaignId: number, input: { filter?: OpensFilter; q?: string; after?: number; before?: number } = {}): Promise<OpensPage | null> {
  const [c] = (
    await db.execute(sql`
      SELECT c.kind, c.redacted_at, c.singpass_opened_count,
        (SELECT coalesce(sum(accepted + delivered + opened + bounced + complained), 0)::int FROM campaign_stats_shards WHERE campaign_id = c.id) AS sent,
        (SELECT count(*)::int FROM singpass_messages m WHERE m.import_id = ${runImport(campaignId)} AND m.first_opened_at IS NOT NULL) AS opened,
        (SELECT count(*)::int FROM singpass_messages m WHERE m.import_id = ${runImport(campaignId)}) AS messages,
        r.stopped_at, r.finished_at,
        (SELECT count(*)::int FROM singpass_messages m WHERE m.import_id = ${runImport(campaignId)} AND m.first_opened_at > r.stopped_at) AS after_stop
      FROM campaigns c
      CROSS JOIN LATERAL (SELECT stopped_at, finished_at FROM campaign_runs WHERE campaign_id = c.id ORDER BY id DESC LIMIT 1) r
      WHERE c.id = ${campaignId}`)
  ).rows as {
    kind: string;
    redacted_at: Date | null;
    singpass_opened_count: number | null;
    sent: number;
    opened: number;
    messages: number;
    stopped_at: Date | null;
    finished_at: Date | null;
    after_stop: number;
  }[];
  if (!c || c.kind !== 'singpass') return null;
  const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);
  const page: OpensPage = {
    // The tombstones keep each first open; once they're gone, the count written before they went (§6a).
    opened: c.messages ? c.opened : (c.singpass_opened_count ?? 0),
    sent: c.sent,
    stoppedAt: iso(c.stopped_at),
    openedAfterStop: c.stopped_at ? c.after_stop : null,
    // The 30-day redaction takes the emails (D-022, D-190): "Emails are removed … on 24 Dec 2026".
    emailsRemovedAt: c.redacted_at ? null : iso(c.finished_at && new Date(new Date(c.finished_at).getTime() + 30 * 86_400_000)),
    list: null,
  };
  if (c.redacted_at) return page;

  const filter = input.filter ?? 'everyone';
  const counts = (
    await db.execute(sql`SELECT count(*)::int AS everyone, count(first_opened_at)::int AS opened FROM (${people(campaignId)}) p`)
  ).rows[0] as { everyone: number; opened: number };
  const keyset = input.before !== undefined ? sql`row_no < ${input.before}` : sql`row_no > ${input.after ?? 0}`;
  const order = input.before !== undefined ? sql`DESC` : sql`ASC`;
  const found = (
    await db.execute(sql`
      SELECT * FROM (${people(campaignId)}) p WHERE ${where(filter, input.q)} AND ${keyset} ORDER BY row_no ${order} LIMIT ${OPENS_PAGE + 1}`)
  ).rows as { row_no: number; recipient: string; first_opened_at: Date | null }[];
  const more = found.length > OPENS_PAGE;
  const rows: OpensRow[] = found.slice(0, OPENS_PAGE).map((r) => ({ rowNo: r.row_no, email: r.recipient, firstOpenedAt: iso(r.first_opened_at) }));
  if (input.before !== undefined) rows.reverse();
  page.list = {
    counts: { everyone: counts.everyone, opened: counts.opened, notOpened: counts.everyone - counts.opened },
    rows,
    hasPrevious: input.before !== undefined ? more : (input.after ?? 0) > 0,
    hasNext: input.before !== undefined ? true : more,
  };
  return page;
}

/** The list as CSV rows, in pages of 10k (as the report export), or null once the emails are gone. */
export async function opensRows(db: DbWriter, campaignId: number, filter: OpensFilter = 'everyone'): Promise<AsyncGenerator<{ email: string; firstOpenedAt: Date | null }[]> | null> {
  const [c] = (await db.execute(sql`SELECT kind, redacted_at FROM campaigns WHERE id = ${campaignId}`)).rows as { kind: string; redacted_at: Date | null }[];
  if (!c || c.kind !== 'singpass' || c.redacted_at) return null;
  return (async function* () {
    for (let after = 0; ; ) {
      const page = (
        await db.execute(sql`SELECT * FROM (${people(campaignId)}) p WHERE ${where(filter)} AND row_no > ${after} ORDER BY row_no LIMIT 10000`)
      ).rows as { row_no: number; recipient: string; first_opened_at: Date | null }[];
      if (!page.length) return;
      yield page.map((r) => ({ email: r.recipient, firstOpenedAt: r.first_opened_at }));
      after = page.at(-1)!.row_no;
    }
  })();
}

/** The message behind a link, for unlock's open (ADR 0006 §6): its ids, MAC, ciphertext and the last full SGT day it opens. */
export async function messageByLink(db: DbWriter, linkId: string) {
  const [row] = (
    await db.execute(sql`
      SELECT m.id, m.link_id, m.mac_key, m.id_mac, m.ciphertext, m.wrapped_key,
        to_char((c.sent_at AT TIME ZONE 'Asia/Singapore')::date + c.singpass_retention_days, 'FMDD Mon YYYY') AS open_until
      FROM singpass_messages m JOIN campaigns c ON c.id = m.campaign_id WHERE m.link_id = ${linkId}`)
  ).rows as { id: string; link_id: string; mac_key: number; id_mac: Buffer; ciphertext: Buffer | null; wrapped_key: Buffer | null; open_until: string | null }[];
  return row ?? null;
}

/** §6a: the first open, set once; a second open changes nothing (and the 0019 trigger refuses a rewrite). */
export async function recordFirstOpen(db: DbWriter, id: number | string): Promise<void> {
  await db.execute(sql`UPDATE singpass_messages SET first_opened_at = now() WHERE id = ${id} AND first_opened_at IS NULL`);
}
