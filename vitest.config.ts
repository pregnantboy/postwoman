import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Tests import workspace packages from source, so they run without a build.
const alias = [
  // Subpath exports, e.g. @postwoman/templating/theme → packages/templating/src/theme(.ts|/index.ts).
  { find: /^@postwoman\/([^/]+)\/(template|unlock)$/, replacement: fileURLToPath(new URL('./packages/$1/src/$2.ts', import.meta.url)) },
  { find: /^@postwoman\/([^/]+)\/(theme)$/, replacement: fileURLToPath(new URL('./packages/$1/src/$2/index.ts', import.meta.url)) },
  { find: /^@postwoman\/(.*)$/, replacement: fileURLToPath(new URL('./packages/$1/src/index.ts', import.meta.url)) },
  // apps/web's own `@/…` imports (shadcn's alias, apps/web/components.json).
  { find: /^@\/(.*)$/, replacement: fileURLToPath(new URL('./apps/web/src/$1', import.meta.url)) },
];

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: 'unit',
          include: ['{apps,packages,eslint-rules}/**/*.test.{ts,tsx}'],
          exclude: ['**/*.int.test.ts', '**/node_modules/**', '**/dist/**'],
        },
      },
      {
        resolve: { alias },
        test: {
          name: 'int',
          include: ['{apps,packages}/**/*.int.test.ts'],
          exclude: ['**/node_modules/**', '**/dist/**'],
          testTimeout: 120_000,
          hookTimeout: 120_000,
        },
      },
    ],
  },
});
