import type * as PageTree from 'fumadocs-core/page-tree';
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/docs/page';
import { createRelativeLink } from 'fumadocs-ui/mdx';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CONTACT_URL } from '@/components/chrome';
import { getMDXComponents } from '@/components/mdx';
import { source } from '@/lib/source';

type Props = { params: Promise<{ slug?: string[] }> };

export default async function Page({ params }: Props) {
  const page = source.getPage((await params).slug);
  if (!page) notFound();
  if (page.slugs.length === 0) return <Home title={page.data.title} description={page.data.description} />;
  const { body: MDX, toc } = await page.data.load();
  return (
    <DocsPage toc={toc} full={page.data.full} breadcrumb={{ enabled: false }}>
      <DocsTitle>{page.data.heading ?? page.data.title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <DocsBody>
        <MDX components={getMDXComponents({ a: createRelativeLink(source, page) })} />
      </DocsBody>
    </DocsPage>
  );
}

/** The guide home as the open book (UX-73 home.html): title and the one line on the left page, the contents on the
 *  right, built from the page tree's groups so it can't drift from the sidebar. Kept at 768 px and wider too (D-207). */
function Home({ title, description }: { title: string; description?: string }) {
  const groups: { name: string; pages: PageTree.Item[] }[] = [];
  for (const node of source.getPageTree().children) {
    if (node.type === 'separator') groups.push({ name: String(node.name), pages: [] });
    else if (node.type === 'page' && groups.length) groups.at(-1)!.pages.push(node);
  }
  return (
    <DocsPage full breadcrumb={{ enabled: false }} tableOfContentPopover={{ enabled: false }} footer={{ enabled: false }} className="pw-book">
      <div className="pw-book__l">
        <div>
          <DocsTitle>{title}</DocsTitle>
          <DocsDescription>{description}</DocsDescription>
        </div>
        <p className="pw-book__contact">
          Something wrong? <a href={CONTACT_URL}>Contact us</a>.
        </p>
      </div>
      <nav className="pw-book__r" aria-label="Contents">
        {groups.map((g, i) => (
          <section key={g.name}>
            <span className="pw-book__n" aria-hidden="true">
              {i + 1}
            </span>
            <h2>{g.name}</h2>
            <ul>
              {g.pages.map((p) => (
                <li key={p.url}>
                  <Link href={p.url}>{p.name}</Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
    </DocsPage>
  );
}

export function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = source.getPage((await params).slug);
  if (!page) notFound();
  return { title: page.slugs.length ? page.data.title : { absolute: page.data.title }, description: page.data.description };
}
