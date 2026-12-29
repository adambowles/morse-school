# Contributing to Morse School

These instructions cover the entire repository. Read this file and [README.md](README.md) before changes. Check the working tree, existing PR and relevant code and tests. Respect the maintainer’s instructions for this task and preserve other contributors’ work.

## Mission

Help a beginner recognise Morse by ear, send accurately and keep coming back. Keep a short session easy to start on a phone or computer. Preserve the distinction between guided practice, course progression and a single-play speed test. Progress, personal bests and rewards must come from real attempts.

## Branches, versions and releases

- Start from current `main` on a focused `feat/`, `fix/` or `docs/` branch. Open a PR against `main`. Revise an existing PR on its own branch. Make a direct commit to `main` only if explicitly authorised for that change.
- Leave PRs unmerged unless asked. Before a requested merge, check that **Branch tests** passed on the current head. Never force-push shared history or publish a tag, image or release without authorisation.
- Use only `[project].version` in [pyproject.toml](pyproject.toml) for the application version. Every update PR, including docs or CI, gets one patch bump unless another increment is requested. An explicitly authorised direct commit to main gets no bump. Never add a second hardcoded runtime version.
- Branch CI has read-only permissions. Stable `vX.Y.Z` tags trigger admission on the default branch. Keep exact commit, main ancestry and version checks, clean verification and a separate publish job with narrowly scoped write permissions. Pin actions, the Docker base and packages. Commit the npm lockfile.

## Product and code

- Node 24, React/Vite and SQLite. Keep Morse, drills and scoring rules in `shared/`, audio and interaction in `src/`, and HTTP and persistence in `server/`. Keep normal use independent of external services, analytics, microphone access and account setup.
- Use the Web Audio clock. Preserve the 1:3 element ratio and 1:3:7 gaps at standard speed, and the PARIS calibration under Farnsworth spacing. Trigger audio from a user gesture. Stop it on pause, cancellation, navigation and lost key contact. Support touch, pointer and keyboard.
- Keep the 40-lesson order stable for saved profiles. Pass on 90% of characters across ten prompts, and send the new character often enough that missing it alone fails. Keep character-level accuracy separate from prompt scores. Preserve listening-only review data. Avoid revealing a listening answer in the accessible name, placeholder or feedback before submission.
- Validate session records and compute awards on the server. Keep retries idempotent and one-time bonuses atomic. Preserve completed results and settings on upgrade. Use transactional migrations and disposable test databases. Warn before discarding unfinished work.
- Target one learner on a trusted private network. Keep loopback binding by default, bounded inputs, same-origin writes, local assets, non-root execution, the persistent `/data` volume and `/api/health`. Do not introduce trading-app authentication requirements or expose personal practice data in logs or fixtures.

## Interface

Read [LLM UI Smells & How to Avoid Them](https://gist.github.com/birep/bb865b2799d3f86d55fde62d7911afbb) before UI work and review the diff against it. If unavailable, apply these local rules and report the limitation.

- Write plain UK English. Preserve dark grey surfaces, mint actions, legible feedback, purposeful icons and the illustrated radio station. Keep the next lesson prominent and optional controls out of the way.
- Keep visible focus, accessible names, adequate contrast, reduced motion and generous touch targets. Give explicit loading, empty, retry and error states. No fake streaks or placeholder navigation.
- Check a fresh profile and earned progress on desktop, tablet, 390 px and 320 px layouts. Verify real interaction, including key release, audio replay and interruption.

## Validation and handoff

- Inspect relevant tests first. Add deterministic regression coverage. Never weaken assertions to get a pass.
- Run `npm ci`, `npm run check`, `npm test`, `npm run build` and `npm run test:browser`. Use `CHROME_PATH` where needed. For deployment changes run `docker compose config --quiet` and the disposable image smoke in `bash scripts/ci-checks.sh`. Check changed shell files with `bash -n` and workflows with actionlint.
- For docs-only changes verify links, commands, version and `git diff --check`. Keep the README and [Unraid guide](docs/unraid.md) current. Keep release history in GitHub Releases.
- Review the actual diff, CI logs and final head. Resolve problems on the same branch. Report the PR, behaviour, checks run and pending, migrations, configuration and any remaining operator steps. Distinguish an unmerged PR from an available image.
