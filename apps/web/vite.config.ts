import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
