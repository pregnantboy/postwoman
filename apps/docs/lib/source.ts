import { loader } from 'fumadocs-core/source';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import { defineDocs } from 'fumadocs-mdx/macro';

const docs = defineDocs({ dir: 'content/docs', docs: { schema: pageSchema }, meta: { schema: metaSchema } });

// The guide is the whole site, so pages sit at the root: the S-081 reminder emails link to `${GUIDE_URL}/api/keys/#rotate` (D-206).
export const source = loader(docs.toFumadocsSource(), { baseUrl: '/' });
