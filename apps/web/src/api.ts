// The one way the SPA calls /api: CSRF header on state-changing requests (arch §4.2), session
// times from response headers, and a 401 sends the officer to sign in, keeping the page (S-011).

export interface ApiErrorBody {
  code: string;
  message: string;
  triesLeft?: number;
  retryAfterSeconds?: number;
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
const listeners = new Set<(t: SessionTimes) => void>();

export const sessionTimes = () => times;
export function onSessionTimes(fn: (t: SessionTimes) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export type SignOutReason = 'idle' | 'absolute' | 'other';

/** Only a same-origin path: one leading `/`, not `//` or `/\` (open redirect). */
export function safeNext(next: string | null | undefined): string {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/';
}

export function loginUrl(reason?: SignOutReason, next = location.pathname + location.search): string {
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

export async function api<T = unknown>(method: 'GET' | 'POST', path: string, body?: unknown, { on401 = 'login' } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (method !== 'GET') headers['x-postwoman-csrf'] = '1';
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(path, { method, headers, credentials: 'same-origin', body: body === undefined ? undefined : JSON.stringify(body) });
  const idle = Number(res.headers.get('x-session-idle-expires-at'));
  const absolute = Number(res.headers.get('x-session-absolute-expires-at'));
  if (idle && absolute) {
    times = { idleExpiresAt: idle, absoluteExpiresAt: absolute };
    listeners.forEach((fn) => fn(times!));
  }
  if (res.status === 401 && on401 === 'login') {
    location.assign(loginUrl(signOutReason()));
  }
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as ApiErrorBody | null;
    throw new ApiError(res.status, err ?? { code: 'internal_server', message: res.statusText });
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

/** Clock time in Singapore, as J13 words it: "10:42 am". */
export const clock = (ms: number) =>
  new Intl.DateTimeFormat('en-SG', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Singapore' }).format(ms);
