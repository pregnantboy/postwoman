import type { ReactNode } from 'react';
import { isRouteErrorResponse, Outlet, useRouteError, type RouteObject } from 'react-router';

// Accessibility baseline (docs/rewrite/ux/accessibility.md): lang="en" in index.html, a page
// title per page, "Skip to main content" first in tab order (2.4.1), visible focus (styles.css).
export function Page({ title, children }: { title: string; children: ReactNode }) {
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
        <h1>{title}</h1>
        {children}
      </main>
    </>
  );
}

function Home() {
  return (
    <Page title="Home">
      <p>Postwoman is being built.</p>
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
      { index: true, element: <Home /> },
      // Own chunk, so officers who never open the editor don't download it (S-031s T8).
      { path: 'editor', lazy: () => import('./editor/EditorPage.js') },
      { path: '*', element: <NotFound /> },
    ],
  },
];
