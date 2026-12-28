import { forgetTestAddresses } from './campaigns/testAddresses.js';
// The one way the SPA calls /api: CSRF header on state-changing requests (arch §4.2), session
// times from response headers, and a 401 sends the officer to sign in, keeping the page (S-011).

export interface ApiErrorBody {
  code: string;
  message: string;
  triesLeft?: number;
  retryAfterSeconds?: number;
  expiresAt?: number;
  /** already_sent, already_started, not_scheduled: the campaign's status now. */
  status?: string;
  /** schedule_too_far: the latest time the server takes (D-155 (2)). */
  latest?: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody,
  ) {
    super(body.message);
  }
}

export interface SessionTimes {
  idleExpiresAt: number;
  absoluteExpiresAt: number;
}

let times: SessionTimes | null = null;
// Server clock minus this PC's clock, from the Date header, so a PC a few minutes off isn't warned
// or signed out early (UX-12). Server times are turned into local ones before anything compares them.
let skew = 0;
export const toLocal = (serverMs: number) => serverMs - skew;
/** The server's clock, from the last response's Date header: schedule checks use it, not a wrong local clock. */
export const serverNow = () => Date.now() + skew;
const listeners = new Set<(t: SessionTimes) => void>();

export const sessionTimes = () => times;
export function onSessionTimes(fn: (t: SessionTimes) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export type SignOutReason = 'idle' | 'absolute' | 'other';
/** Why the login page is shown: a 401 (above) or the officer signing out (J13 notices). */
export type LoginNotice = SignOutReason | 'signed_out';

/**
 * Only a same-origin path (open redirect, SA F20). Judged on the parsed URL, not the string: URL
 * parsing drops tabs and newlines, so `/\t/evil.example` would otherwise pass a prefix check.
 */
export function safeNext(next: string | null | undefined, origin = location.origin): string {
  if (!next || !next.startsWith('/')) return '/';
  const url = new URL(next, origin);
  return url.origin === origin ? url.pathname + url.search + url.hash : '/';
}

export function loginUrl(reason?: LoginNotice, next = location.pathname + location.search): string {
  const params = new URLSearchParams({ next: safeNext(next) });
  if (reason) params.set('reason', reason);
  return `/login?${params}`;
}

/** Why the server said 401, judged from the last times it sent; none if there was no session. */
export function signOutReason(now = Date.now()): SignOutReason | undefined {
  if (!times) return undefined;
  if (now >= times.absoluteExpiresAt) return 'absolute';
  if (now >= times.idleExpiresAt) return 'idle';
  return 'other';
}

/**
 * The last answer to each page's own GET, so the page can show it at once on the next visit and refresh behind it
 * (warm.ts). Memory only: signing out and a 401 load a new document, which drops it.
 */
export const kept = new Map<string, unknown>();
// Making or deleting something changes which rows there are, so an old answer could show a deleted row or an empty page.
const changesRows = (method: string, path: string) =>
  method === 'DELETE' || (method === 'POST' && /^\/api\/(campaigns|lists|api-keys)(\/\d+\/duplicate)?$/.test(path));

export async function api<T = unknown>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, { on401 = 'login' } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (method !== 'GET') headers['x-postwoman-csrf'] = '1';
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(path, { method, headers, credentials: 'same-origin', body: body === undefined ? undefined : JSON.stringify(body) });
  const serverNow = Date.parse(res.headers.get('date') ?? '');
  if (serverNow) skew = serverNow - Date.now();
  const idle = Number(res.headers.get('x-session-idle-expires-at'));
  const absolute = Number(res.headers.get('x-session-absolute-expires-at'));
  if (idle && absolute) {
    times = { idleExpiresAt: toLocal(idle), absoluteExpiresAt: toLocal(absolute) };
    listeners.forEach((fn) => fn(times!));
  }
  if (res.status === 401 && on401 === 'login') {
    forgetTestAddresses(); // the session ended: no officer's test addresses stay (D-122 (9))
    location.assign(loginUrl(signOutReason()));
  }
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as ApiErrorBody | null;
    throw new ApiError(res.status, err ?? { code: 'internal_server', message: res.statusText });
  }
  if (changesRows(method, path)) kept.clear();
  return (res.status === 204 ? undefined : await res.json()) as T;
}

/** Clock time in Singapore, as J13 words it: "10:42 am". */
export const clock = (ms: number) =>
  new Intl.DateTimeFormat('en-SG', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Singapore' }).format(ms);
