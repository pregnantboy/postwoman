import { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { api, ApiError, clock, safeNext, toLocal, type LoginNotice } from '../api.js';
import { useContactUrl } from '../contact.js';
import { Page } from '../routes.js';

// Copy and behaviour: docs/rewrite/ux/journeys.md J13 (D-054 (4)-(5), D-058). Error cases follow
// legacy legacy/frontend/src/components/login/login-input/LoginInput.tsx and
// legacy/backend/src/core/services/auth.service.ts; the wording is J13's.

const NOTICES: Record<LoginNotice, string> = {
  idle: "You were signed out because you hadn't used Postwoman for 30 minutes. Your drafts are saved. Sign in to carry on.",
  absolute: 'You were signed out because sessions last 12 hours. Your drafts are saved. Sign in to carry on.',
  other: 'You were signed out. Sign in to carry on.',
  signed_out: "You've signed out.",
  signed_out_all: "You've signed out on all your devices.",
};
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
    if (code === 'not_gov_sg') return 'Use your .gov.sg work email. Postwoman is only for public officers.';
    if (code === 'otp_wrong') return `That code didn't work. You have ${triesLeft} more ${triesLeft === 1 ? 'try' : 'tries'}.`;
    if (code === 'otp_expired') return 'This code has expired or been tried too many times. Ask for a new code.';
    if (code === 'rate_limited') return `Too many tries. Try again after ${clock(Date.now() + (retryAfterSeconds ?? 60) * 1000)}.`;
  }
  const contact = contactUrl ? <a href={contactUrl}>contact us</a> : 'contact us';
  return (
    <>
      {action === 'send' ? "We couldn't send the code." : "We couldn't sign you in."} Try again in a few minutes. If it keeps happening, {contact}.
    </>
  );
}

interface FieldProps {
  id: string;
  label: string;
  hint: ReactNode;
  error: ReactNode;
  /** Changes on every failed submit, so the same message is announced again. */
  errorKey: number;
  input: InputHTMLAttributes<HTMLInputElement>;
  inputRef: Ref<HTMLInputElement>;
}

function Field({ id, label, hint, error, errorKey, input, inputRef }: FieldProps) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <p id={`${id}-hint`} className="hint">
        {hint}
      </p>
      <input id={id} ref={inputRef} aria-invalid={error ? true : undefined} aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`} {...input} />
      {error && (
        <p key={errorKey} id={`${id}-error`} className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Busy buttons stay focusable: aria-disabled, and clicks are ignored (J13). */
function Submit({ busy, label, busyLabel }: { busy: boolean; label: string; busyLabel: string }) {
  return (
    <button type="submit" aria-disabled={busy || undefined}>
      {busy ? busyLabel : label}
    </button>
  );
}

export function LoginPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const contactUrl = useContactUrl();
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
  const [status, setStatus] = useState('');
  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);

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
        setStatus('You can now ask for a new code.');
        clearInterval(t);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [resendAt]);

  const sendCode = async (address: string, resend: boolean) => {
    setSending(true);
    try {
      const sent = await api<{ email: string; expiresAt: number; resendAfterSeconds: number }>('POST', '/api/auth/otp', { email: address }, { on401: 'throw' });
      setEmail(sent.email);
      setExpiresAt(toLocal(sent.expiresAt));
      setResendAt(Date.now() + sent.resendAfterSeconds * 1000);
      setNow(Date.now());
      setCode('');
      setError(null);
      setStatus(resend ? `We sent a new code to ${sent.email}. The earlier code no longer works.` : '');
      setStep('code');
      focusOn('code');
    } catch (err) {
      // No new email went out and the earlier code still works (J13 "Code already sent").
      if (err instanceof ApiError && err.body.code === 'otp_resend_wait') {
        setResendAt(Date.now() + (err.body.retryAfterSeconds ?? 30) * 1000);
        setExpiresAt(err.body.expiresAt ? toLocal(err.body.expiresAt) : null);
        setNow(Date.now());
        setError(null);
        setStatus(`We already sent a code to ${address}. Use that code, or ask for a new one when the wait ends.`);
        setStep('code');
        focusOn('code');
      } else {
        fail(serverMessage(err, 'send', contactUrl), step === 'code' ? 'code' : 'email');
      }
    } finally {
      setSending(false);
    }
  };

  const submitEmail = (e: FormEvent) => {
    e.preventDefault();
    if (sending) return;
    const value = email.trim();
    const problem = !value
      ? 'Enter your email address.'
      : !EMAIL.test(value)
        ? 'Enter an email address in the format name@agency.gov.sg.'
        : !isGovSg(value)
          ? 'Use your .gov.sg work email. Postwoman is only for public officers.'
          : null;
    if (problem) return fail(problem, 'email');
    void sendCode(value, false);
  };

  const submitCode = async (e: FormEvent) => {
    e.preventDefault();
    if (signingIn || sending) return;
    const otp = code.replace(/\s/g, '').toUpperCase();
    if (!CODE.test(otp)) {
      return fail(otp ? 'The code has 8 letters and numbers. Check your email and try again.' : 'Enter the code from your email.', 'code');
    }
    setSigningIn(true);
    try {
      await api('POST', '/api/auth/login', { email, otp }, { on401: 'throw' });
      navigate(safeNext(params.get('next')), { replace: true, state: { focusH1: true } });
    } catch (err) {
      fail(serverMessage(err, 'signIn', contactUrl), 'code');
      setSigningIn(false);
    }
  };

  const noticeText = notice && NOTICES[notice];
  const live = (
    <p className="visually-hidden" role="status">
      {status}
    </p>
  );

  if (step === 'email') {
    return (
      <Page title="Sign in">
        {noticeText && (
          <p className="notice" tabIndex={-1} ref={noticeRef}>
            {noticeText}
          </p>
        )}
        {live}
        <form noValidate onSubmit={submitEmail}>
          <Field
            id="email"
            label="Email address"
            hint="Your .gov.sg email, for example name@agency.gov.sg"
            error={error}
            errorKey={errorKey}
            inputRef={emailRef}
            input={{ type: 'email', autoComplete: 'email', value: email, onChange: (e) => setEmail(e.target.value) }}
          />
          <Submit busy={sending} label="Get code" busyLabel="Sending code…" />
        </form>
      </Page>
    );
  }
  const resendBlocked = wait > 0 || sending;
  return (
    <Page title="Check your email">
      {live}
      <form noValidate onSubmit={submitCode}>
        <Field
          id="code"
          label="Code"
          // After a reload the page may not know the expiry; then it says nothing rather than guess.
          hint={`We sent an 8-character code to ${email}.${expiresAt ? ` It works until ${clock(expiresAt)}.` : ''}`}
          error={error}
          errorKey={errorKey}
          inputRef={codeRef}
          input={{ type: 'text', autoComplete: 'one-time-code', autoCapitalize: 'characters', spellCheck: false, value: code, onChange: (e) => setCode(e.target.value) }}
        />
        <Submit busy={signingIn} label="Sign in" busyLabel="Signing in…" />
      </form>
      <p>
        <button
          type="button"
          aria-disabled={resendBlocked || undefined}
          aria-describedby={wait > 0 ? 'resend-wait' : undefined}
          onClick={() => !resendBlocked && void sendCode(email, true)}
        >
          Resend code
        </button>{' '}
        {wait > 0 && <span id="resend-wait">You can ask for a new code in {wait} s</span>}
      </p>
      <p>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setStatus('');
            setStep('email');
            focusOn('email');
          }}
        >
          Use a different email
        </button>
      </p>
    </Page>
  );
}
