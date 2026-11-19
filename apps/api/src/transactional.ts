import type { Express, Request, Response } from 'express';
import busboy from 'busboy';
import { z } from 'zod';
import { normaliseEmail } from '@postwoman/contracts';
import { AppError, transactional, type Allowlist, type DbWriter, type Mailer, type Redis } from '@postwoman/core';
import { logRateLimit, metric } from './metrics.js';
import { type AccessPolicy, noBody, noParams, noQuery, route } from './route.js';

// The transactional email API (S-082, SA-61 §4, D-155 (4)): `/v1/transactional/email`, API key only. The request and
// response match legacy/backend/src/email/routes/email-transactional.routes.ts and its tests: status and `code`
// always, `message` byte for byte where a legacy test pins it (§4.8). JSON, urlencoded and multipart are accepted;
// multipart is read for fields only, and any file part is legacy's 403 from the shared sender (Q-A1 (a)).

const keyHolder: AccessPolicy = (_i, req) => !!req.user && !!req.apiKeyId;
const BODY_MAX = 1024 * 1024; // legacy transactionalEmail.bodySizeLimit (core/config.ts:511-517)
const BODY_MESSAGE = 'body is a required string whose size must be less than or equal to 1MB in UTF-8 encoding';
const MAX_CC = 49; // SES's 50 recipients less the main one (legacy checkCcLimit)
const invalid = (message: string) => new AppError(400, 'api_validation', message);

/** Joi's `.email().lowercase()`: an ASCII address, lower-cased; `trim` for the fields legacy trimmed. */
function email(field: string, value: unknown, trim = false): string {
  if (typeof value !== 'string') throw invalid(`"${field}" must be a string`);
  const v = trim ? value.trim() : value;
  if (!v) throw invalid(`"${field}" is not allowed to be empty`);
  const out = v === v.trim() ? normaliseEmail(v) : null;
  if (!out) throw invalid(`"${field}" must be a valid email`);
  return out;
}

/** cc and bcc: an array, or a stringified array (form-data), unique addresses (legacy emailArrayValidation). */
function addresses(field: 'cc' | 'bcc', value: unknown): string[] {
  let list = value;
  if (typeof value === 'string') {
    try {
      list = JSON.parse(value);
    } catch {
      throw invalid(`"${field}" failed custom validation because ${field} must be a valid array or stringified array.`);
    }
    if (!Array.isArray(list)) throw invalid(`"${field}" failed custom validation because ${field} must be a valid stringified array`);
  }
  if (!Array.isArray(list)) throw invalid(`"${field}" must be an array`);
  const out = list.map((v, i) => email(`${field}[${i}]`, v, true));
  const dup = out.findIndex((e, i) => out.indexOf(e) !== i);
  if (dup !== -1) throw invalid(`"${field}[${dup}]" contains a duplicate value`);
  return out;
}

/** `Name <address>` or a bare address; a name alone is refused (legacy fromAddressValidator, shared/src/utils/from-address.ts). */
function fromAddress(value: unknown): string {
  if (value === undefined) return transactional.DEFAULT_FROM;
  if (typeof value !== 'string') throw invalid('"from" must be a string');
  const v = value.trim();
  // eslint-disable-next-line no-control-regex
  const m = /^([^\x00-\x1f\x7f-\x9f<>]+)<(.+)>$/.exec(v);
  const address = normaliseEmail(m ? m[2]! : v);
  if (!address || (!m && /[<>\s]/.test(v))) throw invalid('"from" must be a valid email');
  return m && m[1]!.trim() ? `${m[1]!.trim()} <${address}>` : address;
}

const FIELDS = ['recipient', 'subject', 'body', 'from', 'reply_to', 'attachments', 'classification', 'tag', 'cc', 'bcc', 'disable_tracking'];

/** legacy sendValidator, in its field order (Joi stops at the first error); unknown keys are refused, as Joi did. */
export function parseSend(raw: unknown): transactional.SendRequest {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (b.recipient === undefined) throw invalid('"recipient" is required');
  const recipient = email('recipient', b.recipient);
  if (b.subject === undefined) throw invalid('"subject" is required');
  if (typeof b.subject !== 'string') throw invalid('"subject" must be a string');
  if (!b.subject) throw invalid('"subject" is not allowed to be empty');
  if (typeof b.body !== 'string' || !b.body || Buffer.byteLength(b.body, 'utf8') > BODY_MAX) throw invalid(BODY_MESSAGE);
  const from = fromAddress(b.from);
  const replyTo = b.reply_to === undefined ? null : email('reply_to', b.reply_to, true);
  // legacy checkAttachmentValidity: attachments sent as JSON or urlencoded rather than form-data files.
  if (b.attachments !== undefined) throw new AppError(400, 'attachment_format', 'Attachments must be sent via form-data');
  let classification: transactional.SendRequest['classification'] = null;
  if (b.classification !== undefined) {
    const c = typeof b.classification === 'string' ? b.classification.toUpperCase() : '';
    classification = transactional.CLASSIFICATIONS.find((x) => x === c) ?? null;
    if (!classification) throw invalid(`"classification" must be one of [${transactional.CLASSIFICATIONS.join(', ')}]`);
  }
  if (b.tag !== undefined && typeof b.tag !== 'string') throw invalid('"tag" must be a string');
  if (typeof b.tag === 'string' && b.tag.length > 255) throw invalid('"tag" length must be less than or equal to 255 characters long');
  const cc = b.cc === undefined ? [] : addresses('cc', b.cc);
  const bcc = b.bcc === undefined ? [] : addresses('bcc', b.bcc);
  let disableTracking = false;
  if (b.disable_tracking !== undefined) {
    const d = typeof b.disable_tracking === 'string' ? b.disable_tracking.toLowerCase() : b.disable_tracking;
    if (d !== true && d !== false && d !== 'true' && d !== 'false') throw invalid('"disable_tracking" must be a boolean');
    disableTracking = d === true || d === 'true';
  }
  const unknown = Object.keys(b).find((k) => !FIELDS.includes(k));
  if (unknown) throw invalid(`"${unknown}" is not allowed`);
  if (cc.length + bcc.length > MAX_CC) throw new AppError(400, 'too_many_recipients', 'Maximum of 50 recipients allowed');
  return { recipient, subject: b.subject, body: b.body, from, replyTo, classification, tag: (b.tag as string | undefined) || null, cc, bcc, disableTracking };
}

const MAX_FIELDS = 20; // legacy's 11 fields, repeated cc/bcc keys aside
// Legacy's per-file limit (maxCumulativeAttachmentsSize, 10 MiB). busboy fires `limit` only past fileSize, and legacy's
// test sends exactly 10 MiB and expects 413, so the limit sits one byte below.
const MAX_FILE_BYTES = 10 * 1024 * 1024 - 1;
const tooManyFields = () => new AppError(413, 'payload_too_large', 'Request body has too many fields');

/**
 * Multipart fields only (busboy, D-155 (4)). Each field is cut just above 1 MiB, as legacy, so an oversized body
 * gets the validation message, and at most 20 fields, else 413 and nothing more is read: so at most about 20 MiB is
 * held, with no total byte cap, keeping legacy's 400 for an oversized body (SA-63, main's ruling).
 * A file part is discarded unread (L26b) and answered with the shared sender's 403, except that a file of 10 MB or
 * more is legacy's 413 first: express-fileupload's abortOnLimit ran before the sender check
 * (legacy core/middlewares/file-attachment.middleware.ts getFileUploadHandler; routes test line 729).
 */
function readMultipart(req: Request): Promise<Record<string, string | string[]>> {
  return new Promise((resolve, reject) => {
    const fields: Record<string, string | string[]> = {};
    let file = false;
    let over = false;
    let tooBig = false;
    const stop = () => {
      if (over) return;
      over = true;
      req.unpipe(bb);
      req.resume(); // drained, not kept
      reject(tooManyFields());
    };
    const bb = busboy({ headers: req.headers, limits: { fieldSize: BODY_MAX + 1, fields: MAX_FIELDS, fileSize: MAX_FILE_BYTES } });
    bb.on('fieldsLimit', stop);
    bb.on('file', (_name, stream) => {
      file = true;
      stream.on('limit', () => (tooBig = true));
      stream.resume(); // read and thrown away, never kept
    });
    bb.on('field', (name, value) => {
      const had = fields[name];
      fields[name] = had === undefined ? value : [...(Array.isArray(had) ? had : [had]), value];
    });
    bb.on('close', () =>
      over
        ? undefined
        : tooBig
          ? reject(new AppError(413, 'attachment_limit', 'Size of one or more attachments exceeds limit'))
          : file
            ? reject(new AppError(403, 'unauthorized', 'Attachments are not allowed for Postman default from email address')) : resolve(fields),
    );
    bb.on('error', () => reject(new AppError(400, 'malformed', 'Malformed request body')));
    req.pipe(bb);
  });
}

/**
 * Per officer, not per key (legacy keyGenerator: the user id): `users.rate_limit_per_s` sends per fixed 1 s window,
 * before parsing (SA-61 §4.6). Legacy's express-rate-limit draft_polli headers on every answer.
 */
async function rateLimit(db: DbWriter, redis: Redis, req: Request, res: Response) {
  const { limit, n, ttl } = await transactional.countSend(db, redis, req.user!.id);
  res.set({ 'RateLimit-Limit': String(limit), 'RateLimit-Remaining': String(Math.max(0, limit - n)), 'RateLimit-Reset': String(Math.max(1, Math.ceil(ttl / 1000))) });
  if (n > limit) {
    metric(req, 'tx_email', { result: 'rate_limited' });
    throw new AppError(429, 'rate_limit', 'Too many requests. Please try again later.', undefined, { retryAfterSeconds: 1 });
  }
}

// Idempotency-Key (SA-61 §4.5): 1-255 printable ASCII.
const IDEMPOTENCY_KEY = /^[\x20-\x7e]{1,255}$/;

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/, 'must be in ISO 8601 date format')
  .transform((s) => new Date(s))
  .refine((d) => !Number.isNaN(d.getTime()), 'must be in ISO 8601 date format');
const listQuery = z.strictObject({
  limit: z.coerce.number().int().min(1).max(1000).default(10),
  offset: z.coerce.number().int().min(0).default(0),
  tag: z.string().max(255).optional(),
  exclude_params: z.enum(['true', 'false', 'TRUE', 'FALSE', 'True', 'False']).transform((v) => v.toLowerCase() === 'true').default(false),
  status: z.string().transform((s) => s.toUpperCase()).pipe(z.enum(transactional.STATUSES)).optional(),
  'created_at[gt]': isoDate.optional(),
  'created_at[gte]': isoDate.optional(),
  'created_at[lt]': isoDate.optional(),
  'created_at[lte]': isoDate.optional(),
  sort_by: z.string().regex(/^[+-]?(created_at|updated_at)$/, 'fails to match the required pattern').default('created_at'),
});
const emailIdParam = z.strictObject({ emailId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER) });

/** An unexpected failure is logged by name and code only: a database error's message carries the addresses (§4.11). */
async function guarded<T>(req: Request, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof AppError) throw err;
    const e = err as { name?: unknown; code?: unknown; sendClass?: unknown; sesError?: unknown };
    req.log.error({ errName: e?.name, errCode: e?.code, sendClass: e?.sendClass, sesError: e?.sesError }, 'transactional: send failed');
    throw new AppError(500, 'internal_server', `Internal Server Error. Please reach out to us with tracking ID ${String(req.id)} for more info.`);
  }
}

export function transactionalRoutes(app: Express, { db, redis, mailer, allowlist }: { db: DbWriter; redis: Redis; mailer: Mailer; allowlist: Allowlist | null }) {
  route(app, {
    method: 'post', path: '/v1/transactional/email/send', auth: 'apiKey', access: keyHolder, params: noParams, query: noQuery, body: z.unknown(),
    handler: async ({ body }, req, res) => {
      await rateLimit(db, redis, req, res);
      const idempotencyKey = req.get('idempotency-key') ?? null;
      if (idempotencyKey !== null && !IDEMPOTENCY_KEY.test(idempotencyKey)) throw invalid('"Idempotency-Key" must be 1 to 255 printable ASCII characters');
      const raw = req.is('multipart/form-data') ? await readMultipart(req) : body;
      let request: transactional.SendRequest;
      try {
        request = parseSend(raw);
      } catch (err) {
        metric(req, 'tx_email', { result: 'invalid' });
        throw err;
      }
      // The per-officer recipient cap, with the request limit and before the row (SA-61 §4.7): the same 429, no row.
      if (await transactional.takeRecipients(redis, req.user!.id, 1 + request.cc.length + request.bcc.length)) {
        metric(req, 'rate_limited', { limiter: 'transactional_recipients' });
        metric(req, 'tx_email', { result: 'rate_limited' });
        throw new AppError(429, 'rate_limit', 'Too many requests. Please try again later.', undefined, { retryAfterSeconds: 1 });
      }
      try {
        const sent = await guarded(req, () =>
          transactional.send({ db, mailer, allowlist }, { userId: req.user!.id, userEmail: req.user!.email, apiKeyId: req.apiKeyId!, idempotencyKey, request }),
        );
        metric(req, 'tx_email', { result: 'accepted' });
        res.status(201).json(sent);
      } catch (err) {
        // No SES tokens in 2 s is ses_busy{limiter}, not an SES error (infra.md §1.4 item 6).
        if (typeof (err as { limiter?: unknown }).limiter === 'string') {
          logRateLimit(req, err);
          throw err;
        }
        const blacklisted = err instanceof AppError && err.code === 'invalid_template' && /blacklisted/.test(err.message);
        metric(req, 'tx_email', { result: blacklisted ? 'rejected_blacklist' : err instanceof AppError && err.status < 500 ? 'invalid' : 'ses_error' });
        throw err;
      }
    },
  });

  route(app, {
    method: 'get', path: '/v1/transactional/email', auth: 'apiKey', access: keyHolder, params: noParams, query: listQuery, body: noBody,
    handler: async ({ query }, req, res) => {
      const ascending = query.sort_by.startsWith('+');
      res.json(
        await transactional.list(db, req.user!.id, {
          limit: query.limit,
          offset: query.offset,
          status: query.status,
          tag: query.tag,
          createdAt: { gt: query['created_at[gt]'], gte: query['created_at[gte]'], lt: query['created_at[lt]'], lte: query['created_at[lte]'] },
          sortBy: query.sort_by.replace(/^[+-]/, '') as 'created_at' | 'updated_at',
          ascending,
          excludeParams: query.exclude_params,
        }),
      );
    },
  });

  route(app, {
    method: 'get', path: '/v1/transactional/email/:emailId', auth: 'apiKey', access: keyHolder, params: emailIdParam, query: noQuery, body: noBody,
    handler: async ({ params }, req, res) => {
      const found = await transactional.get(db, req.user!.id, params.emailId);
      if (!found) throw new AppError(404, 'not_found', `Email message with ID ${params.emailId} not found.`);
      res.json(found);
    },
  });
}
