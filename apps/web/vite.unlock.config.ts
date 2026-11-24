import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { precompress } from './precompress.js';

// The citizen message page (S-044, D-164; SA-66 §6.3; ADR 0006 §6): its own build into the officer app's dist, so it
// shares no chunk with the officer entry (IE-60: the `$initial` group in vite.config.ts would pull shared modules into
// `app`). No React. `unlock` (S-146) serves it, with its script and CSS, under /p.
export default defineConfig({
  plugins: [precompress()],
  build: { emptyOutDir: false, rolldownOptions: { input: { unlock: fileURLToPath(new URL('./unlock.html', import.meta.url)) } } },
});
