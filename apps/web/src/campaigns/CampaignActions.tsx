import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { EllipsisIcon } from 'lucide-react';
import { CAMPAIGN_NAME_MAX, type CampaignListItem } from '@postwoman/contracts';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const CampaignActionDialog = lazy(() => import('./CampaignActionDialog.js'));

// S-022 (UX-72 list.html menu, dup, delete*): each row's Actions menu with Duplicate and Delete. Rename stays on
// the campaign and status pages. Server: SA-68 §3-§4 (D-164 Q-A4). Legacy: DuplicateCampaignModal.tsx (name
// "Copy of …", then the copy opens) and campaign.middleware.ts:184-204 (delete with no status check, which we refuse).

/** Why Delete isn't offered (list.html menu-locked, menu-stopping); null when it is. */
export function deleteBlocked(c: Pick<CampaignListItem, 'status' | 'stopping'>): string | null {
  if (c.stopping) return 'Stopping. Try again in a moment.';
  if (c.status === 'sending') return 'Stop sending first.';
  if (c.status === 'scheduled') return 'Cancel the schedule first.';
  return null;
}

/** The copy's default name: "Copy of …", cut to the name limit (SA-68 §4, D-065). */
export const copyName = (name: string) => `Copy of ${name}`.slice(0, CAMPAIGN_NAME_MAX);

export function CampaignActions({ campaign, onDeleted }: { campaign: CampaignListItem; onDeleted: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<'duplicate' | 'delete' | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const why = deleteBlocked(campaign);
  const whyId = `why-del-${campaign.id}`;
  const label = `Actions for ${campaign.name}`;

  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [open]);
  // Back to the Actions button once a dialog has gone (not while it still traps focus).
  const shut = () => {
    setDialog(null);
    requestAnimationFrame(() => trigger.current?.focus());
  };

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  };
  // The editor's menu keys (RichTextEditor.tsx Menu): arrows, Home, End, Escape back to the button.
  const onMenuKey = (e: KeyboardEvent) => {
    const items = [...list.current!.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key];
    if (e.key === 'Escape') {
      e.preventDefault();
      close(true);
    } else if (e.key === 'Tab') {
      close(false);
    } else if (next !== undefined) {
      e.preventDefault();
      items[(next + items.length) % items.length]!.focus();
    }
  };
  const choose = (d: 'duplicate' | 'delete') => {
    setOpen(false);
    setDialog(d);
  };
  const item = 'flex min-h-8 w-full items-center rounded-md px-2 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:text-primary';

  return (
    <span className="relative inline-block" onBlur={(e) => open && !e.currentTarget.contains(e.relatedTarget) && close(false)}>
      <Button
        ref={trigger}
        type="button"
        variant="outline"
        size="sm"
        className="w-8 px-0"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => e.key === 'ArrowDown' && (e.preventDefault(), setOpen(true))}
      >
        <EllipsisIcon aria-hidden="true" />
      </Button>
      {open && (
        <ul
          role="menu"
          aria-label={label}
          ref={list}
          onKeyDown={onMenuKey}
          className="absolute top-full right-0 z-20 mt-1 min-w-48 rounded-lg border border-input bg-card p-1 text-left text-card-foreground shadow-letter max-sm:right-auto max-sm:left-0"
        >
          <li role="none">
            <button type="button" role="menuitem" tabIndex={-1} className={item} onClick={() => choose('duplicate')}>
              Duplicate
            </button>
          </li>
          <li role="none">
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              aria-disabled={why ? true : undefined}
              aria-describedby={why ? whyId : undefined}
              className={cn(item, why && 'text-muted-foreground')}
              onClick={() => !why && choose('delete')}
            >
              Delete
            </button>
          </li>
          {why && (
            <li role="none" id={whyId} className="px-2 pb-1 text-sm text-muted-foreground">
              {why}
            </li>
          )}
        </ul>
      )}
      {dialog && (
        <Suspense>
          <CampaignActionDialog dialog={dialog} campaign={campaign} onClose={shut} onDeleted={() => (setDialog(null), onDeleted(campaign.name))} />
        </Suspense>
      )}
    </span>
  );
}
