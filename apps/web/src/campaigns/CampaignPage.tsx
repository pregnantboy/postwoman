import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { CircleCheckIcon, EyeIcon, SendIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { clock } from '../api.js';
import { PageHeading } from '../shell.js';
import { SECTIONS, SECTION_NAMES, sectionStatus, sendReason, textOf, type Blocker, type Section } from './blockers.js';
import { lastSaved, SaveIndicator, useDraft, type ReturnState } from './CampaignLayout.js';
import { Breakable } from './Breakable.js';
import { FromSection } from './FromSection.js';
import { RunStatusPage } from './RunStatus.js';
import { SendDialog } from './SendDialog.js';
import { Preview } from './Preview.js';
import { RenameDialog } from './RenameDialog.js';
import { TestDialog } from './TestDialog.js';
import { RecipientsActions, RecipientsLine, UploadDialog } from './UploadDialog.js';
import { FieldRow, focusSection, NEXT } from './sections.js';

// The campaign page as the v4 compose window (D-118..D-120, D-123; ux/redesign/envelope/campaign-v4.html,
// DESIGN.md Compose window): one sheet with the title bar (name, stamp, saved line, Rename, then "Preview
// and test" and Send top right) and the header fields From, To and Message. Every flag, the "Next" row
// and the Send reason come from the layout's one blockersFor() (SA-29 S1), in To, From, Message order
// (D-123) though From is drawn first. Dialogs have a hash each (#preview, #upload), so Back and refresh work.

const FIELD = /\{\{\s*(\w+)\s*\}\}/g;
/** The fields the message uses, in order, lower-cased (as the server derives them, arch §5.1). */
const fieldsIn = (text: string) => [...new Set([...text.matchAll(FIELD)].map((m) => m[1]!.toLowerCase()))];
const join = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/** Why a test can't be sent yet (campaign-page.html, next to "Send a test"); null when it can. */
export function testReason(blockers: Blocker[], usesFields: boolean): string | null {
  const status = (s: Section) => sectionStatus(blockers, s);
  const flagged = (['to', 'from', 'message'] as const).filter((s) => status(s) === 'fix');
  if (flagged.length) return `Fix the ${join(flagged.map((s) => SECTION_NAMES[s]))} section${flagged.length > 1 ? 's' : ''} first.`;
  if (status('message') === 'todo') return 'Write a subject and message first.';
  if (status('from') === 'todo') return 'Add a sender name first.';
  if (status('to') === 'busy') return 'Wait for your recipients to be checked first.';
  if (status('to') === 'todo' && usesFields) return 'Add recipients first. Your message uses fields, so the test fills them from a recipient.';
  return null;
}

/** A draft is the compose window; once sent, the page is the read-only status (D-093 (4), D-098 (2), D-123). */
export function CampaignPage() {
  return useDraft().draft.status === 'draft' ? <DraftPage /> : <RunStatusPage />;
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

  // Each dialog has a hash; opening pushes it, so Back closes it. ponytail: #review goes to the old
  // To view until fullstack-engineer-2's ReviewPanel lands (FE-80).
  const hash = location.hash;
  useEffect(() => {
    if (hash === '#review') navigate('to', { replace: true });
  }, [hash]);
  const open = (h: string) => navigate({ hash: h }, { state: { dialog: true } });
  const close = () => (back.dialog ? navigate(-1) : navigate({ hash: '' }, { replace: true }));

  const all = `${message.subject ?? ''} ${message.previewText ?? ''} ${message.bodyHtml ?? ''}`;
  const fields = fieldsIn(all);
  // ponytail: "Preview and test" keeps today's test gating until PreviewTestDialog (FE-78) carries it inside.
  const whyNoTest = testReason(blockers, fields.length > 0);
  const whyNoSend = readOnly ? 'Load the latest version first.' : sendReason(blockers, { fromDirty });
  // A5: Send waits on a skeleton until the recipients (and their review) are known, so it never flashes
  // unavailable on a ready campaign, nor live on a blocked one.
  const known = recipients.state !== null && (!recipients.state.ready || recipients.review !== null);
  // The leading row: To, then From, then Message (D-118 (1), D-123); a test never leads (D-106).
  const next = (['to', 'from', 'message'] as const).find((s) => status(s) !== 'done');
  const firstOpen = () => SECTIONS.find((s) => s !== 'test' && status(s) !== 'done');
  const toFixes = fixes('to').filter((b) => !b.text.startsWith('Fix your recipients file')); // RecipientsLine says that one

  return (
    <>
      <Link to="/campaigns" className="mb-4 inline-block text-muted-foreground underline underline-offset-[0.16em] hover:text-primary">
        Back to campaigns
      </Link>
      {readOnly && (
        <p id="ro-why" className="sr-only">
          Load the latest version first.
        </p>
      )}
      <article
        aria-labelledby="camp-h"
        className="relative mx-auto max-w-[60rem] rounded-[3px] border border-border bg-card shadow-[0_18px_40px_-22px_rgb(34_29_23/0.16),0_1px_2px_rgb(34_29_23/0.16)] before:absolute before:inset-x-0 before:top-0 before:h-1.5 before:rounded-t-[3px] before:bg-brand-kraft"
      >
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-10 pt-6 pb-4 max-sm:grid-cols-[minmax(0,1fr)] max-sm:px-4">
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
            <PageHeading className="text-sheet" id="camp-h">
              {draft.name}
            </PageHeading>
            <p className="rotate-3 cursor-default border-4 border-dotted border-card bg-card bg-clip-padding px-3 py-0.5 text-sm font-bold outline outline-1 -outline-offset-[7px] outline-input select-none">
              <span className="sr-only">Status: </span>Draft
            </p>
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
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                unavailable={!!whyNoTest || readOnly}
                aria-disabled={whyNoTest || readOnly ? true : undefined}
                aria-describedby={readOnly ? 'ro-why' : whyNoTest ? 'test-why' : 'test-line'}
                onClick={() => !whyNoTest && !readOnly && open('preview')}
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
            <TestLine />
            {whyNoTest && !readOnly && (
              <p id="test-why" className="max-w-[22rem] text-sm text-muted-foreground">
                {whyNoTest}
              </p>
            )}
            {known && whyNoSend && (
              <p id="send-why" className="max-w-[22rem] text-sm font-semibold">
                {whyNoSend}
              </p>
            )}
            {known && !whyNoSend && (
              <p id="send-hint" className="sr-only">
                You'll see a summary before anything is sent.
              </p>
            )}
          </div>
        </header>

        <div className="border-t border-border">
          <FromSection next={next === 'from'} fixes={fixes('from')} open={from.open} focus={from.focus} onOpenChange={(open, focus) => setFrom({ open, focus })} />
          <FieldRow section="to" next={next === 'to'} fixes={toFixes} actions={readOnly ? undefined : <RecipientsActions />}>
            <RecipientsLine />
          </FieldRow>
          <FieldRow
            section="message"
            next={next === 'message'}
            fixes={fixes('message')}
            className="border-b-0"
            actions={
              <Button asChild variant="outline" className={next === 'message' ? NEXT : undefined}>
                <Link to="message">{status('message') === 'todo' && !message.subject?.trim() ? 'Write message' : 'Edit message'}</Link>
              </Button>
            }
          >
            <MessageSummary fields={fields} />
          </FieldRow>
        </div>
      </article>

      {/* ponytail: the side preview stays under the sheet until PreviewTestDialog (FE-78) holds it. */}
      <section aria-labelledby="preview-heading" className="mx-auto mt-10 max-w-[60rem] space-y-3">
        <h2 id="preview-heading" className="text-section">
          Preview
        </h2>
        <Preview />
      </section>
      <RenameDialog open={renaming} onClose={() => setRenaming(false)} />
      <TestDialog open={hash === '#preview'} onClose={close} fields={fields} />
      <UploadDialog open={hash === '#upload'} onClose={close} />
      <SendDialog open={sending} onClose={() => setSending(false)} />
    </>
  );

  /** Send's focus move; From's sender name when it holds unsaved changes. */
  function focusOpen(section: Section | undefined) {
    if (fromDirty) return document.getElementById('from-name')?.focus();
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

/** Text with each {{field}} shown as the field token (components.md FieldToken; UX-31 L3). */
function WithTokens({ text }: { text: string }) {
  const parts = text.split(/(\{\{\s*\w+\s*\}\})/);
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return i > 0 ? part.replace(/^[,.;:!?)]+/, '') : part;
        // Punctuation right after a token stays on its line (UX-39): token and punctuation share one
        // non-wrapping box; the token itself still breaks at underscores.
        const punct = /^[,.;:!?)]+/.exec(parts[i + 1] ?? '')?.[0] ?? '';
        return (
          <span key={i} className="inline-flex items-baseline">
            <span className="mx-px inline-flex flex-wrap rounded-[calc(var(--radius)*0.6)] border border-[#c9d3ea] bg-accent px-1.5 text-[0.9375em] font-semibold text-primary">
              <Breakable text={part} />
            </span>
            {punct}
          </span>
        );
      })}
    </>
  );
}

function MessageSummary({ fields }: { fields: string[] }) {
  const { message } = useDraft();
  const subject = message.subject?.trim() ?? '';
  const body = textOf(message.bodyHtml ?? '');
  if (!subject && !body) {
    return (
      <>
        <p>Not written</p>
        <p className="text-sm text-muted-foreground">A subject and the email. Type {'{{'} to add a field from your recipients file.</p>
      </>
    );
  }
  const shown = fields.filter((f) => f !== 'recipient');
  const line = body.length > 60 ? `${body.slice(0, 60).trimEnd()}…` : body;
  return (
    <>
      <p className="font-semibold">{subject ? <WithTokens text={subject} /> : 'No subject yet'}</p>
      <p className="text-sm text-muted-foreground">
        {line ? <WithTokens text={line} /> : 'No message yet'}
        {shown.length > 0 && <Breakable text={` · uses ${shown.length} ${shown.length === 1 ? 'field' : 'fields'}: ${shown.join(', ')}`} />}
      </p>
    </>
  );
}


/** The lazy route's export (routes.tsx). */
export { CampaignPage as Component };
