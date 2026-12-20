import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeftIcon, CircleAlertIcon, SquareArrowOutUpRightIcon } from 'lucide-react';
import type { DemoMailDetail } from '@postwoman/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, api } from '../api.js';
import { EmailFrame } from '../campaigns/Preview.js';
import { Page, PageHeading } from '../shell.js';
import { DemoOnly, SourceText, StatusText, sentAtFull } from './InboxPage.js';

// One demo email (S-163; UX-75 §3 "One message"): its own view, so it works the same at every width and Back returns
// to the list. The email is drawn in the campaign preview's sandboxed frame, from its own document with its own CSP.

const back = (
  <Link to="/demo/inbox" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-3">
    <ArrowLeftIcon className="size-4" aria-hidden="true" />
    Back to demo inbox
  </Link>
);

function Message() {
  const { id = '' } = useParams();
  const [mail, setMail] = useState<DemoMailDetail | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'gone' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    setState('loading');
    api<DemoMailDetail>('GET', `/api/demo/mail/${encodeURIComponent(id)}`).then(
      (m) => live && (setMail(m), setState('ok')),
      (err: unknown) => live && setState(err instanceof ApiError && (err.status === 404 || err.status === 400) ? 'gone' : 'failed'),
    );
    return () => {
      live = false;
    };
  }, [id, attempt]);
  useEffect(() => {
    if (state === 'failed') errorRef.current?.focus();
  }, [state]);

  if (state === 'gone') {
    return (
      <Page title="Email not found" before={<div className="mb-3">{back}</div>}>
        <p>It may have been wiped. The demo is wiped every night at 3:00 am SGT.</p>
      </Page>
    );
  }
  if (state !== 'ok' || !mail) {
    return (
      <Page title="Demo email" heading={null} before={<div className="mb-3">{back}</div>}>
        {state === 'failed' ? (
          <Alert variant="danger" tabIndex={-1} ref={errorRef}>
            <CircleAlertIcon aria-hidden="true" />
            <AlertDescription role="alert">
              <p>We couldn't load this email.</p>
              <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setAttempt((a) => a + 1)}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <>
            <p className="sr-only" role="status">
              Loading the email…
            </p>
            <div aria-hidden="true" className="grid gap-3">
              <Skeleton className="h-7 w-2/3" />
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="h-4 w-1/2" />
              ))}
              <Skeleton className="mt-3 h-[24rem]" />
            </div>
          </>
        )}
      </Page>
    );
  }

  const subject = mail.subject || 'No subject';
  const facts: [string, ReactNode][] = [
    ['From', mail.from],
    ['To', mail.to],
    ['Sent', sentAtFull(mail.sentAt)],
    ['Campaign', <SourceText key="c" source={mail.source} />],
    ['Status', <StatusText key="s" status={mail.status} />],
  ];
  return (
    <Page title={subject} heading={null} before={<div className="mb-3">{back}</div>}>
      <PageHeading className="mb-6 [overflow-wrap:anywhere]">{subject}</PageHeading>
      {/* Label left, value right; under 40rem the label sits above its value (UX-75 §3). */}
      <dl className="mb-6 grid max-w-[48rem] grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm max-sm:grid-cols-1 max-sm:gap-y-0">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground max-sm:mt-2">{label}</dt>
            <dd className="m-0 [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
      {mail.unsubscribeUrl && (
        // Links inside the sandboxed frame can't open pages, so the message's unsubscribe link is here (FE-148).
        <p className="mb-4 text-sm">
          Unsubscribe link:{' '}
          <a href={mail.unsubscribeUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary underline underline-offset-3">
            Open the unsubscribe page<span className="sr-only"> (opens in a new tab)</span>
            <SquareArrowOutUpRightIcon aria-hidden="true" className="size-3.5" />
          </a>
        </p>
      )}
      <Card className="p-4">
        <EmailFrame src={`/api/demo/mail/${encodeURIComponent(mail.id)}/html`} title={`Email: ${subject}`} />
      </Card>
    </Page>
  );
}

export const MessagePage = () => (
  <DemoOnly>
    <Message />
  </DemoOnly>
);

/** The lazy route's export (routes.tsx). */
export { MessagePage as Component };
