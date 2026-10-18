import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { isRouteErrorResponse, Navigate, NavLink, Outlet, useLocation, useRouteError, type RouteObject } from 'react-router';
import { api, type LoginNotice } from './api.js';
import { LoginPage } from './auth/LoginPage.js';
import { RequireSession, SignedInContext } from './auth/RequireSession.js';
import { CampaignsPage } from './campaigns/CampaignsPage.js';
import { CampaignLayout, PlaceholderStep, ReviewStep } from './campaigns/CampaignLayout.js';
import { Footer } from './Footer.js';
import { clearStoredDrafts } from './campaigns/useDraftSave.js';

// Accessibility baseline (docs/rewrite/ux/accessibility.md): lang="en" in index.html, a page
// title per page, "Skip to main content" first in tab order (2.4.1), visible focus (styles.css).
/**
 * `title` goes in the browser tab ("<title> · Postwoman"); `heading` is the h1 if it differs;
 * `before` sits above the h1 inside main (e.g. a campaign's name and steps).
 */
export function Page({ title, heading = title, before, children }: { title: string; heading?: string; before?: ReactNode; children: ReactNode }) {
  // After sign-in or create the officer lands with focus on the page's h1 (J13, J1).
  const h1 = useRef<HTMLHeadingElement>(null);
  const { state } = useLocation() as { state: { focusH1?: boolean } | null };
  useEffect(() => {
    if (state?.focusH1) h1.current?.focus();
  }, [state]);
  return (
    <>
      <title>{`${title} · Postwoman`}</title>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <header>
        <p className="brand">Postwoman</p>
        <SignedInNav />
      </header>
      <main id="main" tabIndex={-1}>
        {before}
        <h1 ref={h1} tabIndex={-1}>
          {heading}
        </h1>
        {children}
      </main>
      <Footer />
    </>
  );
}

/** Header for signed-in pages (wireframe 04): Campaigns, the officer's address, sign-out buttons (J13). */
function SignedInNav() {
  const signedIn = useContext(SignedInContext);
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
  if (!signedIn) return null;
  return (
    <nav aria-label="Main">
      <NavLink to="/campaigns" end>Campaigns</NavLink> <span>{signedIn.user.email}</span>{' '}
      <button type="button" onClick={() => void signOut('/api/auth/logout', 'signed_out')}>
        Sign out
      </button>{' '}
      <button type="button" onClick={() => void signOut('/api/auth/logout-everywhere', 'signed_out_all')}>
        Sign out everywhere
      </button>
      {error && <p role="alert">{error}</p>}
    </nav>
  );
}

/** "/" is the campaign list; keeps the after-sign-in focus request (J13). */
function Home() {
  const { state } = useLocation();
  return <Navigate to="/campaigns" replace state={state} />;
}

function NotFound() {
  return (
    <Page title="Page not found">
      <p>
        Check the address, or go to the <a href="/">home page</a>.
      </p>
    </Page>
  );
}

function ErrorPage() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;
  return (
    <Page title="Something went wrong">
      <p role="alert">
        Sorry, this page could not be shown. Try again, or go to the <a href="/">home page</a>.
      </p>
    </Page>
  );
}

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <Outlet />,
    errorElement: <ErrorPage />,
    children: [
      { path: 'login', element: <LoginPage /> },
      {
        element: <RequireSession />,
        children: [
          { index: true, element: <Home /> },
          { path: 'campaigns', element: <CampaignsPage /> },
          {
            path: 'campaigns/:campaignId',
            element: <CampaignLayout />,
            children: [
              { index: true, element: <Navigate to="message" replace /> },
              // Own chunk: only this step needs the editor (D-069 (4), S-031s T8).
              { path: 'message', lazy: () => import('./campaigns/MessageStep.js') },
              { path: 'recipients', element: <PlaceholderStep step="recipients" /> },
              { path: 'test', element: <PlaceholderStep step="test" /> },
              { path: 'review', element: <ReviewStep /> },
            ],
          },
        ],
      },
      // Test harness for the editor's own e2e only: compiled in when VITE_EDITOR_HARNESS=1, so
      // production builds have no /editor route and no harness chunk (SA J9).
      ...(import.meta.env.VITE_EDITOR_HARNESS === '1' ? [{ path: 'editor', lazy: () => import('./editor/EditorPage.js') }] : []),
      { path: '*', element: <NotFound /> },
    ],
  },
];
