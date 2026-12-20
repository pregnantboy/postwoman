import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// S-159 (design D-0): the Vercel demo's deploy files stay in step with what they copy or call.
const root = new URL('../../../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');

describe('Vercel demo files (S-159)', () => {
  it('Dockerfile.vercel is the Dockerfile but for the header and the token as a build-stage ARG', () => {
    // Comments aside, the only differences: the secret mount gives way to one ARG in the build stage.
    const code = (s: string) => s.split('\n').filter((l) => !l.startsWith('#'));
    const docker = code(read('Dockerfile'));
    const vercel = code(read('Dockerfile.vercel'));
    const secret = 'RUN --mount=type=secret,id=npm_token,env=NPM_TASKFORCESH_TOKEN \\';
    const cache = '    --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \\';
    const i = docker.indexOf(secret);
    expect(i).toBeGreaterThan(0);
    expect(docker[i + 1]).toBe(cache);
    const expected = [...docker.slice(0, i), 'ARG NPM_TASKFORCESH_TOKEN', `RUN ${cache.trim()}`, ...docker.slice(i + 2)];
    expect(vercel).toEqual(expected);
    // The ARG sits in the build stage, before the shipped stage starts.
    const shipped = vercel.findLastIndex((l) => l.startsWith('FROM '));
    expect(vercel.indexOf('ARG NPM_TASKFORCESH_TOKEN')).toBeLessThan(vercel.indexOf('FROM build AS prod-deps'));
    expect(vercel.slice(shipped).join('\n')).not.toContain('NPM_TASKFORCESH_TOKEN');
  });

  it('vercel.json: Singapore, main only, one worker Daemon that migrates as migrator_user, seeds, then becomes the worker', () => {
    const json = JSON.parse(read('vercel.json')) as {
      regions: string[];
      git: { deploymentEnabled: Record<string, boolean> };
      daemons: Record<string, { entrypoint: string; command: string[]; instances: Record<string, number> }>;
    };
    expect(json.regions).toEqual(['sin1']);
    expect(json.git.deploymentEnabled).toEqual({ '**': false, main: true });
    const worker = json.daemons.worker!;
    expect(existsSync(new URL(worker.entrypoint, root))).toBe(true);
    expect(worker.instances).toEqual({ sin1: 1 });
    const [sh, flag, script] = worker.command;
    expect([sh, flag]).toEqual(['sh', '-c']);
    // migrate first, as migrator_user, with its own session options; then exec, so SIGTERM reaches Node (no init in the image).
    expect(script).toMatch(/^DATABASE_URL="\$MIGRATOR_DATABASE_URL" DB_OPTIONS="[^"]+" node packages\/core\/dist\/db\/migrate\.js && /);
    expect(script).toMatch(/&& exec node apps\/worker\/dist\/main\.js --role=all$/);
    // Then the demo's own seed (S-164), never db/seed.ts, which seeds a real-domain officer.
    expect(script).toContain('&& node packages/core/dist/demo/seed.js && exec');
    expect(script).not.toContain('db/seed.js');
  });
});
