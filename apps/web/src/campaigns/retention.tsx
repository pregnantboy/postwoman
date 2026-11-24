import { SINGPASS_RETENTION_DAYS, type SingpassRetentionDays } from '@postwoman/contracts';
import { cn } from '@/lib/utils';

// The expiry choice of a Singpass-verified campaign (D-186, ADR 0006 §7), on its own so the create dialog on the list
// page doesn't pull in the campaign page.

export const RETENTION_WORDS: Record<SingpassRetentionDays, string> = { 30: '30 days', 90: '90 days', 365: '1 year', 730: '2 years' };

/** The four choices as cards (create dialog and Change); one tab stop, arrows move, as a native radio group. */
export function RetentionChoice({ value, onChange, name }: { value: SingpassRetentionDays; onChange: (d: SingpassRetentionDays) => void; name: string }) {
  return (
    <div className="grid grid-cols-4 gap-2 max-sm:grid-cols-2">
      {SINGPASS_RETENTION_DAYS.map((d) => (
        <label
          key={d}
          className={cn(
            'flex cursor-pointer items-center gap-2 rounded-md border bg-card px-3 py-3 font-semibold',
            value === d ? 'border-2 border-primary' : 'border-input',
          )}
        >
          <input type="radio" name={name} value={d} checked={value === d} onChange={() => onChange(d)} />
          {RETENTION_WORDS[d]}
        </label>
      ))}
    </div>
  );
}

export const RETENTION_HINT = 'Counted from when sending starts. Then each message is deleted, and the person sees that it has expired. You can change this until you send.';
