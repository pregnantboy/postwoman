import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { ports } from './ports.js';
import { precompress } from './precompress.js';

export default defineConfig({
  plugins: [react(), tailwindcss(), precompress()],
  // Everything `/` loads statically in one file (IE-57, infra.md §1.2 (14)): otherwise each lazy route that shares an
  // entry module splits it into its own small chunk, all still loaded on `/` (FE-116: +1.2 kB of overhead).
  // Drawn art always loads as a file: Vite would inline an SVG under 4 kB into the JS or CSS, which have budgets.
  build: { assetsInlineLimit: (file) => (file.endsWith('.svg') ? false : undefined), rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'app', tags: ['$initial'] }] } } } },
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
  // strictPort: fail if the port is taken rather than move to one the proxy, S3 CORS and tests don't know. 127.0.0.1,
  // where compose publishes too: on `localhost` vite takes [::1] beside a container's 127.0.0.1 and the clash goes unseen.
  server: {
    host: '127.0.0.1',
    port: ports.web,
    strictPort: true,
    // /unsubscribe: the citizen page and one-click POST are the api's (D-147 (1)), so fake-inbox links work on the dev port.
    // /a: file download links (S-036, `APP_ORIGIN/a/<id>`), so they reach the api rather than the SPA fallback.
    // /p and /.well-known: the citizen's Singpass pages, which the api serves locally (S-146, UNLOCK_IN_API).
    proxy: Object.fromEntries(['/api', '/unsubscribe', '/a/', '^/p(/|\\?|$)', '/.well-known/'].map((path) => [path, process.env.API_PROXY_TARGET ?? `http://localhost:${ports.api}`])),
    watch: { ignored: ['**/test-results*/**', '**/playwright-report/**', '**/ux-review/**', '**/storybook-static/**'] },
  },
});
