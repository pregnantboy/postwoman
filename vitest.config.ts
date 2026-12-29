import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Tests import workspace packages from source, so they run without a build.
const alias = [
  // Subpath exports, e.g. @postwoman/templating/theme → packages/templating/src/theme(.ts|/index.ts).
  { find: /^@postwoman\/([^/]+)\/template$/, replacement: fileURLToPath(new URL('./packages/$1/src/template.ts', import.meta.url)) },
  { find: /^@postwoman\/([^/]+)\/(theme)$/, replacement: fileURLToPath(new URL('./packages/$1/src/$2/index.ts', import.meta.url)) },
  { find: /^@postwoman\/(.*)$/, replacement: fileURLToPath(new URL('./packages/$1/src/index.ts', import.meta.url)) },
  // apps/web's own `@/…` imports (shadcn's alias, apps/web/components.json).
  { find: /^@\/(.*)$/, replacement: fileURLToPath(new URL('./apps/web/src/$1', import.meta.url)) },
];

// The AWS SDK reads its region from here, as it does in the deployed tasks; without it, tests that build a client pass
// only on a machine with an AWS config. Endpoints are always local fakes.
const env = { AWS_REGION: 'ap-southeast-1' };

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: 'unit',
          env,
          include: ['{apps,packages,eslint-rules}/**/*.test.{ts,tsx}'],
          exclude: ['**/*.int.test.ts', '**/node_modules/**', '**/dist/**'],
        },
      },
      {
        resolve: { alias },
        test: {
          name: 'int',
          env,
          include: ['{apps,packages}/**/*.int.test.ts'],
          globalSetup: ['./packages/testkit/src/build-postgres.ts'],
          exclude: ['**/node_modules/**', '**/dist/**'],
          testTimeout: 120_000,
          hookTimeout: 120_000,
        },
      },
    ],
  },
});
