// Public interface of the campaigns module. Other modules import only this file (lint rule postwoman/module-boundaries).
import { and, asc, desc, eq, ilike, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import type { CampaignKind, CampaignListPage, CampaignSort, CampaignStatusFilter, CreatedCampaign } from '@postwoman/contracts';
import * as admin from '../admin/index.js';
import { type Db, type DbWriter, withTx } from '../db/index.js';
import { campaigns, emailTemplates } from './schema.js';

/** True if the officer owns this campaign and it isn't deleted. Pass the writer (arch §5.4). */
export async function ownsCampaign(db: Db, id: number, userId: number): Promise<boolean> {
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
  if (opts.status === 'attention') where.push(inArray(campaigns.status, ['halted', 'stopped']));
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
    })),
    total,
    page: opts.page,
    pageSize: opts.pageSize,
  };
}
