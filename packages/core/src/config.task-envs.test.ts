import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONFIG_KEYS, loadConfig, type Service } from './config.js';

// The ECS env contract (SA-73 P1-7, D-217 (6)): postwoman-infra's tests write every task's env and secret names per
// stack; infra-expert copies that file here when compute.ts changes. Each task must pass its own service's production
// checks, so a missing or wrong value fails here, not at deploy.
interface Task {
  command: string[];
  env: Record<string, string>;
  secrets: string[];
}
const contract = JSON.parse(readFileSync(new URL('../fixtures/ecs-task-envs.json', import.meta.url), 'utf8')) as {
  source: string;
  stacks: Record<string, Record<string, Task>>;
};

/** The services a task's command runs as; [] is the image's CMD, the api (Dockerfile). */
function servicesOf(command: string[]): Service[] {
  const [, script, ...args] = command;
  if (!command.length || script === 'apps/api/dist/main.js') return ['api'];
  if (script === 'apps/api/dist/unlock-main.js') return ['unlock'];
  if (script === 'packages/core/dist/db/migrate.js') return ['migrate'];
  if (script === 'apps/worker/dist/main.js') {
    const role = args.find((a) => a.startsWith('--role='))?.slice('--role='.length) ?? 'all';
    if (role === 'send' || role === 'jobs') return [`worker-${role}`];
    if (role === 'all') return ['worker-send', 'worker-jobs'];
  }
  throw new Error(`unknown task command: ${command.join(' ')}`);
}

// Dummy secrets in the shape the config checks. A new secret name fails until it gets one here.
const KEY32 = Buffer.alloc(32, 9).toString('base64');
const SECRETS: Record<string, string> = {
  DATABASE_URL: 'postgres://app:pw@db.example:5432/postwoman',
  DATABASE_READ_URL: 'postgres://app:pw@db-ro.example:5432/postwoman',
  REDIS_URL: 'rediss://app:pw@redis.example:6379',
  UNSUBSCRIBE_TOKEN_KEYS: `1:${KEY32}`,
  OTP_HMAC_KEY: 'x'.repeat(32),
  SINGPASS_CLIENT_JWKS: '{"keys":[]}',
  CITIZEN_SESSION_KEY: KEY32,
};


const refused = (env: Record<string, string>, services: Service[]) => {
  try {
    loadConfig(env, services);
    return [];
  } catch (err) {
    const m = /^Invalid config: (.+)$/.exec((err as Error).message);
    if (!m) throw err;
    return m[1]!.split(', ');
  }
};

describe(`ECS task envs (${contract.source})`, () => {
  const tasks = Object.entries(contract.stacks).flatMap(([stack, byTask]) => Object.entries(byTask).map(([name, task]) => ({ stack, name, task })));

  it('lists every stack and task', () => {
    // prod-singpass: prod with singpassVerifiedEmail on, the only stack with unlock (infra-expert, FE-150).
    expect(Object.keys(contract.stacks).sort()).toEqual(['dev', 'prod', 'prod-singpass', 'staging']);
    expect(Object.keys(contract.stacks['prod-singpass']!)).toContain('unlock');
    for (const byTask of Object.values(contract.stacks)) expect(Object.keys(byTask)).toEqual(expect.arrayContaining(['api', 'worker-send', 'worker-jobs', 'migrate']));
  });

  it.each(tasks)('$stack $name passes its production checks', ({ task }) => {
    const missing = task.secrets.filter((s) => !(s in SECRETS));
    expect(missing, 'secrets with no dummy value in this test').toEqual([]);
    const env = { NODE_ENV: 'production', ...task.env, ...Object.fromEntries(task.secrets.map((s) => [s, SECRETS[s]!])) };
    expect(refused(env, servicesOf(task.command))).toEqual([]);
  });

  // S-158: the app's switch matches the stack's. A stack with unlock has Singpass-verified email on, so the officer app and
  // worker-jobs must have it on too; a stack without unlock has it off everywhere.
  it.each(Object.entries(contract.stacks))('%s: SINGPASS_VERIFIED_EMAIL is the same on every task, and on only with unlock', (_stack, byTask) => {
    const on = 'unlock' in byTask;
    for (const [name, task] of Object.entries(byTask)) {
      if (name === 'migrate') continue; // migrate reads no feature switch
      expect(task.env.SINGPASS_VERIFIED_EMAIL === 'true', name).toBe(on);
    }
  });

  // SA-72 §5.1: the Vercel demo's switch is never set in AWS (infra.md §13; postwoman-infra has the same test).
  it.each(tasks)('$stack $name never sets DEMO_MODE', ({ task }) => {
    expect(task.env).not.toHaveProperty('DEMO_MODE');
  });

  it.each(tasks)('$stack $name sets only keys the app reads', ({ task }) => {
    const known = new Set<string>([...CONFIG_KEYS, 'AWS_REGION']); // AWS_REGION: read by the AWS SDK
    expect([...Object.keys(task.env), ...task.secrets].filter((k) => !known.has(k))).toEqual([]);
  });
});
