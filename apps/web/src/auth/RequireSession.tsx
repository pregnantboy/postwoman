import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { CircleAlertIcon } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Outlet } from 'react-router';
import { Footer } from '../Footer.js';
import { DemoBanner, PaperCard, Title, Wordmark } from '../shell.js';
import { forgetTestAddresses } from '../campaigns/testAddresses.js';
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
    // errors.html#session-error: the session is unknown, so neither the top bar nor the masthead.
    return (
      <div className="grid min-h-dvh grid-rows-[auto_1fr_auto]">
        <Title>Postman</Title>
        <DemoBanner />
        <main id="main" tabIndex={-1} className="flex flex-col items-center justify-center px-4 py-4">
          <Wordmark to="/" height={32} className="mb-6 text-[1.44rem]" />
          <div className="w-full max-w-[28rem]">
            <PaperCard>
              <h1 className="sr-only">Postman</h1>
              <Alert variant="danger">
                <CircleAlertIcon aria-hidden="true" />
                <AlertDescription role="alert">We couldn't load Postman. Check your connection and try again.</AlertDescription>
              </Alert>
              <Button type="button" className="justify-self-start" autoFocus onClick={() => setAttempt((a) => a + 1)}>
                Try again
              </Button>
            </PaperCard>
          </div>
        </main>
        <Footer compact />
      </div>
    );
  }
  if (!signedIn) return <p role="status" className="px-6 py-8 text-muted-foreground">{slow ? 'Loading…' : ''}</p>;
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
  const first = useRef<HTMLButtonElement>(null);
  // The warning kind the officer closed with OK; it stays closed until the kind changes.
  const [dismissed, setDismissed] = useState<string | null>(null);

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
    if (times && now >= Math.min(times.idleExpiresAt, times.absoluteExpiresAt)) {
      forgetTestAddresses(); // D-122 (9)
      location.assign(loginUrl(signOutReason(now)));
    }
  }, [times, now]);

  useEffect(() => {
    if (!kind) setDismissed(null);
  }, [kind]);
  const open = !!kind && dismissed !== kind;

  // Radix returns focus to where it was when the dialog closes (J13).
  const close = () => {
    setError('');
    setDismissed(kind);
  };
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
    forgetTestAddresses();
    location.assign('/login?reason=signed_out');
  };

  const at = times ? `${clock(kind === 'absolute' ? times.absoluteExpiresAt : times.idleExpiresAt)} SGT` : ''; // D-136 (2)
  return (
    <AlertDialog open={open}>
      <AlertDialogContent
        // Focus starts on the first button (J13); Escape counts as "Stay signed in", and the
        // 12-hour warning has nothing to extend, so there Escape is OK.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          first.current?.focus();
        }}
        onEscapeKeyDown={(e) => {
          e.preventDefault();
          if (kind === 'idle') void stay();
          else close();
        }}
      >
        {kind === 'absolute' ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>You'll need to sign in again soon</AlertDialogTitle>
              <AlertDialogDescription>For your security, sessions last 12 hours. You'll be signed out at {at}. Your drafts are saved.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button ref={first} type="button" size="lg" onClick={close}>
                OK
              </Button>
            </AlertDialogFooter>
          </>
        ) : (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>You'll be signed out soon</AlertDialogTitle>
              <AlertDialogDescription>
                For your security, you'll be signed out at {at} because you haven't used Postman for a while. Your drafts are saved.
              </AlertDialogDescription>
            </AlertDialogHeader>
            {error && (
              <p role="alert" className="text-sm font-semibold text-danger">
                {error}
              </p>
            )}
            <AlertDialogFooter>
              <Button ref={first} type="button" size="lg" onClick={() => void stay()}>
                Stay signed in
              </Button>
              <Button type="button" variant="outline" size="lg" onClick={() => void signOut()}>
                Sign out
              </Button>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
