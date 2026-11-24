// Public interface of the recipients module. Other modules import only this file (lint rule postwoman/module-boundaries).
import { randomUUID } from 'node:crypto';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { ImportError, ImportStatus, ImportSummary, RecipientsState, StartedImport } from '@postwoman/contracts';
import * as admin from '../admin/index.js';
import { type DbWriter, withTx } from '../db/index.js';
import { AppError } from '../errors.js';
import { imports, mailingLists } from './schema.js';

export { UNSUBSCRIBE_REASONS } from './schema.js';

export { blacklisted, campaignSource, classifiedRows, memberRows, SKIP_STATUS, scopeOf, suppressionJoins, csvCell, downloadRows, eligibleCountOf, materialisedRecipients, recipientRow, recipientRows, review, ROWS_LIMIT, type CampaignSource, type SkipScope } from './review.js';
export { finishListImport } from './list-import.js';
export { abandonImport, deleteImportRows, enqueueImport, failImport, IMPORT_JOB, lockCampaignImports, runImport, type ImportDeps } from './import.js';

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
// A Singpass-verified campaign's file holds NRICs in clear, so it goes under its own `singpass/` prefix, which has a 1-day
// lifecycle backstop and GetObject for worker-jobs only (ADR 0006 §2, infra.md §1.6 d).
const UPLOAD_KEY = /^(campaigns|singpass)\/(\d+)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.csv$/;
const prefixFor = (kind: string) => (kind === 'singpass' ? 'singpass' : 'campaigns');
export const newUploadKey = (campaignId: number, kind = 'standard') => `${prefixFor(kind)}/${campaignId}/${randomUUID()}.csv`;
export const isUploadKeyFor = (key: string, campaignId: number, kind = 'standard') => {
  const m = UPLOAD_KEY.exec(key);
  return m?.[1] === prefixFor(kind) && m[2] === String(campaignId);
};

/**
 * Records an uploaded CSV as a `processing` import of the campaign and audits it; `jobs:import`
 * checks the object and does the rest (arch §6.1 step 1, infra.md §1.1). The caller has checked
 * ownership, draft status and the key. A key already used is a 409: one upload, one import.
 */
export function startCampaignImport(
  db: DbWriter,
  input: { campaignId: number; actorUserId: number; ip: string | null; key: string; filename: string },
): Promise<StartedImport> {
  return withTx(db, async (tx) => {
    const [row] = await tx
      .insert(imports)
      .values({ campaignId: input.campaignId, s3Key: input.key, filename: input.filename })
      .onConflictDoNothing({ target: imports.s3Key })
      .returning({ id: imports.id, filename: imports.filename, status: imports.status });
    if (!row) throw new AppError(409, 'import_exists', 'This file has already been added');
    await admin.audit(tx, {
      action: 'campaign.recipients_imported',
      actorUserId: input.actorUserId,
      actorIp: input.ip,
      resourceType: 'campaign',
      resourceId: input.campaignId,
      details: { importId: row.id, filename: input.filename },
    });
    return { ...row, status: row.status as ImportStatus };
  });
}

/**
 * The campaign's ready import and a newer one still processing or failed (SA-23 P-14). Callers pass
 * the writer: the officer polls this seconds after the flip (arch §5.4). A list campaign's send-start
 * snapshot is not a file being checked, so it is never shown here (SA-59 §7).
 */
export async function importState(db: DbWriter, campaignId: number): Promise<Omit<RecipientsState, 'fields' | 'target'>> {
  const rows = await db
    .select({
      id: imports.id,
      filename: imports.filename,
      status: imports.status,
      rowCount: imports.rowCount,
      error: imports.error,
      columns: imports.columns,
      emptyCounts: imports.emptyCounts,
      createdAt: imports.createdAt,
    })
    .from(imports)
    .where(and(eq(imports.campaignId, campaignId), inArray(imports.status, ['processing', 'ready', 'failed']), isNull(imports.sourceListId)))
    .orderBy(desc(imports.id));
  const summary = (r: (typeof rows)[number]): ImportSummary => ({
    ...r,
    status: r.status as ImportStatus,
    error: r.error as ImportError | null,
    createdAt: r.createdAt.toISOString(),
  });
  const ready = rows.find((r) => r.status === 'ready');
  const newest = rows[0];
  return { ready: ready ? summary(ready) : null, pending: newest && newest !== ready ? summary(newest) : null };
}

/**
 * "Keep <old file>" after a failed replacement (D-087): the failed import is set aside for good, so
 * its error doesn't come back on reload. Only a failed import of this campaign; false otherwise.
 */
export async function dismissFailedImport(db: DbWriter, campaignId: number, importId: number): Promise<boolean> {
  const done = await db
    .update(imports)
    .set({ status: 'superseded' })
    .where(and(eq(imports.id, importId), eq(imports.campaignId, campaignId), eq(imports.status, 'failed')))
    .returning({ id: imports.id });
  return done.length === 1;
}
