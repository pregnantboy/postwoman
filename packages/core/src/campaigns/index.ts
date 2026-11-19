// Public interface of the campaigns module. Other modules import only this file (lint rule postwoman/module-boundaries).
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import type {
  CampaignKind,
  CampaignListPage,
  CampaignMessage,
  CampaignSort,
  CampaignStatus,
  CampaignStatusFilter,
  CreatedCampaign,
  RenamedCampaign,
  SavedMessage,
} from '@postwoman/contracts';
import { emailTemplateClient, TemplateError } from '@postwoman/templating';
import * as admin from '../admin/index.js';
import * as delivery from '../delivery/index.js';
import { AppError } from '../errors.js';
import { type Db, type DbWriter, withTx } from '../db/index.js';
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
  input: { owner: { id: number; email: string }; name: string; kind: CampaignKind; ip: string | null },
): Promise<CreatedCampaign> {
  return withTx(db, async (tx) => {
    const [row] = await tx
      .insert(campaigns)
      .values({ ownerUserId: input.owner.id, name: input.name, kind: input.kind, status: 'draft', targetType: 'import' })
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
  message: CampaignMessage;
  /** The last test as stored (SA-23 P-7, P-15); its status against the message is testStatus(). */
  lastTest: { hash: string | null; sentAt: Date | null; to: string[]; rowNo: number | null };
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
      fromName: emailTemplates.fromName,
      subject: emailTemplates.subject,
      previewText: emailTemplates.previewText,
      bodyHtml: emailTemplates.bodyHtml,
      replyTo: emailTemplates.replyTo,
      lastTestSentHash: campaigns.lastTestSentHash,
      lastTestSentAt: campaigns.lastTestSentAt,
      lastTestTo: campaigns.lastTestTo,
      lastTestRowNo: campaigns.lastTestRowNo,
    })
    .from(campaigns)
    .leftJoin(emailTemplates, eq(emailTemplates.campaignId, campaigns.id))
    .where(and(eq(campaigns.id, id), eq(campaigns.ownerUserId, ownerId), isNull(campaigns.deletedAt)));
  if (!row) return null;
  const { fromName, subject, previewText, bodyHtml, replyTo, lastTestSentHash, lastTestSentAt, lastTestTo, lastTestRowNo, ...c } = row;
  return {
    ...(c as Omit<Draft, 'message' | 'lastTest'>),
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
 * Renames a draft (D-096): owner and draft in the WHERE, conditional on `version` like the message save
 * (arch §5.1), so a rename in another tab gets the same conflict handling; bumps the version and audits
 * `campaign.renamed` in the same transaction. The name is already trimmed and checked (D-065).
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
      .where(and(owned, eq(campaigns.status, 'draft'), eq(campaigns.version, input.version)))
      .returning({ version: campaigns.version, updatedAt: campaigns.updatedAt, name: campaigns.name });
    if (!renamed) {
      const [current] = await tx.select({ status: campaigns.status, version: campaigns.version, updatedAt: campaigns.updatedAt }).from(campaigns).where(owned);
      if (!current) throw new AppError(404, 'not_found', 'Not found');
      if (current.status !== 'draft') throw new AppError(409, 'not_editable', 'Only drafts can be edited');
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
