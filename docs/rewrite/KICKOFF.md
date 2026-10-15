# Kickoff prompt: Rewrite Plan v1

Paste this into the lead session (see README for how to start it).

---

We're starting the rewrite of Postman (legacy.postman.gov.sg) as Postwoman. The legacy code is
in `legacy/` (read only). Never write to opengovsg/postmangovsg; all output goes in this repo.
Follow CLAUDE.md.

Create an agent team with four teammates, using these agent types and names:
system-architect, infra-expert, ux-designer, fullstack-engineer. You are the product manager
and team lead.

Goal for this session: **Rewrite Plan v1**. No application code yet. It is done when:

1. `docs/rewrite/legacy-inventory.md` lists every user-facing legacy feature with its code path.
2. `docs/rewrite/architecture.md` has Mermaid component diagrams, the target stack, and at least
   3 ADRs in `docs/rewrite/adr/`, each with alternatives and consequences.
3. `docs/rewrite/infra.md` maps every component to an AWS service and covers networking, IAM,
   environments and a rough monthly cost estimate. infra-expert and system-architect have
   reviewed each other's work.
4. `docs/rewrite/ux/` has journeys, wireframes for the 3 most-used officer journeys, and an
   accessibility note. fullstack-engineer has confirmed they are buildable.
5. `docs/rewrite/backlog.md` has prioritised epics with acceptance criteria and an MVP cut line,
   with effort estimates from fullstack-engineer.
6. `docs/rewrite/migration.md` covers data migration and the legacy/new cutover.
7. Every doc cites the legacy files it draws on, and no two docs contradict each other.

Order: you and system-architect build the legacy inventory first, then architecture, infra and
UX run in parallel, then the backlog. Ask me before dropping any legacy feature or locking the
stack. When all 7 are done, give me a summary and the open questions, and wait for my go-ahead
before any code is written.
