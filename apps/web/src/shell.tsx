import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { api, type LoginNotice } from './api.js';
import { SignedInContext } from './auth/RequireSession.js';
import { clearStoredDrafts } from './campaigns/useDraftSave.js';
import { Footer } from './Footer.js';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// The app shell in the Postmark look (visual-design.md §1, §6, V-6, V-7): masthead and a centred
// column on signed-out pages; an app bar with top navigation on signed-in pages. Accessibility
// baseline (accessibility.md): lang="en" in index.html, a title per page, "Skip to main content"
// first in tab order (2.4.1), the focus ring from globals.css (2.4.7).

/** The stamp mark (§1 Logo): decorative next to the wordmark; only on paper or card. */
export function Mark({ height = 32 }: { height?: number }) {
  return (
    <svg width={(height * 56) / 40} height={height} viewBox="0 0 56 40" aria-hidden="true" focusable="false">
      <rect x="3" y="6" width="26" height="30" rx="1" fill="#c8402a" />
      <rect x="3" y="6" width="26" height="30" rx="1" fill="none" stroke="#f6f1e7" strokeWidth="3" strokeDasharray="0 4.35" strokeLinecap="round" />
      <path d="M9 15h14v11H9z" fill="none" stroke="#fffcf6" strokeWidth="2" strokeLinejoin="round" />
      <path d="m9 15 7 6 7-6" fill="none" stroke="#fffcf6" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="31" cy="15" r="10" fill="none" stroke="#1f2f5c" strokeWidth="2.5" />
      <path
        d="M43 10c2-1.6 4 1.6 6 0s4 1.6 6 0M43 15c2-1.6 4 1.6 6 0s4 1.6 6 0M43 20c2-1.6 4 1.6 6 0s4 1.6 6 0"
        fill="none"
        stroke="#1f2f5c"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Wordmark({ to, height, className }: { to: string; height: number; className?: string }) {
  return (
    <Link to={to} className={cn('inline-flex items-center gap-2 font-display text-[1.375rem] font-semibold tracking-[-0.01em] text-foreground no-underline', className)}>
      <Mark height={height} />
      Postwoman
    </Link>
  );
}

/** gov.sg masthead (§7): signed-out pages only (V-6). */
function Masthead() {
  return (
    <header className="bg-[#f0f0f0] px-4 py-1 text-[0.8125rem] text-[#333]">
      <details>
        <summary className="flex cursor-pointer list-none items-center gap-2">
          <span className="inline-block size-3.5 rounded-xs bg-[#db0000]" aria-hidden="true" />A Singapore Government Agency Website{' '}
          <span className="underline underline-offset-3">How to identify</span>
        </summary>
        <p className="mt-1 mb-1 max-w-prose">
          Official website links end with .gov.sg. Government agencies communicate via .gov.sg websites (e.g. go.gov.sg/open).
        </p>
      </details>
    </header>
  );
}

/** App bar for signed-in pages (§6, V-7): not sticky (2.4.11). */
function AppBar({ email }: { email: string }) {
  const [error, setError] = useState('');
  const signOut = async (path: string, notice: LoginNotice) => {
    try {
      await api('POST', path);
      clearStoredDrafts(); // no draft text stays in this tab after sign-out (SA I7)
      location.assign(`/login?reason=${notice}`);
    } catch {
      setError("We couldn't sign you out. Try again.");
    }
  };
  return (
    <header className="border-b border-border bg-background">
      <div className="flex min-h-16 flex-wrap items-center gap-x-8 gap-y-2 px-6 py-2">
        <Wordmark to="/campaigns" height={32} />
        <nav aria-label="Main" className="flex gap-6">
          {/* Current page: ink 700 with a 3 px navy underline, not colour alone (1.4.1, V-7). */}
          <NavLink
            to="/campaigns"
            end
            className="py-2 font-medium text-muted-foreground no-underline decoration-1 underline-offset-8 hover:text-foreground hover:underline aria-[current=page]:font-bold aria-[current=page]:text-foreground aria-[current=page]:underline aria-[current=page]:decoration-primary aria-[current=page]:decoration-[3px]"
          >
            Campaigns
          </NavLink>
        </nav>
        <div className="ml-auto flex flex-wrap items-center gap-1 text-sm">
          <span className="mr-2 text-muted-foreground">{email}</span>
          <Button variant="ghost" size="sm" type="button" onClick={() => void signOut('/api/auth/logout', 'signed_out')}>
            Sign out
          </Button>
          <Button variant="ghost" size="sm" type="button" onClick={() => void signOut('/api/auth/logout-everywhere', 'signed_out_all')}>
            Sign out everywhere
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="px-6 pb-2 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </header>
  );
}

/** The page's h1. After sign-in, create or a step change it takes focus (J13, J1, 2.4.3). */
export function PageHeading({ children, className }: { children: ReactNode; className?: string }) {
  const h1 = useRef<HTMLHeadingElement>(null);
  const { state } = useLocation() as { state: { focusH1?: boolean } | null };
  useEffect(() => {
    if (state?.focusH1) h1.current?.focus();
  }, [state]);
  return (
    <h1 ref={h1} tabIndex={-1} className={cn('text-[1.875rem] leading-[2.375rem] sm:text-[2.25rem] sm:leading-[2.75rem]', className)}>
      {children}
    </h1>
  );
}

/**
 * `title` goes in the browser tab ("<title> · Postwoman"); `heading` is the h1 if it differs
 * (null: the page renders its own PageHeading); `before` sits above the heading; `action` is the
 * page's one primary action, right of the heading (§6); `aside` is a column beside the heading
 * and content (the campaign stepper).
 */
export function Page({
  title,
  heading = title,
  before,
  action,
  aside,
  children,
}: {
  title: string;
  heading?: string | null;
  before?: ReactNode;
  action?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const signedIn = useContext(SignedInContext);
  const head = heading !== null && (
    <div className={cn('flex flex-wrap items-end justify-between gap-4', aside ? 'mb-7' : 'mb-6')}>
      <PageHeading className={aside ? 'text-[1.75rem] leading-9 sm:text-[1.75rem] sm:leading-9' : undefined}>{heading}</PageHeading>
      {action}
    </div>
  );
  return (
    <>
      <title>{`${title} · Postwoman`}</title>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      {signedIn ? <AppBar email={signedIn.user.email} /> : <Masthead />}
      <main id="main" tabIndex={-1}>
        {signedIn ? (
          <div className="mx-auto max-w-[72rem] px-6 pt-8 pb-16">
            {before}
            {aside ? (
              <div className="grid gap-8 lg:grid-cols-[13rem_1fr]">
                {aside}
                <div className="max-w-[54rem] min-w-0">
                  {head}
                  {children}
                </div>
              </div>
            ) : (
              <>
                {head}
                {children}
              </>
            )}
          </div>
        ) : (
          // Signed-out pages: one centred column, 28 rem, with the logo on top (§6).
          <div className="flex flex-col items-center px-4 py-12">
            <Wordmark to="/login" height={40} className="mb-8 text-[1.625rem]" />
            <div className="w-full max-w-[28rem]">
              {head}
              {children}
            </div>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
