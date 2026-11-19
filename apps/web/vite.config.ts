import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/**
 * IE-51 (a): a .br and a .gz beside each hashed JS, CSS and SVG file in dist/assets, which the api serves by
 * Accept-Encoding (apps/api/src/spa.ts). Done once at build, at the highest levels; fonts are already compressed.
 */
const precompress = (): Plugin => ({
  name: 'postwoman-precompress',
  apply: 'build',
  writeBundle({ dir }) {
    const assets = join(dir!, 'assets');
    for (const name of readdirSync(assets).filter((f) => /\.(js|css|svg)$/.test(f))) {
      const body = readFileSync(join(assets, name));
      writeFileSync(join(assets, `${name}.br`), brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }));
      writeFileSync(join(assets, `${name}.gz`), gzipSync(body, { level: 9 }));
    }
  },
});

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
