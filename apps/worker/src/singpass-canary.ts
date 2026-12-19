import { loadConfig, singpass } from '@postwoman/core';

// The unlock self-test's canary (S-157, ADR 0006 §9a, infra.md §13): run once per environment as a worker-jobs task
// (the role allowed GenerateDataKey); store what it prints as unlock's KMS_CANARY_BLOB (plain config, not a secret).
// Again after the message key is replaced; automatic rotation keeps old backing keys, so the blob still opens.
const config = loadConfig(process.env, 'worker-jobs');
if (!config.SINGPASS_VERIFIED_EMAIL) throw new Error('the canary needs SINGPASS_VERIFIED_EMAIL=true (S-158)');
console.log(await singpass.makeCanary(singpass.createSingpassKms(config, 'worker-jobs')));
