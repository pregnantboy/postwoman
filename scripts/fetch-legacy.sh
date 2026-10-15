#!/usr/bin/env bash
# Clones opengovsg/postmangovsg into ./legacy as READ-ONLY reference material.
# Pushing is disabled on the clone so nothing can ever be written back upstream.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -d legacy/.git ]; then
  git -C legacy pull --ff-only
else
  git clone --depth 1 https://github.com/opengovsg/postmangovsg.git legacy
fi

git -C legacy remote set-url --push origin "PUSH_DISABLED_legacy_is_read_only"
chmod -R a-w legacy
echo "legacy/ is ready (read-only, push disabled)."
