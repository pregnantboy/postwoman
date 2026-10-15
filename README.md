# Postwoman

A ground-up rewrite of [Postman](https://legacy.postman.gov.sg), planned and built by a
[Claude Code agent team](https://code.claude.com/docs/en/agent-teams).

## The team

| Agent | Role |
|---|---|
| `product-manager` (lead) | Owns the backlog, decides what gets built, coordinates the team |
| `system-architect` | Target architecture, ADRs, migration plan |
| `infra-expert` | AWS infrastructure design and IaC (AWS only) |
| `ux-designer` | Officer journeys, wireframes, accessibility |
| `fullstack-engineer` | TypeScript/Node code, tests, CI |

Definitions live in `.claude/agents/`. Shared rules are in `CLAUDE.md`.

## Guardrails

The legacy repo `opengovsg/postmangovsg` is **reference only**. It is cloned into `./legacy/`
(gitignored, file permissions read-only, push URL disabled), and `.claude/settings.json` denies
edits there. All work is committed to this repo only.

## Running it

Run it locally in an interactive Claude Code session (agent teams do not work with `-p` or in headless mode).

```sh
git clone https://github.com/pregnantboy/postwoman && cd postwoman
./scripts/fetch-legacy.sh          # read-only clone of the legacy app
claude --agent product-manager     # the PM becomes the team lead
```

`.claude/settings.json` already sets `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`. Then paste the
prompt from [`docs/rewrite/KICKOFF.md`](docs/rewrite/KICKOFF.md).

Tips: in the agent panel below the prompt, use the Up/Down arrows and Enter to open a teammate and message it directly,
Ctrl+T to see the task list. Set `"teammateMode": "auto"` in `~/.claude/settings.json` for tmux
split panes.
