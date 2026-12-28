#!/usr/bin/env bash
# Moved to tools/claim.sh (28/12/2026, private-repo-plan.md step 4). This line keeps the callers of the old path working.
exec bash "$(dirname "$0")/../tools/claim.sh" "$@"
