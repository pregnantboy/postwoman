// Public interface of the admin module. Other modules import only this file (lint rule postwoman/module-boundaries).
import type { Tx } from '../db/index.js';
import { auditLog } from './schema.js';

/** architecture.md §8.3. Stories wire their actions as they land; S-010/S-011 wire auth.*. */
export const AUDIT_ACTIONS = [
  'auth.login',
  'auth.login_failed',
  'auth.logout',
  'auth.one_gov_sg_login',
  'api_key.created',
  'api_key.contacts_changed',
  'api_key.deleted',
  'api_key.first_use_new_ip',
  'campaign.created',
  'campaign.renamed', // autosave writes no audit row (arch §8.3)
  'campaign.recipients_imported',
  'campaign.test_sent',
  'campaign.send_started', // the run's end is a system event, logged, not audited (SA-30 P-5)
  'campaign.scheduled',
  'campaign.rescheduled',
  'campaign.schedule_cancelled',
  'campaign.stopped',
  'campaign.resumed',
  'campaign.halted',
  'campaign.deleted',
  'campaign.report_exported',
  'campaign.opens_exported', // who opened a Singpass-verified message, { filter } (S-151)
  'campaign.target_set', // a list or the campaign's own CSV (S-043)
  'campaign.singpass_retention_set', // { retentionDays }, until sending starts (ADR 0006 §7)
  'file.uploaded', // at presign: { fileId, kind, campaignId, filename, size } (SA-67 §9)
  'file.infected', // system: GuardDuty found a threat; the object is deleted
  'list.created',
  'list.renamed',
  'list.members_imported',
  'list.member_removed',
  'list.deleted',
  'citizen.unsubscribed',
  'citizen.resubscribed',
  'citizen.one_click_unsubscribed',
  'ops.user_disabled',
  'ops.feature_flag_changed',
  'ops.suppression_policy_changed',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Never put an OTP, session id, API-key secret, password or message body in `details` (§8.3). */
export interface AuditEntry {
  action: AuditAction;
  actorUserId?: number | null;
  actorApiKeyId?: number | null;
  actorIp?: string | null;
  resourceType?: string;
  resourceId?: string | number;
  details?: Record<string, unknown>;
}

/**
 * Writes one audit row inside the caller's transaction, so the action and its audit commit or roll
 * back together (§8.3). Takes `Tx`, not `Db`: there is no way to audit outside a transaction.
 * server_user may only INSERT and SELECT `audit_log` (migration 0000).
 */
export async function audit(tx: Tx, entry: AuditEntry): Promise<void> {
  await tx.insert(auditLog).values({ ...entry, resourceId: entry.resourceId?.toString() });
}
