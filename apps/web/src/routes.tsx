import { lazy, Suspense, useEffect, useState } from 'react';
import { isRouteErrorResponse, Navigate, Outlet, useLocation, useRouteError, type RouteObject } from 'react-router';
import { CircleAlertIcon } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { api } from './api.js';
import { LoginPage } from './auth/LoginPage.js';
import { RequireSession, SignedInContext, type SignedIn } from './auth/RequireSession.js';
import { CampaignsPage } from './campaigns/CampaignsPage.js';
import { CampaignLayout } from './campaigns/CampaignLayout.js';
import { arrived } from './warm.js';

export { Page } from './shell.js';
import { COLUMN, Page, PageHeading, Title, Wordmark } from './shell.js';

// The landing page is its own chunk, fetched only when someone signed out opens `/` (S-100, infra.md "Two budgets").
const Landing = lazy(() => import('./landing/Landing.js'));

/**
 * `/`: a signed-in officer goes to the campaign list, keeping the after-sign-in focus request (J13); anyone else gets
 * the landing page (S-100). The session check never redirects to sign-in and shows nothing until it answers.
 */
function Root() {
  const { state } = useLocation();
  const [signedIn, setSignedIn] = useState<boolean>();
  useEffect(() => {
    api('GET', '/api/auth/session', undefined, { on401: 'throw' }).then(
      () => setSignedIn(true),
      () => setSignedIn(false),
    );
  }, []);
  if (signedIn === undefined) return null;
  if (signedIn) return <Navigate to="/campaigns" replace state={state} />;
  return (
    <Suspense fallback={null}>
      <Landing />
    </Suspense>
  );
}

/**
 * A signed-in officer keeps the signed-in shell (D-133 (2)); anyone else gets the signed-out one. The
 * session check never redirects (D-135 (3)) and, as RequireSession, shows nothing until it answers.
 */
export function NotFound() {
  const [who, setWho] = useState<SignedIn | null>();
  useEffect(() => {
    api<SignedIn>('GET', '/api/auth/session', undefined, { on401: 'throw' }).then(setWho, () => setWho(null));
  }, []);
  if (who === undefined) return <Title>Page not found · Postman</Title>;
  // One scene for both shells (D-230 (4)): the words on its sky, the postie at the signpost (globals.css "Page not found").
  return (
    <SignedInContext value={who}>
      <Page title="Page not found" bare full>
        <div className="lost__scene">
          <div className={COLUMN}>
            {!who && <Wordmark to="/login" className="logo mb-6" />}
            <PageHeading className="text-hero">Page not found</PageHeading>
            <p>
              Check the address, or go to the <a href="/">home page</a>.
            </p>
          </div>
        </div>
      </Page>
    </SignedInContext>
  );
}

/** A crash anywhere: the signed-out shell, with a way to try again (D-135 (1)). Never lazy: it shows when a chunk fails to load. */
function ErrorPage() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;
  return (
    <Page
      title="Something went wrong"
      field="sky"
      full
      before={<Wordmark to="/login" className="logo mb-3" />}
      postie={<span aria-hidden="true" className="postie postie--lost" />}
    >
      <Alert variant="danger">
        <CircleAlertIcon aria-hidden="true" />
        <AlertDescription role="alert">
          Sorry, this page could not be shown. Try again, or go to the <a href="/">home page</a>.
        </AlertDescription>
      </Alert>
      <Button type="button" className="mt-2" onClick={() => location.reload()}>
        Try again
      </Button>
    </Page>
  );
}

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <Outlet />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <Root /> },
      { path: 'login', element: <LoginPage /> },
      {
        element: <RequireSession />,
        children: [
          // The three tabs' loaders only wait for a tab already on its way (warm.ts); search and filter changes never run them.
          { path: 'campaigns', element: <CampaignsPage />, loader: arrived('/campaigns'), shouldRevalidate: () => false },
          // S-080: its own chunk, so `/` loads only the nav link (D-153 (5), IE-55). Not /api-keys: that starts with /api,
          // which the dev and preview proxy (vite.config.ts) and anything else matching the api prefix would take.
          { path: 'settings/api-keys', loader: arrived('/settings/api-keys'), shouldRevalidate: () => false, lazy: () => import('./settings/ApiKeysPage.js') },
          // Mailing lists (S-042): lazy, nothing on the home page (IE-55).
          { path: 'lists', loader: arrived('/lists'), shouldRevalidate: () => false, lazy: () => import('./lists/ListsPage.js') },
          { path: 'lists/:listId', lazy: () => import('./lists/ListPage.js') },
          // The demo's shared inbox (S-163): lazy, and its api exists only under DEMO_MODE.
          { path: 'demo/inbox', lazy: () => import('./demo/InboxPage.js') },
          { path: 'demo/inbox/:id', lazy: () => import('./demo/MessagePage.js') },
          {
            path: 'campaigns/:campaignId',
            element: <CampaignLayout />,
            // The campaign page and its full-width views (D-090, D-093 (2)); the wizard's steps are gone.
            children: [
              { index: true, lazy: () => import('./campaigns/CampaignPage.js') },
              // The message is written on the campaign page now (D-120 (1)); old links land there.
              { path: 'message', element: <Navigate to=".." replace /> },
              // Old wizard URLs still land somewhere sensible.
              { path: 'recipients', element: <Navigate to="../to" replace /> },
              { path: '*', element: <Navigate to=".." replace /> },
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
