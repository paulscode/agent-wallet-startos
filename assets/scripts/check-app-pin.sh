#!/bin/sh
# Release check: each Dockerfile must pin the Agent Wallet app image of this
# release's core version (x.y.z of the package's x.y.z.N), by digest.
# Usage: check-app-pin.sh <package-version> <dockerfile>...
set -eu
core=$(echo "$1" | cut -d. -f1-3)
shift
status=0
for f in "$@"; do
  pin=$(sed -n 's|^ARG APP_IMAGE=paulscode/agent-wallet:\([0-9.]*\)@sha256:[0-9a-f]\{64\}$|\1|p' "$f")
  if [ "$pin" != "$core" ]; then
    echo "ERROR: $f pins agent-wallet:${pin:-<none, or not by digest>}, expected $core." >&2
    status=1
  fi
done
exit "$status"
