#!/bin/sh
# The Railway demo's start command (S-165, SA-75 §1, D-222 (9)). Each service's start command in the dashboard is
# `sh scripts/railway-start.sh api` or `sh scripts/railway-start.sh worker`. Only $1 is read: Railway may append the
# image's CMD after the start command, and that is ignored.
set -eu
# The BullMQ Pro token is a build ARG, but Railway also puts it in the runtime env. Node never needs it.
unset NPM_TASKFORCESH_TOKEN
case "${1:-}" in
  api)
    # exec: Node becomes the process that gets SIGTERM, and its handler shuts down within RAILWAY_DEPLOYMENT_DRAINING_SECONDS.
    exec node apps/api/dist/main.js ;;
  worker)
    # Every start, including the restart after the nightly reset (SA-72 §5.3): migrate as migrator_user, the demo seed
    # (never the db seed, db/seed.ts, which seeds a real-domain officer), then the worker with both roles.
    DATABASE_URL="$MIGRATOR_DATABASE_URL" DB_OPTIONS="-c lock_timeout=10s -c idle_in_transaction_session_timeout=60s" \
      node packages/core/dist/db/migrate.js
    node packages/core/dist/demo/seed.js
    exec node apps/worker/dist/main.js --role=all ;;
  *)
    echo "usage: railway-start.sh api|worker" >&2
    exit 64 ;;
esac
