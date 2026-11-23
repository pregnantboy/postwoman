import { sql } from 'drizzle-orm';
import type { SendStarted } from '@postwoman/contracts';
import * as admin from '../admin/index.js';
import type { Allowlist } from '../allowlist.js';
import { type DbWriter, type Tx, withTx } from '../db/index.js';
import * as delivery from '../delivery/index.js';
import { AppError } from '../errors.js';
import * as lists from '../lists/index.js';
import * as recipients from '../recipients/index.js';
import type * as uploads from '../uploads/index.js';
import { draftBlockers } from './blockers.js';
import { getDraft } from './index.js';
import { messageHash, testStatus } from './test-send.js';

// Send now (S-052a, J5; SA-30 P-2, P-5). One-shot, as legacy
// (legacy/backend/src/core/middlewares/campaign.middleware.ts#canSendCampaign): only a draft can be sent.

export interface SendInput {
  campaignId: number;
  owner: { id: number; email: string };
  ip: string | null;
  version: number;
  allowlist: Allowlist | null;
  /** FILES_PUBLIC_ORIGIN and APP_ORIGIN: uploaded images and attachments pass the checks (S-036, S-138). Without them they block, fail-closed. */
  origins?: uploads.Origins;
  sendWithoutTest?: boolean;
}

/**
 * Starts the send in one transaction: the campaign's import-flip lock, then its row lock, so no
 * import flip, autosave or keep-duplicates write lands between the checks and the status change.
 * Then 404, 409 `already_sent`, 409 `version_conflict`, 409 `send_blocked`, in that order. Writes the
 * run (`materialising`), the campaign `sending` and the `campaign.send_started` audit row. The
 * caller adds jobs:materialise after it returns (arch §6.5). The caller has checked ownership.
 */
export function startSend(db: DbWriter, input: SendInput): Promise<SendStarted> {
  return withTx(db, async (tx) => {
    const checked = await checkSendable(tx, input);
    const importId = await runImportFor(tx, input.campaignId, checked);
    const { runId, startedAt } = await beginRun(tx, input.campaignId, importId);
    // Exactly these keys (P-5, plus `test` per D-106): never the subject, body, sender name, params, file name or addresses.
    await admin.audit(tx, {
      action: 'campaign.send_started',
      actorUserId: input.owner.id,
      actorIp: input.ip,
      resourceType: 'campaign',
      resourceId: input.campaignId,
      details: { runId, ...checked, importId },
    });
    return { runId, status: 'sending', startedAt: startedAt.toISOString() };
  });
}

/**
 * The flip lock, then the campaign row: the one lock order (D-155 (2): flip, campaign, list, run, deliveries).
 * 404 for a missing, deleted or another officer's campaign.
 */
export async function lockOwnCampaign(tx: Tx, campaignId: number, ownerId: number) {
  await recipients.lockCampaignImports(tx, campaignId);
  const { rows } = await tx.execute(sql`
    SELECT status, version, updated_at, keep_duplicates, bcc_me, scheduled_at FROM campaigns
    WHERE id = ${campaignId} AND owner_user_id = ${ownerId} AND deleted_at IS NULL FOR UPDATE`);
  const campaign = rows[0] as { status: string; version: number; updated_at: Date; keep_duplicates: boolean; bcc_me: boolean; scheduled_at: Date | null } | undefined;
  if (!campaign) throw new AppError(404, 'not_found', 'Not found');
  return campaign;
}

/**
 * Every Send-now check (Schedule makes the same ones, SA-60 §4), under the locks: 404, 409 `already_sent`,
 * 409 `version_conflict`, 409 `send_blocked`, in that order. Returns the audit details.
 */
export async function checkSendable(tx: Tx, input: SendInput) {
  const campaign = await lockOwnCampaign(tx, input.campaignId, input.owner.id);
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
  const { blockers, state, target } = await draftBlockers(w, input.campaignId, draft.message, 'send', input.origins);
  // A newer file still being checked blocks (recipients_checking); a failed one leaves the ready one in use (D-087).
  // A list campaign counts its members now, through the list's unsubscribes (SA-59 §7).
  const usable = target.type === 'list' ? !target.deleted : state.pending?.status !== 'processing' && !!state.ready;
  const source = usable ? await recipients.campaignSource(w, input.campaignId) : null;
  const { eligible: willReceive, notAllowlisted } = source
    ? await recipients.eligibleCountOf(w, { rows: source.rows, keepDuplicates: campaign.keep_duplicates, allowlist: input.allowlist })
    : { eligible: 0, notAllowlisted: 0 };
  if (source && !willReceive) blockers.push({ code: 'no_receiving_rows' });
  // Outside production, anyone outside the allowlist refuses the whole send (D-101 (2)).
  if (notAllowlisted) blockers.push({ code: 'not_allowlisted', count: notAllowlisted });
  // A test is recommended, not required (D-106): the officer may confirm sending without a current one.
  // Without the flag (an older tab) it still blocks, as before.
  const test = testStatus(draft.lastTest.hash, draft.message, input.owner.email);
  if (!input.sendWithoutTest && test === 'none') blockers.push({ code: 'test_needed' });
  if (!input.sendWithoutTest && test === 'changed') blockers.push({ code: 'test_changed' });
  if (blockers.length) throw new AppError(409, 'send_blocked', "This campaign can't be sent yet", undefined, { blockers });

  return {
    version: campaign.version,
    hash: messageHash(draft.message, input.owner.email),
    importId: source!.importId,
    listId: source!.listId,
    willReceive,
    keepDuplicates: campaign.keep_duplicates,
    bccMe: campaign.bcc_me, // read at the start, as the copy is sent (SA-68 §5, D-164 Q-A1)
    test: test === 'changed' ? ('outdated' as const) : test, // D-106: whether a current test was sent
  };
}

/**
 * The import a run sends: the CSV's ready one, or for a list campaign its snapshot, made now (SA-59 §7):
 * the list FOR KEY SHARE after the campaign, so a racing delete either waits or wins (L6). A list deleted
 * since the checks is 409 send_blocked `list_missing`.
 */
export async function runImportFor(tx: Tx, campaignId: number, source: { importId: number; listId: number | null }): Promise<number> {
  if (source.listId === null) return source.importId;
  const id = await lists.startSnapshot(tx, campaignId, source.listId);
  if (id === null) throw new AppError(409, 'send_blocked', "This campaign can't be sent yet", undefined, { blockers: [{ code: 'list_missing' }] });
  return id;
}

/** The tail Send now and the scheduled start share (SA-60 §4): the run (`materialising`), then the campaign `sending`. */
export async function beginRun(tx: Tx, campaignId: number, importId: number): Promise<{ runId: number; startedAt: Date }> {
  const runId = await delivery.createRun(tx, { campaignId, importId });
  const updated = await tx.execute(sql`
    UPDATE campaigns SET status = 'sending', sent_at = now(), updated_at = now() WHERE id = ${campaignId} RETURNING sent_at`);
  return { runId, startedAt: new Date((updated.rows[0] as { sent_at: Date }).sent_at) };
}
