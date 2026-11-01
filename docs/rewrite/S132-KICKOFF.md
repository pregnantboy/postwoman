# Kickoff prompt: S-132 + S-033 (after the redesign phase, D-131)

Start a fresh Claude Code session in this repo (lead agent: product-manager), on branch `build/redesign`,
and paste the prompt below. Only the human's untracked files may remain (`AGENTS.md`, `.codex/`,
`.impeccable/`, `.hallmark/` folders, `apps/web/pw-nocors.tmp.config.ts`).

---

Start the next phase of Postwoman: S-132 (the remaining surfaces in Envelope) and S-033 (server-side
allowed image hosts, P0). Read, in order: `CLAUDE.md`; `docs/rewrite/tasks.md` "Resume here";
`docs/rewrite/decisions.md` D-108..D-131; `apps/web/PRODUCT.md`; `apps/web/DESIGN.md` (Envelope, the
locked visual system); backlog rows S-033, S-034 and S-132 in `docs/rewrite/backlog.md`;
`docs/rewrite/ux/redesign/envelope/README.md`; `docs/rewrite/notes/system-architect-redesign-checklist.md`.
Follow CLAUDE.md.

Scope:
- **S-033** (P0, no design work): the API rejects message bodies with images outside the allow-list, for
  UI and API callers, using the shared `IMAGE_HOSTS` constant in `packages/contracts` that the app CSP
  already uses (D-127). Decide whether the preview route's `img-src https:` narrows to the same hosts.
  Code can start at once.
- **S-132**: move sign-in, the message editor (toolbar, image and link dialogs), the recipients review
  and the citizen email theme (S-034) into Envelope. The campaign page, upload dialog and review panel
  were already rebuilt in Build v4; start S-132 with an audit of what is still in the old Postmark look.
  The citizen email goes to citizens: keep the `.gov.sg` masthead rule, preheader, unsubscribe footer,
  and email-client compatibility (S-034), and show the human the email design before any code on it.

Steps:
1. Spawn a fresh team: system-architect, infra-expert, ux-designer, fullstack-engineer,
   fullstack-engineer-2. Run ListAgents and tell everyone the exact names and that the PM is `team-lead`.
   Brief each from the docs; they see nothing else.
2. Write the phase tables in `docs/rewrite/tasks.md` (inputs, output path, definition of done, 5-6 tasks
   per teammate): S-033 build and cross-review (architect and infra), the S-132 audit, mockups of the
   changed surfaces in `docs/rewrite/ux/redesign/envelope/`, buildability checks, build, reviews,
   `/impeccable critique` of each surface, and a final invariants sweep.
3. Show the human the S-132 mockups (republish the Envelope Mockups artifact,
   https://claude.ai/artifact/Em3HNeAgTM5babwJqDSjPH) and wait for a go-ahead before S-132 code.

Same review protocol and git rules as Build v4 (D-038, D-078, D-120): only engineers write app code;
reviewers review commit ranges and send pass/fail with file:line to the author and the PM; everyone
commits only their own paths with `git commit -m ... -- <paths>`; only the PM gives design or layout
rulings; screenshots at 1280x720 and 320 in `apps/web/ux-review/`; D-075 budgets (home JS 150 kB gzip,
146.3 used; CSS 15 kB; fonts 150 kB).

Local stack (ask the human before starting or stopping it):
`API_HOST_PORT=3002 POSTGRES_HOST_PORT=5433 REDIS_HOST_PORT=6381 pnpm run setup`. Web for testing:
`API_PROXY_TARGET=http://localhost:3002 pnpm --filter @postwoman/web dev -- --port 3000` (S3 CORS only
allows :5173 and :3000). Fake inbox http://localhost:8005. The api and worker share the `postwoman-app`
image built by the `ses` service: `docker compose build ses`, then
`docker compose up -d --no-deps --force-recreate api worker`. The worker image and migration 0009 are
stale on the stack today; refresh them, with the human's OK, before the stack runs. If stack tests trip
the sign-in limit, delete only the `rl:*` Redis keys
(`docker compose exec -T redis sh -c "redis-cli --scan --pattern 'rl:*' | xargs -r redis-cli del"`),
never all of Redis.

Ask me questions one at a time. Don't push or open PRs. When done, summarise what's runnable locally
and how to try it, list open questions, then stop for my review.
