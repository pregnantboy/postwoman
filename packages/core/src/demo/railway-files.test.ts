import { readFileSync } from 'node:fs';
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
});
