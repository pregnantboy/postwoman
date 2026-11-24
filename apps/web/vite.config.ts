import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { precompress } from './precompress.js';

export default defineConfig({
  plugins: [react(), tailwindcss(), precompress()],
  // Everything `/` loads statically in one file (IE-57, infra.md §1.2 (14)): otherwise each lazy route that shares an
  // entry module splits it into its own small chunk, all still loaded on `/` (FE-116: +1.2 kB of overhead).
  build: { rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'app', tags: ['$initial'] }] } } } },
  // Shared shapes from source, so the web build needs no workspace build first (CI e2e job).
  resolve: {
    alias: {
      '@/': fileURLToPath(new URL('./src/', import.meta.url)),
      '@postwoman/contracts': fileURLToPath(new URL('../../packages/contracts/src/index.ts', import.meta.url)),
      // The subpath first: an alias matches as a prefix.
      '@postwoman/templating/unlock': fileURLToPath(new URL('../../packages/templating/src/unlock.ts', import.meta.url)),
      '@postwoman/templating': fileURLToPath(new URL('../../packages/templating/src/index.ts', import.meta.url)),
    },
  },
  // Dev server only: the api serves the built SPA in AWS (D-027).
  // Test output under apps/web isn't app code: a trace written mid-run would otherwise reload the page.
  server: {
    // /unsubscribe: the citizen page and one-click POST are the api's (D-147 (1)), so fake-inbox links work on the dev port.
    // /a: file download links (S-036, `APP_ORIGIN/a/<id>`), so they reach the api rather than the SPA fallback.
    // /p and /.well-known: the citizen's Singpass pages, which the api serves locally (S-146, UNLOCK_IN_API).
    proxy: Object.fromEntries(['/api', '/unsubscribe', '/a/', '^/p(/|\\?|$)', '/.well-known/'].map((path) => [path, process.env.API_PROXY_TARGET ?? 'http://localhost:3000'])),
    watch: { ignored: ['**/test-results*/**', '**/playwright-report/**', '**/ux-review/**', '**/storybook-static/**'] },
  },
});
