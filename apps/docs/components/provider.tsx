'use client';
import { RootProvider } from 'fumadocs-ui/provider/next';
import type { ReactNode } from 'react';
import Search from '@/components/search';

// Light only for now: the look waits on UX-73 and the owner's go-ahead.
export function Provider({ children }: { children: ReactNode }) {
  return <RootProvider search={{ SearchDialog: Search }} theme={{ enabled: false }}>{children}</RootProvider>;
}
