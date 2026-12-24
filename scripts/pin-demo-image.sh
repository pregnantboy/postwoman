#!/bin/sh
# Pins the demo's image (S-166, D-226 (2)): rewrites the FROM line in Dockerfile.vercel and commits only that file.
# Usage: scripts/pin-demo-image.sh sha256:<64 hex>   (the digest from the Demo image workflow's summary)
# A full reference (…/postwoman-app@sha256:<hex>) works too. Push the commit yourself; Vercel deploys it.
# demo-image.yml runs this after each green build on main (D-231). PIN_NOTE, if set, becomes the commit's body.
set -eu
IMAGE=vcr.vercel.com/core-products-ogp/postwoman/postwoman-app
hex=${1:-}
hex=${hex##*@}
hex=${hex#sha256:}
case "$hex" in *[!0123456789abcdef]* | "") hex= ;; esac
if [ "${#hex}" -ne 64 ]; then
  echo "usage: scripts/pin-demo-image.sh sha256:<64 lowercase hex characters>" >&2
  exit 64
fi
cd "$(git rev-parse --show-toplevel)"
file=Dockerfile.vercel
grep -q "^FROM $IMAGE@sha256:[0-9a-f]\{64\}$" "$file" || { echo "$file has no FROM $IMAGE@sha256:… line to replace" >&2; exit 1; }
sed "s|^FROM $IMAGE@sha256:[0-9a-f]\{64\}$|FROM $IMAGE@sha256:$hex|" "$file" > "$file.tmp"
mv "$file.tmp" "$file"
if git diff --quiet -- "$file"; then
  echo "$file already pins sha256:$hex"
  exit 0
fi
git commit -q -m "build: pin the demo image to sha256:$(printf %.12s "$hex") (S-166)" ${PIN_NOTE:+-m "$PIN_NOTE"} -- "$file"
git log -1 --format='%h %s'
echo "Now push this commit to main. Vercel deploys it."
