import type { ReactNode } from 'react';
import { CampaignStamp } from './CampaignStamp.js';

// The coral envelope of the Send, Resume and Retry sheets (D-230; campaign.css `.send`): it carries on from the title's
// band and folds to a point. Return address (From, Replies go to) left, the address block (the count and the file)
// beside it, then the "Starts" stamp with the campaign's own. The status page uses the parts on its field or letter.

export function Envelope({ campaignId, stamp, children }: { campaignId: number; stamp?: ReactNode; children: ReactNode }) {
  return (
    <div className="send__top send__env">
      {children}
      <div className="frank">
        {stamp}
        <CampaignStamp id={campaignId} />
      </div>
    </div>
  );
}

/** Under the coral, clear of its point. */
export const SHEET_BODY = 'space-y-4 px-8 pt-9 max-sm:px-4';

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

/** Flex: when the unit wraps, it sits close under the number, at its own line height. */
export const COUNT_LINE = 'flex flex-wrap items-baseline gap-x-3 leading-none font-bold tabular-nums';
/** The count is the largest type on a sheet and on the status page. */
export const COUNT = { sheet: 'tracking-tight text-[4.4rem] max-lg:text-[3.4rem]', page: 'run__count' };

/** The address block: To, the count and what it came from. */
/** `unit` follows the count: "recipients now" for a list counted again at the start (status.html scheduled-list). */
export function EnvelopeTo({ count, children, size = 'sheet', unit }: { count: number; children: ReactNode; size?: keyof typeof COUNT; unit?: string }) {
  return (
    <dl className="m-0 min-w-0">
      <dt className="text-sm text-ink-soft">To</dt>
      <dd className="m-0">
        <strong className={`${COUNT_LINE} ${COUNT[size]}`}>
          {count.toLocaleString('en')} <small className="text-xl font-semibold tracking-tight">{count === 1 ? 'recipient' : 'recipients'}{unit && ` ${unit}`}</small>
        </strong>{' '}
        {children && <div className="mt-1 text-ink-soft">{children}</div>}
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
  live: 'border-primary bg-card text-primary',
  ok: 'border-success bg-success-muted text-success',
  warn: 'border-warning bg-warning-muted text-warning',
} as const;

/**
 * The postmark (DESIGN.md Postmark (outcome)): a 132 px circle, 3 px double border, rotated -8°, beside the campaign's
 * stamp (decorative). `cancelled`: the run has finished, so its lines cross the stamp (campaign.css). Its words are the
 * outcome, read as "Status: Sent, 30 Oct 2026, 11:04 am SGT".
 */
export function Postmark({ tone, title, campaignId, cancelled, children }: { tone: keyof typeof TONE; title: string; campaignId: number; cancelled?: boolean; children?: ReactNode }) {
  return (
    <div className="frank">
      <p className="m-0">
        <span className={`grid size-[132px] -rotate-8 place-items-center content-center rounded-full border-[3px] border-double p-2 text-center text-xs leading-tight ${TONE[tone]}`}>
          <span className="sr-only">Status: </span>
          <strong className="block text-base">{title}</strong>
          {children}
        </span>
      </p>
      <CampaignStamp id={campaignId} cancelled={cancelled} />
    </div>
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
