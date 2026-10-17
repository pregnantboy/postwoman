import { useEffect, useRef, type ReactNode } from 'react';
import { isRouteErrorResponse, Outlet, useLocation, useRouteError, type RouteObject } from 'react-router';
import { api } from './api.js';
import { LoginPage } from './auth/LoginPage.js';
import { RequireSession, useSignedIn } from './auth/RequireSession.js';

// Accessibility baseline (docs/rewrite/ux/accessibility.md): lang="en" in index.html, a page
// title per page, "Skip to main content" first in tab order (2.4.1), visible focus (styles.css).
export function Page({ title, children }: { title: string; children: ReactNode }) {
  // After sign-in the officer lands with focus on the page's h1 (J13).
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
      </header>
      <main id="main" tabIndex={-1}>
        <h1 ref={h1} tabIndex={-1}>
          {title}
        </h1>
        {children}
      </main>
    </>
  );
}

function Home() {
  const { user } = useSignedIn();
  const signOut = async (path: string) => {
    await api('POST', path);
    location.assign('/login');
  };
  return (
    <Page title="Home">
      <p>Signed in as {user.email}. Postwoman is being built.</p>
      <p>
        <button type="button" onClick={() => void signOut('/api/auth/logout')}>
          Sign out
        </button>{' '}
        <button type="button" onClick={() => void signOut('/api/auth/logout-everywhere')}>
          Sign out everywhere
        </button>
      </p>
    </Page>
  );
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
      { element: <RequireSession />, children: [{ index: true, element: <Home /> }] },
      // Own chunk, so officers who never open the editor don't download it (S-031s T8).
      { path: 'editor', lazy: () => import('./editor/EditorPage.js') },
      { path: '*', element: <NotFound /> },
    ],
  },
];
