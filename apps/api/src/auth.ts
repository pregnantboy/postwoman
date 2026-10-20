import type { Express, Request, Response } from 'express';
import { z } from 'zod';
import { AppError, admin, identity, withTx, type Config, type Db, type DbWriter, type Mailer, type Redis } from '@postwoman/core';
import { type AccessPolicy, type Authenticate, noBody, noParams, noQuery, publicAccess, route } from './route.js';

export interface AuthDeps {
  db: DbWriter;
  /** The reader, for lag-tolerant reads (arch §5.4). */
  dbRead: Db;
  redis: Redis;
  mailer: Mailer;
  config: Config;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Express's own extension point
  namespace Express {
    interface Request {
      user?: identity.User;
      sessionId?: string;
    }
  }
}

// Host-only, no Domain (legacy shared it across .postman.gov.sg, legacy/backend/src/core/config.ts:861).
// Same attributes everywhere: browsers accept Secure cookies on http://localhost.
export const SESSION_COOKIE = '__Host-pw_sess';
const COOKIE = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' } as const;

function sessionId(req: Request): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === SESSION_COOKIE) return value.join('=');
  }
  return undefined;
}

/** The page reads these to time its warnings (D-034); no extra request needed. */
function sessionHeaders(res: Response, s: identity.Session) {
  res.set('Cache-Control', 'no-store');
  res.set('X-Session-Idle-Expires-At', String(s.idleExpiresAt));
  res.set('X-Session-Absolute-Expires-At', String(s.absoluteExpiresAt));
}

export function createAuthenticate({ db, redis }: AuthDeps): Authenticate {
  return async (req, res, { touch }) => {
    const id = sessionId(req);
    const session = id ? await identity.getSession(redis, id, { touch }) : null;
    const user = session && (await identity.activeUser(db, session.userId));
    if (!id || !session || !user) {
      if (id && session) await identity.deleteSession(redis, id); // disabled by ops (SA F19)
      throw new AppError(401, 'unauthenticated', 'Sign in to carry on');
    }
    sessionHeaders(res, session);
    req.user = user;
    req.sessionId = id;
  };
}

/**
 * One CloudWatch EMF log line per count (infra §7 alarms), through pino; no metrics library.
 * Namespace Postwoman, dimension service=api (+ limiter). Never an email or IP.
 */
function metric(req: Request, name: 'otp_sent' | 'rate_limited' | 'ses_busy', dims: { limiter?: string } = {}) {
  const dimensions = ['service', ...Object.keys(dims)];
  req.log.info(
    {
      _aws: { Timestamp: Date.now(), CloudWatchMetrics: [{ Namespace: 'Postwoman', Dimensions: [dimensions], Metrics: [{ Name: name, Unit: 'Count' }] }] },
      service: 'api',
      ...dims,
      [name]: 1,
      event: name,
    },
    name,
  );
}

/**
 * One rate_limited count per 429 from a limiter (ip | email | global; global is the D-056 ceiling),
 * or one ses_busy count when rl:ses:other had no token (limiter ses_other, IE-21). The resend wait isn't one.
 */
function logRateLimit(req: Request, err: unknown) {
  const limiter = (err as { limiter?: unknown }).limiter;
  if (typeof limiter === 'string') metric(req, err instanceof AppError && err.code === 'ses_busy' ? 'ses_busy' : 'rate_limited', { limiter });
}

// The resource is the caller's own session, which `auth: 'session'` already proved.
const ownSession: AccessPolicy = () => true;

const email = z.string().max(254);
// Spaces removed and upper-cased first, as the page does (J13); then exactly 8 from the alphabet.
const otp = z
  .string()
  .max(64)
  .transform((s) => s.replace(/\s/g, '').toUpperCase())
  .pipe(z.string().regex(new RegExp(`^[${identity.OTP_ALPHABET}]{${identity.OTP_LENGTH}}$`)));

export function authRoutes(app: Express, deps: AuthDeps) {
  const { db, redis, config } = deps;
  const otpDeps = { redis, config, mailer: deps.mailer };

  // What the login page needs before anyone is signed in.
  route(app, {
    method: 'get', path: '/api/auth/config', auth: 'public', access: publicAccess,
    params: noParams, query: noQuery, body: noBody,
    handler: (_i, _req, res) => res.json({ contactUrl: config.CONTACT_URL, termsUrl: config.TERMS_URL, privacyUrl: config.PRIVACY_URL }),
  });

  route(app, {
    method: 'post', path: '/api/auth/otp', auth: 'public', access: publicAccess,
    params: noParams, query: noQuery, body: z.strictObject({ email }),
    handler: async ({ body }, req, res) => {
      const sent = await identity.requestOtp(otpDeps, { email: body.email, ip: req.ip ?? '' }).catch((err: unknown) => {
        logRateLimit(req, err);
        throw err;
      });
      metric(req, 'otp_sent'); // OTP volume alarm (infra §7)
      res.json(sent);
    },
  });

  route(app, {
    method: 'post', path: '/api/auth/login', auth: 'public', access: publicAccess,
    params: noParams, query: noQuery, body: z.strictObject({ email, otp }),
    handler: async ({ body }, req, res) => {
      const ip = req.ip ?? '';
      let address: string;
      try {
        address = await identity.verifyOtp(otpDeps, { email: body.email, otp: body.otp, ip });
      } catch (err) {
        logRateLimit(req, err);
        if (err instanceof AppError && (err.code === 'otp_wrong' || err.code === 'otp_expired')) {
          // Attempted address only; never the code (arch §8.3).
          await withTx(db, (tx) =>
            admin.audit(tx, { action: 'auth.login_failed', actorIp: ip, details: { email: identity.normaliseEmail(body.email), reason: err.code } }),
          );
        }
        throw err;
      }
      const user = await identity.loginUser(db, { email: address, ip });
      // Always a new id; whatever session the browser had before is ended (fixation, SA F13).
      const old = sessionId(req);
      if (old) await identity.deleteSession(redis, old);
      const { id, session } = await identity.createSession(redis, user.id);
      sessionHeaders(res, session);
      res.cookie(SESSION_COOKIE, id, COOKIE).json({ user });
    },
  });

  // Polled by the timeout warning, so it must not count as activity (D-054 (3)).
  route(app, {
    method: 'get', path: '/api/auth/session', auth: 'session', access: ownSession, touch: false,
    params: noParams, query: noQuery, body: noBody,
    handler: (_i, req, res) => res.json({ user: req.user }),
  });

  // "Stay signed in": any session request slides the idle timeout; this one does nothing else.
  route(app, {
    method: 'post', path: '/api/auth/session', auth: 'session', access: ownSession,
    params: noParams, query: noQuery, body: noBody,
    handler: (_i, req, res) => res.json({ user: req.user }),
  });

  // Ends this session only; there is no "sign out everywhere" (D-076).
  route(app, {
    method: 'post', path: '/api/auth/logout', auth: 'session', access: ownSession, touch: false,
    params: noParams, query: noQuery, body: noBody,
    handler: async (_i, req, res) => {
      await identity.deleteSession(redis, req.sessionId!);
      await withTx(db, (tx) => admin.audit(tx, { action: 'auth.logout', actorUserId: req.user!.id, actorIp: req.ip ?? null }));
      res.clearCookie(SESSION_COOKIE, COOKIE).status(204).end();
    },
  });
}
