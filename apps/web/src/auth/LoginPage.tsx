import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { InfoIcon } from 'lucide-react';
import { Field } from '@/components/field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { api, ApiError, clock, safeNext, toLocal, type LoginNotice } from '../api.js';
import { useSiteLinks } from '../contact.js';
import { STAMPS } from '../campaigns/CampaignStamp.js';
import { Page, PageHeading, Wordmark } from '../shell.js';
import { forgetTestAddresses } from '../campaigns/testAddresses.js';

// Copy and behaviour: docs/rewrite/ux/journeys.md J13 (D-054 (4)-(5), D-058). Error cases follow
// legacy legacy/frontend/src/components/login/login-input/LoginInput.tsx and
// legacy/backend/src/core/services/auth.service.ts; the wording is J13's.

const NOTICES: Record<LoginNotice, string> = {
  // D-156 copy cut (UX-68): the page itself says what to do next.
  idle: 'Signed out after 30 minutes without use. Your drafts are saved.',
  absolute: 'Signed out: sessions last 12 hours. Your drafts are saved.',
  other: 'You were signed out.',
  signed_out: "You've signed out.",
};
// The demo (S-163, UX-75 §2): the nightly reset ends every session, so "other" says why.
const DEMO_OTHER = 'You were signed out. The demo wipes all data and sign-ins every night at 3:00 am SGT.';
/** The demo's code, in the status line: mono, spaced, one selectable word, so 0 and O read apart (UX-75 §2). */
const DemoCode = ({ code }: { code: string }) => <strong className="font-mono tracking-[0.2em] select-all">{code}</strong>;
/** Every time an officer sees says SGT (DESIGN.md, D-136 (2)). */
const sgt = (ms: number) => `${clock(ms)} SGT`;
const CODE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isGovSg = (email: string) => {
  const domain = email.slice(email.lastIndexOf('@') + 1).toLowerCase();
  return domain === 'gov.sg' || domain.endsWith('.gov.sg');
};

/** J13 copy for a server answer; anything unknown gets the failure copy for that action. */
function serverMessage(err: unknown, action: 'send' | 'signIn', contactUrl: string): ReactNode {
  if (err instanceof ApiError) {
    const { code, triesLeft, retryAfterSeconds } = err.body;
    if (code === 'invalid_email') return 'Enter an email address in the format name@agency.gov.sg.';
    if (code === 'not_gov_sg') return 'Use your .gov.sg work email. Postman is only for public officers.';
    if (code === 'otp_wrong') return `That code didn't work. You have ${triesLeft} more ${triesLeft === 1 ? 'try' : 'tries'}.`;
    if (code === 'otp_expired') return 'This code has expired or been tried too many times. Ask for a new code.';
    if (code === 'rate_limited') return `Too many tries. Try again after ${sgt(Date.now() + (retryAfterSeconds ?? 60) * 1000)}.`;
  }
  // These two can repeat, and a locked-out officer has no other way forward, so they keep the contact link (D-156 addendum).
  const contact = contactUrl ? <a href={contactUrl}>contact us</a> : 'contact us';
  return (
    <>
      {action === 'send' ? "We couldn't send the code." : "We couldn't sign you in."} Try again in a few minutes. If it keeps happening, {contact}.
    </>
  );
}

/** Busy buttons stay focusable: aria-disabled, and clicks are ignored (J13); the label and a spinner say why. */
function Submit({ busy, label, busyLabel }: { busy: boolean; label: string; busyLabel: string }) {
  return (
    <Button type="submit" size="lg" className="w-full" aria-disabled={busy || undefined}>
      {busy && <Spinner />}
      {busy ? busyLabel : label}
    </Button>
  );
}


export function LoginPage() {
  const { contactUrl, demo } = useSiteLinks();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const notice = params.get('reason') as LoginNotice | null;
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<ReactNode>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [sending, setSending] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  // One live region for both steps (J13): resend and already-sent lines show; the end of the wait is only heard.
  const [status, setStatus] = useState<{ text: ReactNode; shown: boolean }>({ text: '', shown: false });
  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);

  // No autofocus on first load, except a sign-out notice, so it is read first (J13). `focus` is a
  // counter, so asking for the same field twice (after a resend) still moves focus there.
  const [focus, setFocus] = useState<{ field: 'email' | 'code'; n: number } | null>(null);
  const focusOn = (field: 'email' | 'code') => setFocus((f) => ({ field, n: (f?.n ?? 0) + 1 }));
  useEffect(() => noticeRef.current?.focus(), []);
  useEffect(() => {
    if (focus) (focus.field === 'code' ? codeRef : emailRef).current?.focus();
  }, [focus]);

  const fail = (message: ReactNode, field: 'email' | 'code') => {
    setError(message);
    setErrorKey((k) => k + 1);
    focusOn(field);
  };

  // Resend countdown: ticks visibly, announced only when it ends (J13).
  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));
  useEffect(() => {
    if (!resendAt || Date.now() >= resendAt) return;
    const t = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= resendAt) {
        // The demo's code sits in this line and stays valid, so it stays on screen; the end of the wait is added for
        // screen readers only (S-163, UX-75 §2). Elsewhere the line holds nothing that must stay.
        setStatus((s) =>
          demo && s.shown && s.text
            ? { text: <>{s.text} <span className="sr-only">You can now ask for a new code.</span></>, shown: true }
            : { text: 'You can now ask for a new code.', shown: false },
        );
        clearInterval(t);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [resendAt, demo]);

  // The demo shows the code here, in the one status line, instead of emailing it (S-163, UX-75 §2).
  // Asked for at each send, and fetched once the demo flag is known: the landing page's handover sends before
  // /api/auth/config has answered, and a send made then would otherwise never show its code (S-163).
  const [demoCodeFor, setDemoCodeFor] = useState<{ address: string; kind: 'new' | 'resent' | 'already' } | null>(null);
  useEffect(() => {
    if (!demo || !demoCodeFor) return;
    setDemoCodeFor(null);
    void showDemoCode(demoCodeFor.address, demoCodeFor.kind);
  }, [demo, demoCodeFor]);

  const showDemoCode = async (address: string, kind: 'new' | 'resent' | 'already') => {
    setStatus({ text: 'Getting your demo code…', shown: true });
    try {
      const { code: demoCode } = await api<{ code: string }>('GET', `/api/demo/otp?email=${encodeURIComponent(address)}`, undefined, { on401: 'throw' });
      const shown = <DemoCode code={demoCode} />;
      setStatus({
        text:
          kind === 'resent' ? (
            <>Your new demo code is {shown}. The earlier code no longer works.</>
          ) : kind === 'already' ? (
            <>We already sent you a code. Your demo code is {shown}.</>
          ) : (
            <>Your demo code is {shown}.</>
          ),
        shown: true,
      });
    } catch (err) {
      const limited = err instanceof ApiError && err.body.code === 'rate_limited';
      setStatus({
        text: limited
          ? `We couldn't get your demo code: too many tries. Try again after ${sgt(Date.now() + (err.body.retryAfterSeconds ?? 60) * 1000)}.`
          : "We couldn't get your demo code. Use Resend code in a minute.",
        shown: true,
      });
    }
  };

  const sendCode = async (address: string, resend: boolean) => {
    setSending(true);
    setError(null); // the earlier answer isn't this request's (D-138 (1))
    try {
      const sent = await api<{ email: string; expiresAt: number; resendAfterSeconds: number }>('POST', '/api/auth/otp', { email: address }, { on401: 'throw' });
      setEmail(sent.email);
      setExpiresAt(toLocal(sent.expiresAt));
      setResendAt(Date.now() + sent.resendAfterSeconds * 1000);
      setNow(Date.now());
      setCode('');
      setError(null);
      setStatus({ text: resend ? `We sent a new code to ${sent.email}. The earlier code no longer works.` : '', shown: resend });
      setStep('code');
      focusOn('code');
      setDemoCodeFor({ address: sent.email, kind: resend ? 'resent' : 'new' });
    } catch (err) {
      // No new email went out and the earlier code still works (J13 "Code already sent").
      if (err instanceof ApiError && err.body.code === 'otp_resend_wait') {
        setResendAt(Date.now() + (err.body.retryAfterSeconds ?? 30) * 1000);
        setExpiresAt(err.body.expiresAt ? toLocal(err.body.expiresAt) : null);
        setNow(Date.now());
        setError(null);
        // The code hint below names the address, so the note doesn't repeat it (UX-65).
        setStatus({ text: 'We already sent you a code. Use that one.', shown: true });
        setStep('code');
        focusOn('code');
        setDemoCodeFor({ address, kind: 'already' });
      } else {
        fail(serverMessage(err, 'send', contactUrl), step === 'code' ? 'code' : 'email');
      }
    } finally {
      setSending(false);
    }
  };

  const startWith = (address: string) => {
    const value = address.trim();
    const problem = !value
      ? 'Enter your email address.'
      : !EMAIL.test(value)
        ? 'Enter an email address in the format name@agency.gov.sg.'
        : !isGovSg(value)
          ? 'Use your .gov.sg work email. Postman is only for public officers.'
          : null;
    if (problem) return fail(problem, 'email');
    void sendCode(value, false);
  };
  const submitEmail = (e: FormEvent) => {
    e.preventDefault();
    if (!sending) startWith(email);
  };

  // The landing page's sign-in hands its address over (S-100): the same checks and send as typing it here. The state
  // is dropped at once, so a reload or Back doesn't send another code; the ref keeps a dev double-mount to one send.
  const { state, search } = useLocation();
  const handedOver = useRef(false);
  useEffect(() => {
    const address = (state as { email?: unknown } | null)?.email;
    if (typeof address !== 'string' || handedOver.current) return;
    handedOver.current = true;
    setEmail(address);
    navigate({ search }, { replace: true, state: null });
    startWith(address);
  }, []);

  const submitCode = async (e: FormEvent) => {
    e.preventDefault();
    if (signingIn || sending) return;
    const otp = code.replace(/\s/g, '').toUpperCase();
    if (!CODE.test(otp)) {
      return fail(otp ? 'The code has 8 letters and numbers.' : 'Enter the code from your email.', 'code');
    }
    setSigningIn(true);
    setError(null);
    try {
      await api('POST', '/api/auth/login', { email, otp }, { on401: 'throw' });
      // A session that ended without Sign out (closed tab, expired) leaves no addresses for the next officer.
      forgetTestAddresses();
      navigate(safeNext(params.get('next')), { replace: true, state: { focusH1: true } });
    } catch (err) {
      fail(serverMessage(err, 'signIn', contactUrl), 'code');
      setSigningIn(false);
    }
  };

  const noticeText = notice && (demo && notice === 'other' ? DEMO_OTHER : NOTICES[notice]);
  // In the demo the code field is also described by the status line, so tabbing back to it reads the code again.
  const fieldAria = (id: string) => ({
    'aria-invalid': error ? true : undefined,
    'aria-describedby': `${id}-hint${error ? ` ${id}-error` : ''}${demo && id === 'code' ? ' login-status' : ''}`,
  });
  const codeTitle = demo ? 'Enter your code' : 'Check your email';
  const resendBlocked = wait > 0 || sending;
  const onEmail = step === 'email';

  // One tree for both steps, so the live region stays mounted when the step changes and its text is heard.
  return (
    <Page title={onEmail ? 'Sign in' : codeTitle} bare>
      <div className="signin">
        <div className="signin__form">
          <Wordmark to="/login" className="logo mb-2" />
          {onEmail && noticeText && (
            // Focused on arrival so it is read first (J13); the ring wraps the whole note.
            <Alert role="region" aria-label="Signed out" tabIndex={-1} ref={noticeRef}>
              <InfoIcon aria-hidden="true" />
              <AlertDescription>{noticeText}</AlertDescription>
            </Alert>
          )}
          <form className="grid gap-4" noValidate onSubmit={onEmail ? submitEmail : submitCode}>
            <PageHeading className="text-hero">{onEmail ? 'Sign in' : codeTitle}</PageHeading>
            <p id="login-status" role="status" className={cn(status.shown && status.text ? 'grid grid-cols-[16px_minmax(0,1fr)] gap-2 text-sm text-ink-soft' : 'sr-only')}>
              {status.shown && status.text && <InfoIcon className="mt-0.5 size-4 text-primary" aria-hidden="true" />}
              <span>{status.text}</span>
            </p>
            {onEmail ? (
              <>
                <Field
                  id="email"
                  label="Email address"
                  hint={demo ? 'Use any name at example.gov.sg, for example tan.mei@example.gov.sg. Mail to it lands in the demo inbox.' : 'Your .gov.sg email, for example name@agency.gov.sg'}
                  error={error}
                  errorKey={errorKey}
                  alert
                >
                  <Input id="email" ref={emailRef} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} {...fieldAria('email')} />
                </Field>
                <Submit busy={sending} label="Get code" busyLabel="Sending code…" />
              </>
            ) : (
              <>
                <Field
                  id="code"
                  label="Code"
                  // After a reload the page may not know the expiry; then it says nothing rather than guess.
                  hint={`${demo ? 'No email is sent in the demo. Your code is above.' : `We sent an 8-character code to ${email}.`}${expiresAt ? ` It works until ${sgt(expiresAt)}.` : ''}`}
                  error={error}
                  errorKey={errorKey}
                  alert
                >
                  <Input
                    id="code"
                    ref={codeRef}
                    type="text"
                    autoComplete="one-time-code"
                    autoCapitalize="characters"
                    spellCheck={false}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    // Not forced to capitals: the client and server both compare upper-cased (D-135 (1)).
                    className="text-section font-semibold tracking-[0.2em]"
                    {...fieldAria('code')}
                  />
                </Field>
                <Submit busy={signingIn} label="Sign in" busyLabel="Signing in…" />
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    unavailable={resendBlocked}
                    aria-disabled={resendBlocked || undefined}
                    aria-describedby={wait > 0 ? 'resend-wait' : undefined}
                    onClick={() => !resendBlocked && void sendCode(email, true)}
                  >
                    Resend code
                  </Button>
                  {wait > 0 && (
                    <span id="resend-wait" className="text-muted-foreground">
                      You can ask for a new code in {wait} s
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="justify-self-start"
                  onClick={() => {
                    setError(null);
                    setStatus({ text: '', shown: false });
                    setStep('email');
                    focusOn('email');
                  }}
                >
                  Use a different email
                </Button>
              </>
            )}
          </form>
        </div>
        {/* B's sheet of stamps under the postie's own large one: globals.css "Sign in". */}
        <div aria-hidden="true" className="signin__art">
          <div>
            {[...STAMPS, ...STAMPS, ...STAMPS].map((s, i) => (
              <span key={i} className="stamp" data-stamp={s} />
            ))}
          </div>
        </div>
      </div>
    </Page>
  );
}
