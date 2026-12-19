# Postwoman

Postwoman is a ground-up rewrite of Postman (legacy.postman.gov.sg), the Singapore government's
platform for public officers to send mass email, SMS and Telegram messages to citizens.

## Hard rules (apply to every agent and teammate)

1. **Never write to `opengovsg/postmangovsg`.** It is reference material only. Do not edit, commit,
   push, open PRs or file issues against it. Its read-only clone lives in `./legacy/`
   (run `scripts/fetch-legacy.sh` to create it).
2. **All output goes to this repo (`pregnantboy/postwoman`).** Docs under `docs/rewrite/`,
   code under `apps/` and `packages/`; Pulumi lives in the separate repo `../postwoman-infra` (D-213).
3. **AWS only** for infrastructure. The team designs it in `docs/rewrite/infra.md` and writes the
   Pulumi in `../postwoman-infra` (D-213). Never deploy or call AWS APIs with real credentials.
4. **Stack:** TypeScript on Node.js, pnpm workspaces. Email only, via Amazon SES. Queues: BullMQ Pro.
   IaC is Pulumi in `../postwoman-infra`; only the human runs `pulumi up`.
5. **Cite the legacy source.** When a doc or design describes existing behaviour, name the
   `legacy/...` file it came from.

## File ownership (avoids teammates overwriting each other)

| Path | Owner |
|---|---|
| `docs/rewrite/backlog.md`, `docs/rewrite/decisions.md`, `docs/rewrite/legacy-inventory.md`, `apps/web/PRODUCT.md` | product-manager (lead) |
| `docs/rewrite/architecture.md`, `docs/rewrite/adr/`, `docs/rewrite/migration.md` | system-architect |
| `docs/rewrite/infra.md` | infra-expert |
| `../postwoman-infra` repo (Pulumi) | infra-expert writes it, product-manager leads (D-213); the human creates AWS accounts and runs `pulumi up` |
| `docs/rewrite/ux/`, `apps/web/DESIGN.md`, `apps/web/.impeccable/` | ux-designer |
| `apps/`, `packages/`, root `package.json`, `docker-compose.yml`, CI config | fullstack-engineer |

To change a file you don't own, message its owner instead of editing it.
