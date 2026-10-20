import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import type { Redis } from 'ioredis';
import type { Config } from '../config.js';
import { AppError } from '../errors.js';
import type { Mailer } from '../providers/index.js';
import { isGovSg, normaliseEmail } from './email.js';
import { check, hit } from './limits.js';

// Legacy rules: 8 characters, 10 minutes, 4 tries, 30 s before a resend
// (legacy/backend/src/core/services/auth.service.ts:33-37, legacy/backend/src/core/config.ts:404-419).
export const OTP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I, O, 0, 1
export const OTP_LENGTH = 8;
const TTL_MS = 10 * 60_000;
const TRIES = 4;
const RESEND_MS = 30_000;
const MIN = 60_000;

export type OtpConfig = Pick<
  Config,
  | 'OTP_HMAC_KEY'
  | 'OTP_EMAIL_SENDS_PER_HOUR'
  | 'OTP_EMAIL_FAILS_PER_HOUR'
  | 'OTP_IP_SENDS_PER_15_MIN'
  | 'OTP_IP_VERIFIES_PER_15_MIN'
  | 'OTP_GLOBAL_SENDS_PER_10_MIN'
>;
export interface OtpDeps {
  redis: Redis;
  config: OtpConfig;
  mailer: Mailer;
}

// Keys hold sha256(email), never the address (infra-expert R-5).
const emailHash = (email: string) => createHash('sha256').update(email).digest('hex');
const keys = (email: string) => {
  const h = emailHash(email);
  return { otp: `otp:${h}`, sends: `rl:otp:send:email:${h}`, fails: `rl:otp:fail:email:${h}` };
};
// Keyed hash: an unkeyed hash of a 40-bit code is cracked offline from a Redis dump (SA F2).
const mac = (key: string, email: string, otp: string) => createHmac('sha256', key).update(`${email}\n${otp}`).digest();

// Replaces the code unless the current one is under 30 s old; returns that one's age if so.
const PUT = `
local created = tonumber(redis.call('HGET', KEYS[1], 'created'))
if created and tonumber(ARGV[3]) - created < tonumber(ARGV[4]) then return tonumber(ARGV[3]) - created end
redis.call('DEL', KEYS[1])
redis.call('HSET', KEYS[1], 'mac', ARGV[1], 'tries', ARGV[2], 'created', ARGV[3])
redis.call('PEXPIRE', KEYS[1], ARGV[5])
return -1`;
// Spends one try before the comparison, so parallel guesses can't share a try (legacy read,
// compared and wrote back, auth.service.ts:249-262). Returns {mac, tries left} or nil.
const TAKE = `
local mac = redis.call('HGET', KEYS[1], 'mac')
if not mac then return nil end
local left = redis.call('HINCRBY', KEYS[1], 'tries', -1)
if left < 0 then redis.call('DEL', KEYS[1]); return nil end
return {mac, left}`;
// Deletes the code only if it is still the one compared, so exactly one correct submit wins.
const CONSUME = `
if redis.call('HGET', KEYS[1], 'mac') == ARGV[1] then redis.call('DEL', KEYS[1]); return 1 end
return 0`;

/** Parses and checks the address; the domain rule is public, so it may say why (SA F7). */
function loginEmail(raw: string): string {
  const email = normaliseEmail(raw);
  if (!email) throw new AppError(400, 'invalid_email', 'Enter a valid email address');
  if (!isGovSg(email)) throw new AppError(400, 'not_gov_sg', 'Use a .gov.sg email address');
  return email;
}

/**
 * Sends a new code. Order matters (infra-expert R-2): per-IP, then the domain rule, then the
 * global ceiling (D-056), and only then anything keyed by the email, so a flood of made-up
 * addresses leaves no per-email or otp: keys. The answer is the same for known and new users.
 */
export async function requestOtp(
  { redis, config, mailer }: OtpDeps,
  input: { email: string; ip: string },
): Promise<{ email: string; expiresAt: number; resendAfterSeconds: number }> {
  await hit(redis, `rl:otp:send:ip:${input.ip}`, config.OTP_IP_SENDS_PER_15_MIN, 15 * MIN);
  const email = loginEmail(input.email);
  const k = keys(email);
  // The earlier code still works; say until when, so the page doesn't guess (J13 "Code already sent").
  const resendWait = (age: number, now: number) =>
    new AppError(429, 'otp_resend_wait', 'Wait before asking for a new code', undefined, {
      retryAfterSeconds: Math.ceil((RESEND_MS - age) / 1000),
      expiresAt: now - age + TTL_MS,
    });
  // Checked before the global and per-email counts, so clicks inside the wait use no budget (SA S3).
  // otp: exists only for an address that passed the checks above. PUT re-checks atomically.
  const created = Number(await redis.hget(k.otp, 'created'));
  if (created && Date.now() - created < RESEND_MS) throw resendWait(Date.now() - created, Date.now());
  await hit(redis, 'rl:otp:send:global', config.OTP_GLOBAL_SENDS_PER_10_MIN, 10 * MIN);
  await hit(redis, k.sends, config.OTP_EMAIL_SENDS_PER_HOUR, 60 * MIN);

  const otp = Array.from({ length: OTP_LENGTH }, () => OTP_ALPHABET[randomInt(OTP_ALPHABET.length)]).join('');
  const now = Date.now();
  const age = (await redis.eval(PUT, 1, k.otp, mac(config.OTP_HMAC_KEY, email, otp).toString('base64'), TRIES, now, RESEND_MS, TTL_MS)) as number;
  if (age >= 0) throw resendWait(age, now);
  // Legacy wording and the IP line (auth.service.ts:222-233). The code is never logged.
  const ip = input.ip.replace(/[^0-9a-fA-F:.]/g, '');
  const lines = [
    [`Your OTP is <b>${otp}</b>. It will expire in 10 minutes. Please use this to sign in to Postwoman.`, `Your OTP is ${otp}. It will expire in 10 minutes. Please use this to sign in to Postwoman.`],
    ['If your OTP does not work, please request a new OTP.'],
    [`This sign-in attempt was made from the IP address ${ip}. If you did not try to sign in to Postwoman, you can ignore this email.`],
    ['The Postwoman Support Team'],
  ];
  try {
    // The send waits for an rl:ses:other token (arch §6.2). It runs after every OTP limiter; if SES
    // is busy or fails, the stored code is deleted below, so no unsendable code is left behind.
    await mailer.send({
      to: email,
      subject: `One-Time Password (OTP) for Postwoman - ${otp}`,
      displayName: 'Postman', // the officer-facing sender name (D-089); never "Postwoman" or "via Postman"
      html: lines.map(([html]) => `<p>${html}</p>`).join('\n'),
      text: lines.map(([html, text = html]) => text).join('\n\n'),
      tags: { kind: 'otp' },
    });
  } catch (err) {
    await redis.del(k.otp); // so the officer can retry at once
    if (err instanceof AppError && err.code === 'ses_busy') throw err;
    throw new AppError(503, 'otp_send_failed', 'Could not send the code');
  }
  return { email, expiresAt: now + TTL_MS, resendAfterSeconds: RESEND_MS / 1000 };
}

/**
 * Checks a code; returns the normalised email on success. Failed checks count per email across
 * codes, so resending never resets the guessing budget (SA F5).
 */
export async function verifyOtp({ redis, config }: Omit<OtpDeps, 'mailer'>, input: { email: string; otp: string; ip: string }): Promise<string> {
  await hit(redis, `rl:otp:verify:ip:${input.ip}`, config.OTP_IP_VERIFIES_PER_15_MIN, 15 * MIN);
  const email = loginEmail(input.email);
  const k = keys(email);
  await check(redis, k.fails, config.OTP_EMAIL_FAILS_PER_HOUR);

  const expired = () => new AppError(401, 'otp_expired', 'The code has expired or been tried too many times');
  const taken = (await redis.eval(TAKE, 1, k.otp)) as [string, number] | null;
  if (!taken) throw expired();
  const [stored, left] = taken;
  const otp = input.otp.replace(/\s/g, '').toUpperCase();
  if (timingSafeEqual(Buffer.from(stored, 'base64'), mac(config.OTP_HMAC_KEY, email, otp))) {
    if ((await redis.eval(CONSUME, 1, k.otp, stored)) === 1) return email;
    throw expired(); // a parallel submit of the same code won
  }
  await hit(redis, k.fails, Number.MAX_SAFE_INTEGER, 60 * MIN);
  if (left === 0) {
    await redis.eval(CONSUME, 1, k.otp, stored);
    throw expired();
  }
  throw new AppError(401, 'otp_wrong', 'The code is wrong', undefined, { triesLeft: left });
}
