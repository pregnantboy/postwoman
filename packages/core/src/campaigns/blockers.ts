import { imageHost, isAllowedImageSrc, SENDER_NAME_PATTERN, type CampaignMessage, type RecipientsState, type RecipientsTarget, type SendBlocker } from '@postwoman/contracts';
import { attributeFallback, imageSrcs, protectedFieldProblems } from '@postwoman/templating';
import { emailRenderer } from '@postwoman/templating/template';
import { plainText } from '@postwoman/templating/theme';
import { sql } from 'drizzle-orm';
import type { DbWriter } from '../db/index.js';
import * as identity from '../identity/index.js';
import * as lists from '../lists/index.js';
import * as recipients from '../recipients/index.js';
import * as uploads from '../uploads/index.js';
import { messageFields } from './index.js';

// What stops a test or a send, on the server (SA-30 P-3): one list for both, the same as the campaign
// page's (apps/web/src/campaigns/blockers.ts, J5). Legacy checked only that a template and recipients
// existed (legacy/backend/src/core/middlewares/campaign.middleware.ts#canSendCampaign).

/** Whether the subject, preview text and body parse (a template error is a blocker, not a 500). */
export function parses(message: CampaignMessage): boolean {
  try {
    emailRenderer.parseTemplate(`${message.subject ?? ''} ${message.previewText ?? ''} ${message.bodyHtml ?? ''}`);
    return true;
  } catch {
    return false;
  }
}

function messageBlockers(message: CampaignMessage, filesOrigin?: string): SendBlocker[] {
  const out: SendBlocker[] = [];
  const fromName = message.fromName?.trim() ?? '';
  if (!fromName) out.push({ code: 'sender_name_missing' });
  else if (!SENDER_NAME_PATTERN.test(fromName)) out.push({ code: 'sender_name_invalid' });
  if (!plainText(message.subject ?? '')) out.push({ code: 'subject_missing' });
  if (!plainText(message.bodyHtml ?? '')) out.push({ code: 'body_missing' });
  if (message.replyTo && !identity.normaliseEmail(message.replyTo)) out.push({ code: 'reply_to_invalid' });
  if (!parses(message)) out.push({ code: 'template_invalid' });
  // S-033 (D-134 (1)): saved like any draft, but never tested or sent, including a body stored before
  // the check. An empty src (a scheme the sanitiser dropped) loads nothing.
  const foreign = imageSrcs(message.bodyHtml ?? '').find((src) => src && !isAllowedImageSrc(src, { filesOrigin }));
  if (foreign !== undefined) {
    const host = imageHost(foreign);
    out.push({ code: 'image_host_not_allowed', ...(host && { host }) });
  }
  // D-160 (2): fallbacks work in text only; a save keeps one in a link or image source so this can say so.
  const fallback = attributeFallback(message.bodyHtml ?? '');
  if (fallback) out.push({ code: 'fallback_in_attribute', ...fallback });
  return out;
}

export interface Blocked {
  blockers: SendBlocker[];
  /** The campaign's imports, as read for the check. */
  state: Omit<RecipientsState, 'fields' | 'target'>;
  /** What the campaign sends to: its CSV, or a mailing list (S-043). */
  target: RecipientsTarget;
  /** The fields the message uses. */
  fields: string[];
}

/**
 * The message and recipients blockers. A test needs a checked file only when the message has fields
 * (D-086); a send always does. Send-only checks (receiving rows, the test, the allowlist) are the
 * caller's, since they need the counts it reads anyway. Pass the writer, or a transaction on it.
 * `origins` lets uploaded images through the S-033 rule and checks every uploaded file is ready (SA-67 §7);
 * without it an uploaded image is a foreign one.
 */
export async function draftBlockers(db: DbWriter, campaignId: number, message: CampaignMessage, mode: 'test' | 'send', origins?: uploads.Origins): Promise<Blocked> {
  const blockers = messageBlockers(message, origins?.files);
  if (origins) {
    blockers.push(...(await uploads.fileBlockers(db, campaignId, message.bodyHtml ?? '', origins)));
  }
  // A Singpass-verified campaign's Message A may use only recipient and protectedlink, and must use the link (SA-66 §3.2, M7).
  const kind = ((await db.execute(sql`SELECT kind FROM campaigns WHERE id = ${campaignId}`)).rows[0] as { kind?: string } | undefined)?.kind;
  const prot = kind === 'singpass' ? protectedFieldProblems(message) : null;
  if (prot?.linkMissing) blockers.push({ code: 'protected_link_missing' });
  for (const field of prot?.notAllowed ?? []) blockers.push({ code: 'protected_field_not_allowed', field });
  // A field that isn't allowed is that blocker only, not also field_missing.
  const fields = (await messageFields(db, campaignId)).filter((f) => !prot?.notAllowed.includes(f));
  const [state, target] = await Promise.all([recipients.importState(db, campaignId), lists.targetOf(db, campaignId)]);
  if (target.type === 'list') {
    // A list is checked when it's uploaded, so there is no file to wait for; an empty one is no_receiving_rows.
    const source = target.deleted ? null : await recipients.campaignSource(db, campaignId);
    if (!source) blockers.push({ code: 'list_missing' });
    for (const field of fields) if (source && field !== 'recipient' && !source.columns.includes(field)) blockers.push({ code: 'field_missing', field });
    return { blockers, state, target, fields };
  }
  if (state.pending?.status === 'processing') blockers.push({ code: 'recipients_checking' });
  else if ((mode === 'send' || fields.length) && !state.ready) blockers.push({ code: 'recipients_needed' });
  for (const field of fields) {
    if (state.ready && field !== 'recipient' && !state.ready.columns.includes(field)) blockers.push({ code: 'field_missing', field });
  }
  return { blockers, state, target, fields };
}
