import type { ReactNode } from 'react';
import { CircleAlertIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Breakable } from './Breakable.js';
import { SECTION_NAMES, type Blocker, type Section } from './blockers.js';

// One header field of the compose window (campaign-v4.html `.hf`, DESIGN.md Compose window): the label
// left, the value, and the field's actions right, each in the same place on every row. The row is the
// section's focus landing (`#sec-<section>`, tabindex -1) for an unavailable Send and the send dialog's
// 8g; it has no ring, since a click anywhere in the row focuses it too. Its fix notes (a missing field, nobody to send to) sit under the value with ids of their own.

/** The 2 px navy outline on the leading row's action (DESIGN.md Buttons, "Next"). */
export const NEXT = 'border-2 border-primary text-primary hover:bg-accent';

export function FieldRow({
  section,
  next = false,
  fixes = [],
  actions,
  className,
  children,
}: {
  section: Section;
  /** The row that leads: "Next" under the label. */
  next?: boolean;
  /** Blockers of this row that are wrong (kind fix), as notes 8g can focus. */
  fixes?: Blocker[];
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={`sec-${section}`}
      tabIndex={-1}
      aria-labelledby={`sec-${section}-h`}
      className={cn('border-b border-border outline-none', className)}
    >
      <div className="grid min-h-14 grid-cols-[7rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-10 py-3 max-sm:grid-cols-[minmax(0,1fr)] max-sm:gap-y-1 max-sm:px-4">
        {/* The leading row: its label navy 600 and "Next" under it, no tint (D-130 (2)). */}
        <h2 id={`sec-${section}-h`} className={cn('text-sm tracking-normal', next ? 'font-semibold text-primary' : 'font-normal text-muted-foreground')}>
          {SECTION_NAMES[section]}
          {next && <span className="block text-sm font-semibold text-primary">Next</span>}
        </h2>
        <div className="min-w-0 [overflow-wrap:anywhere]">
          {children}
          {fixes.map((b, i) => (
            <p key={b.text} id={`${section}-flag-${i}`} tabIndex={-1} className="mt-1 flex items-start gap-2 text-sm font-semibold text-danger focus:outline-2 focus:outline-offset-2 focus:outline-ring">
              <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                <Breakable text={b.text} />.
              </span>
            </p>
          ))}
        </div>
        {actions && <div className="flex flex-wrap justify-end gap-2 max-sm:justify-start">{actions}</div>}
      </div>
    </section>
  );
}

/** Focus a row (from an unavailable Send, or the send dialog's 8g). */
export const focusSection = (section: Section) => document.getElementById(`sec-${section}`)?.focus();
