import { loader } from 'fumadocs-core/source';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import { applyMdxPreset } from 'fumadocs-mdx/config';
import { defineDocs } from 'fumadocs-mdx/macro';
import { z } from 'zod';
import { remarkSingpass, SINGPASS_PAGE, singpassOn } from './singpass';

// `title` is the short name in the sidebar; `heading` is the page's question or task, shown as its h1 (UX-73 README).
const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    schema: pageSchema.extend({ heading: z.string().optional() }),
    // The Singpass-verified email switch (S-158): first, so the default plugins (search's structure among them) see the result.
    mdxOptions: applyMdxPreset({ remarkPlugins: (v) => [[remarkSingpass, { on: singpassOn }], ...v] }),
  },
  meta: { schema: metaSchema },
});

// The guide is the whole site, so pages sit at the root: the S-081 reminder emails link to `${GUIDE_URL}/api/keys/#rotate` (D-206).
// With Singpass-verified email off, its page isn't in the site at all (S-158).
const files = docs.toFumadocsSource();
export const source = loader(singpassOn ? files : { files: files.files.filter((f) => !f.path.endsWith(SINGPASS_PAGE)) }, { baseUrl: '/' });
