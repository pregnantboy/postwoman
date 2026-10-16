import { RuleTester } from 'eslint';
import { afterAll, describe, it } from 'vitest';
import rule from './module-boundaries.js';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.afterAll = afterAll;

const file = '/repo/packages/core/src/campaigns/service.ts';

new RuleTester().run('module-boundaries', rule, {
  valid: [
    { filename: file, code: "import { x } from '../delivery/index.js';" },
    { filename: file, code: "import { x } from './repo.js';" },
    { filename: file, code: "import { loadConfig } from '../config.js';" },
    { filename: file, code: "import { z } from 'zod';" },
    { filename: '/repo/packages/core/src/campaigns/schema.ts', code: "import { users } from '../identity/schema.js';" },
  ],
  invalid: [
    { filename: file, code: "import { users } from '../identity/schema.js';", errors: [{ messageId: 'deep' }] },
    { filename: file, code: "import { x } from '../delivery/repo.js';", errors: [{ messageId: 'deep' }] },
    { filename: file, code: "export * from '../db/client.js';", errors: [{ messageId: 'deep' }] },
    { filename: file, code: "await import('../identity/sessions/store.js');", errors: [{ messageId: 'deep' }] },
    {
      filename: '/repo/packages/core/src/campaigns/nested/deep.ts',
      code: "import { x } from '../../recipients/import-rows.js';",
      errors: [{ messageId: 'deep' }],
    },
  ],
});
