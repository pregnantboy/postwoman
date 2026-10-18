import { useLocation } from 'react-router';
import { Page } from '../routes.js';

// Placeholder so create (J1) lands on the Message step with focus on its heading; the step itself is S-030 (FE-21).
export function MessagePage() {
  const { state } = useLocation() as { state: { name?: string } | null };
  return (
    <Page title={`Message · ${state?.name ?? 'Campaign'}`} heading="Message">
      <p>The message editor arrives with S-030.</p>
    </Page>
  );
}
