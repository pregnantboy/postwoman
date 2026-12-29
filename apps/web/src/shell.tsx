import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { api } from './api.js';
import { SignedInContext } from './auth/RequireSession.js';
import { forgetTestAddresses } from './campaigns/testAddresses.js';
import { clearStoredDrafts } from './campaigns/useDraftSave.js';
import { BuildingIcon, ChevronDownIcon, InfoIcon, LockIcon, SquareArrowOutUpRightIcon } from 'lucide-react';
import { useSiteLinks } from './contact.js';
import { arrive, leave, settle } from './postie/stage.js';
import { warm, type Tab } from './warm.js';
import logo from './assets/logo/logo.svg?url';
import logoWhite from './assets/logo/logo-white.svg?url';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// The app shell in Envelope (DESIGN.md Shell, V-6, V-7): masthead and a centred column on signed-out
// pages; a top bar on the paper with one destination on signed-in pages. Accessibility
// baseline (accessibility.md): lang="en" in index.html, a title per page, "Skip to main content"
// first in tab order (2.4.1), the focus ring from globals.css (2.4.7).

/** The page column (DESIGN.md Layout): max 1440 px, gutter 48 px, 24 px under 60rem, 16 px under 40rem. */
export const COLUMN = 'mx-auto w-full max-w-[90rem] px-12 max-[60rem]:px-6 max-sm:px-4';

/** The logo: "Postman", its o in the postie's cap. The class sets the height: `logo` (globals.css) on
 *  signed-out pages. Dark letters would vanish on a dark
 *  forced-colours page (Windows high contrast), so the white file shows there. */
export function Wordmark({ to, className }: { to: string; className?: string }) {
  return (
    <Link to={to} className={cn('inline-flex', className)}>
      <picture className="contents">
        <source srcSet={logoWhite} media="(forced-colors: active) and (prefers-color-scheme: dark)" />
        <img src={logo} alt="Postman" width={156} height={28} className="h-full w-auto" />
      </picture>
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
  // Never on the demo: on a vercel.app address it would claim an official gov.sg site (D-220 (2), UX-75 §1).
  if (useSiteLinks().demo) return null;
  return (
    <header className="bg-[#f0f0f0] text-[0.8125rem] text-[#333]">
      {/* The grey runs full width; the content sits in the body's column (D-080). */}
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

/** The officer guide (S-101, UX-73 nav.html): a new tab, with the icon and the words saying so. Waits for its URL. */
export function GuideLink({ className }: { className: string }) {
  const { guideUrl } = useSiteLinks();
  if (!guideUrl) return null;
  return (
    <a href={guideUrl} target="_blank" rel="noopener noreferrer" className={`${className} gap-1`}>
      Guide
      <SquareArrowOutUpRightIcon aria-hidden="true" className="size-3.5" />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** A tab in the bar. Pointing at it, focusing it or a click starts getting its page ready (warm.ts). */
function TabLink({ to, children }: { to: Tab; children: string }) {
  const start = () => warm(to);
  return (
    <NavLink to={to} className="tab" onPointerEnter={start} onFocus={start} onClick={start}>
      {children}
    </NavLink>
  );
}

/** Top bar for signed-in pages (DESIGN.md Shell, V-7): on the paper, 56 px, not sticky (2.4.11). */
function AppBar({ email, ruled }: { email: string; ruled: boolean }) {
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
    // No rule above a field: the current tab runs into it.
    <header className={cn(ruled && 'border-b border-border')}>
      {/* Wraps rather than scroll sideways if the bar ever runs out of room at 320 (1.4.10). */}
      <div className={cn(COLUMN, 'flex min-h-14 flex-wrap items-center gap-x-4 max-sm:pt-2 xl:gap-x-10')}>
        {/* Smaller under 22rem, so it shares the row with Guide and Sign out. */}
        <Wordmark to="/campaigns" className="h-7 max-[22rem]:h-6" />
        {/* Under 40rem the nav takes its own row under the wordmark and Sign out (envelope app.css, UX-65). */}
        <nav aria-label="Main" className="flex self-end max-sm:order-3 max-sm:basis-full">
          {/* Current page, the campaign pages included: a folded tab in the area's colour (globals.css .tab). */}
          <TabLink to="/campaigns">Campaigns</TabLink>
          <TabLink to="/lists">Mailing lists</TabLink>
          <TabLink to="/settings/api-keys">API keys</TabLink>
        </nav>
        <div className="ml-auto flex items-center gap-6 whitespace-nowrap max-[22rem]:gap-4">
          {/* Another site, so beside Sign out rather than in the main nav (UX-73 nav.html). */}
          <GuideLink className="inline-flex min-h-8 items-center font-semibold text-ink-soft underline underline-offset-[0.2em] hover:text-primary" />
          {/* Under 64rem the tabs, Guide and Sign out need the row. */}
          <span className="text-muted-foreground max-lg:hidden">{email}</span>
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

/** The five card colours (globals.css): campaigns, mailing lists, API keys, sending, sent. */
export type Field = 'marigold' | 'leaf' | 'sky' | 'coral' | 'green';

/**
 * `title` goes in the browser tab ("<title> · Postwoman"); `heading` is the h1 if it differs
 * (null: the page renders its own PageHeading); `before` sits above the heading; `action` is the
 * page's one primary action, beside the heading.
 *
 * `field` puts all of that on a full-width coloured field, with `tools` and `note` (the line just above the content)
 * under it and `postie` (an `<img alt="" className="postie">`) standing where the content starts; with a `data-pose` he
 * moves from one page's pose to the next (postie/). The content climbs onto the
 * field by `--over`, set in `className`. `full`: the field fills the screen and holds the content too (empty states).
 * `bare`: `main` holds only the children, edge to edge.
 */
export function Page({
  title,
  heading = title,
  before,
  action,
  field,
  full = false,
  tools,
  note,
  postie,
  bare = false,
  className,
  children,
}: {
  title: string;
  heading?: string | null;
  before?: ReactNode;
  action?: ReactNode;
  field?: Field;
  full?: boolean;
  tools?: ReactNode;
  note?: ReactNode;
  postie?: ReactNode;
  bare?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const signedIn = useContext(SignedInContext);
  const { pathname } = useLocation();
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const page = root.current!;
    arrive(page);
    return () => leave(page);
  }, []);
  // The answer came and he stands elsewhere now.
  const wasFull = useRef(full);
  useLayoutEffect(() => {
    if (wasFull.current !== full) settle();
    wasFull.current = full;
  }, [full]);
  const head = heading !== null && (
    <div className={field ? 'flex flex-wrap items-center gap-x-10 gap-y-4' : 'mb-6 flex flex-wrap items-center justify-between gap-4'}>
      <PageHeading className={field && 'text-hero'}>{heading}</PageHeading>
      {action}
    </div>
  );
  let main;
  if (bare) main = children;
  else if (field) {
    // `note` keeps its place in the tree when `full` changes, so a focused line in it keeps focus.
    main = (
      <>
        <div className={cn('stock', full && 'stock--full')}>
          <div className={cn(COLUMN, 'stock__in', !full && postie && 'stock--postie')}>
            {before}
            {head}
            {tools && <div className="stock__tools mt-6">{tools}</div>}
            {note && <div className="stock__note">{note}</div>}
            {full && children}
            {postie}
          </div>
        </div>
        {!full && <div className={cn(COLUMN, 'stock__body pb-16')}>{children}</div>}
      </>
    );
  } else if (signedIn) {
    main = (
      <div className={cn(COLUMN, 'pt-6 pb-16')}>
        {before}
        {head}
        {children}
      </div>
    );
  } else {
    // Signed-out pages: one centred column, 28 rem, with the logo on top (§6), centred under
    // the masthead (D-081). min-h, not h: a short window scrolls rather than clipping.
    main = (
      <div className="flex min-h-full flex-col items-center justify-center px-4 py-4">
        <Wordmark to="/login" className="logo mb-6" />
        <div className="w-full max-w-[28rem]">
          {head}
          {children}
        </div>
      </div>
    );
  }
  return (
    // Signed out, and with `full`, the page is at least the window's height and `main` takes what the bar leaves.
    <div
      ref={root}
      data-field={field ?? (pathname.startsWith('/lists') ? 'leaf' : pathname.startsWith('/settings') ? 'sky' : 'marigold')}
      className={cn(full ? 'flex min-h-dvh flex-col [&>main]:flex [&>main]:flex-1' : !signedIn && 'grid min-h-dvh grid-rows-[auto_1fr]', className)}
    >
      <Title>{`${title} · Postman`}</Title>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <DemoBanner inbox={!!signedIn} />
      {signedIn ? <AppBar email={signedIn.user.email} ruled={!field} /> : <Masthead />}
      <main id="main" tabIndex={-1}>
        {main}
      </main>
    </div>
  );
}
