import { useEffect, useRef, useState } from 'react';
import { Outlet, useOutletContext } from 'react-router';
import { api, clock, loginUrl, onSessionTimes, sessionTimes, signOutReason, type SessionTimes } from '../api.js';

export interface SignedIn {
  user: { id: number; email: string };
}

export const useSignedIn = () => useOutletContext<SignedIn>();

const WARN_MS = 2 * 60_000;
const POLL_MS = 30_000;

/**
 * Layout for pages that need a session. A 401 anywhere goes to /login keeping the page (api.ts).
 * The timeout warning (D-034, WCAG 2.2.1, J13) comes 2 minutes before either limit; polling the
 * session doesn't count as activity, so it also picks up "Stay signed in" from other tabs.
 */
export function RequireSession() {
  const [signedIn, setSignedIn] = useState<SignedIn | null>(null);
  useEffect(() => {
    void api<SignedIn>('GET', '/api/auth/session').then(setSignedIn);
  }, []);
  if (!signedIn) return <p className="visually-hidden" role="status">Loading…</p>;
  return (
    <>
      <Outlet context={signedIn} />
      <SessionTimeout />
    </>
  );
}

function SessionTimeout() {
  const [times, setTimes] = useState<SessionTimes | null>(sessionTimes());
  const [now, setNow] = useState(Date.now());
  const dialog = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<Element | null>(null);

  useEffect(() => onSessionTimes(setTimes), []);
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
      d.close();
    }
  }, [kind]);

  const close = () => {
    dialog.current?.close();
    (returnFocus.current as HTMLElement | null)?.focus?.();
  };
  const stay = async () => {
    close();
    await api('POST', '/api/auth/session');
  };
  const signOut = async () => {
    await api('POST', '/api/auth/logout').catch(() => undefined);
    location.assign('/login');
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
