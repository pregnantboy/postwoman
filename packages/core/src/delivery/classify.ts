// SES v2 SendEmail outcomes (arch §7.1 as amended by SA-30 P-11). Names are the exceptions in
// @aws-sdk/client-sesv2 SendEmailCommand's @throws. Classified by name, then message, then network code.
// The SDK's types don't say which exception carries "Daily message quota exceeded", so the daily
// match runs on both throttling names (to confirm against real SES in staging).

export type SendClass = 'accepted' | 'rejected_permanent' | 'throttled' | 'not_sent_transient' | 'account_blocked' | 'ambiguous';

const REJECTED = new Set(['MessageRejected', 'BadRequestException']);
const THROTTLED = new Set(['TooManyRequestsException', 'LimitExceededException']);
// An account-wide problem: failing rows one by one would fail the whole campaign (P-11).
const BLOCKED = new Set(['AccountSuspendedException', 'SendingPausedException', 'MailFromDomainNotVerifiedException', 'NotFoundException']);
// Failed before the request was written, so SES can't have accepted it.
const NOT_WRITTEN = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN']);

type Err = { name?: unknown; message?: unknown; code?: unknown; cause?: unknown; $metadata?: { httpStatusCode?: number } };

/** The class of a failed SendEmail call; anything not known to be safe is `ambiguous` (never retried). */
export function classifySendError(err: unknown): SendClass {
  const e = (err ?? {}) as Err;
  const name = typeof e.name === 'string' ? e.name : '';
  if (REJECTED.has(name)) return 'rejected_permanent';
  if (THROTTLED.has(name)) return /daily/i.test(String(e.message ?? '')) ? 'account_blocked' : 'throttled';
  if (BLOCKED.has(name)) return 'account_blocked';
  // No credentials (before any request), or any other 4xx SES answered (e.g. AccessDeniedException after an
  // IAM mistake): nothing will send until ops fix it, so pause rather than leave every row unconfirmed (P-11, 89cc59f).
  if (name === 'CredentialsProviderError') return 'account_blocked';
  const status = e.$metadata?.httpStatusCode ?? 0;
  if (status >= 400 && status < 500) return 'account_blocked';
  // A 5xx came back from SES: it answered, and didn't take the message.
  if (status >= 500) return 'not_sent_transient';
  // The connect timeout: no connection, so nothing was written (@smithy/node-http-handler setConnectionTimeout).
  // The request and socket timeouts stay ambiguous.
  if (name === 'TimeoutError' && /did not establish a connection/.test(String(e.message ?? ''))) return 'not_sent_transient';
  const code = e.code ?? (e.cause as Err | undefined)?.code;
  if (typeof code === 'string' && NOT_WRITTEN.has(code)) return 'not_sent_transient';
  return 'ambiguous';
}
