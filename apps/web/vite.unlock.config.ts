import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { precompress } from './precompress.js';

// The citizen unlock page (S-044, D-164; SA-66 §6.3): its own build into the officer app's dist, so it shares no chunk
// with the officer entry (IE-60: the `$initial` group in vite.config.ts would pull shared modules into `app`). No React.
// The api serves dist/unlock.html at /p.
export default defineConfig({
  plugins: [precompress()],
  build: { emptyOutDir: false, rolldownOptions: { input: { unlock: fileURLToPath(new URL('./unlock.html', import.meta.url)) } } },
  worker: { format: 'es' },
  resolve: {
    alias: {
      '@postwoman/contracts': fileURLToPath(new URL('../../packages/contracts/src/index.ts', import.meta.url)),
      '@postwoman/templating/unlock': fileURLToPath(new URL('../../packages/templating/src/unlock.ts', import.meta.url)),
      '@postwoman/templating': fileURLToPath(new URL('../../packages/templating/src/index.ts', import.meta.url)),
      '@postwoman/crypto-protected': fileURLToPath(new URL('../../packages/crypto-protected/src/index.ts', import.meta.url)),
    },
  },
});
