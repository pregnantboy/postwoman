import { loader } from 'fumadocs-core/source';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import { defineDocs } from 'fumadocs-mdx/macro';
import { z } from 'zod';

// `title` is the short name in the sidebar; `heading` is the page's question or task, shown as its h1 (UX-73 README).
const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    schema: pageSchema.extend({ heading: z.string().optional() }),
  },
  meta: { schema: metaSchema },
});

// The guide is the whole site, so pages sit at the root: the S-081 reminder emails link to `${GUIDE_URL}/api/keys/#rotate` (D-206).
export const source = loader(docs.toFumadocsSource(), { baseUrl: '/' });
