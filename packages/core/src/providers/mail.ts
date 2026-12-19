import { SendEmailCommand, SESv2Client, type SESv2ClientConfig, type SendEmailCommandInput } from '@aws-sdk/client-sesv2';
import type { Redis } from 'ioredis';
import type { Config } from '../config.js';
import { createDemoSes, type SesSender } from '../demo/index.js';
import { AppError } from '../errors.js';

// Every non-campaign email: OTP and test sends now; transactional, digests and completion mail
// later (arch §6.2). Campaign sends use the BullMQ limiter instead and share only buildEmail.

export interface Mail {
  to: string;
  subject: string;
  html: string;
  text?: string;
  /** The officer's sender name; shown as "<name> via Postman" (D-066). */
  fromName?: string | null;
  /** System mail's exact display name, e.g. "Postman" for sign-in codes; used when there's no fromName. */
  displayName?: string;
  replyTo?: string | null;
  tags?: Record<string, string>;
  /** Extra headers; campaign mail only, for List-Unsubscribe (S-070). */
  headers?: Record<string, string>;
  /** Transactional API only (S-082). Every address takes an SES token: SES counts recipients, not calls (IE-54). */
  cc?: string[];
  bcc?: string[];
  /** Transactional API mail (S-082): its own sub-bucket and configuration sets, which publish Send events (D-155 (4)). */
  transactional?: { disableTracking: boolean };
}

export interface Mailer {
  send(mail: Mail): Promise<void>;
}

const VIA = 'via Postman'; // D-066, as legacy mailVia (legacy/backend/src/core/config.ts:500-504)

/**
 * A display name as an RFC 5322 phrase. Printable ASCII goes in a quoted-string with `"` and `\`
 * escaped; anything else becomes RFC 2047 UTF-8 encoded-words, each at most 75 characters, split
 * only between characters. Control characters (CR/LF included) become spaces, so a name can never
 * add a header.
 */
export function encodeDisplayName(name: string): string {
  // eslint-disable-next-line no-control-regex
  const clean = name.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim();
  if (/^[\x20-\x7e]*$/.test(clean)) return `"${clean.replace(/["\\]/g, '\\$&')}"`;
  const words: string[] = [];
  let chunk = '';
  for (const ch of clean) {
    // 45 bytes is 60 base64 characters, plus 12 for =?UTF-8?B??= makes 72.
    if (Buffer.byteLength(chunk + ch) > 45) {
      words.push(chunk);
      chunk = '';
    }
    chunk += ch;
  }
  words.push(chunk);
  return words.map((w) => `=?UTF-8?B?${Buffer.from(w).toString('base64')}?=`).join(' ');
}

/** "Name <address>" or a bare address, as legacy parseFromAddress (legacy/shared/src/utils/from-address.ts). */
function parseMailFrom(mailFrom: string): { name: string; address: string } {
  const m = /^([^<]*)<([^>]+)>$/.exec(mailFrom.trim());
  return m ? { name: m[1]!.trim().replace(/^"|"$/g, ''), address: m[2]!.trim() } : { name: '', address: mailFrom.trim() };
}

/**
 * The SES v2 message for one recipient. From is always the one Postwoman address (D-052); the
 * officer's sender name is only the display name. UTF-8 throughout; SES encodes the subject.
 */
export function buildEmail(mailFrom: string, mail: Mail): SendEmailCommandInput {
  const sender = parseMailFrom(mailFrom);
  const fromName = mail.fromName?.trim();
  // MAIL_FROM is a bare address in production (D-089); a local "Name <address>" still shows its name.
  const display = fromName ? `${fromName} ${VIA}` : (mail.displayName ?? sender.name);
  const utf8 = (Data: string) => ({ Data, Charset: 'UTF-8' });
  return {
    FromEmailAddress: display ? `${encodeDisplayName(display)} <${sender.address}>` : sender.address,
    Destination: { ToAddresses: [mail.to], ...(mail.cc?.length && { CcAddresses: mail.cc }), ...(mail.bcc?.length && { BccAddresses: mail.bcc }) },
    ...(mail.replyTo && { ReplyToAddresses: [mail.replyTo] }),
    Content: {
      Simple: {
        Subject: utf8(mail.subject),
        Body: { Html: utf8(mail.html), ...(mail.text !== undefined && { Text: utf8(mail.text) }) },
        ...(mail.headers && { Headers: Object.entries(mail.headers).map(([Name, Value]) => ({ Name, Value })) }),
      },
    },
    EmailTags: Object.entries(mail.tags ?? {}).map(([Name, Value]) => ({ Name, Value })),
  };
}

// Token buckets `rl:ses:other` and, for transactional mail, `rl:ses:tx` inside it (arch §6.2, SA-23 P-10,
// SA-61 §4.7): each refills at its rate per second up to one second's worth, on Redis's clock so tasks with
// skewed clocks agree. Takes `n` tokens from every bucket given, or none, and returns how many ms until
// they're all due. A message can't need more than a bucket holds: n is capped at each rate. PEXPIRE on
// every call: no key without a TTL (noeviction). ARGV: n, then one rate per key.
const TAKE = `
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
local n = tonumber(ARGV[1])
local wait = 0
local state = {}
for i, key in ipairs(KEYS) do
  local rate = tonumber(ARGV[i + 1])
  local h = redis.call('HMGET', key, 'tokens', 'ts')
  local tokens = tonumber(h[1]) or rate
  local ts = tonumber(h[2]) or now
  tokens = math.min(rate, tokens + (now - ts) * rate / 1000)
  local need = math.min(n, rate)
  if tokens < need then wait = math.max(wait, math.ceil((need - tokens) * 1000 / rate)) end
  state[i] = {tokens, need}
end
for i, key in ipairs(KEYS) do
  local tokens = state[i][1]
  if wait == 0 then tokens = tokens - state[i][2] end
  redis.call('HSET', key, 'tokens', tostring(tokens), 'ts', now)
  redis.call('PEXPIRE', key, 10000)
end
return wait`;
export const SES_OTHER_KEY = 'rl:ses:other';
export const SES_TX_KEY = 'rl:ses:tx';
const MAX_WAIT_MS = 2000;

/**
 * Takes `n` tokens (default one) from `rl:ses:other`, and from `rl:ses:tx` too when `txRatePerS` is given,
 * all or nothing, waiting up to 2 s. Then 503 `ses_busy` with Retry-After 1: SES is busy, which isn't the
 * officer's fault, so not 429. Callers count it as the ses_busy metric.
 */
export async function acquireSesToken(redis: Redis, ratePerS: number, { n = 1, txRatePerS }: { n?: number; txRatePerS?: number } = {}): Promise<void> {
  const keys = txRatePerS ? [SES_OTHER_KEY, SES_TX_KEY] : [SES_OTHER_KEY];
  const rates = txRatePerS ? [ratePerS, txRatePerS] : [ratePerS];
  const started = Date.now();
  for (;;) {
    const wait = (await redis.eval(TAKE, keys.length, ...keys, n, ...rates)) as number;
    if (wait === 0) return;
    if (Date.now() - started + wait > MAX_WAIT_MS) {
      // `limiter` is the metric dimension (infra §7, IE-21), as rateLimited's; not sent to the client.
      throw Object.assign(new AppError(503, 'ses_busy', 'Email sending is busy. Try again in a moment.', undefined, { retryAfterSeconds: 1 }), {
        limiter: txRatePerS ? 'ses_tx' : 'ses_other',
      });
    }
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
}

/**
 * The one place a real SES client is made (S-161, D-215 (2)): both factories come here, and a test allows no other
 * `new SESv2Client` in the app. Under DEMO_MODE it throws, so the Vercel demo can't hold a client that reaches AWS,
 * whichever path asks. maxAttempts 1: an SDK retry of SendEmail after a timeout can send twice (arch §6.2, FE-2 A4).
 */
export function createRealSes(config: Pick<Config, 'SES_ENDPOINT'> & Partial<Pick<Config, 'DEMO_MODE'>>, options: Pick<SESv2ClientConfig, 'requestHandler'>): SESv2Client {
  if (config.DEMO_MODE) throw new Error('DEMO_MODE: no real SES client (D-215)');
  return new SESv2Client({ maxAttempts: 1, endpoint: config.SES_ENDPOINT, ...options });
}

export const SES_REQUEST_TIMEOUT_MS = 10_000;
type TxConfig = Pick<Config, 'SES_TX_RATE_PER_S' | 'SES_CONFIGURATION_SET_TX_TRACKING' | 'SES_CONFIGURATION_SET_TX_NO_TRACKING'>;

/**
 * Non-campaign mail from the one Postwoman sender (D-052), one token per recipient. Region and
 * credentials come from the SDK (AWS_REGION, task role); the local endpoint from config
 * (SES_ENDPOINT, D-082). maxAttempts 1: an SDK retry of SendEmail after a timeout can send twice
 * (arch §6.2, FE-2 A4); callers decide on retries. The worker's timeouts (IE-54, SA-61 §4.7): a
 * request still open after 10 s throws, and classifySendError calls it ambiguous (L26c).
 */
export function createSesMailer(
  config: Pick<Config, 'MAIL_FROM' | 'SES_OTHER_RATE_PER_S' | 'SES_ENDPOINT' | 'SES_CONFIGURATION_SET_NO_TRACKING'> & Partial<TxConfig> & Partial<Pick<Config, 'DEMO_MODE'>>,
  redis: Redis,
  // Under DEMO_MODE the demo outbox, so the limiter and configuration sets still run (S-161); an injected client as given.
  ses: SesSender = config.DEMO_MODE
    ? createDemoSes(redis)
    : createRealSes(config, { requestHandler: { connectionTimeout: 3_000, requestTimeout: SES_REQUEST_TIMEOUT_MS, throwOnRequestTimeout: true } }),
): Mailer {
  return {
    async send(mail) {
      const tx = mail.transactional;
      if (tx && !config.SES_TX_RATE_PER_S) throw new Error('createSesMailer: transactional mail needs the SES_TX_* config');
      const n = 1 + (mail.cc?.length ?? 0) + (mail.bcc?.length ?? 0);
      await acquireSesToken(redis, config.SES_OTHER_RATE_PER_S, { n, txRatePerS: tx ? config.SES_TX_RATE_PER_S : undefined });
      // SES publishes events only for mail sent with a configuration set (infra.md §6).
      const set = tx ? (tx.disableTracking ? config.SES_CONFIGURATION_SET_TX_NO_TRACKING : config.SES_CONFIGURATION_SET_TX_TRACKING) : config.SES_CONFIGURATION_SET_NO_TRACKING;
      await ses.send(new SendEmailCommand({ ...buildEmail(config.MAIL_FROM, mail), ConfigurationSetName: set }));
    },
  };
}
