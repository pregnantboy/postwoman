import { createHash, randomUUID } from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { TEST_SEND_LIMIT, type CampaignMessage, type EmailPreview, type TestSendResult, type TestStatus } from '@postwoman/contracts';
import { emailRenderer } from '@postwoman/templating/template';
import { renderEmail } from '@postwoman/templating/theme';
import * as admin from '../admin/index.js';
import { allows, type Allowlist } from '../allowlist.js';
import { type DbWriter, withTx } from '../db/index.js';
import { AppError } from '../errors.js';
import * as identity from '../identity/index.js';
import type { Mailer } from '../providers/index.js';
import * as recipients from '../recipients/index.js';
import * as uploads from '../uploads/index.js';
import { campaigns } from './schema.js';
import { draftBlockers, parses } from './blockers.js';
import { getDraft, keepsDuplicates, messageFields } from './index.js';

// Test send (S-050, J4; SA-23 P-7..P-9, P-13, P-14, D10-D16). Legacy sent one address, filled from
// the first uploaded row, with no limit (legacy/backend/src/email/services/email.service.ts:46-73,
// 216-227; legacy/backend/src/email/routes/email-campaign.routes.ts:54-62).

/**
 * The tested message's fingerprint (P-7, P-16): the stored (sanitised) fields, not the rendered email,
 * so every row matches. Reply-to as the mail goes out (blank is the officer), so filling in the default
 * isn't a change. `attachments` stays empty: an uploaded file is a URL in the body, so a changed one is a changed
 * body (SA-67 §7); kept in the form so existing hashes still match. 'v2' added the
 * preview text; a v1 hash never matches, so drafts tested before need a new test.
 */
export function messageHash(message: CampaignMessage, ownerEmail: string, attachments: string[] = []): string {
  const replyTo = message.replyTo || ownerEmail;
  const form = ['v2', message.subject ?? '', message.previewText ?? '', message.fromName ?? '', replyTo, message.bodyHtml ?? '', [...attachments].sort()];
  return createHash('sha256').update(JSON.stringify(form)).digest('hex');
}

/** Whether the last test matches the message now (D-022); Review blocks send unless 'current'. */
export function testStatus(lastHash: string | null, message: CampaignMessage, ownerEmail: string): TestStatus {
  if (!lastHash) return 'none';
  return lastHash === messageHash(message, ownerEmail) ? 'current' : 'changed';
}

// Rolling hour per officer (P-9, D-084): a sorted set of one member per test email, scored by Redis
// TIME. Drop entries older than an hour, then add `n` only if they all fit; otherwise return when
// enough old entries leave the hour for the whole test. PEXPIRE in the same script (IE-21).
const TAKE_TESTS = `
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
local hour = 3600000
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - hour)
local used = redis.call('ZCARD', KEYS[1])
local limit = tonumber(ARGV[1])
local n = #ARGV - 1
if used + n > limit then
  local oldest = redis.call('ZRANGE', KEYS[1], used + n - limit - 1, used + n - limit - 1, 'WITHSCORES')
  return {used, tonumber(oldest[2]) + hour - now, now}
end
for i = 2, #ARGV do redis.call('ZADD', KEYS[1], now, ARGV[i]) end
redis.call('PEXPIRE', KEYS[1], hour)
return {used, 0, now}`;

/** Counts `n` test emails for the officer, or throws 429 and counts none. */
async function takeTestSends(redis: Redis, userId: number, n: number): Promise<void> {
  // Members are random: the key never holds an address (S-010), and the same address twice counts twice.
  const members = Array.from({ length: n }, () => randomUUID());
  const [used, waitMs, now] = (await redis.eval(TAKE_TESTS, 1, `rl:test:user:${userId}`, TEST_SEND_LIMIT, ...members)) as [number, number, number];
  if (!waitMs) return;
  // `limiter` is the metric dimension (infra §7), as rateLimited's; not sent to the client.
  throw Object.assign(
    new AppError(429, 'rate_limited', 'Too many test emails', undefined, {
      retryAfterSeconds: Math.max(1, Math.ceil(waitMs / 1000)),
      retryAt: now + waitMs,
      used,
      limit: TEST_SEND_LIMIT,
    }),
    { limiter: 'test_send' },
  );
}

type Row = { importId: number; rowNo: number; recipient: string; params: Record<string, string> };

/**
 * The row whose fields fill a test or the preview: the one asked for, else the first that gets the
 * email (P-13: stored row_no, no offset). Null if there's none; 404 if `rowNo` isn't one that gets it.
 */
async function rowFor(db: DbWriter, input: { campaignId: number; owner: { id: number }; rowNo?: number }): Promise<Row | null> {
  const keepDuplicates = await keepsDuplicates(db, input.campaignId);
  const ref = { campaignId: input.campaignId, keepDuplicates };
  const found =
    input.rowNo !== undefined
      ? await recipients.recipientRow(db, { ...ref, rowNo: input.rowNo })
      : await recipients.recipientRows(db, { ...ref, limit: 1 }).then((p) => (p?.rows[0] ? { importId: p.importId, row: p.rows[0] } : null));
  if (!found && input.rowNo !== undefined) throw new AppError(404, 'row_not_found', 'That row is not one that will receive the email');
  return found && { importId: found.importId, ...found.row };
}

/**
 * A started campaign's preview row: one its send wrote (deliveries, skipped rows aside), not one that would get the email
 * now, since a later unsubscribe or bounce doesn't unsend it. `undefined` when nothing was sent (use rowFor); null when
 * the send wrote no row to show; 404 if `rowNo` isn't one it sent to. Probes deliveries_first_run_row_key.
 */
async function sentRow(db: DbWriter, input: { campaignId: number; rowNo?: number }): Promise<Row | null | undefined> {
  const [run] = (await db.execute(sql`SELECT id, import_id FROM campaign_runs WHERE campaign_id = ${input.campaignId} AND kind = 'initial' ORDER BY id LIMIT 1`)).rows as { id: string; import_id: string }[];
  if (!run) return undefined;
  // queued_at is the run's created_at on every row (materialise); compared in SQL, as a JS Date drops the microseconds.
  const [d] = (
    await db.execute(sql`
      SELECT import_row_no, recipient, params FROM deliveries
      WHERE first_run_id = ${run.id} AND queued_at = (SELECT created_at FROM campaign_runs WHERE id = ${run.id}) AND status NOT LIKE 'skipped\_%'
        ${input.rowNo !== undefined ? sql`AND import_row_no = ${input.rowNo}` : sql``}
      ORDER BY import_row_no LIMIT 1`)
  ).rows as { import_row_no: number; recipient: string; params: Record<string, string> }[];
  if (!d && input.rowNo !== undefined) throw new AppError(404, 'row_not_found', 'That row is not one the email went to');
  return d ? { importId: Number(run.import_id), rowNo: d.import_row_no, recipient: d.recipient, params: d.params } : null;
}

/**
 * The citizen email for one set of params: the same chain a test and a campaign send use (D12, SA-30 R14).
 * The renderer removes foreign images (S-033 row R); `onImageDropped` counts the body's for the worker.
 */
/**
 * `unsubLink` is the worker's per-delivery link (S-070); test sends and the preview keep the fixed test page.
 * `filesOrigin` (FILES_PUBLIC_ORIGIN) keeps uploaded images (S-138, SA-67 §6.1); without it they are removed.
 */
export function themedFor(
  message: CampaignMessage,
  params: Record<string, string>,
  appOrigin: string,
  onImageDropped?: () => void,
  unsubLink = `${appOrigin}/unsubscribe/test`,
  filesOrigin?: string,
) {
  return renderEmail({
    subject: emailRenderer.template(message.subject ?? '', params),
    // Fields in the preview text are filled like the subject's (D-091); blank uses the body (P-16).
    previewText: message.previewText && emailRenderer.template(message.previewText, params),
    body: emailRenderer.template(message.bodyHtml ?? '', params, { onImageDropped, filesOrigin }),
    fromName: message.fromName,
    unsubLink, // the test page as legacy (legacy/backend/src/core/services/unsubscriber.service.ts:71-73)
    assetOrigin: appOrigin,
  });
}

const PLACEHOLDER = 'display:inline-block;padding:24px 16px;border:1px dashed #9aa3b5;border-radius:4px;color:#4a5468;font-size:14px;';
// flagged-image.ts's box (editor.css .img-flag): dashed danger border and text, the alert icon, the file name.
const FLAGGED = 'display:inline-flex;align-items:center;gap:8px;height:96px;padding:0 24px;border:1.5px dashed #a12a1c;border-radius:4px;background:#fbe9e6;color:#a12a1c;font-weight:600;font-size:14px;vertical-align:middle;';
const ALERT = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5v4.2M8 10.6v1.2" stroke="currentColor" stroke-width="1.6"/></svg>';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

// With no recipients file, each field shows as a {{name}} chip (campaign-page.html "mail-tokens"). A
// _url/_link field is wrapped in a link by template(), so it gets the plain {{name}} instead.
const CHIP = 'background-color:#e8edf7;color:#1f2f5c;font-weight:600;border:1px solid #c9d3ea;border-radius:5px;padding:0 4px;white-space:nowrap;';
const chip = (field: string) => (field.endsWith('_url') || field.endsWith('_link') ? `{{${field}}}` : `<span style="${CHIP}">{{${field}}}</span>`);

/**
 * The preview's fields: the row's values, and a {{name}} chip for each message field the file lacks
 * (every field with no file). Preview only (D-122 (2)): a test or a send fills from the row as is,
 * so a missing column is blank there and never a chip.
 */
export function previewParams(fields: string[], row: { recipient: string; params: Record<string, string> } | null): Record<string, string> {
  const chips = Object.fromEntries(fields.filter((f) => !row || !Object.hasOwn(row.params, f)).map((f) => [f, chip(f)]));
  return row ? { ...row.params, ...chips, recipient: row.recipient } : chips;
}

/**
 * A Singpass-verified campaign's {{protectedlink}} in a test or the preview is the fixed `/p/test` page (S-147, ADR 0006
 * §8): the officer can't open a citizen's message, and never sees a real link id (D-184). Other kinds are unchanged.
 */
export const withTestLink = (kind: string, params: Record<string, string>, appOrigin: string): Record<string, string> =>
  kind === 'singpass' ? { ...params, protectedlink: `${appOrigin}/p/test` } : params;

/**
 * The live preview (P-17, S4): the stored draft rendered with the real theme for one row, read on the
 * writer. A field the file lacks, or every field with no file, shows as a {{name}} chip. A template
 * that doesn't parse is a 409 `template_invalid` (the page says why). The caller has checked ownership.
 */
export async function previewEmail(
  deps: { db: DbWriter; appOrigin: string; filesOrigin: string },
  input: { campaignId: number; owner: { id: number; email: string }; rowNo?: number },
): Promise<EmailPreview> {
  const draft = await getDraft(deps.db, input.campaignId, input.owner.id);
  if (!draft) throw new AppError(404, 'not_found', 'Not found');
  if (!parses(draft.message)) throw new AppError(409, 'template_invalid', 'Fix a field in your message: write each field with two curly brackets on both sides, like {{name}}'); // the page's blocker wording (PM)
  // Once sent, a row the send wrote; before, the CSV's row or a list campaign's member (campaignSource). A missing rowNo is a 404.
  const sent = await sentRow(deps.db, input);
  const row = sent === undefined ? await rowFor(deps.db, input) : sent;
  const params = withTestLink(draft.kind, previewParams(await messageFields(deps.db, input.campaignId), row), deps.appOrigin);
  const themed = themedFor(draft.message, params, deps.appOrigin, undefined, undefined, deps.filesOrigin);
  // An uploaded image that isn't ready yet is its name in a box, not a broken image (UX-72): its URL is 403 until clean.
  let html = themed.html;
  for (const img of await uploads.unreadyImages(deps.db, input.campaignId, draft.message.bodyHtml ?? '', { files: deps.filesOrigin, app: deps.appOrigin })) {
    // Checking is the editor placeholder's neutral box and words; a failed or someone else's image is its flagged box.
    const box = img.status === 'pending' ? `<span style="${PLACEHOLDER}">Checking ${esc(img.name ?? 'the image')} for viruses…</span>` : `<span style="${FLAGGED}">${ALERT}${esc(img.name ?? 'This image can’t be used')}</span>`;
    html = html.replace(new RegExp(`<img\\b[^>]*\\bsrc="${img.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`, 'g'), () => box);
  }
  return { subject: themed.subject, preheader: themed.preheader, html, row: row && { rowNo: row.rowNo, recipient: row.recipient } };
}

export interface TestSendDeps {
  db: DbWriter;
  redis: Redis;
  mailer: Mailer;
  /** APP_ORIGIN: the crest image and the test unsubscribe link (P-11). */
  appOrigin: string;
  /** FILES_PUBLIC_ORIGIN: uploaded images pass the S-033 rule, and every uploaded file must be ready (SA-67 §7). */
  filesOrigin: string;
  /** RECIPIENT_ALLOWLIST, parsed; null is everyone (D-101 (3)). */
  allowlist: Allowlist | null;
}

const NOT_ALLOWLISTED = "Not on this test environment's allowlist. Use an address that is."; // D-102 (10)
const BLACKLISTED = "Postman can't email this address. It bounced or was marked as spam before."; // D-147 (3)

/**
 * Sends the draft at `version` to up to 5 addresses, one SES message each (D12), filled from one
 * row read here, never from the client (D11). Blocked (409 test_blocked) on the same problems as
 * Review; 429 over the officer's limit, sending nothing. If any address was accepted, the hash and
 * the `campaign.test_sent` audit row are written in one transaction (P-7, P-8). The caller has
 * checked ownership.
 */
export async function sendTest(
  deps: TestSendDeps,
  input: { campaignId: number; owner: { id: number; email: string }; ip: string | null; version: number; to: string[]; rowNo?: number },
): Promise<TestSendResult> {
  const { db } = deps;
  const to = input.to.map((a) => identity.normaliseEmail(a));
  const bad = to.flatMap((a, i) => (a ? [] : [{ path: `body.to.${i}`, message: 'Enter an email address in the format name@example.com' }]));
  if (bad.length) throw new AppError(400, 'invalid_email', 'Enter an email address in the format name@example.com', bad);
  const addresses = [...new Set(to as string[])];
  // Outside production, only allowlisted addresses (D-101 (3)); N indexes the de-duplicated list, as the client sends it.
  const outside = addresses.flatMap((a, i) => (allows(deps.allowlist, a) ? [] : [{ path: `body.to.${i}`, message: NOT_ALLOWLISTED }]));
  if (outside.length) throw new AppError(400, 'not_allowlisted', NOT_ALLOWLISTED, outside);

  const draft = await getDraft(db, input.campaignId, input.owner.id);
  if (!draft) throw new AppError(404, 'not_found', 'Not found');
  if (draft.status !== 'draft') throw new AppError(409, 'not_editable', 'Only drafts can be tested');
  if (draft.version !== input.version) {
    throw new AppError(409, 'version_conflict', 'The draft was saved somewhere else', undefined, {
      currentVersion: draft.version,
      updatedAt: draft.updatedAt.toISOString(),
    });
  }

  // Never to a blacklisted address: another send would bounce or be marked as spam again (S-063, SA-53 §7).
  // After the ownership check, so only the owner learns which of their addresses are on it.
  const black = await recipients.blacklisted(db, addresses);
  const refused = addresses.flatMap((a, i) => (black.has(a) ? [{ path: `body.to.${i}`, message: BLACKLISTED }] : []));
  if (refused.length) throw new AppError(400, 'blacklisted', BLACKLISTED, refused);

  const { blockers, fields, state, target } = await draftBlockers(db, input.campaignId, draft.message, 'test', { files: deps.filesOrigin, app: deps.appOrigin });
  let row: Row | null = null;
  // A list campaign's fields come from its members (S-043).
  if ((state.ready || target.type === 'list') && !blockers.length) {
    row = await rowFor(db, input);
    if (!row && fields.length) blockers.push({ code: 'no_receiving_rows' });
  }
  if (blockers.length) throw new AppError(409, 'test_blocked', "The test can't be sent yet", undefined, { blockers });

  await takeTestSends(deps.redis, input.owner.id, addresses.length);

  // The row's own address fills {{recipient}}; the test goes only to `addresses`.
  const params = withTestLink(draft.kind, row ? { ...row.params, recipient: row.recipient } : {}, deps.appOrigin);
  const themed = themedFor(draft.message, params, deps.appOrigin, undefined, undefined, deps.filesOrigin);
  const sent: string[] = [];
  const failed: TestSendResult['failed'] = [];
  for (const address of addresses) {
    try {
      await deps.mailer.send({
        to: address,
        subject: themed.subject,
        html: themed.html,
        text: themed.text,
        fromName: draft.message.fromName,
        replyTo: draft.message.replyTo || input.owner.email,
        tags: { kind: 'test', campaign: String(input.campaignId) },
      });
      sent.push(address);
    } catch (err) {
      failed.push({ to: address, code: err instanceof AppError ? err.code : 'send_failed' });
    }
  }
  if (!sent.length) {
    // SES busy for every address: retry in a second, as ses_busy itself (SA-27, D9).
    const busy = failed.every((f) => f.code === 'ses_busy');
    throw new AppError(503, 'test_send_failed', "We couldn't send the test", undefined, { failed, ...(busy && { retryAfterSeconds: 1 }) });
  }

  const hash = messageHash(draft.message, input.owner.email);
  const sentAt = new Date();
  await withTx(db, async (tx) => {
    // A Singpass-verified campaign's Message B is its file (SA-66 §8, M8; ADR 0006 §8): if another import became ready while the test was
    // sent, the test showed the old one, so it's stored stale. The flip lock first (D-152 order), so no flip lands
    // between this read and the write.
    await recipients.lockCampaignImports(tx, input.campaignId);
    const [now] = (await tx.execute(sql`
      SELECT c.kind, (SELECT i.id FROM imports i WHERE i.campaign_id = c.id AND i.status = 'ready') AS ready_id
      FROM campaigns c WHERE c.id = ${input.campaignId}`)).rows as { kind: string; ready_id: string | null }[];
    const stale = now?.kind === 'singpass' && Number(now.ready_id) !== row?.importId;
    // The hash gates send (P-7); the rest is what Review shows (P-15).
    await tx
      .update(campaigns)
      .set({ lastTestSentHash: stale ? 'stale:import' : hash, lastTestSentAt: sentAt, lastTestTo: sent, lastTestRowNo: row?.rowNo ?? null })
      .where(and(eq(campaigns.id, input.campaignId), eq(campaigns.ownerUserId, input.owner.id), isNull(campaigns.deletedAt)));
    // Exactly these keys (P-8): never the subject, body, sender name, params or the rendered email.
    await admin.audit(tx, {
      action: 'campaign.test_sent',
      actorUserId: input.owner.id,
      actorIp: input.ip,
      resourceType: 'campaign',
      resourceId: input.campaignId,
      details: { hash, version: draft.version, to: sent, failed, rowNo: row?.rowNo ?? null, importId: row?.importId ?? null },
    });
  });
  return { sent, failed, row: row && { rowNo: row.rowNo, recipient: row.recipient }, sentAt: sentAt.toISOString() };
}
