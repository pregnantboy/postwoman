import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { CircleCheckIcon, EyeIcon, SendIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { clock } from '../api.js';
import peek from '../assets/postie/peek.svg?url';
import { PageHeading } from '../shell.js';
import { SECTIONS, sectionStatus, sendReason, type Section } from './blockers.js';
import { lastSaved, SaveIndicator, useDraft, type ReturnState } from './CampaignLayout.js';
import { CampaignStamp } from './CampaignStamp.js';
import { FromSection } from './FromSection.js';
import { RunStatusPage } from './RunStatus.js';
import { ScheduledPage } from './Scheduled.js';
import { SendDialog } from './SendDialog.js';
import { RenameDialog } from './RenameDialog.js';
import { PreviewTestDialog } from './TestDialog.js';
import { ReviewPanel } from './ReviewPanel.js';
import { RecipientsActions, RecipientsLine, UploadDialog } from './UploadDialog.js';
import { FieldRow, focusSection } from './sections.js';
import { ExpiryRow, SingpassTag } from './Singpass.js';
import './campaign.css';
// The private message sheet carries the editor and the templating code: loaded when opened (UX-73).
const PrivateMessageDialog = lazy(() => import('./PrivateMessageDialog.js').then((m) => ({ default: m.PrivateMessageDialog })));
import { focusMessageField, MessageFields } from './MessageView.js';

// The campaign page as the v4 compose window (D-118..D-120, D-123; ux/redesign/envelope/campaign-v4.html,
// DESIGN.md Compose window): one sheet with the title bar (name, stamp, saved line, Rename, then "Preview
// and test" and Send top right) and the header fields From, To and Message. Every flag, the "Next" row
// and the Send reason come from the layout's one blockersFor() (SA-29 S1), in To, From, Message order
// (D-123) though From is drawn first. Dialogs have a hash each (#preview, #upload, #review), so Back and refresh work.

const FIELD = /\{\{\s*(\w+)\s*\}\}/g;
/** The fields the message uses, in order, lower-cased (as the server derives them, arch §5.1). */
const fieldsIn = (text: string) => [...new Set([...text.matchAll(FIELD)].map((m) => m[1]!.toLowerCase()))];

/**
 * A draft is the compose window; a scheduled one its schedule, with no run yet (S-054); once sending, the read-only
 * status (D-093 (4), D-098 (2), D-123).
 */
export function CampaignPage() {
  const { status } = useDraft().draft;
  return status === 'draft' ? <DraftPage /> : status === 'scheduled' ? <ScheduledPage /> : <RunStatusPage />;
}

function DraftPage() {
  const { draft, message, blockers, saveState, retrySave, fromDirty, recipients, readOnly } = useDraft();
  const navigate = useNavigate();
  const location = useLocation();
  const back = (location.state ?? {}) as ReturnState & { dialog?: boolean };
  const [renaming, setRenaming] = useState(false);
  const [sending, setSending] = useState(false);
  const [from, setFrom] = useState<{ open: boolean; focus?: 'fromName' | 'replyTo' }>({ open: !!back.openFrom });
  const status = (s: Section) => sectionStatus(blockers, s);
  const fixes = (s: Section) => blockers.filter((b) => b.section === s && b.kind === 'fix');

  // Back from a view: focus that section (campaign-page.html notes).
  const arrived = useRef(false);
  useEffect(() => {
    if (arrived.current) return;
    arrived.current = true;
    if (back.focusSection) focusSection(back.focusSection);
  }, []);

  // Each dialog has a hash; opening pushes it, so Back closes it.
  const hash = location.hash;
  const open = (h: string) => navigate({ hash: h }, { state: { dialog: true } });
  const close = () => (back.dialog ? navigate(-1) : navigate({ hash: '' }, { replace: true }));

  const all = `${message.subject ?? ''} ${message.previewText ?? ''} ${message.bodyHtml ?? ''}`;
  const fields = fieldsIn(all);
  const whyNoSend = readOnly ? 'Load the latest version first.' : sendReason(blockers, { fromDirty });
  // A5: Send waits on a skeleton until the recipients (and their review) are known, so it never flashes
  // unavailable on a ready campaign, nor live on a blocked one.
  const st = recipients.state;
  const known = st !== null && (st.target.type === 'list' ? st.target.deleted || recipients.review !== null : !st.ready || recipients.review !== null);
  // The leading row: To, then From, then Message (D-118 (1), D-123); a test never leads (D-106).
  // Only a part still to do leads; uploading, checking or flagged To isn't "Next" (campaign-v4.html, UX-49).
  const next = (['to', 'from', 'message'] as const).find((s) => status(s) === 'todo');
  const firstOpen = () => SECTIONS.find((s) => s !== 'test' && status(s) !== 'done');
  const toFixes = fixes('to').filter((b) => !b.text.startsWith('Fix your recipients file')); // RecipientsLine says that one

  return (
    <>
      {readOnly && (
        <p id="ro-why" className="sr-only">
          Load the latest version first.
        </p>
      )}
      {/* The postie looks round the sheet's edge, the campaign's stamp above him. Both go under 1280 px (campaign.css). */}
      <div className="desk">
        <img src={peek} alt="" className="desk__postie" />
        <article
          aria-labelledby="camp-h"
          className="relative rounded-[3px] border border-border bg-card shadow-[0_18px_40px_-22px_rgb(34_29_23/0.16),0_1px_2px_rgb(34_29_23/0.16)]"
        >
          <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-10 pt-6 pb-4 max-sm:grid-cols-[minmax(0,1fr)] max-sm:px-4">
            <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
              <PageHeading className="text-sheet" id="camp-h">
                {draft.name}
              </PageHeading>
              <p className="rotate-3 cursor-default border-4 border-dotted border-card bg-card bg-clip-padding px-3 py-0.5 text-sm font-bold outline outline-1 -outline-offset-[7px] outline-input select-none">
                <span className="sr-only">Status: </span>Draft
              </p>
              {draft.kind === 'singpass' && <SingpassTag />}
            </div>
            <div className="row-start-2 flex flex-wrap items-center gap-2 max-sm:row-start-auto">
              <SaveIndicator state={saveState} retry={retrySave} idle={lastSaved(draft)} />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Rename campaign"
                unavailable={readOnly}
                aria-disabled={readOnly || undefined}
                aria-describedby={readOnly ? 'ro-why' : undefined}
                onClick={() => !readOnly && setRenaming(true)}
              >
                Rename
              </Button>
            </div>
            <div className="col-start-2 row-span-2 row-start-1 grid justify-items-end gap-1 self-start text-right max-sm:col-start-1 max-sm:row-span-1 max-sm:row-start-auto max-sm:justify-items-start max-sm:text-left">
              <div className="flex flex-wrap justify-end gap-2 max-sm:justify-start">
                <Button
                  type="button"
                  variant="outline"
                  // Only a conflict makes it unavailable; the dialog gates the test itself (D-124 (3), D-122 (3)).
                  unavailable={readOnly}
                  aria-disabled={readOnly || undefined}
                  aria-describedby={readOnly ? 'ro-why' : 'test-line'}
                  onClick={() => !readOnly && open('preview')}
                >
                  <EyeIcon aria-hidden="true" />
                  Preview and test
                </Button>
                {!known ? (
                  <Skeleton aria-hidden="true" className="h-10 w-24 rounded-full" />
                ) : whyNoSend ? (
                  <Button type="button" unavailable aria-disabled="true" aria-describedby="send-why" onClick={() => focusOpen(firstOpen())}>
                    <SendIcon aria-hidden="true" />
                    Send
                  </Button>
                ) : (
                  <Button type="button" aria-describedby="send-hint" onClick={() => setSending(true)}>
                    <SendIcon aria-hidden="true" />
                    Send
                  </Button>
                )}
              </div>
              {/* The Send reason first, then the test line (D-130 (1)). */}
              {known && whyNoSend && (
                <p id="send-why" className="max-w-[22rem] text-sm font-semibold">
                  {whyNoSend}
                </p>
              )}
              <TestLine />
              {known && !whyNoSend && (
                <p id="send-hint" className="sr-only">
                  You'll see a summary before anything is sent.
                </p>
              )}
            </div>
          </header>

          <div className="border-t border-border">
            <FromSection next={next === 'from'} fixes={fixes('from')} open={from.open} focus={from.focus} onOpenChange={(open, focus) => setFrom({ open, focus })} />
            <FieldRow section="to" next={next === 'to'} fixes={toFixes} actions={readOnly ? undefined : <RecipientsActions next={next === 'to'} />}>
              <RecipientsLine />
            </FieldRow>
            <ExpiryRow />
            {/* Subject, Preview text, the toolbar and the body: one landing named Message (DESIGN.md, D-123). */}
            <div id="sec-message" tabIndex={-1} role="group" aria-label="Message" className="focus:outline-2 focus:-outline-offset-2 focus:outline-ring">
              <MessageFields fixes={fixes('message')} />
            </div>
          </div>
        </article>
        <CampaignStamp id={draft.id} />
      </div>

      <RenameDialog open={renaming} onClose={() => setRenaming(false)} />
      <PreviewTestDialog open={hash === '#preview'} onClose={close} fields={fields} />
      <UploadDialog open={hash === '#upload'} onClose={close} />
      {draft.kind === 'singpass' && hash === '#private' && (
        <Suspense fallback={null}>
          <PrivateMessageDialog open onClose={close} />
        </Suspense>
      )}
      <ReviewPanel open={hash === '#review'} onClose={close} />
      <SendDialog open={sending} onClose={() => setSending(false)} />
    </>
  );

  /** Send's focus move; From's sender name when it holds unsaved changes. */
  function focusOpen(section: Section | undefined) {
    if (fromDirty) return document.getElementById('from-name')?.focus();
    // A message blocker focuses the field it names; a body blocker the body (D-123).
    if (section === 'message') {
      // A field that doesn't parse: its error note (#msg-flag-*), read first; else the field itself.
      const b = blockers.find((x) => x.section === 'message');
      const note = b?.kind === 'fix' && document.getElementById(b.field && b.field !== 'bodyHtml' ? `msg-flag-${b.field}` : 'msg-flag-message');
      return note ? note.focus() : focusMessageField(b?.field);
    }
    if (section) focusSection(section);
  }
}

/** The test line under "Preview and test" (D-119 (4), D-123): recommended, never required (D-106). */
function TestLine() {
  const { draft } = useDraft();
  const t = draft.lastTest;
  const at = t.sentAt ? `${clock(new Date(t.sentAt).getTime())} SGT` : '';
  return (
    <p id="test-line" className="text-sm text-muted-foreground">
      {t.status === 'none' || !t.sentAt ? (
        'No test sent yet. Recommended.'
      ) : t.status === 'changed' ? (
        `Changed since your last test (${at})`
      ) : (
        <span className="inline-flex items-center gap-1 font-semibold text-success">
          <CircleCheckIcon className="size-4" aria-hidden="true" />
          Tested {at}
          {t.rowNo !== null && `, row ${t.rowNo.toLocaleString('en')}`}
        </span>
      )}
    </p>
  );
}

/** The lazy route's export (routes.tsx). */
export { CampaignPage as Component };
