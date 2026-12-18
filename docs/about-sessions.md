# About page session data

The public `/about` page imports `src/data/about-sessions.json`, a reviewed, sanitized snapshot of the owner's local **omp** history for this repository. The Next.js server component never reads the raw session archive, and the archive is not served from `public/`.

## Coverage and privacy

The generator discovers the project-specific omp directory derived from the main Git checkout (`~/.omp/agent/sessions/-Repos-JollyMarket` on the owner's machine). It reads top-level primary transcripts and nested sub-agent transcripts. It includes:

- elapsed time from the first through the last recorded event, including idle time;
- primary-session and sub-agent transcript counts;
- provider, model, token, call, and USD cost metadata when omp recorded it (including internal model-usage records);
- only text prompts from primary sessions, in chronological order.

It does **not** publish session titles, assistant responses or thinking, tool calls or outputs, sub-agent assignments/prompts, attachments, raw transcript paths, or non-text message content. Harness reminders are removed. Environment assignments, private keys, bearer/API tokens, JWTs, common provider tokens, URL credentials, secret query parameters, and long secret-like strings are redacted. Cost is the sum of costs reported by omp, not a guarantee of the complete provider bill. The snapshot only covers records available on the machine where the command runs.

Review the generated diff before committing it. Redaction is defense in depth, not a substitute for review.

## Update

```bash
npm run about:sessions
npm run about:sessions -- --check
```

The first command rewrites the JSON only when its deterministic contents change; the second verifies regeneration without writing. A changed snapshot is derived from a changed source archive, not a current-time timestamp. The commands use Node 22's native TypeScript stripping and need no additional runtime package. If omp is still recording, new usage metadata can make `--check` report drift immediately; let active sessions finish or regenerate and review the fresh diff. For a fixture or another omp layout, pass `--sessions-dir /path/to/project/archive`; `--output /path/to/artifact.json` is also available.

## Optional post-commit hook

```bash
npm run about:sessions:hook
```

The opt-in installer copies `scripts/git-hooks/post-commit` to Git's current `hooks/post-commit` path and makes it executable. It is idempotent and refuses to replace an unrelated existing hook. Re-run the installer after intentionally updating the JollyMarket hook. Uninstall with `rm "$(git rev-parse --git-path hooks/post-commit)"` only if that file is the installed JollyMarket hook.

After each commit, the hook regenerates the artifact and leaves any difference **unstaged and uncommitted** for review and inclusion in a later commit. It skips regeneration if the artifact already has staged or unstaged changes. It does not stage files, amend, or auto-commit.

A post-commit hook runs only after Git has created the commit, so its output cannot be included in that same commit. Amending from the hook would silently replace the just-created commit and can recursively trigger the hook; auto-committing would create another hook invocation and a commit loop. Leaving a reviewable dirty artifact is therefore intentional. Run the update command manually before committing when the page should advance in the same commit.
