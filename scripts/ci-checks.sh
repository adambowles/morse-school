#!/usr/bin/env bash
set -euo pipefail
npm ci --no-audit --no-fund
npm run check
for file in scripts/*.sh; do bash -n "$file"; done
npm test
npm run build
npm run test:browser
docker compose config --quiet
version=$(node scripts/check.mjs --version)
docker build "$@" --build-arg "APP_VERSION=$version" -t morse-school:ci .
bash scripts/smoke-container.sh morse-school:ci "$version"
