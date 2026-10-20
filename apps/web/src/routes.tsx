import { isRouteErrorResponse, Navigate, Outlet, useLocation, useRouteError, type RouteObject } from 'react-router';
import { LoginPage } from './auth/LoginPage.js';
import { RequireSession } from './auth/RequireSession.js';
import { CampaignsPage } from './campaigns/CampaignsPage.js';
import { CampaignLayout, PlaceholderStep, ReviewStep } from './campaigns/CampaignLayout.js';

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
            children: [
              { index: true, element: <Navigate to="message" replace /> },
              // Own chunk: only this step needs the editor (D-069 (4), S-031s T8).
              { path: 'message', lazy: () => import('./campaigns/MessageStep.js') },
              { path: 'recipients', lazy: () => import('./recipients/RecipientsStep.js') },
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
