import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { api } from './api.js';
import { SignedInContext } from './auth/RequireSession.js';
import { forgetTestAddresses } from './campaigns/testAddresses.js';
import { clearStoredDrafts } from './campaigns/useDraftSave.js';
import { Footer, GuideLink } from './Footer.js';
import { BuildingIcon, ChevronDownIcon, InfoIcon, LockIcon, SquareArrowOutUpRightIcon } from 'lucide-react';
import { useSiteLinks } from './contact.js';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// The app shell in Envelope (DESIGN.md Shell, V-6, V-7): masthead and a centred column on signed-out
// pages; a top bar on the paper with one destination on signed-in pages. Accessibility
// baseline (accessibility.md): lang="en" in index.html, a title per page, "Skip to main content"
// first in tab order (2.4.1), the focus ring from globals.css (2.4.7).

/** The page column (DESIGN.md Layout): max 1440 px, gutter 48 px, 24 px under 60rem, 16 px under 40rem. */
export const COLUMN = 'mx-auto w-full max-w-[90rem] px-12 max-[60rem]:px-6 max-sm:px-4';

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

export function Wordmark({ to, height, className }: { to: string; height: number; className?: string }) {
  return (
    <Link to={to} className={cn('inline-flex items-center gap-2 text-section font-bold tracking-[-0.03em] text-foreground no-underline', className)}>
      <Mark height={height} />
      Postman
    </Link>
  );
}

/** The Singapore crest: paths from legacy/frontend/src/assets/img/sg-crest.svg, in the gov.sg masthead
 *  red that one.gov.sg uses (D-077). Decorative: the masthead text says it. */
function Crest() {
  return (
    <svg width="16" height="16" viewBox="0 0 32 32" aria-hidden="true" focusable="false" fill="#db0000">
      <path d="M5.896 11.185c0 0-0.949 1.341 0.294 3.075 0 0 0.196-0.883 2.159-0.883h2.356c2.225 0 3.893-2.126 2.846-4.319 0 0 1.57 0.164 2.095-0.818 0.523-0.981-0.033-1.374-0.818-1.374h-3.959c0 0.704-1.341 0.802-1.341 0h-2.225c0 0-1.669 0-1.701 1.407 0 0 0.377-0.229 0.752-0.261v0.375c0 0-0.458 0.082-0.671 0.197-0.212 0.114-0.523 0.425-0.228 1.227 0.294 0.801 0.409 1.079 0.409 1.079s0.475-0.41 1.244-0.41h0.9c1.602 0 1.308 1.554-0.295 1.554s-1.815-0.85-1.815-0.85z" />
      <path d="M14.255 9.566c0 0 0.54 0.033 0.932-0.31 0 0 3.55 2.765-1.717 8.326-5.268 5.562-1.195 9.162-1.195 9.162s-0.948 0.915-0.409 2.699c0 0-2.191-1.237-3.867-3.338-2.422-3.036-3.902-7.681 2.749-11.386 0 0 4.389-2.208 3.506-5.153z" />
      <path d="M8.829 6.343c0 0 0.709-1.265 2.355-1.265 1.298 0 1.594-0.666 1.594-0.666s0.566-1.079 3.424-1.079c2.619 0 4.384 0.873 5.812 2.039 0 0-3.85-2.388-7.645 0.971h-5.54z" />
      <path d="M24.839 14.348c-0.109-3.948-3.163-8.179-9.728-7.939 6.413-5.431 17.537 6.695 8.375 13.066 0 0 1.533-2.186 1.353-5.126z" />
      <path d="M16.093 6.845c8.005-0.24 10.863 9.357 5.693 13.676l-5.191 2.509c0 0-0.676-2.181 1.833-4.734 2.509-2.551 4.929-7.328-2.006-10.469 0 0 0.131-0.654-0.327-0.981z" />
      <path d="M15.678 9.004c0 0 0.393-0.371 0.524-0.676 5.954 2.486 5.017 6.697 1.461 10.23-2.181 2.246-1.505 4.668-1.505 4.668s-2.66 1.657-3.577 3.097c0 0-3.852-3.28 1.483-8.724 5.235-5.344 1.614-8.594 1.614-8.594z" />
    </svg>
  );
}

/** gov.sg masthead as on one.gov.sg (§7, D-077): signed-out pages only (V-6). Only "How to identify"
 *  is the control; the panel opens below the bar. Copy from legacy/frontend/src/components/landing/banner/Banner.tsx. */
export function Masthead() {
  const [open, setOpen] = useState(false);
  // Never on the demo: on an up.railway.app address it would claim an official gov.sg site (D-220 (2), UX-75 §1).
  if (useSiteLinks().demo) return null;
  return (
    <header className="bg-[#f0f0f0] text-[0.8125rem] text-[#333]">
      {/* The grey runs full width; the content sits in the body's and footer's column (D-080). */}
      <div className={COLUMN}>
        <div className="flex flex-wrap items-center gap-x-2 py-1">
          <span className="inline-flex items-center gap-2">
            <Crest />
            A Singapore Government Agency Website
          </span>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="masthead-panel"
            onClick={() => setOpen(!open)}
            className="inline-flex min-h-6 cursor-pointer items-center gap-0.5 text-primary underline underline-offset-3"
          >
            How to identify
            <ChevronDownIcon aria-hidden="true" className={cn('size-3.5', open && 'rotate-180')} />
          </button>
        </div>
        <div id="masthead-panel" hidden={!open} className="grid gap-4 pt-2 pb-4 sm:grid-cols-2 sm:gap-8">
          <div className="flex gap-2">
            <BuildingIcon aria-hidden="true" className="size-5 shrink-0 text-[#555]" />
            <div>
              <p className="font-semibold">Official website links end with .gov.sg</p>
              <p className="mt-1 text-sm text-[#555]">
                Government agencies communicate via <strong>.gov.sg</strong> websites (e.g. go.gov.sg/open).{' '}
                {/* A new tab, as on one.gov.sg, so a citizen on unsubscribe keeps the page (D-077). */}
                <a
                  href="https://www.gov.sg/trusted-sites#govsites"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-primary underline underline-offset-3"
                >
                  Trusted websites<span className="sr-only"> (opens in a new tab)</span>
                  <SquareArrowOutUpRightIcon aria-hidden="true" className="size-3.5" />
                </a>
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <LockIcon aria-hidden="true" className="size-5 shrink-0 text-[#555]" />
            <div>
              <p className="font-semibold">Secure websites use HTTPS</p>
              <p className="mt-1 text-sm text-[#555]">
                Look for a lock or <strong>https://</strong> as an added precaution. Share sensitive information only on official, secure websites.
              </p>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

/** The tab title; the demo puts "Demo" first, so a cut-off tab still shows it (UX-75 §1). */
export function Title({ children }: { children: string }) {
  return <title>{useSiteLinks().demo ? `Demo · ${children}` : children}</title>;
}

/**
 * The demo notice on every page (S-163, UX-75 §1, D-220 (1)): first after the skip link, in normal flow, never dismissed.
 * A labelled region, not a second banner landmark and not a live region, so it isn't announced on every route.
 * `inbox`: the way a signed-in officer reaches the demo inbox (not shown on the inbox itself).
 */
export function DemoBanner({ inbox = false }: { inbox?: boolean }) {
  const { pathname } = useLocation();
  if (!useSiteLinks().demo) return null;
  return (
    <section aria-label="Demo notice" className="border-b border-primary bg-accent text-sm text-foreground">
      <div className={cn(COLUMN, 'flex items-start gap-2 py-2')}>
        <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
        <p className="m-0">
          <span className="mr-2 inline-block rounded-full bg-primary px-2 text-xs font-semibold text-primary-foreground">Demo</span>{' '}
          This is not the real Postman. No email is sent, and all data is wiped every night at 3:00 am SGT.
          {inbox && !pathname.startsWith('/demo/inbox') && (
            <>
              {' '}
              <Link to="/demo/inbox" className="text-primary underline underline-offset-3">
                Open the demo inbox
              </Link>
            </>
          )}
        </p>
      </div>
    </section>
  );
}

// The current page's 2 px underline is a border, not a shadow, so forced colours keep it (1.4.1, UX-65). Only the
// current link has one: forced colours would paint a transparent border on every link.
const NAV =
  'py-2 text-muted-foreground no-underline transition-colors duration-(--dur-micro) hover:text-foreground aria-[current=page]:border-b-2 aria-[current=page]:border-primary aria-[current=page]:pb-1.5 aria-[current=page]:text-foreground';

/** Top bar for signed-in pages (DESIGN.md Shell, V-7): on the paper, 56 px, not sticky (2.4.11). */
function AppBar({ email }: { email: string }) {
  const [error, setError] = useState('');
  // Ends this session only (D-076).
  const signOut = async () => {
    try {
      await api('POST', '/api/auth/logout');
      clearStoredDrafts(); // no draft text stays in this tab after sign-out (SA I7)
      forgetTestAddresses(); // nor test addresses on this browser (D-122 (9))
      location.assign('/login?reason=signed_out');
    } catch {
      setError("We couldn't sign you out. Try again.");
    }
  };
  return (
    <header className="border-b border-border">
      {/* Wraps rather than scroll sideways if the bar ever runs out of room at 320 (1.4.10). */}
      <div className={cn(COLUMN, 'flex min-h-14 flex-wrap items-center gap-x-10 max-sm:gap-x-4')}>
        <Wordmark to="/campaigns" height={24} />
        {/* Under 40rem the nav takes its own row under the wordmark and Sign out (envelope app.css, UX-65). */}
        <nav aria-label="Main" className="flex gap-6 max-sm:order-3 max-sm:basis-full">
          {/* Current page, the campaign pages included: ink with a 2 px navy underline, not colour alone (1.4.1, V-7). */}
          <NavLink to="/campaigns" className={NAV}>
            Campaigns
          </NavLink>
          <NavLink to="/lists" className={NAV}>
            Mailing lists
          </NavLink>
          <NavLink to="/settings/api-keys" className={NAV}>
            API keys
          </NavLink>
        </nav>
        <div className="ml-auto flex items-center gap-6 whitespace-nowrap">
          {/* Another site, so beside Sign out rather than in the main nav (UX-73 nav.html). */}
          <GuideLink className="inline-flex min-h-8 items-center font-semibold text-ink-soft underline underline-offset-[0.2em] hover:text-primary" />
          <span className="text-muted-foreground max-sm:hidden">{email}</span>
          <Button variant="link" size="sm" type="button" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className={cn(COLUMN, 'pb-2 text-sm font-semibold text-danger')}>
          {error}
        </p>
      )}
    </header>
  );
}

/**
 * A signed-out page's card (DESIGN.md, D-133 (1)): card paper, a 1 px rule and the compose sheet's 6 px kraft
 * top edge; no flap, no shadow. Its children are spaced 16 px apart.
 */
export function PaperCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'relative grid gap-4 rounded-lg border border-border bg-card px-10 pt-10 pb-6 text-card-foreground max-sm:px-4 max-sm:pt-6 max-sm:pb-4',
        'before:absolute before:inset-x-0 before:top-0 before:h-1.5 before:rounded-t-[5px] before:bg-brand-kraft',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** The page's h1. After sign-in, create or a step change it takes focus (J13, J1, 2.4.3). */
export function PageHeading({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  const h1 = useRef<HTMLHeadingElement>(null);
  const { state } = useLocation() as { state: { focusH1?: boolean } | null };
  useEffect(() => {
    if (state?.focusH1) h1.current?.focus();
  }, [state]);
  return (
    <h1 ref={h1} id={id} tabIndex={-1} className={cn('text-title', className)}>
      {children}
    </h1>
  );
}

/**
 * `title` goes in the browser tab ("<title> · Postwoman"); `heading` is the h1 if it differs
 * (null: the page renders its own PageHeading); `before` sits above the heading; `action` is the
 * page's one primary action, right of the heading.
 */
export function Page({
  title,
  heading = title,
  before,
  action,
  children,
}: {
  title: string;
  heading?: string | null;
  before?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  const signedIn = useContext(SignedInContext);
  const head = heading !== null && (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <PageHeading>{heading}</PageHeading>
      {action}
    </div>
  );
  return (
    // Signed out: the footer sits at the window's foot and the sign-in page fits a laptop screen (D-080).
    <div className={cn(!signedIn && 'grid min-h-dvh grid-rows-[auto_1fr_auto]')}>
      <Title>{`${title} · Postman`}</Title>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <DemoBanner inbox={!!signedIn} />
      {signedIn ? <AppBar email={signedIn.user.email} /> : <Masthead />}
      <main id="main" tabIndex={-1}>
        {signedIn ? (
          <div className={cn(COLUMN, 'pt-6 pb-16')}>
            {before}
            {head}
            {children}
          </div>
        ) : (
          // Signed-out pages: one centred column, 28 rem, with the logo on top (§6), centred between
          // masthead and footer (D-081). min-h, not h: a short window scrolls rather than clipping.
          <div className="flex min-h-full flex-col items-center justify-center px-4 py-4">
            <Wordmark to="/login" height={32} className="mb-6 text-[1.44rem]" />
            <div className="w-full max-w-[28rem]">
              {head}
              {children}
            </div>
          </div>
        )}
      </main>
      <Footer compact={!signedIn} />
    </div>
  );
}
