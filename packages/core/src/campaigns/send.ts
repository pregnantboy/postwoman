import { sql } from 'drizzle-orm';
import type { SendStarted } from '@postwoman/contracts';
import * as admin from '../admin/index.js';
import type { Allowlist } from '../allowlist.js';
import { type DbWriter, withTx } from '../db/index.js';
import * as delivery from '../delivery/index.js';
import { AppError } from '../errors.js';
import * as recipients from '../recipients/index.js';
import { draftBlockers } from './blockers.js';
import { getDraft } from './index.js';
import { messageHash, testStatus } from './test-send.js';

// Send now (S-052a, J5; SA-30 P-2, P-5). One-shot, as legacy
// (legacy/backend/src/core/middlewares/campaign.middleware.ts#canSendCampaign): only a draft can be sent.

/**
 * Starts the send in one transaction: the campaign's import-flip lock, then its row lock, so no
 * import flip, autosave or keep-duplicates write lands between the checks and the status change.
 * Then 404, 409 `already_sent`, 409 `version_conflict`, 409 `send_blocked`, in that order. Writes the
 * run (`materialising`), the campaign `sending` and the `campaign.send_started` audit row. The
 * caller adds jobs:materialise after it returns (arch §6.5). The caller has checked ownership.
 */
export function startSend(
  db: DbWriter,
  input: { campaignId: number; owner: { id: number; email: string }; ip: string | null; version: number; allowlist: Allowlist | null; sendWithoutTest?: boolean },
): Promise<SendStarted> {
  return withTx(db, async (tx) => {
    await recipients.lockCampaignImports(tx, input.campaignId);
    const { rows } = await tx.execute(sql`
      SELECT status, version, updated_at, keep_duplicates FROM campaigns
      WHERE id = ${input.campaignId} AND owner_user_id = ${input.owner.id} AND deleted_at IS NULL FOR UPDATE`);
    const campaign = rows[0] as { status: string; version: number; updated_at: Date; keep_duplicates: boolean } | undefined;
    if (!campaign) throw new AppError(404, 'not_found', 'Not found');
    if (campaign.status !== 'draft') throw new AppError(409, 'already_sent', 'This campaign has already been sent', undefined, { status: campaign.status });
    if (campaign.version !== input.version) {
      throw new AppError(409, 'version_conflict', 'The draft was saved somewhere else', undefined, {
        currentVersion: campaign.version,
        updatedAt: new Date(campaign.updated_at).toISOString(),
      });
    }

    // The reads below run in this transaction, on the writer, so they see the locked state.
    const w = tx as unknown as DbWriter;
    const draft = (await getDraft(w, input.campaignId, input.owner.id))!;
    const { blockers, state } = await draftBlockers(w, input.campaignId, draft.message, 'send');
    const ref = { ownerId: input.owner.id, keepDuplicates: campaign.keep_duplicates };
    // A newer file still being checked blocks (recipients_checking); a failed one leaves the ready one in use (D-087).
    const usable = state.pending?.status === 'processing' ? null : state.ready;
    const { eligible: willReceive, notAllowlisted } = usable
      ? await recipients.eligibleCount(w, { importId: usable.id, ...ref, allowlist: input.allowlist })
      : { eligible: 0, notAllowlisted: 0 };
    if (usable && !willReceive) blockers.push({ code: 'no_receiving_rows' });
    // Outside production, anyone outside the allowlist refuses the whole send (D-101 (2)).
    if (notAllowlisted) blockers.push({ code: 'not_allowlisted', count: notAllowlisted });
    // A test is recommended, not required (D-106): the officer may confirm sending without a current one.
    // Without the flag (an older tab) it still blocks, as before.
    const test = testStatus(draft.lastTest.hash, draft.message, input.owner.email);
    if (!input.sendWithoutTest && test === 'none') blockers.push({ code: 'test_needed' });
    if (!input.sendWithoutTest && test === 'changed') blockers.push({ code: 'test_changed' });
    if (blockers.length) throw new AppError(409, 'send_blocked', "This campaign can't be sent yet", undefined, { blockers });

    const importId = usable!.id;
    const runId = await delivery.createRun(tx, { campaignId: input.campaignId, importId });
    const updated = await tx.execute(sql`
      UPDATE campaigns SET status = 'sending', sent_at = now(), updated_at = now() WHERE id = ${input.campaignId} RETURNING sent_at`);
    const startedAt = new Date((updated.rows[0] as { sent_at: Date }).sent_at);
    // Exactly these keys (P-5, plus `test` per D-106): never the subject, body, sender name, params, file name or addresses.
    await admin.audit(tx, {
      action: 'campaign.send_started',
      actorUserId: input.owner.id,
      actorIp: input.ip,
      resourceType: 'campaign',
      resourceId: input.campaignId,
      details: {
        runId,
        version: campaign.version,
        hash: messageHash(draft.message, input.owner.email),
        importId,
        willReceive,
        keepDuplicates: campaign.keep_duplicates,
        test: test === 'changed' ? 'outdated' : test, // D-106: whether a current test was sent
      },
    });
    return { runId, status: 'sending', startedAt: startedAt.toISOString() };
  });
}
