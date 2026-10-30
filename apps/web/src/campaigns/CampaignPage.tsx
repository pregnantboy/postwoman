import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { ArrowLeftIcon, ClockIcon, FlaskConicalIcon, PencilIcon, SendIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { clock } from '../api.js';
import { PageHeading } from '../shell.js';
import { ToSectionSummary, toButtonLabel } from '../recipients/ToSection.js';
import { SECTIONS, SECTION_NAMES, sectionStatus, sendReason, textOf, type Blocker, type Section } from './blockers.js';
import { lastSaved, SaveIndicator, useDraft, type ReturnState } from './CampaignLayout.js';
import { Breakable } from './Breakable.js';
import { FromSection } from './FromSection.js';
import { RunStatusPage } from './RunStatus.js';
import { SendDialog } from './SendDialog.js';
import { Preview } from './Preview.js';
import { RenameDialog } from './RenameDialog.js';
import { TestDialog } from './TestDialog.js';
import { focusSection, SectionRow } from './sections.js';

// The campaign page (D-090, D-093..D-096; mockups/campaign-page.html): a checklist of To, From,
// Message and Test, and the live preview. Every flag, summary and the Send reason come from the
// layout's one blockersFor() (SA-29 S1); no section keeps its own copy of the draft or recipients.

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

/** A draft is the checklist; once sent, the page is the read-only status (D-093 (4), D-098 (2)). */
export function CampaignPage() {
  return useDraft().draft.status === 'draft' ? <DraftPage /> : <RunStatusPage />;
}

function DraftPage() {
  const { draft, message, blockers, saveState, retrySave, fromDirty, recipients } = useDraft();
  const navigate = useNavigate();
  const location = useLocation();
  const back = (location.state ?? {}) as ReturnState;
  const [renaming, setRenaming] = useState(false);
  const [testing, setTesting] = useState(false);
  const [sending, setSending] = useState(false);
  const [from, setFrom] = useState<{ open: boolean; focus?: 'fromName' | 'replyTo' }>({ open: !!back.openFrom });
  const status = (s: Section) => sectionStatus(blockers, s);
  const fixes = (s: Section) => blockers.filter((b) => b.section === s && b.kind === 'fix');

  // Back from a view: focus that section's heading (campaign-page.html notes).
  const arrived = useRef(false);
  useEffect(() => {
    if (arrived.current) return;
    arrived.current = true;
    if (back.focusSection) focusSection(back.focusSection);
  }, []);

  const all = `${message.subject ?? ''} ${message.previewText ?? ''} ${message.bodyHtml ?? ''}`;
  const fields = fieldsIn(all);
  const whyNoTest = testReason(blockers, fields.length > 0);
  // Send is live once nothing blocks it (D-098 (1)); Schedule waits for S-054.
  const whyNoSend = sendReason(blockers, { fromDirty });
  const willReceive = recipients.review?.counts.willReceive ?? 0;
  // Test never blocks Send (D-106), so it's never where an unavailable Send sends focus.
  const firstOpen = () => SECTIONS.find((s) => s !== 'test' && status(s) !== 'done');
  const goToFix = (b: Blocker) => {
    if (b.section === 'to') navigate('to');
    else if (b.section === 'message') navigate('message', { state: { focus: b.field } });
  };

  return (
    <>
      <Link to="/campaigns" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-3">
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        Back to campaigns
      </Link>
      <div className="mt-3 mb-8 flex flex-wrap items-start gap-x-6 gap-y-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <PageHeading>{draft.name}</PageHeading>
            <Button type="button" variant="ghost" size="sm" aria-label="Rename campaign" onClick={() => setRenaming(true)}>
              <PencilIcon aria-hidden="true" />
              Rename
            </Button>
            <Badge variant="neutral">
              <PencilIcon aria-hidden="true" />
              Draft
            </Badge>
          </div>
          <SaveIndicator state={saveState} retry={retrySave} idle={lastSaved(draft)} />
        </div>
        <div className="ml-auto max-w-full text-right max-sm:w-full">
          {/* Under 640 px: full width, Send on top, as in the dialogs (UX-39). */}
          <div className="flex flex-wrap justify-end gap-2 max-sm:flex-col-reverse max-sm:items-stretch">
            {/* Unavailable, with the reason; activating moves focus to what's left (D-093 (3)). When ready,
                Schedule says only why it waits and does nothing (D-098 (1)). */}
            <Button
              type="button"
              variant="outline"
              size="lg"
              unavailable
              aria-disabled="true"
              aria-describedby={whyNoSend ? 'send-why' : 'why-sched'}
              onClick={() => whyNoSend && focusOpen(firstOpen())}
            >
              <ClockIcon aria-hidden="true" />
              Schedule
            </Button>
            {whyNoSend ? (
              <Button type="button" size="lg" unavailable aria-disabled="true" aria-describedby="send-why" onClick={() => focusOpen(firstOpen())}>
                <SendIcon aria-hidden="true" />
                Send
              </Button>
            ) : (
              <Button type="button" size="lg" aria-describedby="why-send" onClick={() => setSending(true)}>
                <SendIcon aria-hidden="true" />
                Send to {willReceive.toLocaleString('en-SG')} {willReceive === 1 ? 'recipient' : 'recipients'}
              </Button>
            )}
          </div>
          <p id={whyNoSend ? 'send-why' : undefined} className="mt-1 ml-auto max-w-[24rem] text-sm text-muted-foreground">
            {whyNoSend ?? (
              <>
                <span id="why-send">You'll see a summary before anything is sent.</span> <span id="why-sched">Scheduling arrives in a later release.</span>
              </>
            )}
          </p>
        </div>
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_26rem]">
        <div role="list" aria-label="Campaign checklist" className="rounded-[calc(var(--radius)*1.4)] border border-border bg-card">
          <SectionRow
            section="to"
            status={status('to')}
            fixes={fixes('to')}
            onFix={goToFix}
            action={<SectionLink to="to" label={toButtonLabel(status('to'))} name="recipients" primary={status('to') === 'fix'} />}
          >
            <ToSectionSummary />
          </SectionRow>
          <FromSection
            status={status('from')}
            fixes={fixes('from')}
            open={from.open}
            focus={from.focus}
            onOpenChange={(open, focus) => setFrom({ open, focus })}
          />
          <SectionRow
            section="message"
            status={status('message')}
            fixes={fixes('message')}
            onFix={goToFix}
            action={<SectionLink to="message" label={status('message') === 'todo' && !message.subject?.trim() ? 'Write message' : 'Edit message'} primary={status('message') === 'fix'} />}
          >
            <MessageSummary fields={fields} />
          </SectionRow>
          <SectionRow
            section="test"
            status={status('test')}
            fixes={fixes('test')}
            onFix={() => !whyNoTest && setTesting(true)}
            // When a test can't be sent yet, the reason sits by "Send a test" above the preview.
            action={
              !whyNoTest && (
                <Button type="button" size="sm" variant="outline" onClick={() => setTesting(true)}>
                  {status('test') === 'done' ? 'Send another' : draft.lastTest.status === 'changed' ? 'Send another test' : 'Send a test'}
                </Button>
              )
            }
          >
            <TestSummary />
          </SectionRow>
        </div>

        <section aria-labelledby="preview-heading" className="space-y-3 lg:sticky lg:top-4">
          <div className="flex items-center gap-3">
            <h2 id="preview-heading" className="font-sans text-lg leading-7 font-semibold">
              Preview
            </h2>
            <div className="ml-auto">
              <Button
                type="button"
                variant="outline"
                size="sm"
                unavailable={!!whyNoTest}
                aria-disabled={whyNoTest ? true : undefined}
                aria-describedby={whyNoTest ? 'test-why' : undefined}
                onClick={() => !whyNoTest && setTesting(true)}
              >
                <FlaskConicalIcon aria-hidden="true" />
                Send a test
              </Button>
            </div>
          </div>
          {whyNoTest && (
            <p id="test-why" className="text-sm text-muted-foreground">
              {whyNoTest}
            </p>
          )}
          <Preview />
        </section>
      </div>
      <RenameDialog open={renaming} onClose={() => setRenaming(false)} />
      <TestDialog open={testing} onClose={() => setTesting(false)} fields={fields} />
      <SendDialog open={sending} onClose={() => setSending(false)} />
    </>
  );

  /** Send's focus move; From's heading when its accordion holds the unsaved changes. */
  function focusOpen(section: Section | undefined) {
    if (fromDirty) return document.getElementById('from-name')?.focus();
    if (section) focusSection(section);
  }
}

/** A section's one action, a link to its view (D-094). "Edit" says what it edits. */
function SectionLink({ to, label, name, primary }: { to: string; label: string; name?: string; primary: boolean }) {
  return (
    <Button asChild size="sm" variant={primary ? 'default' : 'outline'}>
      <Link to={to} aria-label={label === 'Edit' && name ? `Edit ${name}` : undefined}>
        {label}
      </Link>
    </Button>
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

function TestSummary() {
  const { draft } = useDraft();
  const t = draft.lastTest;
  // Recommended, not required (D-106, UX-38): one short line, no explanation.
  if (t.status === 'none' || !t.sentAt) return <p>No test sent yet</p>;
  const at = clock(new Date(t.sentAt).getTime());
  if (t.status === 'changed') return <p>Changed since your last test ({at})</p>;
  return (
    <>
      <p>
        Last test {at} to {join(t.to)}
        {t.rowNo !== null && `, using row ${t.rowNo.toLocaleString('en')}`}
      </p>
      <p className="text-sm text-muted-foreground">It matches the message as it is now.</p>
    </>
  );
}

/** The lazy route's export (routes.tsx). */
export { CampaignPage as Component };
