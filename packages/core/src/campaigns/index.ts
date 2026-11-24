// Public interface of the campaigns module. Other modules import only this file (lint rule postwoman/module-boundaries).
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import {
  CAMPAIGN_NAME_MAX,
  type CampaignKind,
  type CampaignListPage,
  type CampaignMessage,
  type CampaignSort,
  type CampaignStatus,
  type CampaignStatusFilter,
  type CreatedCampaign,
  type RenamedCampaign,
  type SavedMessage,
  SINGPASS_RETENTION_DEFAULT,
  type SingpassRetentionDays,
} from '@postwoman/contracts';
import { emailTemplateClient, TemplateError } from '@postwoman/templating';
import * as admin from '../admin/index.js';
import * as delivery from '../delivery/index.js';
import { AppError } from '../errors.js';
import { type Db, type DbWriter, withTx } from '../db/index.js';
import * as recipients from '../recipients/index.js';
import { campaigns, emailTemplates } from './schema.js';

export { messageHash, previewEmail, sendTest, testStatus, themedFor, type TestSendDeps } from './test-send.js';
export { startSend } from './send.js';
export { cancelSchedule, reschedule, SCHEDULED_SENDS_JOB, scheduleSend, startDue, startScheduled, type StartDueResult } from './schedule.js';
import { testStatus } from './test-send.js';

/** True if the officer owns this campaign and it isn't deleted. Pass the writer (arch §5.4). */
export async function ownsCampaign(db: DbWriter, id: number, userId: number): Promise<boolean> {
  const rows = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(and(eq(campaigns.id, id), eq(campaigns.ownerUserId, userId), isNull(campaigns.deletedAt)));
  return rows.length === 1;
}

/**
 * New draft (S-021): the campaign, its empty template with reply-to defaulting to the officer
 * (S-030, D-052) and the `campaign.created` audit row, in one transaction (arch §8.3).
 * Recipients come from a one-off CSV until a list is chosen (target_type import).
 */
export function createCampaign(
  db: DbWriter,
  input: { owner: { id: number; email: string }; name: string; kind: CampaignKind; singpassRetentionDays?: SingpassRetentionDays; ip: string | null },
): Promise<CreatedCampaign> {
  const singpassRetentionDays = input.kind === 'singpass' ? (input.singpassRetentionDays ?? SINGPASS_RETENTION_DEFAULT) : null;
  return withTx(db, async (tx) => {
    const [row] = await tx
      .insert(campaigns)
      .values({ ownerUserId: input.owner.id, name: input.name, kind: input.kind, singpassRetentionDays, status: 'draft', targetType: 'import' })
      .returning({ id: campaigns.id, name: campaigns.name, kind: campaigns.kind, version: campaigns.version });
    const created = row! as CreatedCampaign;
    await tx.insert(emailTemplates).values({ campaignId: created.id, replyTo: input.owner.email });
    await admin.audit(tx, {
      action: 'campaign.created',
      actorUserId: input.owner.id,
      actorIp: input.ip,
      resourceType: 'campaign',
      resourceId: created.id,
      details: { kind: created.kind },
    });
    return created;
  });
}

const ORDER: Record<CampaignSort, SQL[]> = {
  created_desc: [desc(campaigns.createdAt), desc(campaigns.id)],
  created_asc: [asc(campaigns.createdAt), asc(campaigns.id)],
  // Never-sent campaigns go last in both directions (wireframe 04).
  sent_desc: [sql`${campaigns.sentAt} DESC NULLS LAST`, desc(campaigns.createdAt), desc(campaigns.id)],
  sent_asc: [sql`${campaigns.sentAt} ASC NULLS LAST`, desc(campaigns.createdAt), desc(campaigns.id)],
};

/**
 * One officer's campaigns, a page at a time (S-020; legacy campaign.service.ts:200-260 used
 * offset/limit and iLike %name%). Lag-tolerant, so callers pass `dbRead` (arch §5.4). `q` matches
 * anywhere in the name, case-insensitive, with %, _ and \ taken literally.
 */
export async function listCampaigns(
  db: Db,
  ownerId: number,
  opts: { q?: string; status?: CampaignStatusFilter; sort: CampaignSort; page: number; pageSize: number },
): Promise<CampaignListPage> {
  const where = [eq(campaigns.ownerUserId, ownerId), isNull(campaigns.deletedAt)];
  const q = opts.q?.trim();
  if (q) where.push(ilike(campaigns.name, `%${q.replace(/[\\%_]/g, '\\$&')}%`));
  // ponytail: problemsSql runs per owned campaign under this filter; fine at one officer's count, add a stored flag if not.
  if (opts.status === 'attention') where.push(or(inArray(campaigns.status, ['halted', 'stopped']), sql`${delivery.problemsSql(sql`"campaigns"."id"`)} IS TRUE`)!);
  else if (opts.status) where.push(eq(campaigns.status, opts.status));
  const rows = await db
    .select({
      id: campaigns.id,
      name: campaigns.name,
      kind: campaigns.kind,
      status: campaigns.status,
      createdAt: campaigns.createdAt,
      sentAt: campaigns.sentAt,
      scheduledAt: campaigns.scheduledAt,
      // The Sent column's finish time (D-102): one indexed lookup per row on the page.
      finishedAt: sql<string | null>`(SELECT max(r.finished_at) FROM campaign_runs r WHERE r.campaign_id = "campaigns"."id")`,
      problems: delivery.problemsSql(sql`"campaigns"."id"`),
      // Delete is refused until the stop job finishes (still_stopping); the row menu says so (D-167). One indexed lookup.
      stopping: sql<boolean>`"campaigns"."status" IN ('stopped', 'halted') AND (SELECT r.finished_at FROM campaign_runs r WHERE r.campaign_id = "campaigns"."id" ORDER BY r.id DESC LIMIT 1) IS NULL`,
      total: sql<number>`count(*) OVER ()`.mapWith(Number),
    })
    .from(campaigns)
    .where(and(...where))
    .orderBy(...ORDER[opts.sort])
    .limit(opts.pageSize)
    .offset((opts.page - 1) * opts.pageSize);
  // ponytail: a page past the end has no row to carry the total; the page then shows "no results".
  const total = rows[0]?.total ?? 0;
  return {
    items: rows.map((r) => ({
      id: r.id,
      name: r.name,
      kind: r.kind as CampaignKind,
      status: r.status as CampaignListPage['items'][number]['status'],
      createdAt: r.createdAt.toISOString(),
      sentAt: r.sentAt?.toISOString() ?? null,
      scheduledAt: r.scheduledAt?.toISOString() ?? null,
      finishedAt: r.finishedAt ? new Date(r.finishedAt).toISOString() : null,
      problems: r.problems,
      stopping: r.stopping,
    })),
    total,
    page: opts.page,
    pageSize: opts.pageSize,
  };
}

export interface Draft {
  id: number;
  name: string;
  kind: CampaignKind;
  status: CampaignStatus;
  version: number;
  updatedAt: Date;
  /** Set while scheduled, and kept as history once it starts (D-155 (2)); null after a cancel. */
  scheduledAt: Date | null;
  /** BCC me (S-035): the officer gets one copy of the first recipient's email when sending starts (D-164 Q-A1). */
  bccMe: boolean;
  message: CampaignMessage;
  /** The last test as stored (SA-23 P-7, P-15); its status against the message is testStatus(). */
  lastTest: { hash: string | null; sentAt: Date | null; to: string[]; rowNo: number | null };
  /** Singpass-verified: retention and, once sending started, the last full SGT day messages open (ADR 0006 §7). */
  singpass: { retentionDays: SingpassRetentionDays; openUntil: string | null } | null;
}

/** The draft for the editor, on the writer (arch §5.4: editor load and version check). */
export async function getDraft(db: DbWriter, id: number, ownerId: number): Promise<Draft | null> {
  const [row] = await db
    .select({
      id: campaigns.id,
      name: campaigns.name,
      kind: campaigns.kind,
      status: campaigns.status,
      version: campaigns.version,
      updatedAt: campaigns.updatedAt,
      scheduledAt: campaigns.scheduledAt,
      bccMe: campaigns.bccMe,
      fromName: emailTemplates.fromName,
      subject: emailTemplates.subject,
      previewText: emailTemplates.previewText,
      bodyHtml: emailTemplates.bodyHtml,
      replyTo: emailTemplates.replyTo,
      lastTestSentHash: campaigns.lastTestSentHash,
      lastTestSentAt: campaigns.lastTestSentAt,
      lastTestTo: campaigns.lastTestTo,
      lastTestRowNo: campaigns.lastTestRowNo,
      retentionDays: campaigns.singpassRetentionDays,
      // The last full day in SGT (singpass/expiry.ts expires them from 00:00 the day after).
      openUntil: sql<string | null>`to_char((${campaigns.sentAt} AT TIME ZONE 'Asia/Singapore')::date + ${campaigns.singpassRetentionDays}, 'YYYY-MM-DD')`,
    })
    .from(campaigns)
    .leftJoin(emailTemplates, eq(emailTemplates.campaignId, campaigns.id))
    .where(and(eq(campaigns.id, id), eq(campaigns.ownerUserId, ownerId), isNull(campaigns.deletedAt)));
  if (!row) return null;
  const { fromName, subject, previewText, bodyHtml, replyTo, lastTestSentHash, lastTestSentAt, lastTestTo, lastTestRowNo, retentionDays, openUntil, ...c } = row;
  return {
    ...(c as Omit<Draft, 'message' | 'lastTest' | 'singpass'>),
    singpass: c.kind === 'singpass' && retentionDays ? { retentionDays: retentionDays as SingpassRetentionDays, openUntil } : null,
    message: { fromName, subject, previewText, bodyHtml, replyTo },
    lastTest: { hash: lastTestSentHash, sentAt: lastTestSentAt, to: lastTestTo ?? [], rowNo: lastTestRowNo },
  };
}

/** The fields the saved message uses (server-derived at save, arch §5.1), for the CSV columns and the field check. */
export async function messageFields(db: DbWriter, campaignId: number): Promise<string[]> {
  const [row] = await db.select({ params: emailTemplates.params }).from(emailTemplates).where(eq(emailTemplates.campaignId, campaignId));
  return row?.params ?? [];
}

/**
 * Fields the subject, preview text (D-091) and body use, from the stored text; a template that doesn't
 * parse yet has none (a blocker, not a save error).
 */
function fieldsOf(message: Pick<CampaignMessage, 'subject' | 'previewText' | 'bodyHtml'>): string[] {
  try {
    return emailTemplateClient.parseTemplate(`${message.subject ?? ''} ${message.previewText ?? ''} ${message.bodyHtml ?? ''}`).variables;
  } catch (err) {
    if (err instanceof TemplateError) return [];
    throw err;
  }
}

/**
 * Saves any subset of the message (S-030, S-023). Drafts keep whatever was typed, even empty or
 * invalid (D-067); problems become Review blockers. Body and subject are sanitised here with the
 * legacy allowlist (legacy/backend/src/email/services/email-template.service.ts:178-179), and the
 * stored value is the sanitised one. Optimistic concurrency (D-064): one conditional UPDATE on
 * the version; the template write and the bump share a transaction. No audit row (arch §8.3).
 */
export function saveMessage(
  db: DbWriter,
  input: { id: number; ownerId: number; ownerEmail: string; version: number; message: Partial<CampaignMessage> },
): Promise<SavedMessage> {
  // Postgres text can't hold NUL; drafts take anything else (D-067, SA-20).
  const m = Object.fromEntries(Object.entries(input.message).map(([k, v]) => [k, typeof v === 'string' ? v.replaceAll('\u0000', '') : v])) as Partial<CampaignMessage>;
  const clean: Partial<CampaignMessage> = {
    ...(m.subject !== undefined && { subject: m.subject === null ? null : emailTemplateClient.replaceNewLinesAndSanitize(m.subject) }),
    // Plain text on one line (P-16): whitespace runs, line breaks included, become one space; blank is null.
    ...(m.previewText !== undefined && { previewText: m.previewText?.replace(/\s+/g, ' ').trim() || null }),
    ...(m.bodyHtml !== undefined && { bodyHtml: m.bodyHtml === null ? null : emailTemplateClient.filterXSS(m.bodyHtml) }),
    // Display name only (D-052): line breaks can't reach a header; the From line is built at send.
    ...(m.fromName !== undefined && { fromName: m.fromName === null ? null : m.fromName.replace(/[\r\n]/g, ' ') }),
    // Legacy trims and lower-cases (email-campaign.routes.ts:27-33); blank means the officer's own address.
    ...(m.replyTo !== undefined && { replyTo: m.replyTo?.trim().toLowerCase() || null }),
  };
  return withTx(db, async (tx) => {
    const owned = and(eq(campaigns.id, input.id), eq(campaigns.ownerUserId, input.ownerId), isNull(campaigns.deletedAt));
    const [bumped] = await tx
      .update(campaigns)
      .set({ version: sql`${campaigns.version} + 1`, updatedAt: sql`now()` })
      .where(and(owned, eq(campaigns.status, 'draft'), eq(campaigns.version, input.version)))
      .returning({ version: campaigns.version, updatedAt: campaigns.updatedAt, lastTestSentHash: campaigns.lastTestSentHash });
    if (!bumped) {
      const [current] = await tx.select({ status: campaigns.status, version: campaigns.version, updatedAt: campaigns.updatedAt }).from(campaigns).where(owned);
      if (!current) throw new AppError(404, 'not_found', 'Not found');
      // Only drafts are editable (legacy canEditCampaign, campaign.middleware.ts:28-44).
      if (current.status !== 'draft') throw new AppError(409, 'not_editable', 'Only drafts can be edited');
      throw new AppError(409, 'version_conflict', 'The draft was saved somewhere else', undefined, {
        currentVersion: current.version,
        updatedAt: current.updatedAt.toISOString(),
      });
    }
    const [stored] = await tx
      .update(emailTemplates)
      .set(clean)
      .where(eq(emailTemplates.campaignId, input.id))
      .returning({
        fromName: emailTemplates.fromName,
        subject: emailTemplates.subject,
        previewText: emailTemplates.previewText,
        bodyHtml: emailTemplates.bodyHtml,
        replyTo: emailTemplates.replyTo,
      });
    await tx.update(emailTemplates).set({ params: fieldsOf(stored!) }).where(eq(emailTemplates.campaignId, input.id));
    return {
      version: bumped.version,
      updatedAt: bumped.updatedAt.toISOString(),
      message: stored!,
      testStatus: testStatus(bumped.lastTestSentHash, stored!, input.ownerEmail),
    };
  });
}

/**
 * Renames a campaign in any state but deleted (D-096 as amended by D-164 Q-A6, legacy parity: campaign.routes.ts:76-81
 * checks ownership only). Conditional on `version` like the message save (arch §5.1), so a rename in another tab gets
 * the same conflict handling; bumps the version and audits `campaign.renamed` in the same transaction. The name never
 * reaches citizens and nothing locks on it (SA-68 §4.1). The name is already trimmed and checked (D-065).
 */
export function renameCampaign(
  db: DbWriter,
  input: { id: number; ownerId: number; version: number; name: string; ip: string | null },
): Promise<RenamedCampaign> {
  return withTx(db, async (tx) => {
    const owned = and(eq(campaigns.id, input.id), eq(campaigns.ownerUserId, input.ownerId), isNull(campaigns.deletedAt));
    const [renamed] = await tx
      .update(campaigns)
      .set({ name: input.name, version: sql`${campaigns.version} + 1`, updatedAt: sql`now()` })
      .where(and(owned, eq(campaigns.version, input.version)))
      .returning({ version: campaigns.version, updatedAt: campaigns.updatedAt, name: campaigns.name });
    if (!renamed) {
      const [current] = await tx.select({ version: campaigns.version, updatedAt: campaigns.updatedAt }).from(campaigns).where(owned);
      if (!current) throw new AppError(404, 'not_found', 'Not found');
      throw new AppError(409, 'version_conflict', 'The draft was saved somewhere else', undefined, {
        currentVersion: current.version,
        updatedAt: current.updatedAt.toISOString(),
      });
    }
    await admin.audit(tx, {
      action: 'campaign.renamed',
      actorUserId: input.ownerId,
      actorIp: input.ip,
      resourceType: 'campaign',
      resourceId: input.id,
      details: { name: renamed.name },
    });
    return { version: renamed.version, updatedAt: renamed.updatedAt.toISOString(), name: renamed.name };
  });
}

/** Whether the officer keeps repeated addresses (D-008; off by default). */
export async function keepsDuplicates(db: DbWriter, campaignId: number): Promise<boolean> {
  const [row] = await db.select({ keep: campaigns.keepDuplicates }).from(campaigns).where(eq(campaigns.id, campaignId));
  return row?.keep ?? false;
}

/**
 * Saves "Keep repeated addresses" (SA-23 P-2): an absolute value, drafts only, owner in the WHERE.
 * It doesn't take or bump `version`, which guards the message: a bump would give the officer's other
 * tab a false 409 on its next autosave, and last-write-wins loses nothing for a boolean. No audit row;
 * the value is recorded at send.
 */
export async function setKeepDuplicates(db: DbWriter, input: { id: number; ownerId: number; keepDuplicates: boolean }): Promise<void> {
  const owned = and(eq(campaigns.id, input.id), eq(campaigns.ownerUserId, input.ownerId), isNull(campaigns.deletedAt));
  const updated = await db
    .update(campaigns)
    .set({ keepDuplicates: input.keepDuplicates, updatedAt: sql`now()` })
    .where(and(owned, eq(campaigns.status, 'draft')))
    .returning({ id: campaigns.id });
  if (updated.length) return;
  const [current] = await db.select({ status: campaigns.status }).from(campaigns).where(owned);
  if (!current) throw new AppError(404, 'not_found', 'Not found');
  throw new AppError(409, 'not_editable', 'Only drafts can be edited');
}

/**
 * BCC me (S-035, SA-68 §5): drafts only, an absolute value, owner in the WHERE, no version bump and no audit row,
 * as setKeepDuplicates. It lives on the campaign, not the message, so it changes neither the message hash nor the
 * test status; the send reads it once (a campaign can't change after it leaves draft). A test send ignores it.
 */
export async function setBccMe(db: DbWriter, input: { id: number; ownerId: number; bccMe: boolean }): Promise<void> {
  const owned = and(eq(campaigns.id, input.id), eq(campaigns.ownerUserId, input.ownerId), isNull(campaigns.deletedAt));
  const updated = await db
    .update(campaigns)
    .set({ bccMe: input.bccMe, updatedAt: sql`now()` })
    .where(and(owned, eq(campaigns.status, 'draft')))
    .returning({ id: campaigns.id });
  if (updated.length) return;
  const [current] = await db.select({ status: campaigns.status }).from(campaigns).where(owned);
  if (!current) throw new AppError(404, 'not_found', 'Not found');
  throw new AppError(409, 'not_editable', 'Only drafts can be edited');
}

/**
 * Soft delete (S-022, SA-68 §3, D-164 Q-A4). Locks in the D-152 order: the flip lock (so it can't interleave with an
 * import flip, a send or a schedule), the campaign FOR NO KEY UPDATE (SES events keep inserting counter rows, whose
 * foreign key takes KEY SHARE), then the latest run FOR SHARE. Drafts, sent campaigns and stopped or halted ones whose
 * stop job has finished are deleted (a stopped one gives up Resume); scheduled and sending are 409 `not_deletable`,
 * a run still stopping 409 `still_stopping`. Unlike legacy (campaign.middleware.ts:184-204: destroy, no status check),
 * nothing is removed: citizens' unsubscribe, protected and file links keep working, and redaction still runs (D-022).
 */
export function deleteCampaign(db: DbWriter, input: { id: number; ownerId: number; ip: string | null }): Promise<void> {
  return withTx(db, async (tx) => {
    await recipients.lockCampaignImports(tx, input.id);
    const { rows } = await tx.execute(sql`
      SELECT name, status FROM campaigns WHERE id = ${input.id} AND owner_user_id = ${input.ownerId} AND deleted_at IS NULL FOR NO KEY UPDATE`);
    const campaign = rows[0] as { name: string; status: string } | undefined;
    if (!campaign) throw new AppError(404, 'not_found', 'Not found');
    if (campaign.status === 'scheduled' || campaign.status === 'sending') {
      throw new AppError(409, 'not_deletable', 'Cancel the schedule or stop sending before deleting', undefined, { status: campaign.status });
    }
    if (campaign.status === 'stopped' || campaign.status === 'halted') {
      const run = (await tx.execute(sql`SELECT finished_at FROM campaign_runs WHERE campaign_id = ${input.id} ORDER BY id DESC LIMIT 1 FOR SHARE`)).rows[0] as
        | { finished_at: Date | null }
        | undefined;
      if (!run?.finished_at) throw new AppError(409, 'still_stopping', 'Sending is still stopping. Try again in a few seconds.');
    }
    await tx.execute(sql`UPDATE campaigns SET deleted_at = now(), updated_at = now() WHERE id = ${input.id}`);
    await admin.audit(tx, {
      action: 'campaign.deleted',
      actorUserId: input.ownerId,
      actorIp: input.ip,
      resourceType: 'campaign',
      resourceId: input.id,
      details: { status: campaign.status, name: campaign.name },
    });
  });
}

/** "Copy of <name>", cut to the name limit (D-065), as legacy's default (DuplicateCampaignModal.tsx). */
export const copyName = (name: string) => `Copy of ${name}`.slice(0, CAMPAIGN_NAME_MAX).trim();

/**
 * Duplicate (S-022, SA-68 §4): a new draft of the same kind with the source's message only (subject, preview text,
 * body, sender name, reply-to and its fields) and, for a Singpass-verified one, its expiry choice; audited `campaign.created { kind, duplicatedFrom }`, in one transaction.
 * Not copied: recipients, keep-duplicates, BCC me, schedule, test status, report (legacy email.service.ts:413-460 copied
 * the template and `protect` too). Uploaded files are referenced by URL, never copied (SA-67 §8). The source isn't
 * locked: a racing autosave gives either version, both valid drafts. Any status, but not deleted (404).
 */
export function duplicateCampaign(
  db: DbWriter,
  input: { id: number; owner: { id: number }; name?: string; ip: string | null },
): Promise<CreatedCampaign> {
  return withTx(db, async (tx) => {
    const [source] = await tx
      .select({
        name: campaigns.name,
        kind: campaigns.kind,
        singpassRetentionDays: campaigns.singpassRetentionDays, // the expiry choice goes with the kind (ADR 0006 §7)
        subject: emailTemplates.subject,
        previewText: emailTemplates.previewText,
        bodyHtml: emailTemplates.bodyHtml,
        fromName: emailTemplates.fromName,
        replyTo: emailTemplates.replyTo,
        params: emailTemplates.params,
      })
      .from(campaigns)
      .innerJoin(emailTemplates, eq(emailTemplates.campaignId, campaigns.id))
      .where(and(eq(campaigns.id, input.id), eq(campaigns.ownerUserId, input.owner.id), isNull(campaigns.deletedAt)));
    if (!source) throw new AppError(404, 'not_found', 'Not found');
    const { name, kind, singpassRetentionDays, ...message } = source;
    const [row] = await tx
      .insert(campaigns)
      .values({ ownerUserId: input.owner.id, name: input.name ?? copyName(name), kind, singpassRetentionDays, status: 'draft', targetType: 'import' })
      .returning({ id: campaigns.id, name: campaigns.name, kind: campaigns.kind, version: campaigns.version });
    const created = row! as CreatedCampaign;
    await tx.insert(emailTemplates).values({ campaignId: created.id, ...message });
    await admin.audit(tx, {
      action: 'campaign.created',
      actorUserId: input.owner.id,
      actorIp: input.ip,
      resourceType: 'campaign',
      resourceId: created.id,
      details: { kind: created.kind, duplicatedFrom: input.id },
    });
    return created;
  });
}

/**
 * How long a Singpass-verified campaign's messages can be opened (ADR 0006 §7, D-186): changeable until sending starts,
 * so while it's a draft or scheduled; fixed after. Audited. The caller has checked ownership.
 */
export async function setSingpassRetention(db: DbWriter, input: { id: number; ownerId: number; retentionDays: SingpassRetentionDays; ip: string | null }): Promise<void> {
  await withTx(db, async (tx) => {
    const [c] = (await tx.execute(sql`SELECT kind, status FROM campaigns WHERE id = ${input.id} AND owner_user_id = ${input.ownerId} AND deleted_at IS NULL FOR NO KEY UPDATE`)).rows as { kind: string; status: string }[];
    if (!c) throw new AppError(404, 'not_found', 'Not found');
    if (c.kind !== 'singpass') throw new AppError(400, 'not_singpass', 'Only Singpass-verified campaigns have this setting');
    if (c.status !== 'draft' && c.status !== 'scheduled') throw new AppError(409, 'not_editable', 'It can be changed only until sending starts');
    await tx.execute(sql`UPDATE campaigns SET singpass_retention_days = ${input.retentionDays} WHERE id = ${input.id}`);
    await admin.audit(tx, { action: 'campaign.singpass_retention_set', actorUserId: input.ownerId, actorIp: input.ip, resourceType: 'campaign', resourceId: input.id, details: { retentionDays: input.retentionDays } });
  });
}
