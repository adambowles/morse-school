#!/usr/bin/env bash
set -euo pipefail

# Run this verifier from trusted main, never from the candidate tag's checkout.
# Read candidate metadata as data; no candidate shell/Node/build code executes here.
release_tag=${1:?Usage: bash scripts/verify-release.sh vMAJOR.MINOR.PATCH [expected-commit]}
expected_commit=${2:-$(git rev-parse HEAD)}
if [[ ! "$release_tag" =~ ^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] ||
   [[ ! "$expected_commit" =~ ^[0-9a-f]{40}$ ]]; then
  echo 'Release rejected: invalid stable tag or commit.' >&2
  exit 1
fi
git fetch --no-tags origin +refs/heads/main:refs/remotes/origin/main "+refs/tags/$release_tag:refs/tags/$release_tag"
candidate=$(git rev-parse --verify "refs/tags/$release_tag^{commit}")
if [[ "$candidate" != "$expected_commit" ]]; then
  echo 'Release rejected: tag moved or triggering commit does not match.' >&2
  exit 1
fi
if ! git merge-base --is-ancestor "$candidate" refs/remotes/origin/main; then
  echo 'Release rejected: tagged commit is not contained in main.' >&2
  exit 1
fi
# Only the literal [project].version in the candidate object is accepted.
version=$(git show "$candidate:pyproject.toml" | awk '
  /^\[/ { project = ($0 == "[project]") }
  project && /^version = "[0-9]+\.[0-9]+\.[0-9]+"$/ { n++; value=$3; gsub(/"/,"",value) }
  END { if (n != 1) exit 1; print value }
')
if [[ "$release_tag" != "v$version" ]]; then
  echo 'Release rejected: tag does not match project version.' >&2
  exit 1
fi
printf 'tag=%s\ncommit=%s\nversion=%s\nminor=%s\n' "$release_tag" "$candidate" "$version" "${version%.*}"
