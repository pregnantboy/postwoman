import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

// S-161 (D-215 (2)): the only real SES client in the app is made by createRealSes, which throws under DEMO_MODE. A
// second `new SESv2Client` in app code would be a path the demo guard doesn't cover, so it fails here, not in production.
const repo = new URL('../../../../', import.meta.url).pathname;
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return ['node_modules', 'dist', 'e2e'].includes(e.name) ? [] : sources(path);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [path] : [];
  });
}

it('app code makes a real SES client in one place only: createRealSes', () => {
  const files = ['apps', 'packages'].flatMap((d) => readdirSync(join(repo, d)).map((p) => join(repo, d, p, 'src'))).filter((p) => {
    try {
      return readdirSync(p).length > 0;
    } catch {
      return false;
    }
  });
  const hits = files.flatMap(sources).flatMap((f) => (readFileSync(f, 'utf8').match(/new SESv2Client\(/g) ?? []).map(() => f.slice(repo.length)));
  expect(hits).toEqual(['packages/core/src/providers/mail.ts']);
});
