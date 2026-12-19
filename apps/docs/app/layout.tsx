import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Provider } from '@/components/provider';
import { source } from '@/lib/source';
import './global.css';

export const metadata: Metadata = { title: { template: '%s · Postman guide', default: 'Postman guide' } };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <Provider>
          <DocsLayout tree={source.getPageTree()} nav={{ title: 'Postman guide' }}>
            {children}
          </DocsLayout>
        </Provider>
      </body>
    </html>
  );
}
