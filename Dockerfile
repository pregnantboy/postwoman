# syntax=docker/dockerfile:1
# One image for api, worker, migrate and the local fake SES; the command picks the role
# (infra.md §1, architecture.md §4.3). Build: docker compose build (passes the BullMQ Pro token
# as a BuildKit secret; it never lands in a layer).

FROM node:24.22.0-trixie-slim AS build
# CI=true: non-interactive pnpm (lets the prod install purge dev deps without a TTY prompt).
ENV CI=true
RUN npm install -g pnpm@11.21.0
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
# pnpm 11 won't expand env vars in the committed .npmrc, so the auth line goes in the user config,
# for this RUN only. It holds the ${...} placeholder; the token is the secret mount's env var.
RUN --mount=type=secret,id=npm_token,env=NPM_TASKFORCESH_TOKEN \
    --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    echo '//npm.taskforce.sh/:_authToken=${NPM_TASKFORCESH_TOKEN}' > /root/.npmrc \
    && pnpm fetch --frozen-lockfile \
    && rm /root/.npmrc
COPY . .
# The web build lands in apps/web/dist, which the api serves (S-014). The /editor test harness must
# never ship: VITE_EDITOR_HARNESS is unset here and .env files are dockerignored; the grep proves it.
# Storybook is dev-only (D-116): the second grep proves none of it reached the bundle.
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --offline && pnpm build \
    && ! grep -rqs EditorPage apps/web/dist && ! grep -rqis storybook apps/web/dist

FROM build AS prod-deps
# Fresh install: --prod over the full install would leave dev packages in node_modules/.pnpm.
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    rm -rf node_modules apps/*/node_modules packages/*/node_modules \
    && pnpm install --prod --frozen-lockfile --offline \
    && chmod -R a+rX packages/core/certs # RDS CA bundle (DB_SSL_ROOT_CERT), whatever the host umask was

FROM node:24.22.0-trixie-slim
ENV NODE_ENV=production
WORKDIR /app
# Owned by root, so the app user can't modify its own code.
COPY --from=prod-deps /app /app
USER node
EXPOSE 3000
CMD ["node", "apps/api/dist/main.js"]
