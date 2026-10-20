import { useEffect, useRef, useState } from 'react';
import { Link, useBlocker, useLocation } from 'react-router';
import { ArrowLeftIcon } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { useDraft } from '../campaigns/CampaignLayout.js';
import { RecipientsPanel } from './RecipientsPanel.js';

// The To view, /campaigns/:campaignId/to (D-090, D-093 (2); mockups/campaign-page.html #to-*): a
// full-width view with its own URL, for the upload and the review. Leaving while the browser is still
// uploading asks first, because the upload stops; checking on the server carries on (PM, FE-43).

export function Component() {
  const { draft } = useDraft();
  const [uploading, setUploading] = useState(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => uploading && currentLocation.pathname !== nextLocation.pathname);
  const h1 = useRef<HTMLHeadingElement>(null);
  const { state } = useLocation() as { state: { focusH1?: boolean } | null };
  useEffect(() => {
    if (state?.focusH1) h1.current?.focus();
  }, [state]);
  // Closing or reloading the tab mid-upload gets the browser's own prompt.
  useEffect(() => {
    if (!uploading) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', ask);
    return () => removeEventListener('beforeunload', ask);
  }, [uploading]);

  // Returning puts focus on the To section's heading (campaign-page.html notes).
  const back = { pathname: '..', state: { focusSection: 'to' } };
  return (
    <>
      <Link to={back.pathname} state={back.state} relative="path" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-3">
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        Back to {draft.name}
      </Link>
      <div className="mt-3 mb-6 flex flex-wrap items-center gap-4">
        <h1 ref={h1} tabIndex={-1} className="text-[1.75rem] leading-9">
          To
        </h1>
        <Button asChild className="ml-auto">
          <Link to={back.pathname} state={back.state} relative="path">
            Done
          </Link>
        </Button>
      </div>
      <div className="max-w-[60rem]">
        <RecipientsPanel onUploadingChange={setUploading} />
        {/* Done at the foot too, after a long review (UX-31 L7). */}
        <div className="mt-10 border-t border-border pt-6">
          <Button asChild size="lg">
            <Link to={back.pathname} state={back.state} relative="path">
              Done
            </Link>
          </Button>
        </div>
      </div>
      {blocker.state === 'blocked' && (
        <AlertDialog open onOpenChange={(o) => !o && blocker.reset()}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Leave and cancel the upload?</AlertDialogTitle>
              <AlertDialogDescription>Your file hasn't finished uploading. If you leave now, the upload stops and you'll need to choose the file again.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel size="lg" onClick={() => blocker.reset()}>
                Stay on this page
              </AlertDialogCancel>
              <AlertDialogAction size="lg" onClick={() => blocker.proceed()}>
                Leave and cancel the upload
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}
