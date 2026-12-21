import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// S-165 (D-221, D-222 (9)): the Railway demo's deploy files stay in step with what they copy or call.
const root = new URL('../../../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');

describe('Railway demo files (S-165)', () => {
  it('Dockerfile.railway is the Dockerfile but for the header, the token as a build-stage ARG, and no cache mounts', () => {
    const code = (s: string) => s.split('\n').filter((l) => !l.startsWith('#'));
    const docker = code(read('Dockerfile'));
    const railway = code(read('Dockerfile.railway'));
    const secret = 'RUN --mount=type=secret,id=npm_token,env=NPM_TASKFORCESH_TOKEN \\';
    const cache = '--mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \\';
    // The secret mount's RUN is followed by a cache-mount line; the other RUNs start with the cache mount.
    const i = docker.indexOf(secret);
    expect(i).toBeGreaterThan(0);
    expect(docker[i + 1]).toBe(`    ${cache}`);
    const expected = [...docker.slice(0, i), 'ARG NPM_TASKFORCESH_TOKEN', 'RUN \\', ...docker.slice(i + 2)].map((l) => (l === `RUN ${cache}` ? 'RUN \\' : l));
    expect(railway).toEqual(expected);
    expect(railway.join('\n')).not.toContain('--mount');
    // The ARG sits in the build stage, before the shipped stage starts, and the shipped stage never names the token.
    const shipped = railway.findLastIndex((l) => l.startsWith('FROM '));
    expect(railway.indexOf('ARG NPM_TASKFORCESH_TOKEN')).toBeLessThan(railway.indexOf('FROM build AS prod-deps'));
    expect(railway.slice(shipped).join('\n')).not.toContain('NPM_TASKFORCESH_TOKEN');
  });

  // Runs the real script with a stand-in `node` on PATH that records each call: its args, DATABASE_URL and the token.
  const start = (args: string[], env: Record<string, string> = {}) => {
    const dir = mkdtempSync(join(tmpdir(), 'pw-railway-start-'));
    const node = join(dir, 'node');
    writeFileSync(node, '#!/bin/sh\necho "$* | DATABASE_URL=$DATABASE_URL | token=${NPM_TASKFORCESH_TOKEN-unset}" >> "$CALLS"\n');
    chmodSync(node, 0o755);
    const calls = join(dir, 'calls');
    writeFileSync(calls, '');
    const env0 = { PATH: `${dir}:/usr/bin:/bin`, CALLS: calls, DATABASE_URL: 'postgres://server_user@db/pw', NPM_TASKFORCESH_TOKEN: 'npm-token-for-test', ...env };
    const r = spawnSync('sh', [fileURLToPath(new URL('scripts/railway-start.sh', root)), ...args], { env: env0, encoding: 'utf8' });
    return { status: r.status, stderr: r.stderr, calls: readFileSync(calls, 'utf8').trim().split('\n').filter(Boolean) };
  };

  it('railway-start.sh worker: migrates as migrator_user, runs the demo seed, then the worker with both roles; Node never sees the token', () => {
    const r = start(['worker', 'node', 'apps/api/dist/main.js'], { MIGRATOR_DATABASE_URL: 'postgres://migrator_user@db/pw' });
    expect(r.status).toBe(0);
    expect(r.calls).toEqual([
      'packages/core/dist/db/migrate.js | DATABASE_URL=postgres://migrator_user@db/pw | token=unset',
      'packages/core/dist/demo/seed.js | DATABASE_URL=postgres://server_user@db/pw | token=unset',
      'apps/worker/dist/main.js --role=all | DATABASE_URL=postgres://server_user@db/pw | token=unset',
    ]);
    // The last step is exec, so Node is the process that gets SIGTERM (no init in the image).
    expect(read('scripts/railway-start.sh')).toMatch(/^\s+exec node apps\/worker\/dist\/main\.js --role=all ;;$/m);
    expect(read('scripts/railway-start.sh')).not.toContain('db/seed.js');
  });

  it('railway-start.sh api: execs the api without the token; no migrator login stops the worker before migrate; anything else is refused', () => {
    const api = start(['api']);
    expect(api.status).toBe(0);
    expect(api.calls).toEqual(['apps/api/dist/main.js | DATABASE_URL=postgres://server_user@db/pw | token=unset']);
    expect(read('scripts/railway-start.sh')).toMatch(/^\s+exec node apps\/api\/dist\/main\.js ;;$/m);
    const worker = start(['worker']);
    expect(worker.status).not.toBe(0);
    expect(worker.stderr).toContain('MIGRATOR_DATABASE_URL');
    expect(worker.calls).toEqual([]);
    for (const args of [[], ['web']]) {
      const r = start(args);
      expect(r.status, args.join(' ')).toBe(64);
      expect(r.calls).toEqual([]);
    }
  });
});
