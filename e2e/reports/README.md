# Synthetic E2E reports

`npm run e2e:synthetic` writes each run here:

- `<runId>.json` / `<runId>.md` — full report (summary, per-step checks with expected/actual, coverage matrix, cleanup + artifact audit, timings).
- `<runId>/` — screenshots captured when a step fails.
- `latest.md` (committed) — copy of the most recent run's report. `latest.json` is gitignored.

`npm run e2e:b-sweep` and `npm run e2e:stress` write the same files and refresh `latest-b-sweep.md` / `latest-stress.md` (committed) instead of `latest.md`.

An aborted run (for example a sign-up rate limit) never refreshes the `latest*` copies, so they always hold the last complete report.

Only `README.md`, `latest.md` and `latest-*.md` are tracked; see `docs/e2e.md`.
