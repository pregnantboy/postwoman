import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';

/**
 * IE-51 (a): a .br and a .gz beside each hashed JS, CSS and SVG file in dist/assets, which the api serves by
 * Accept-Encoding (apps/api/src/spa.ts). Done once at build, at the highest levels; fonts are already compressed.
 */
export const precompress = (): Plugin => ({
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
