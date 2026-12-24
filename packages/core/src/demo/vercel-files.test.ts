import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// S-166 (D-226, SA-72 §9.2 option 1): the Vercel demo's deploy files. GitHub Actions builds the image with the BullMQ Pro
// token as a BuildKit secret; Vercel only pulls the pinned digest.
const root = new URL('../../../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');
const IMAGE = 'vcr.vercel.com/core-products-ogp/postwoman/postwoman-app';
const FROM = new RegExp(`^FROM ${IMAGE.replaceAll('.', '\\.')}@sha256:[0-9a-f]{64}$`);

describe('Vercel demo files (S-166)', () => {
  it('Dockerfile.vercel is one FROM line pinning the workflow image by digest, with no token', () => {
    const code = read('Dockerfile.vercel')
      .split('\n')
      .filter((l) => l.trim() && !l.startsWith('#'));
    expect(code).toHaveLength(1);
    expect(code[0]).toMatch(FROM);
    expect(read('Dockerfile.vercel')).not.toContain('NPM_TASKFORCESH_TOKEN');
  });

  it('demo-image.yml: on push to main only, in the demo-image environment; the token only as a BuildKit secret; only the pin job writes to the repo, after CI passes', () => {
    const wf = read('.github/workflows/demo-image.yml');
    const code = wf
      .split('\n')
      .filter((l) => !l.trimStart().startsWith('#'))
      .join('\n');
    // One trigger: a push to main, except docs-only pushes and the digest pin (D-227 (3)). No pull requests, manual runs,
    // schedules or other workflows.
    expect(code).toMatch(/^on:\n {2}push:\n {4}branches: \[main\]\n {4}paths-ignore: \['docs\/\*\*', '\*\*\/\*\.md', 'Dockerfile\.vercel'\]\n\n/m);
    for (const t of ['pull_request', 'workflow_dispatch', 'workflow_run', 'workflow_call', 'schedule', 'repository_dispatch']) expect(code, t).not.toContain(t);
    expect(code).toContain('    environment: demo-image\n');
    // The token: once, as the Dockerfile's secret id; never a build arg (provenance would record one).
    expect(code.match(/NPM_TASKFORCESH_TOKEN/g)).toHaveLength(1);
    expect(code).toContain('          secrets: npm_token=${{ secrets.NPM_TASKFORCESH_TOKEN }}\n');
    expect(read('Dockerfile')).toContain('--mount=type=secret,id=npm_token,env=NPM_TASKFORCESH_TOKEN');
    expect(code).not.toMatch(/build-args|--build-arg|ARG /);
    // The unchanged Dockerfile, for the image the setup page and Dockerfile.vercel name.
    expect(code).toContain('          file: Dockerfile\n');
    expect(code).toContain(`      IMAGE: ${IMAGE}\n`);
    expect(code).toContain('          platforms: linux/amd64\n');
    // The build job, which holds the token, is read-only to the repo: its only write permission is the OIDC token; no git
    // writes; checkout keeps no credentials.
    const [build, pinJob, ...rest] = code.slice(code.indexOf('\njobs:')).split(/^ {2}(?:push|pin):\n {4}/m).slice(1);
    expect(rest).toEqual([]);
    expect(build!.match(/: write/g)).toEqual([': write']);
    expect(build).toMatch(/^ {6}id-token: write/m);
    expect(build).toMatch(/^ {6}contents: read$/m);
    expect(build).not.toMatch(/git (push|commit|tag)/);
    expect(build).toContain('persist-credentials: false');
    // The pin job (D-231): no secret and no environment; waits for the build and CI, then commits with the pin script.
    expect(pinJob).toMatch(/^needs: push\n/);
    expect(pinJob).not.toMatch(/secrets\.|environment:|id-token/);
    expect(pinJob!.match(/^ {6}\S+: write/gm)).toEqual(['      contents: write']);
    expect(pinJob!.indexOf('--workflow ci.yml')).toBeGreaterThan(0);
    expect(pinJob!.indexOf('--workflow ci.yml')).toBeLessThan(pinJob!.indexOf('scripts/pin-demo-image.sh "$DIGEST"'));
    // Every action pinned to a commit.
    const uses = [...code.matchAll(/uses: (\S+)/g)].map((m) => m[1]!);
    expect(uses.length).toBeGreaterThanOrEqual(4);
    for (const u of uses) expect(u, u).toMatch(/@[0-9a-f]{40}$/);
    expect(uses.some((u) => u.startsWith('vercel/vcr-action/login@'))).toBe(true);
  });

  it('vercel.json: Container preset, Singapore, main only, one worker Daemon from Dockerfile.vercel that migrates as migrator_user, seeds, then becomes the worker', () => {
    const json = JSON.parse(read('vercel.json')) as {
      framework: string;
      regions: string[];
      git: { deploymentEnabled: Record<string, boolean> };
      daemons: Record<string, { entrypoint: string; command: string[]; instances: Record<string, number>; terminationGracePeriodSeconds: number }>;
    };
    expect(json.framework).toBe('container'); // D-224: without it Vercel serves Dockerfile.vercel as a static file
    expect(json.regions).toEqual(['sin1']);
    expect(json.git.deploymentEnabled).toEqual({ '**': false, main: true });
    expect(Object.keys(json.daemons)).toEqual(['worker']);
    const worker = json.daemons.worker!;
    expect(worker.entrypoint).toBe('Dockerfile.vercel');
    expect(existsSync(new URL(worker.entrypoint, root))).toBe(true);
    expect(worker.instances).toEqual({ sin1: 1 });
    expect(worker.terminationGracePeriodSeconds).toBe(30);
    const [sh, flag, script] = worker.command;
    expect([sh, flag]).toEqual(['sh', '-c']);
    // migrate first, as migrator_user, with its own session options; then exec, so SIGTERM reaches Node (no init in the image).
    expect(script).toMatch(/^DATABASE_URL="\$MIGRATOR_DATABASE_URL" DB_OPTIONS="[^"]+" node packages\/core\/dist\/db\/migrate\.js && /);
    // D-228: Vercel has no per-Daemon variables, so the worker's own DB settings go inline before it starts; the project's
    // values are the api's.
    expect(script).toMatch(
      /&& DB_OPTIONS="-c statement_timeout=5min -c lock_timeout=10s -c idle_in_transaction_session_timeout=60s -c transaction_timeout=10min" DB_POOL_MAX=5 DB_READ_POOL_MAX=2 exec node apps\/worker\/dist\/main\.js --role=all$/,
    );
    // Then the demo's own seed (S-164), never db/seed.ts, which seeds a real-domain officer.
    expect(script).toContain('&& node packages/core/dist/demo/seed.js && DB_OPTIONS=');
    expect(script).not.toContain('db/seed.js');
  });

  // Runs the real script in a scratch git repo holding a copy of Dockerfile.vercel.
  const pin = (arg?: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'pw-pin-'));
    const git = (...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { cwd: dir, encoding: 'utf8' });
    git('init', '-q');
    mkdirSync(join(dir, 'scripts'));
    copyFileSync(fileURLToPath(new URL('Dockerfile.vercel', root)), join(dir, 'Dockerfile.vercel'));
    copyFileSync(fileURLToPath(new URL('scripts/pin-demo-image.sh', root)), join(dir, 'scripts/pin-demo-image.sh'));
    git('add', '.');
    git('commit', '-qm', 'base');
    const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' };
    const r = spawnSync('sh', ['scripts/pin-demo-image.sh', ...(arg === undefined ? [] : [arg])], { cwd: dir, env, encoding: 'utf8' });
    return { status: r.status, file: readFileSync(join(dir, 'Dockerfile.vercel'), 'utf8'), log: git('log', '--format=%s', '--name-only') };
  };

  it('pin-demo-image.sh: rewrites only the FROM digest and commits only Dockerfile.vercel; refuses anything but a sha256 digest', () => {
    const hex = 'ab'.repeat(32);
    for (const arg of [`sha256:${hex}`, hex, `${IMAGE}@sha256:${hex}`]) {
      const r = pin(arg);
      expect(r.status, arg).toBe(0);
      expect(r.file).toContain(`\nFROM ${IMAGE}@sha256:${hex}\n`);
      expect(r.file.split('\n').filter((l) => l.startsWith('FROM '))).toHaveLength(1);
      expect(r.log.trim().split('\n').slice(0, 3)).toEqual([`build: pin the demo image to sha256:${hex.slice(0, 12)} (S-166)`, '', 'Dockerfile.vercel']);
    }
    // Refused before it touches git or the file, so these run outside any repo.
    const script = fileURLToPath(new URL('scripts/pin-demo-image.sh', root));
    for (const arg of [undefined, '', 'sha256:abc', `sha256:${'AB'.repeat(32)}`, `sha512:${hex}`, `${hex}\nFROM evil`, `sha256:${hex} `]) {
      const r = spawnSync('sh', [script, ...(arg === undefined ? [] : [arg])], { cwd: tmpdir(), encoding: 'utf8' });
      expect(r.status, JSON.stringify(arg)).toBe(64);
      expect(r.stderr).toContain('usage:');
    }
  }, 30_000);
});
