// Public interface of the recipients module. Other modules import only this file (lint rule postwoman/module-boundaries).
import { randomUUID } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import type { ImportStatus, StartedImport } from '@postwoman/contracts';
import * as admin from '../admin/index.js';
import { type DbWriter, withTx } from '../db/index.js';
import { imports, mailingLists } from './schema.js';

/** True if the officer owns this mailing list and it isn't deleted. Pass the writer (arch §5.4). */
export async function ownsList(db: DbWriter, id: number, userId: number): Promise<boolean> {
  const rows = await db
    .select({ id: mailingLists.id })
    .from(mailingLists)
    .where(and(eq(mailingLists.id, id), eq(mailingLists.ownerUserId, userId), isNull(mailingLists.deletedAt)));
  return rows.length === 1;
}

// One-off CSV uploads (S-040) live under their campaign, so the import step can tell from the key
// alone that it belongs to the campaign in the (owner-checked) path. Legacy signed a bare uuid key
// into a JWT instead (legacy/backend/src/core/services/upload.service.ts:44-62).
const UPLOAD_KEY = /^campaigns\/(\d+)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.csv$/;
export const newUploadKey = (campaignId: number) => `campaigns/${campaignId}/${randomUUID()}.csv`;
export const isUploadKeyFor = (key: string, campaignId: number) => UPLOAD_KEY.exec(key)?.[1] === String(campaignId);

/**
 * Records an uploaded CSV as a `processing` import of the campaign and audits it; `jobs:import`
 * does the rest (arch §6.1 step 1). The caller has checked ownership, draft status and the object.
 */
export function startCampaignImport(
  db: DbWriter,
  input: { campaignId: number; actorUserId: number; ip: string | null; key: string; filename: string; size: number; etag: string | null },
): Promise<StartedImport> {
  return withTx(db, async (tx) => {
    const [row] = await tx
      .insert(imports)
      .values({ campaignId: input.campaignId, s3Key: input.key, etag: input.etag, filename: input.filename })
      .returning({ id: imports.id, filename: imports.filename, status: imports.status });
    await admin.audit(tx, {
      action: 'campaign.recipients_imported',
      actorUserId: input.actorUserId,
      actorIp: input.ip,
      resourceType: 'campaign',
      resourceId: input.campaignId,
      details: { importId: row!.id, filename: input.filename, bytes: input.size },
    });
    return { ...row!, status: row!.status as ImportStatus };
  });
}
