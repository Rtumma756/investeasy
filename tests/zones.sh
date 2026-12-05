#!/usr/bin/env bash
# Zone invariant check — run after EVERY fix touching zones, signals, or
# Power-Chain copy. No fix ships unless this exits 0 (see QUALITY-BAR.md).
# Uses tsx (fetched via npx on first run) to execute the repo's own TS.
set -u
cd "$(dirname "$0")/.."
npx -y tsx tests/zone-invariant.ts
