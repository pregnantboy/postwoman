import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import moduleBoundaries from './eslint-rules/module-boundaries.js';

// Workspaces are imported by package name and entry point only, never by deep path. The exceptions
// are templating's server-only subpaths (cheerio, P-11), which browser code may not import at all, and
// templating/unlock, the citizen unlock page's slice (no mustache, no cheerio; SA-66 §6.3).
const serverSubpaths = ['@postwoman/templating/template', '@postwoman/templating/theme'];
const entryOnly = {
  group: ['@postwoman/*/*', ...serverSubpaths.map((p) => `!${p}`), '!@postwoman/templating/unlock', '**/packages/**', '**/apps/**'],
  message: 'Import workspace packages by name through their entry point.',
};
// Browser-side and shared packages must not pull in server-only code (FE-5).
const serverOnly = {
  group: ['@postwoman/core', '@postwoman/testkit', ...serverSubpaths],
  message: 'Server-only package; not allowed in browser or shared code.',
};

export default defineConfig(
  { ignores: ['legacy/', 'reference/', 'docs/', '**/dist/', '**/node_modules/', '**/playwright-report/', '**/test-results/', '**/test-results-stack/', '**/storybook-static/', 'apps/docs/.next/', 'apps/docs/out/', 'apps/docs/.source/', 'apps/docs/next-env.d.ts'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    plugins: { postwoman: { rules: { 'module-boundaries': moduleBoundaries } } },
    rules: {
      'postwoman/module-boundaries': 'error',
      'no-restricted-imports': ['error', { patterns: [entryOnly] }],
      // withTx retries a transaction that hit a stale writer after failover (arch §7.3).
      'no-restricted-syntax': [
        'error',
        { selector: "CallExpression[callee.property.name='transaction']", message: 'Use withTx(db, fn) from core/db, which retries after a failover.' },
      ],
    },
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly', fetch: 'readonly', Buffer: 'readonly' } },
  },
  {
    files: ['apps/web/**', 'packages/contracts/**', 'packages/templating/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [entryOnly, serverOnly] }] },
  },
);
