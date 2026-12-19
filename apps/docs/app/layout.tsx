import '@fontsource-variable/bricolage-grotesque';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Masthead, SiteFooter } from '@/components/chrome';
import { NavTitle, PhoneHeader } from '@/components/header';
import { Provider } from '@/components/provider';
import { source } from '@/lib/source';
import './global.css';

export const metadata: Metadata = { title: { template: '%s · Postman guide', default: 'Postman guide' } };

// Masthead, then Fumadocs' DocsLayout, then the site footer (UX-73 docs/README.md "Masthead and footer").
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <Provider>
          <Masthead />
          <DocsLayout
            tree={source.getPageTree()}
            nav={{ title: 'Postman guide' }}
            slots={{ navTitle: NavTitle, header: PhoneHeader }}
            sidebar={{ collapsible: false }}
            themeSwitch={{ enabled: false }}
            links={[
              {
                // external: a new tab, so it says so (UX-74).
                text: (
                  <>
                    Go to Postman<span className="sr-only"> (opens in a new tab)</span>
                  </>
                ),
                url: 'https://email.postman.gov.sg',
                external: true,
              },
            ]}
          >
            {children}
          </DocsLayout>
          <SiteFooter />
        </Provider>
      </body>
    </html>
  );
}
