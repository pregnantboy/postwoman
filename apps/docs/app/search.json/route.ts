import { createFromSource } from 'fumadocs-core/search/server';
import { source } from '@/lib/source';

// The prebuilt search index, a static file fetched same-origin (infra.md §1.5 item 11: no server). `.json`, so the
// distribution's directory-index rewrite leaves it alone.
export const revalidate = false;
export const { staticGET: GET } = createFromSource(source, { language: 'english' });
