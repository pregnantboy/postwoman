'use client';
import { useDocsLayout } from 'fumadocs-ui/layouts/docs';
import Link from 'next/link';
import type { ComponentProps } from 'react';
import { Mark } from '@/components/chrome';

// slots.header, phones only (UX-73 docs/README.md §3): Fumadocs' header with a labelled Menu button instead of a bare
// panel icon, and static rather than sticky (2.4.11).
export function PhoneHeader(props: ComponentProps<'header'>) {
  const { slots } = useDocsLayout();
  return (
    <header id="nd-subnav" {...props} className="pw-subnav [grid-area:header] md:hidden">
      {slots.navTitle && <slots.navTitle />}
      <div className="flex-1" />
      {slots.searchTrigger && <slots.searchTrigger.sm hideIfDisabled className="pw-iconbtn" />}
      {slots.sidebar && (
        <slots.sidebar.trigger className="pw-iconbtn" aria-label="Menu">
          <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
            <path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" strokeWidth="1.6" />
          </svg>
          Menu
        </slots.sidebar.trigger>
      )}
    </header>
  );
}

/** nav.title: the mark, Postman, a hairline, Guide. Links to the guide home. */
export function NavTitle(props: ComponentProps<'a'>) {
  return (
    <Link href="/" {...props} className="pw-title">
      <Mark />
      Postman
      <span className="pw-title__guide">Guide</span>
    </Link>
  );
}

