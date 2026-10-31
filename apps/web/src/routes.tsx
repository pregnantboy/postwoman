import { isRouteErrorResponse, Navigate, Outlet, useLocation, useRouteError, type RouteObject } from 'react-router';
import { LoginPage } from './auth/LoginPage.js';
import { RequireSession } from './auth/RequireSession.js';
import { CampaignsPage } from './campaigns/CampaignsPage.js';
import { CampaignLayout } from './campaigns/CampaignLayout.js';

export { Page } from './shell.js';
import { Page } from './shell.js';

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
            // The campaign page and its full-width views (D-090, D-093 (2)); the wizard's steps are gone.
            children: [
              { index: true, lazy: () => import('./campaigns/CampaignPage.js') },
              // The message is written on the campaign page now (D-120 (1)); old links land there.
              { path: 'message', element: <Navigate to=".." replace /> },
              { path: 'to', lazy: () => import('./recipients/ToView.js') },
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
