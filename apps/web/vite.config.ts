import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Shared shapes from source, so the web build needs no workspace build first (CI e2e job).
  resolve: {
    alias: {
      '@postwoman/contracts': fileURLToPath(new URL('../../packages/contracts/src/index.ts', import.meta.url)),
      '@postwoman/templating': fileURLToPath(new URL('../../packages/templating/src/index.ts', import.meta.url)),
    },
  },
  // Dev server only: the api serves the built SPA in AWS (D-027).
  server: { proxy: { '/api': process.env.API_PROXY_TARGET ?? 'http://localhost:3000' } },
});
