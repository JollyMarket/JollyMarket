# Synthetic E2E reports

`npm run e2e:synthetic` writes each run here:

- `<runId>.json` / `<runId>.md` — full report (summary, per-step checks with expected/actual, coverage matrix, cleanup + artifact audit, timings).
- `<runId>/` — screenshots captured when a step fails.
- `latest.md` (committed) — copy of the most recent run's report. `latest.json` is gitignored.

Only `README.md` and `latest.md` are tracked; see `docs/e2e.md`.
