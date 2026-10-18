import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Outlet } from 'react-router';
import { Footer } from '../Footer.js';
import { clearStoredDrafts } from '../campaigns/useDraftSave.js';
import { api, ApiError, clock, loginUrl, onSessionTimes, sessionTimes, signOutReason, type SessionTimes } from '../api.js';

export interface SignedIn {
  user: { id: number; email: string };
}

/** The signed-in officer, for pages and the header; null outside RequireSession (login, errors). */
export const SignedInContext = createContext<SignedIn | null>(null);
export const useSignedIn = () => useContext(SignedInContext)!;

const WARN_MS = 2 * 60_000;
const POLL_MS = 30_000;
const ACTIVITY_MS = 5 * 60_000; // D-059: keystrokes and clicks extend the session, at most once per 5 min

/**
 * Layout for pages that need a session. A 401 anywhere goes to /login keeping the page (api.ts).
 * The timeout warning (D-034, WCAG 2.2.1, J13) comes 2 minutes before either limit; polling the
 * session doesn't count as activity, so it also picks up "Stay signed in" from other tabs.
 */
export function RequireSession() {
  const [signedIn, setSignedIn] = useState<SignedIn | null>(null);
  const [failed, setFailed] = useState(false);
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setFailed(false);
    setSlow(false);
    // Nothing visible for the first second, then "Loading…" (J13).
    const t = setTimeout(() => setSlow(true), 1000);
    api<SignedIn>('GET', '/api/auth/session').then(setSignedIn, (err: unknown) => {
      if (!(err instanceof ApiError && err.status === 401)) setFailed(true); // a 401 is already on its way to /login
    }).finally(() => clearTimeout(t));
    return () => clearTimeout(t);
  }, [attempt]);
  if (failed) {
    return (
      <>
        <main id="main" tabIndex={-1}>
          <p role="alert">We couldn't load Postwoman. Check your connection and try again.</p>
          <button type="button" autoFocus onClick={() => setAttempt((a) => a + 1)}>
            Try again
          </button>
        </main>
        <Footer />
      </>
    );
  }
  if (!signedIn) return <p role="status">{slow ? 'Loading…' : ''}</p>;
  return (
    <SignedInContext value={signedIn}>
      <Outlet />
      <SessionTimeout />
    </SignedInContext>
  );
}

function SessionTimeout() {
  const [times, setTimes] = useState<SessionTimes | null>(sessionTimes());
  const [now, setNow] = useState(Date.now());
  const dialog = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<Element | null>(null);

  const [error, setError] = useState('');
  useEffect(() => onSessionTimes(setTimes), []);
  // The officer's own keystrokes and clicks count as activity (D-059); polling and autosave don't.
  useEffect(() => {
    let last = Date.now();
    const active = () => {
      if (Date.now() - last < ACTIVITY_MS) return;
      last = Date.now();
      void api('POST', '/api/auth/session').catch(() => undefined);
    };
    document.addEventListener('keydown', active, true);
    document.addEventListener('pointerdown', active, true);
    return () => {
      document.removeEventListener('keydown', active, true);
      document.removeEventListener('pointerdown', active, true);
    };
  }, []);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 5_000);
    const poll = setInterval(() => void api('GET', '/api/auth/session'), POLL_MS);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, []);

  const absoluteSoon = !!times && times.absoluteExpiresAt - now <= WARN_MS;
  const idleSoon = !!times && times.idleExpiresAt - now <= WARN_MS;
  const kind = absoluteSoon ? 'absolute' : idleSoon ? 'idle' : null;

  useEffect(() => {
    if (times && now >= Math.min(times.idleExpiresAt, times.absoluteExpiresAt)) location.assign(loginUrl(signOutReason(now)));
  }, [times, now]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (kind && !d.open) {
      returnFocus.current = document.activeElement;
      d.showModal(); // focus goes to the first button
    } else if (!kind && d.open) {
      close(); // another tab kept the session alive
    }
  }, [kind]);

  function close() {
    setError('');
    dialog.current?.close();
    (returnFocus.current as HTMLElement | null)?.focus?.();
  }
  // Closed only once the server has extended the session, so the officer is never told wrongly.
  const stay = async () => {
    try {
      await api('POST', '/api/auth/session');
      close();
    } catch {
      setError("We couldn't keep you signed in. Try again.");
    }
  };
  const signOut = async () => {
    await api('POST', '/api/auth/logout').catch(() => undefined);
    clearStoredDrafts();
    location.assign('/login?reason=signed_out');
  };

  const at = times ? clock(kind === 'absolute' ? times.absoluteExpiresAt : times.idleExpiresAt) : '';
  return (
    <dialog
      ref={dialog}
      aria-labelledby="timeout-title"
      aria-describedby="timeout-text"
      // Escape counts as "Stay signed in" (J13); the 12-hour warning has nothing to extend.
      onCancel={(e) => {
        e.preventDefault();
        if (kind === 'idle') void stay();
        else close();
      }}
    >
      {kind === 'absolute' ? (
        <>
          <h2 id="timeout-title">You'll need to sign in again soon</h2>
          <p id="timeout-text">For your security, sessions last 12 hours. You'll be signed out at {at}. Your drafts are saved.</p>
          <button type="button" onClick={close}>
            OK
          </button>
        </>
      ) : (
        <>
          <h2 id="timeout-title">You'll be signed out soon</h2>
          <p id="timeout-text">
            For your security, you'll be signed out at {at} because you haven't used Postwoman for a while. Your drafts are saved.
          </p>
          {error && <p role="alert">{error}</p>}
          <button type="button" onClick={() => void stay()}>
            Stay signed in
          </button>{' '}
          <button type="button" onClick={() => void signOut()}>
            Sign out
          </button>
        </>
      )}
    </dialog>
  );
}
