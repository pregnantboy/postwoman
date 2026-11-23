import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { precompress } from './precompress.js';

/** Dev only: /p?id=… is the citizen unlock page, as the api serves it in AWS (apps/api/src/protected.ts). */
const unlockPage = (): Plugin => ({
  name: 'postwoman-unlock-page',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (req.url === '/p' || req.url?.startsWith('/p?')) req.url = `/unlock.html${req.url.slice(2)}`;
      next();
    });
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), precompress(), unlockPage()],
  // Everything `/` loads statically in one file (IE-57, infra.md §1.2 (14)): otherwise each lazy route that shares an
  // entry module splits it into its own small chunk, all still loaded on `/` (FE-116: +1.2 kB of overhead).
  build: { rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'app', tags: ['$initial'] }] } } } },
  // Shared shapes from source, so the web build needs no workspace build first (CI e2e job).
  resolve: {
    alias: {
      '@/': fileURLToPath(new URL('./src/', import.meta.url)),
      '@postwoman/contracts': fileURLToPath(new URL('../../packages/contracts/src/index.ts', import.meta.url)),
      '@postwoman/templating': fileURLToPath(new URL('../../packages/templating/src/index.ts', import.meta.url)),
    },
  },
  // Dev server only: the api serves the built SPA in AWS (D-027).
  // Test output under apps/web isn't app code: a trace written mid-run would otherwise reload the page.
  server: {
    // /unsubscribe: the citizen page and one-click POST are the api's (D-147 (1)), so fake-inbox links work on the dev port.
    proxy: Object.fromEntries(['/api', '/unsubscribe'].map((path) => [path, process.env.API_PROXY_TARGET ?? 'http://localhost:3000'])),
    watch: { ignored: ['**/test-results*/**', '**/playwright-report/**', '**/ux-review/**', '**/storybook-static/**'] },
  },
});
