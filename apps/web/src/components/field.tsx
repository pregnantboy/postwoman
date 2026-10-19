import type { ReactNode } from 'react';
import { CircleAlertIcon } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/**
 * A labelled field in the Postmark look (visual-design.md §7, P-2): label (600), hint (small,
 * muted), the error **above** the control with an icon, then the control. The caller wires
 * `aria-describedby` / `aria-invalid` on the control to `${id}-hint` and `${id}-error`.
 * `alert` puts the error in role="alert" (sign-in, create); `errorKey` remounts it so a repeat
 * is heard again.
 */
export function Field({
  id,
  label,
  labelId,
  hint,
  error,
  errorKey,
  alert = false,
  className,
  children,
}: {
  id: string;
  label: string;
  /** For a control labelled by aria-labelledby (the editor) instead of <label for>. */
  labelId?: string;
  hint?: ReactNode;
  error?: ReactNode;
  errorKey?: number;
  alert?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('space-y-0', className)}>
      {labelId ? (
        <p id={labelId} className="text-base font-semibold">
          {label}
        </p>
      ) : (
        <Label htmlFor={id}>{label}</Label>
      )}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 mb-2 text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p key={errorKey} id={`${id}-error`} role={alert ? 'alert' : undefined} className="mt-1 mb-2 flex items-start gap-1.5 text-sm font-semibold text-danger">
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
      {!hint && !error && <div className="h-1" />}
      {children}
    </div>
  );
}
