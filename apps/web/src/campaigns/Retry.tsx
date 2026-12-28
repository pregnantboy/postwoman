import { useRef, useState } from 'react';
import { SendIcon, TriangleAlertIcon } from 'lucide-react';
import type { CampaignRunStatus } from '@postwoman/contracts';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '../api.js';
import { useSiteLinks } from '../contact.js';
import { useDraft } from './CampaignLayout.js';
import { Envelope, EnvelopeFrom, EnvelopeTo, SHEET_BODY, Stamp } from './Envelope.js';
import { ControlSheet, facts, Failed, Primary, type ControlOutcome } from './RunControl.js';

// Retry failed emails after Sent (S-056; UX-72 status.html retry-confirm, retry-unconfirmed, retry-failed, unconf-only,
// retry-unconf-only). The server widens Resume (SA-68 §6): POST …/resume { includeUnconfirmed }, a new retry run of
// failed and unsent rows, unconfirmed only when asked (D-164 Q-A5). Legacy: POST …/retry, which re-queued every
// message without a message id (legacy/backend/src/email/routes/email-campaign.routes.ts:143-147).
// Stopped and halted keep Resume as their only button, though the server's canRetry is true there too (UX-72).

const NO_REPLY_MS = 30_000;
const n = (x: number) => x.toLocaleString('en-SG');
const emails = (k: number, what: string) => `${n(k)} ${what} ${k === 1 ? 'email' : 'emails'}`;

/** The button's words, from the server's `retryable` (failed + not sent), never the Failed row (SA-70). */
export function retryLabel({ failedOrUnsent, unconfirmed }: CampaignRunStatus['retryable']): string | null {
  if (failedOrUnsent > 0) return `Retry ${emails(failedOrUnsent, 'failed')}`;
  if (unconfirmed > 0) return `Retry ${emails(unconfirmed, 'unconfirmed')}`;
  return null;
}

/** Retry's request: as Stop and Resume (RunControl.tsx control), with the unconfirmed choice. */
async function retry(campaignId: number, includeUnconfirmed: boolean): Promise<ControlOutcome | 'failed'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const call = api('POST', `/api/campaigns/${campaignId}/resume`, { includeUnconfirmed });
    await Promise.race([call, new Promise((_, reject) => (timer = setTimeout(() => reject('timeout'), NO_REPLY_MS)))]);
    return 'done';
  } catch (err) {
    if (!(err instanceof ApiError)) return 'noreply';
    return err.status === 409 ? 'changed' : 'failed';
  } finally {
    clearTimeout(timer);
  }
}

/** The Retry button beside Download report, and its sheet. Nothing when there's nothing to retry. */
export function Retry({ run, onDone, focusAfter }: { run: CampaignRunStatus; onDone: (o: ControlOutcome) => void; focusAfter: () => string | null }) {
  const { draft, message } = useDraft();
  const { contactUrl } = useSiteLinks();
  const [open, setOpen] = useState(false);
  const [also, setAlso] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const alertRef = useRef<HTMLDivElement>(null);
  const label = run.canRetry && retryLabel(run.retryable);
  if (!label) return null;

  const { failedOrUnsent, unconfirmed } = run.retryable;
  const onlyUnconfirmed = failedOrUnsent === 0;
  const withUnconfirmed = onlyUnconfirmed || also;
  const count = failedOrUnsent + (withUnconfirmed ? unconfirmed : 0);
  const close = () => {
    setOpen(false);
    setFailed(false);
    setAlso(false);
  };
  const send = async () => {
    if (busy) return;
    setBusy(true);
    const outcome = await retry(draft.id, withUnconfirmed);
    setBusy(false);
    if (outcome === 'failed') {
      setFailed(true);
      requestAnimationFrame(() => alertRef.current?.focus());
      return;
    }
    close();
    onDone(outcome);
  };

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <ControlSheet
        open={open}
        title={onlyUnconfirmed ? 'Retry unconfirmed emails?' : 'Retry failed emails?'}
        focusAfter={focusAfter}
        wide
        describedBy="retry-sum"
        busy={busy}
        safe="Go back"
        onClose={close}
        error={
          failed && (
            <Failed alertRef={alertRef} title="We couldn't start the retry. Nothing was sent.">
              <p>Try again in a minute. If it keeps happening, {contactUrl ? <a href={contactUrl}>contact us</a> : 'contact us'}.</p>
            </Failed>
          )
        }
        primary={
          <Primary busy={busy} onClick={() => void send()} icon={<SendIcon aria-hidden="true" />}>
            {busy ? 'Starting…' : failed ? 'Try again' : `Send to ${n(count)} ${count === 1 ? 'recipient' : 'recipients'}`}
          </Primary>
        }
      >
        <div id="retry-sum">
          <Envelope campaignId={draft.id} stamp={<Stamp small="now">Starts</Stamp>}>
            <EnvelopeFrom from={`${message.fromName} ${draft.sender.via}`} replyTo={message.replyTo?.trim() || draft.officerEmail} />
            <EnvelopeTo count={count}>
              {onlyUnconfirmed ? 'Unconfirmed emails' : also ? `Emails that failed, and ${n(unconfirmed)} unconfirmed` : 'Emails that failed'}
            </EnvelopeTo>
          </Envelope>
          <div className={SHEET_BODY}>
            {onlyUnconfirmed ? (
              <p className="flex items-start gap-2 font-semibold">
                <TriangleAlertIcon className="mt-1 size-4 shrink-0 text-warning" aria-hidden="true" />
                These emails may have arrived, so some people could get it twice.
              </p>
            ) : (
              unconfirmed > 0 && (
                <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3">
                  <input type="checkbox" id="retry-unconf" className="mt-1 size-5 accent-primary" aria-describedby="retry-unconf-d" checked={also} onChange={(e) => setAlso(e.target.checked)} />
                  <label htmlFor="retry-unconf" className="font-semibold">
                    Also retry {emails(unconfirmed, 'unconfirmed')}
                  </label>
                  <p id="retry-unconf-d" className="col-start-2 m-0 text-sm text-ink-soft">
                    They may have arrived, so these people could get it twice.
                  </p>
                </div>
              )
            )}
            <dl className={facts}>
              <dt>Not sent again</dt>
              <dd>Delivered, bounced, reported as spam, and refused by the email service</dd>
            </dl>
          </div>
        </div>
      </ControlSheet>
    </>
  );
}
