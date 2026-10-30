# Kickoff prompt: Redesign phase (D-108)

Start a fresh Claude Code session in this repo (lead agent: product-manager) and paste the prompt
below. It assumes branch `build/sprint-6` is checked out with a clean tree (only the human's
untracked `AGENTS.md` and `.codex/` may remain).

---

Start the redesign phase of Postwoman (D-108). Read, in order: `CLAUDE.md`; `docs/rewrite/tasks.md`
"Resume here"; `docs/rewrite/decisions.md` D-098..D-109; `apps/web/PRODUCT.md`;
`apps/web/DESIGN.md` (the interim file listing the critique's issues, 26/40); backlog epic E13
(S-130..S-132) in `docs/rewrite/backlog.md`; and `docs/rewrite/ux/visual-design.md` (the current
Postmark look, which the redesign replaces). Follow CLAUDE.md.

Goal: redesign the whole officer app with the Impeccable skill so it is more intuitive, bolder,
more modern and more aesthetic, while keeping product truth, content, behaviour, every safety rule
(D-008, D-009, D-086, D-101, D-106: Send stays the primary button, D-108), the gov.sg masthead
rules and WCAG 2.2 AA. Done for this phase when a new visual system is chosen and recorded in
`apps/web/DESIGN.md`, the campaign journey (S-131) is rebuilt in it with every "Known issue" in
DESIGN.md fixed or ruled out, and `/impeccable critique apps/web/src/campaigns` scores above 26/40.
S-132 (sign-in, editor, recipients review, citizen email) follows if there is room.

1. Confirm the tree is clean, then create `build/redesign` off `build/sprint-6`.
2. Spawn a fresh team with the agent types system-architect, infra-expert, ux-designer,
   fullstack-engineer, plus fullstack-engineer-2 if two surfaces can be built in parallel without
   touching the same files. Run ListAgents and tell every teammate the exact names, and that the
   PM's address is `team-lead`. Brief each from the docs; they see nothing else.
3. ux-designer now has a shell (D-109): it runs Impeccable itself (`/impeccable` context, critique,
   live) and commits its own paths (`docs/rewrite/ux/`, `apps/web/DESIGN.md`,
   `apps/web/.impeccable/`). It never edits app code.
4. Image generation (D-109): use the `/orchestration` skill to dispatch a Codex worker in Orca for
   UI image generation: 2-3 whole-screen design directions for the campaign page, send dialog and
   status page, then comps of the chosen direction. Images go under `docs/rewrite/ux/redesign/`
   and are design references only; prompts carry no real recipient data, officer emails or message
   content. The human prefers seeing complete directions on real screens, not swatches.
5. Write the redesign task tables in `docs/rewrite/tasks.md` (inputs, output path, definition of
   done, 5-6 tasks per teammate): directions, a choice by the human, DESIGN.md for the chosen
   system, buildability checks by the engineers, build, reviews, re-critique. Show me the plan and
   the directions, and wait for my go-ahead before any code.

Same review protocol and git rules as Sprints 1-6 (D-038, D-078): only engineers write app code;
reviewers review commit ranges; everyone commits only their own paths with
`git commit -m ... -- <paths>`; engineers save review screenshots to `apps/web/ux-review/`,
including one at 1280x720 and one at 320. Only the PM gives design or layout rulings to engineers;
reviewers send inconsistencies to the PM, never relay rulings to each other. When you correct a
ruling, send the final version to everyone affected at once. The local stack runs with
`API_HOST_PORT=3001 REDIS_HOST_PORT=6381 pnpm run setup` on this machine; ask me before starting
or stopping it.

Ask me questions one at a time. Don't push or open PRs. When done, summarise what's runnable
locally and how to try it, list open questions, then stop for my review.
