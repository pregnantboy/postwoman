import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { api, ApiError, clock, safeNext, type SignOutReason } from '../api.js';
import { Page } from '../routes.js';

// Copy and behaviour: docs/rewrite/ux/journeys.md J13 (D-054 (4)-(5)). Error cases follow legacy
// legacy/frontend/src/components/login/login-input/LoginInput.tsx and
// legacy/backend/src/core/services/auth.service.ts; the wording is J13's.

const NOTICES: Record<SignOutReason, string> = {
  idle: "You were signed out because you hadn't used Postwoman for 30 minutes. Your drafts are saved. Sign in to carry on.",
  absolute: 'You were signed out because sessions last 12 hours. Your drafts are saved. Sign in to carry on.',
  other: 'You were signed out. Sign in to carry on.',
};
const CODE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isGovSg = (email: string) => {
  const domain = email.slice(email.lastIndexOf('@') + 1).toLowerCase();
  return domain === 'gov.sg' || domain.endsWith('.gov.sg');
};

function serverMessage(err: unknown, supportEmail: string): ReactNode {
  if (err instanceof ApiError) {
    const { code, triesLeft, retryAfterSeconds } = err.body;
    if (code === 'invalid_email') return 'Enter an email address in the format name@agency.gov.sg.';
    if (code === 'not_gov_sg') return 'Use your .gov.sg work email. Postwoman is only for public officers.';
    if (code === 'otp_wrong') return `That code didn't work. You have ${triesLeft} more ${triesLeft === 1 ? 'try' : 'tries'}.`;
    if (code === 'otp_expired') return 'This code has expired or been tried too many times. Ask for a new code.';
    if (code === 'rate_limited') return `Too many tries. Try again after ${clock(Date.now() + (retryAfterSeconds ?? 60) * 1000)}.`;
  }
  return (
    <>
      We couldn't send the code. Try again in a few minutes. If it keeps happening, <a href={`mailto:${supportEmail}`}>contact us</a>.
    </>
  );
}

function Field(props: { id: string; label: string; hint: ReactNode; error: ReactNode; input: React.InputHTMLAttributes<HTMLInputElement>; inputRef: React.Ref<HTMLInputElement> }) {
  const { id, label, hint, error, input, inputRef } = props;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <p id={`${id}-hint`} className="hint">{hint}</p>
      <input id={id} ref={inputRef} aria-invalid={error ? true : undefined} aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`} {...input} />
      {error && (
        <p id={`${id}-error`} className="error" role="alert">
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
  const reason = params.get('reason') as SignOutReason | null;
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<ReactNode>(null);
  const [busy, setBusy] = useState(false);
  const [expiresAt, setExpiresAt] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [status, setStatus] = useState('');
  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);
  // "contact us" is a mailto until a Contact page exists (team-lead ruling); address from api config.
  const [supportEmail, setSupportEmail] = useState('');
  useEffect(() => {
    void api<{ supportEmail: string }>('GET', '/api/auth/config', undefined, { on401: 'throw' }).then((c) => setSupportEmail(c.supportEmail), () => undefined);
  }, []);

  // No autofocus on first load, except the sign-out notice, so it is read first (J13).
  const [focusField, setFocusField] = useState<'email' | 'code' | null>(null);
  useEffect(() => noticeRef.current?.focus(), []);
  useEffect(() => {
    if (focusField) (focusField === 'code' ? codeRef : emailRef).current?.focus();
  }, [focusField, step]);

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

  const sendCode = async (resend: boolean) => {
    setBusy(true);
    try {
      const sent = await api<{ email: string; expiresAt: number; resendAfterSeconds: number }>('POST', '/api/auth/otp', { email }, { on401: 'throw' });
      setEmail(sent.email);
      setExpiresAt(sent.expiresAt);
      setResendAt(Date.now() + sent.resendAfterSeconds * 1000);
      setNow(Date.now());
      setCode('');
      setError(null);
      setStatus(resend ? `We sent a new code to ${sent.email}. The earlier code no longer works.` : '');
      setStep('code');
      setFocusField('code');
    } catch (err) {
      // The earlier code still works while the resend wait runs, so go to (or stay on) the code step.
      if (err instanceof ApiError && err.body.code === 'otp_resend_wait') {
        setResendAt(Date.now() + (err.body.retryAfterSeconds ?? 30) * 1000);
        setNow(Date.now());
        setError(null);
        setStep('code');
        setFocusField('code');
      } else {
        setError(serverMessage(err, supportEmail));
        (step === 'code' ? codeRef : emailRef).current?.focus();
      }
    } finally {
      setBusy(false);
    }
  };

  const submitEmail = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const value = email.trim();
    const problem = !value
      ? 'Enter your email address.'
      : !EMAIL.test(value)
        ? 'Enter an email address in the format name@agency.gov.sg.'
        : !isGovSg(value)
          ? 'Use your .gov.sg work email. Postwoman is only for public officers.'
          : null;
    if (problem) {
      setError(problem);
      emailRef.current?.focus();
      return;
    }
    void sendCode(false);
  };

  const submitCode = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const otp = code.replace(/\s/g, '').toUpperCase();
    if (!otp || !CODE.test(otp)) {
      setError(otp ? 'The code has 8 letters and numbers. Check your email and try again.' : 'Enter the code from your email.');
      codeRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      await api('POST', '/api/auth/login', { email, otp }, { on401: 'throw' });
      navigate(safeNext(params.get('next')), { replace: true, state: { focusH1: true } });
    } catch (err) {
      setError(serverMessage(err, supportEmail));
      codeRef.current?.focus();
      setBusy(false);
    }
  };

  const notice = reason && NOTICES[reason] && (
    <p className="notice" tabIndex={-1} ref={noticeRef}>
      {NOTICES[reason]}
    </p>
  );
  const live = (
    <p className="visually-hidden" role="status">
      {status}
    </p>
  );

  if (step === 'email') {
    return (
      <Page title="Sign in">
        {notice}
        {live}
        <form noValidate onSubmit={submitEmail}>
          <Field
            id="email"
            label="Email address"
            hint="Your .gov.sg email, for example name@agency.gov.sg"
            error={error}
            inputRef={emailRef}
            input={{ type: 'email', autoComplete: 'email', value: email, onChange: (e) => setEmail(e.target.value) }}
          />
          <Submit busy={busy} label="Get code" busyLabel="Sending code…" />
        </form>
      </Page>
    );
  }
  return (
    <Page title="Check your email">
      {live}
      <form noValidate onSubmit={submitCode}>
        <Field
          id="code"
          label="Code"
          hint={`We sent an 8-character code to ${email}. It works until ${clock(expiresAt)}.`}
          error={error}
          inputRef={codeRef}
          input={{ type: 'text', autoComplete: 'one-time-code', autoCapitalize: 'characters', spellCheck: false, value: code, onChange: (e) => setCode(e.target.value) }}
        />
        <Submit busy={busy} label="Sign in" busyLabel="Signing in…" />
      </form>
      <p>
        <button type="button" aria-disabled={wait > 0 || busy || undefined} onClick={() => wait === 0 && !busy && void sendCode(true)}>
          Resend code
        </button>{' '}
        {wait > 0 && <span>You can ask for a new code in {wait} s</span>}
      </p>
      <p>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setStatus('');
            setStep('email');
            setFocusField('email');
          }}
        >
          Use a different email
        </button>
      </p>
    </Page>
  );
}
