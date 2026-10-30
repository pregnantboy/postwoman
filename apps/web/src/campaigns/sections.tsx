import type { ReactNode } from 'react';
import { CircleAlertIcon, CircleCheckIcon, InfoIcon, LoaderCircleIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Breakable } from './Breakable.js';
import { SECTION_NAMES, type Blocker, type Section, type SectionStatus } from './blockers.js';

// One checklist row on the campaign page (mockups/campaign-page.html `.sec`): the flag, the heading
// with its status word, the summary, the red fix links, and the section's one action (D-094). Red is
// only for something wrong; work not done yet is a grey dashed "To do" (D-093 (1)); a test not sent is a navy
// "Recommended" (D-106).

const WORD: Record<SectionStatus, string> = { done: 'Done', todo: 'To do', fix: 'Fix this', busy: 'Checking…', rec: 'Recommended' };
const WORD_CLASS: Record<SectionStatus, string> = {
  done: 'text-success',
  todo: 'text-muted-foreground',
  fix: 'text-danger',
  busy: 'text-primary',
  rec: 'text-primary',
};

export function StatusIcon({ status }: { status: SectionStatus }) {
  const cls = 'mt-0.5 size-6 shrink-0';
  if (status === 'done') return <CircleCheckIcon aria-hidden="true" className={cn(cls, 'text-success')} />;
  if (status === 'fix') return <CircleAlertIcon aria-hidden="true" className={cn(cls, 'text-danger')} />;
  if (status === 'rec') return <InfoIcon aria-hidden="true" className={cn(cls, 'text-primary')} />;
  if (status === 'busy') return <LoaderCircleIcon aria-hidden="true" className={cn(cls, 'text-primary motion-safe:animate-spin')} />;
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={cn(cls, 'text-muted-foreground')} fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="10" strokeDasharray="3.2 3.2" />
    </svg>
  );
}

/** The heading every section action and "Send" focus targets: id `sec-<section>`, focusable by script only. */
export function SectionHeading({ section, status }: { section: Section; status: SectionStatus }) {
  return (
    <h2 id={`sec-${section}`} tabIndex={-1} className="flex items-baseline gap-2 font-sans text-lg leading-7 font-semibold">
      {SECTION_NAMES[section]} <span className={cn('text-[0.8125rem] font-semibold', WORD_CLASS[status])}>{WORD[status]}</span>
    </h2>
  );
}

export function SectionRow({
  section,
  status,
  fixes,
  onFix,
  action,
  children,
}: {
  section: Section;
  status: SectionStatus;
  /** Blockers of this section that are wrong (kind fix), shown as links that open where to fix them. */
  fixes: Blocker[];
  onFix: (blocker: Blocker) => void;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      role="listitem"
      className={cn(
        'grid grid-cols-[24px_minmax(0,1fr)] items-start gap-x-4 gap-y-1 border-b sm:grid-cols-[24px_minmax(0,1fr)_auto] border-border px-5 py-3.5 last:border-b-0',
        status === 'fix' && 'bg-danger-muted shadow-[inset_4px_0_0_var(--danger)]',
      )}
    >
      <StatusIcon status={status} />
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <SectionHeading section={section} status={status} />
        {children}
        {fixes.length > 0 && (
          <ul className="mt-1 list-disc pl-5">
            {fixes.map((b) => (
              <li key={b.text}>
                <a
                  href={`#sec-${section}`}
                  className="font-semibold text-danger underline underline-offset-3"
                  onClick={(e) => {
                    e.preventDefault();
                    onFix(b);
                  }}
                >
                  <Breakable text={b.text} />
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
      {/* Under 640 px the action goes on its own line under the text, so the summary gets the width (UX-31 M4). */}
      {action && <div className="col-start-2 mt-2 justify-self-start sm:col-start-auto sm:mt-0 sm:justify-self-end">{action}</div>}
    </div>
  );
}

/** Focus a section's heading (after returning from its view, or from an unavailable Send). */
export const focusSection = (section: Section) => document.getElementById(`sec-${section}`)?.focus();
