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

// Refusals known to need app work, with the story that removes them. Delete each entry when it lands.
// S-158: with the Singpass switch off, infra gives worker-jobs no KMS ARNs (D-217 (1)); the app must stop checking them.
// Only while the task has no ARNs: `prod-singpass` (the switch on) must pass in full.
const pending = (name: string, task: Task) => (name === 'worker-jobs' && !task.env.KMS_MSG_KEY_ARN ? ['KMS_MSG_KEY_ARN', 'KMS_MAC_KEYS'] : []);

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

  it.each(tasks)('$stack $name passes its production checks', ({ name, task }) => {
    const missing = task.secrets.filter((s) => !(s in SECRETS));
    expect(missing, 'secrets with no dummy value in this test').toEqual([]);
    const env = { NODE_ENV: 'production', ...task.env, ...Object.fromEntries(task.secrets.map((s) => [s, SECRETS[s]!])) };
    const known = pending(name, task);
    expect(refused(env, servicesOf(task.command)).filter((k) => !known.includes(k))).toEqual([]);
  });

  it.each(tasks)('$stack $name sets only keys the app reads', ({ task }) => {
    const known = new Set<string>([...CONFIG_KEYS, 'AWS_REGION']); // AWS_REGION: read by the AWS SDK
    expect([...Object.keys(task.env), ...task.secrets].filter((k) => !known.has(k))).toEqual([]);
  });
});
