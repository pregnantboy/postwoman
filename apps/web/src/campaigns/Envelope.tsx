import type { ReactNode } from 'react';

// The kraft envelope (D-114, DESIGN.md Shapes, Elevation level 2) that the send sheet stamps "Starts now" and
// the status page postmarks with the outcome. Return address (From, Replies go to) top left, the address
// block (the count and the file) beside it, the stamp or postmark top right. Read-only and decorative apart
// from the dl text; the transparent border shows in forced colours (FE-61 (7)).

export function Envelope({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`grid items-end gap-4 rounded-lg border border-transparent bg-brand-kraft px-6 pt-4 pb-6 shadow-envelope sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto] max-sm:p-4 ${className}`}
    >
      {children}
    </div>
  );
}

/** The return address: From and Replies go to, as a dl (D-117 (6)). */
export function EnvelopeFrom({ from, replyTo }: { from: string; replyTo: string }) {
  return (
    <dl className="m-0 self-start text-sm leading-snug">
      <dt className="text-ink-soft">From</dt>
      <dd className="m-0 mb-1 font-semibold break-words">{from}</dd>
      <dt className="text-ink-soft">Replies go to</dt>
      <dd className="m-0 font-semibold break-all">{replyTo}</dd>
    </dl>
  );
}

/** The address block: To, the count and what it came from. */
/** `unit` follows the count: "recipients now" for a list counted again at the start (status.html scheduled-list). */
export function EnvelopeTo({ count, children, size = 'sheet', unit }: { count: number; children: ReactNode; size?: 'sheet' | 'page'; unit?: string }) {
  return (
    <dl className="m-0 min-w-0">
      <dt className="text-sm text-ink-soft">To</dt>
      <dd className="m-0">
        <strong className={`block leading-none font-bold tracking-tight tabular-nums ${size === 'page' ? 'text-5xl max-sm:text-4xl' : 'text-4xl'}`}>
          {count.toLocaleString('en')} <small className="text-xl font-semibold">{count === 1 ? 'recipient' : 'recipients'}{unit && ` ${unit}`}</small>
        </strong>{' '}
        {children && <div className="mt-2 border-t border-brand-kraft-rule pt-2 text-ink-soft">{children}</div>}
      </dd>
    </dl>
  );
}

/** A perforated stamp, rotated 2° (DESIGN.md Shapes). Decorative: the facts say the same in words. */
export function Stamp({ children, small }: { children: ReactNode; small?: ReactNode }) {
  return (
    <p
      aria-hidden="true"
      className="m-0 grid min-h-[92px] w-[84px] rotate-2 place-items-center content-center self-start border-[6px] border-dotted border-accent bg-accent bg-clip-padding px-1 py-2 text-center font-bold text-primary outline-1 -outline-offset-[10px] outline-input max-sm:hidden"
    >
      {children}
      {small && <small className="block text-xs font-normal">{small}</small>}
    </p>
  );
}

const TONE = {
  live: 'border-primary bg-accent text-primary',
  ok: 'border-success bg-success-muted text-success',
  warn: 'border-warning bg-warning-muted text-warning',
} as const;

/**
 * The postmark (DESIGN.md Postmark (outcome)): a 132 px circle, 3 px double border, rotated -8°, with wavy
 * cancellation lines (decorative). Its words are the outcome, read as "Status: Sent, 30 Oct 2026, 11:04 am SGT".
 */
export function Postmark({ tone, title, children }: { tone: keyof typeof TONE; title: string; children?: ReactNode }) {
  return (
    <p className={`relative m-0 self-center justify-self-end ${TONE[tone].split(' ').at(-1)}`}>
      <svg aria-hidden="true" viewBox="0 0 64 44" className="absolute top-[18px] -left-[60px] h-11 w-16 max-lg:hidden" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M2 8c5-4 10 4 15 0s10 4 15 0 10 4 15 0 10 4 15 0M2 22c5-4 10 4 15 0s10 4 15 0 10 4 15 0 10 4 15 0M2 36c5-4 10 4 15 0s10 4 15 0 10 4 15 0 10 4 15 0" />
      </svg>
      <span className={`grid size-[132px] -rotate-8 place-items-center content-center rounded-full border-[3px] border-double p-3 text-center text-xs leading-tight ${TONE[tone]}`}>
        <span className="sr-only">Status: </span>
        <strong className="block text-base">{title}</strong>
        {children}
      </span>
    </p>
  );
}

/** A field name as a chip (navy soft, navy 600, 4 px; DESIGN.md field chips). `wrap` lets a long name break. */
export function FieldChip({ children, wrap }: { children: ReactNode; wrap?: boolean }) {
  return <span className={`rounded-sm bg-accent px-1 font-semibold text-primary [box-decoration-break:clone] ${wrap ? '' : 'whitespace-nowrap'}`}>{children}</span>;
}

/** Text with each {{field}} drawn as a field chip (navy soft, navy 600, 4 px; DESIGN.md ledger "Raw {{clinic}}"). */
export function FieldText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\{\{\s*[\w-]+\s*\}\})/).map((part, i) =>
        i % 2 ? (
          <FieldChip key={i}>{part.replace(/\s/g, '')}</FieldChip>
        ) : (
          part
        ),
      )}
    </>
  );
}
