import { DocsBody, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/docs/page';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Page not found' };

// out/404.html: CloudFront serves it for a missing page, with status 404 (infra.md §1.5 item 11).
export default function NotFound() {
  return (
    <DocsPage>
      <DocsTitle>Page not found</DocsTitle>
      <DocsBody>
        <p>
          Check the address, or go to the <Link href="/">guide's home page</Link>.
        </p>
      </DocsBody>
    </DocsPage>
  );
}
