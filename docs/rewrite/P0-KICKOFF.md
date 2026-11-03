# Kickoff prompt: remaining P0s, safe-to-send first (after S-132 + S-033, D-145)

Start a fresh Claude Code session in this repo (lead agent: product-manager), on branch `build/redesign`,
and paste the prompt below. Only the human's untracked files may remain (`AGENTS.md`, `.codex/`,
`.impeccable/`, `.hallmark/` folders, `apps/web/pw-nocors.tmp.config.ts`, `apps/web/src/.DS_Store`).

---

Start the next phase of Postwoman: the remaining P0s, in two waves. Read, in order: `CLAUDE.md`;
`docs/rewrite/tasks.md` "Resume here"; `docs/rewrite/decisions.md` D-120..D-145 (D-144 is the test rule);
`apps/web/PRODUCT.md`; `apps/web/DESIGN.md` (Envelope, the locked visual system); `docs/rewrite/architecture.md`;
`docs/rewrite/adr/` (ADR-0003 suppression, ADR-0005 image hosts); the backlog rows named below in
`docs/rewrite/backlog.md`. Follow CLAUDE.md.

Scope:
- **Wave 1, safe to send to citizens** (no real citizen campaign before this wave is done):
  - S-070: unsubscribe v2 with one-click, RFC 8058 headers;
  - S-063: global blacklist;
  - S-053: finish suppression, the report half;
  - S-062: delivery report export;
  - S-057: auto-halt on bounces;
  - S-055: stop and resume.
- **Wave 2, campaign and API parity:**
  - S-032: templating parity;
  - S-042, S-043: mailing lists;
  - S-054: schedule;
  - S-061: live progress;
  - S-072: protected email unlock page;
  - S-080: API keys;
  - S-082: transactional API.

  Plan wave 2 in tasks.md after wave 1 lands; don't start it in parallel.
- **Out of scope:** S-006 (AWS environments) is the human's Pulumi work. The team only keeps `infra.md` §13 current with what each
  story needs from it.
- New screens need mockups in Envelope (`docs/rewrite/ux/redesign/envelope/`). Show the human whole screens before any
  code on them. The citizen-facing unsubscribe page and the email's unsubscribe footer go to the human first.

Steps:
1. Spawn a fresh team: system-architect, infra-expert, ux-designer, fullstack-engineer, fullstack-engineer-2.
   - Run ListAgents and tell everyone the exact names, and that the PM is reached with `to: "main"`.
   - Brief each teammate from the docs; they see nothing else.
2. Write the wave 1 phase tables in `docs/rewrite/tasks.md`, 5 to 6 tasks per teammate. Each task gives its inputs, output path and definition of done. Cover:
   - design notes and cross-review: the architect and infra review each other;
   - mockups;
   - buildability checks;
   - build;
   - reviews;
   - `/impeccable critique` of new screens;
   - a final invariants sweep.
3. Show the human the wave 1 mockups and wait for a go-ahead before code on those screens. Backend-only work
   (S-063, S-053, the stop/halt engine) can start once its design note is ruled.

Rules:
- **Review and git:** the same protocol as before (D-038, D-078, D-120).
  - Only engineers write app code.
  - Reviewers send pass/fail with file:line to the author and the PM.
  - Everyone commits only their own paths with `git commit -m ... -- <paths>`.
  - Only the PM gives design or layout rulings, and scope questions go to the PM as advice.
- **Screenshots:** at 1280x720 and 320, in `apps/web/ux-review/`.
- **D-075 budgets:** home JS 150 kB gzip, currently 147.2. D-142 applies: anything adding more than about 1 kB to `/` needs a lazy route
  first. CSS 15 kB; fonts 150 kB; the editor chunk is capped at 150 kB.
- **D-144 tests:** run only what a change can break. Docs-only changes need no tests. CSS or copy changes need that surface's mocked spec and its
  screenshots. Logic in one area needs unit tests plus the specs that cover it. A full stack run is only for shared paths (auth, the api, the worker,
  `packages/contracts|core|templating`, migrations, test config) and the closing sweep. Reviewers read results; they don't rerun.
- **Stack runs:** one at a time, announced first, under `caffeinate -dims`, with `--workers=1`. A failed run needs its cause
  named before a rerun counts.
- **Decision log:** record decisions in `decisions.md` objectively, without attributing or quoting the human.

Local stack (ask the human before starting or stopping it):
- **Start it:** `API_HOST_PORT=3002 POSTGRES_HOST_PORT=5433 REDIS_HOST_PORT=6381 pnpm run setup`.
- **Web for testing:** `API_PROXY_TARGET=http://localhost:3002 pnpm --filter @postwoman/web dev -- --port 3000`. The compose web on :5173 has no source mount, so it shows stale code.
- **Fake inbox:** http://localhost:8005.
- **Rebuild after server changes:** `docker compose build ses`, then `docker compose up -d --no-deps --force-recreate api worker`.
- **Sign-in limit:** if stack tests trip it, delete only the `rl:*` Redis keys, never all of Redis:
  `docker compose exec -T redis sh -c "redis-cli --scan --pattern 'rl:*' | xargs -r redis-cli del"`.

Ask me questions one at a time. Don't push or open PRs. When wave 1 is done, summarise what's runnable locally and
how to try it, list open questions, then stop for my review.
