# SA-73: review of `postwoman-infra` against infra.md and ADR 0006

- Reviewer: system-architect. Author of the repo: infra-expert (D-213). Date: 2026-12-19.
- What I read:
  - `../postwoman-infra`, branch `feat/initial-infra`, at **f4ed100**. My first pass was at cb8dea4. The two commits in
    between change `keys/key-account-scp.json` (`kms:EnableKey`, D-215) and the repo name only. I re-read both.
  - infra.md **v0.40** at 5ca3f7e8. The task said v0.39; infra-expert moved it on during the review.
  - ADR 0006 at 42e53085.
  - The app code each claim depends on, in this repo.
- Line numbers in the infra repo are at f4ed100. I did not edit the infra repo.
- Severity:
  - **P0:** an apply fails, or a service cannot start.
  - **P1:** breaks a claim in infra.md or ADR 0006, or blocks turning E14 on.
  - **P2:** drift, or tidying.

## Outcome (D-217, ecc655c0)

- **P1-1:** launch doesn't wait for the key accounts. S-158 turns off the KMS checks and the Singpass import path, and
  infra adds a `singpassVerifiedEmail` stack switch that leaves out `unlock` and the key wiring.
- **P0-2:** option (a), infra adds the key ARNs to worker-send's env, when the switch is on.
- **P1-3, P1-4:** accepted. infra-expert builds them in IE-69. ADR 0006 §5 gets updated once that lands.
- **P1-6:** goes to fullstack-engineer as FE-149.
- **P0-2, app side:** since 30262a6d (FE-150), `loadConfig` takes `worker-send` and `worker-jobs`, and the KMS ARN checks
  apply only to worker-jobs and unlock. So worker-send no longer needs the ARNs at all; infra's env addition is optional.
- **README Q2** stays open for the owner, with the recommendation in the deviations table.
- infra-expert agreed with every P0 and P1 (IE-65 was finished at f4ed100). infra.md is now v0.42; only §1.6 a and the
  repo name changed since v0.40.

## Summary

- **Two P0s.** The api listens on the wrong port. worker-send refuses to start. Both are also missing from infra.md §13's
  env table, so the spec and the code agree with each other but not with the app. A contract test would have caught
  both (P1-7).
- **Key accounts (P1-3, P1-4, P1-5).** The key policies match infra.md §1.6 a, statement for statement. Three gaps sit
  around them:
  - The admin roles in the key account can call `Decrypt` and `GenerateMac` directly.
  - Nothing stops anyone deleting the alarms, filters or topic.
  - Two alarm filters depend on CloudTrail fields nobody has checked.

  Since D-209 removed the second approver, the alarms are what is left, so these matter more now.
- **D-211 launch (P1-1).** As built, the stack can't launch with Singpass-verified email off and no key accounts. That
  is a launch-order question for the PM.
- **Deviations.** I accept all eight in the README. Notes on 3, 5 and 8 are below.

## P0

**P0-1. The api listens on 3000; the ALB sends traffic to 8080.**
- The api's container maps port 8080, and its target group health-checks 8080
  (`src/compute.ts:96-108`, `:369`, `:537`).
- Its env has no `PORT` (`src/compute.ts:423-435`). The app defaults to 3000 (`packages/core/src/config.ts:27`), and the
  image `EXPOSE`s 3000 (`Dockerfile`).
- Only `unlock` sets `PORT=8080` (`src/compute.ts:484`).
- So every api task fails its health check, and the circuit breaker rolls the deploy back. Nobody can sign in.
- **Fix:** add `PORT: "8080"` to the api env. Also add it to infra.md §13's api row (it lists `PORT=8080` for unlock
  only), and assert it in `tests/app-prod.test.ts` beside the unlock assertion at `:184`.

**P0-2. worker-send refuses to start in every AWS environment.**
- Both worker roles load config as service `worker` (`apps/worker/src/main.ts`).
- The production checks for `worker` include `KMS_MSG_KEY_ARN` and `KMS_MAC_KEYS`
  (`packages/core/src/config.ts:200-201`). Unset, they default to the fake KMS's local ARN, which those checks refuse.
- worker-send gets neither (`src/compute.ts:439-453`). worker-jobs does (`:462`).
- infra.md §13's worker-send row also lacks them, and its note ("the `worker` checks apply to both worker roles") lists
  only the SES keys.
- **Fix:** either way works.
  - (a) Infra adds `...singpassKms` to worker-send's env. The ARNs are not secret, and worker-send gets no IAM on the keys.
  - (b) The app checks those two keys only for the jobs role.

  infra-expert and fullstack-engineer should pick one. I lean to (a) for now, because it is one line, and to (b) as part
  of P1-1.

## P1

**P1-1. Launch with E14 off (D-211) needs the key accounts anyway, and `unlock` is always deployed. For the PM.**
- worker-jobs, and worker-send after P0-2, refuse to start without real key-account ARNs (`config.ts:200-201`). So the
  `keys` stacks (S-140) must exist before the first send, even with Singpass-verified email switched off.
- `unlock` is always created, with a minimum of 2 tasks in prod (`stacks/Pulumi.prod.yaml`, `src/compute.ts:570`). The
  `/p` rule always exists (`:121-126`).
- `unlock` refuses to start until `KMS_CANARY_BLOB`, the Singpass client id and its secrets hold real values. A
  `TODO-...` canary even fails the schema regex at `config.ts:148`. Until then it crash-loops, and `/p` answers 503.
- D-211 reads as "launch before Singpass is ready". As built, the key accounts are on the critical path, while Singpass
  onboarding isn't.
- **Proposal:**
  - Infra: a stack switch (for example `singpassVerifiedEmail: false`) that leaves out the `unlock` service, the `/p`
    rule, the key-account statements in the worker-jobs role, the KMS endpoint and `keysProjectInputs`.
  - App: the S-158 switch also turns off the two KMS production checks and the Singpass import path.

  Whether launch should wait for the key accounts is the PM's call. I have sent it to them.

**P1-2. WAF logs keep the citizen cookies in clear.**
- Data protection hashes only `__Host-pw_sess` (`src/waf.ts:171-176`).
- The citizen cookies are `__Secure-pw_cit` (the 15-minute sealed session) and `__Secure-pw_spl` (the login binding)
  (`apps/api/src/unlock/routes.ts:18-19`, ADR 0006 §6). WAF logs carry request headers, so both land in
  `aws-waf-logs-postwoman-<env>`.
- The seal hides what is inside, but a `pw_cit` value can be replayed for up to 15 minutes. Anyone who can read the WAF
  log group could then open that citizen's messages. ADR 0006 N1 lists the "token" among things never logged, and
  infra.md §1.6 b lists WAF logs among its places.
- **Fix:** add both cookie names to the `SINGLE_COOKIE` `HASH` protection.

**P1-3. The key account's admin roles can decrypt and MAC directly, and no alarm catches the MAC side.**
- `KeyAccountRoot` allows `kms:*` (`keys/index.ts:39-46`). `keys-deploy-<tier>` has `AdministratorAccess` (`:118-121`).
  `BreakGlass` is admin too.
- So either role can call `Decrypt` on `msg`, or `GenerateMac` on `nric-mac`, without changing any policy. No
  `KeyChange` page follows.
- `Decrypt` is caught only by `MsgDecryptsOtherPrincipal` (`:263-268`), and only if P1-5 holds.
- `GenerateMac` by those roles is caught only by `MacCalls`, at a threshold of 50,000 per 5 minutes (`:269`).
  - With the MACs from a database breach, someone could hash candidate NRICs at 49,000 per 5 minutes and never page.
  - infra.md §1.6 b has no "other principal" row for MAC calls either, so this is a spec gap as well as a code gap.
- **Fix (code and infra.md §1.6 a, b):**
  - Add an explicit `Deny` on `kms:Decrypt`, `kms:GenerateDataKey*` and `kms:GenerateMac` to both key policies, for every
    principal except the two app roles (`ArnNotEquals aws:PrincipalArn`). Removing it then takes a `PutKeyPolicy`, which
    pages.
  - Add a `MacCallsOtherPrincipal` filter: `GenerateMac` by anyone but worker-jobs or unlock, Sum > 0 → page.
- This also shapes the D-209 sentence I added to ADR 0006 §5. A stolen owner login can do more than change a key policy:
  through `keys-deploy` it can decrypt directly. Once the Deny above is in, my sentence is accurate again. Without it,
  the ADR should say more. I'll update the ADR after the PM rules on the fix.

**P1-4. Nothing protects the alarms themselves.**
- The SCP covers key, IAM and trail actions (`keys/key-account-scp.json`). It does not cover:
  - `cloudwatch:DeleteAlarms`, `DisableAlarmActions` or `PutMetricAlarm`;
  - `logs:DeleteMetricFilter`, `PutMetricFilter`, `DeleteLogGroup` or `PutRetentionPolicy`;
  - `sns:DeleteTopic`, `Unsubscribe`, `SetTopicAttributes` or `RemovePermission`.
- `AccountChange` (`keys/index.ts:302-307`) doesn't watch those events either. Any principal in the key account with
  those permissions can therefore mute `pw-keys-alerts` without a page.
- `keys-deploy` is exempt, so one apply could delete an alarm and change a key policy in the same run.
  - The page needs the alarm to still exist when the log event arrives, which takes minutes.
  - That is the stolen-login case D-209 accepted, and the alarm is its only remaining control.
- **Fix:**
  - Add those actions to the SCP's deny, with the same exemptions.
  - Add their event names to `AccountChange`.
  - For the same-run case: route the key-account trail to an EventBridge rule or alarm in another account (log-archive or
    security), so the deploy role can't reach it. Or record it in infra.md §1.6 as accepted under D-209.

**P1-5. Two alarm filters rest on CloudTrail facts nobody has checked.**
- `MsgDecryptsOtherPrincipal` and `MacCallsUnlock` compare `$.userIdentity.arn` with
  `arn:aws:sts::<app>:assumed-role/postwoman-<env>-unlock/*` (`keys/index.ts:263-275`, infra.md §1.6 b).
- Two things are unverified **(unsure)**:
  - Whether the key owner's copy of a **cross-account** KMS event carries `userIdentity.arn` at all, or only the
    account id.
  - Whether a trailing `*` acts as a wildcard in a JSON filter's `=` and `!=`.
- If either is wrong, `MsgDecryptsOtherPrincipal` either never fires (a missing field matches neither `=` nor `!=`) or
  fires on every open.
- **Fix:** a staging check before S-156: one real `unlock` decrypt and one decrypt by another principal, then read the
  key account's event and confirm each filter.

**P1-6. The upload backstop can't run under the bucket policy that infra.md specifies (app bug, not infra).**
- `DenyUnscannedReads` denies `s3:GetObject` on untagged objects to everyone but GuardDuty (`src/storage.ts:295-304`),
  as infra.md §1.5 says. `HeadObject` is authorised as `s3:GetObject`.
- The backstop (`reconcileFiles`, `packages/core/src/uploads/index.ts:228`) calls `store.exists()` →
  `HeadObject` (`packages/core/src/providers/uploads.ts:146`) on exactly those objects: pending, with no tag.
- That `HeadObject` gets a 403. `missing()` only treats `NoSuchKey` and `NotFound` as absent, so the call throws and the
  whole tick ends. The oldest such row comes first every minute, so the backstop is stuck until someone fixes that row
  by hand. Uploads GuardDuty never scans never become `scan_failed`.
- **Fix in the app (fullstack-engineer):** make `exists()` use `GetObjectTagging` (worker-jobs has it, and the deny
  doesn't cover it) or `ListObjectsV2` with the key as prefix. Keep the bucket policy as it is.

**P1-7. No test checks the task envs against the app's own config checks.**
- `tests/app-prod.test.ts` asserts chosen keys. It can't know what `loadConfig(env, service)` requires, which is how
  P0-1 and P0-2 got through.
- **Fix:** in infra CI, render each task's env, fill secrets with dummy values in the right shape, and run the app
  image's `loadConfig(env, '<service>')` per task. That needs Docker but no AWS.
- Alternatively, the app repo publishes the required keys per service (generated from the `PRODUCTION` table), and the
  infra test reads that file.

**P1-8. `gha-preview` can read every stack secret and every log.**
- It has `kms:Decrypt` with the `alias/pulumi-<env>` condition (`src/github.ts:32-39`), so it decrypts all secrets in
  the stack state. Those include:
  - the Aurora master password: the `Rds` wrapper keeps a `RandomPassword` as `masterPassword` in state
    (`@opengovsg/pulumi-components-rds` `rds-cluster.js:228,273`);
  - the Redis app password (`src/storage.ts:79`).
- It also has `ReadOnlyAccess` (`src/github.ts:30`), which includes CloudWatch Logs reads: the app logs, and the WAF logs
  of P1-2.
- The workflow runs on any PR's own version of `preview.yml`. Anyone who can open a PR in the repo can therefore print
  these values.
- infra.md §4.3 calls the master password break-glass only.
- **Fix:** any of these, for infra-expert to choose:
  - Use RDS-managed master credentials (`manageMasterUserPassword`), if the wrapper can take them, or raise it with the
    wrapper's owners.
  - Narrow `gha-preview` from `ReadOnlyAccess` to what `pulumi preview` reads.
  - Record the exposure in infra.md as accepted while the repo has one writer.

## P2

- **P2-1. App-account KMS key policies delegate to the account root** (`src/kms.ts:17-23`, and the `files` policy in
  `src/edge.ts:104-131`). infra.md §5 says these policies name "specific roles, never `*` in the account". Root
  delegation is the usual AWS pattern, and the IAM side scopes use. Update infra.md §5 to match, or add this as
  deviation 9.
- **P2-2. infra.md §4.3 is stale on the api's attachment prefix.** It says `attachments/incoming/*`. The code grants
  `images/*` and `files/*` (`src/compute.ts:220-221`), which is what the app writes (SA-67). The code is right.
- **P2-3. Compliance-mode Object Lock on `audit` in dev and staging** (`src/storage.ts:330-335`), for 730 days, with no
  app writer yet: no `S3_BUCKET_AUDIT` exists in `config.ts`. A test object written in dev can't be deleted for two
  years. Suggest governance mode, or 1 day, outside prod until Q-I8. `exports` has no app writer yet either, which is
  harmless.
- **P2-4. `KeyChange` doesn't list `TagResource`, `UntagResource` or `UpdateKeyDescription`** (`keys/index.ts:278-293`).
  The SCP blocks these for everyone except the deploy role and `BreakGlass`, but when those two do it, nothing pages.
  This is minor while nothing uses tag-based access.
- **P2-5. Keep ALB access logs off, or strip query strings, if they are ever turned on.** `/p?id=<link_id>` would put
  the link id in them (ADR 0006 N1). Today they are off (`src/compute.ts:77-85`). A comment there would keep it that way.
- **P2-6. The `Rds` wrapper's CMK in prod trusts the OGP central backup account** (`rds-cluster.js:194-214`, through
  `OGP_AWS_ORG_BACKUP_STRATEGY.DAILY`). That is right only if these accounts join OGP's organisation. Under GCC (Q-I7) it
  grants decrypt to an account outside the landing zone. Tie it to README question 1.

## The README's deviations

| # | Deviation | Verdict |
|---|---|---|
| 1 | Two projects, not six | **Accept.** Six stacks with references would add ordering work and no safety for a one-approver repo. `keys` stays separate, which is the split that matters (§1.6 a) |
| 2 | VPC CIDRs `172.20/16`, `172.21/16`, `10.30/16` | **Accept.** They still don't overlap. Update infra.md §3 to the built values, and check with the landing zone (Q-I7) that `172.20-21` isn't taken by a transit network |
| 3 | Aurora through the `Rds` wrapper (own CMK, password in state, IAM auth on) | **Accept, with P1-8 and P2-6.** The own CMK costs nothing at MVP. The cross-account backup vault (§8) must later be allowed on that key, not `data`. IAM auth being on is harmless, since no user is granted `rds_iam` |
| 4 | Raw ECS, not the `Ecs` wrapper | **Accept.** One ALB with two target groups, pinned role names and the circuit breaker are all required by §1.6 c and §8, and the wrapper can't give them |
| 5 | Task definitions and `imageDigest` in this repo | **Recommend keeping it** (README question 2 is the owner's). It keeps `iam:PassRole` on `unlock` and `worker-jobs` out of the app repo's CI, which is the real decrypt boundary (infra.md §1.6 a item 6). Two costs to write down: (a) every deploy is a stack-config change plus a `pulumi up` by the owner, with the migrate-first order in a runbook; (b) an ECS circuit-breaker rollback leaves Pulumi's state naming the bad revision, so the next `up` re-deploys it unless the digest is reverted first |
| 6 | Secrets Manager, not `SsmParams` | **Accept.** It matches §5 |
| 7 | CI roles trust this repo | **Accept.** It matches infra.md v0.40 §4.2 |
| 8 | Boundary exists but `gha-deploy-<env>` doesn't enforce it | **Accept for now, as P2.** infra.md §4.2 says "must". While the deploy role is `AdministratorAccess`, the boundary limits only the workload roles, which it does. Keep the TODO at `src/github.ts:49-51` and list it in infra.md §4.2 as not yet built |

## What I checked and found matching

- **Key policies** (`keys/index.ts:39-106`) against infra.md §1.6 a: the same statements. That covers exact role ARNs,
  the context conditions, `kms:MacAlgorithm` and `aws:SourceVpce` (staging, prod), `DenyDelete` and `DenyLockoutBypass`.
  The canary context (`packages/core/src/singpass/crypto.ts:83`) passes the `msg` conditions. Keys are single-Region,
  with yearly rotation on `msg`.
- **SCP** against §1.6 a item 3 (plus D-215's `EnableKey`). The role names `GithubOidcV2.createRole` makes are exactly
  `keys-deploy-<tier>` at path `/`, so the SCP's ARN patterns match.
- **Trail and alarms** against §1.6 b: a multi-Region trail with no KMS exclusion, the same filter patterns and
  thresholds, the canary excluded from `MsgDecrypts`, and a heartbeat with missing data breaching.
- **App-side IAM:** worker-jobs gets only `GenerateDataKey` and `GenerateMac`, unlock only `Decrypt` and `GenerateMac`,
  and api and worker-send nothing (`src/compute.ts:259-266`). Both roles are protected and named exactly (ADR 0006 §5,
  infra.md §1.6 a).
- **unlock** (ADR 0006 §5, §6; infra.md §13):
  - its own task role, execution role and DB user secret;
  - the env matches the `unlock` production checks;
  - `/health` is served by `createApp` (`apps/api/src/app.ts:90-99`), which unlock uses;
  - its metric names and dimensions match `apps/api/src/metrics.ts:21` and the alarms in `src/alarms.ts:262-326`.
- **api and worker-jobs envs** against `config.ts`'s `PRODUCTION` table: complete apart from P0-1.
- **SES, SNS, SQS and the GuardDuty path** against §6, §6.2 and §1.5.
- **The `uploads` `singpass/` read deny** against §1.6 d.

Not checked: `src/alarms.ts` beyond the unlock and key alarms; WAF rules beyond data protection; the CloudFront header
policies against §1.5 in detail.
