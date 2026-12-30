# Agent workflow

How to verify work in this repo.

## Fresh cloud workspace

```bash
pnpm install
pnpm exec guardrails workspace
```

Run this before the first `pnpm check`. It installs the pnpm version this repo pins and finds a Chromium for Playwright. If it prints an `export PLAYWRIGHT_CHROMIUM_PATH=...` line, set that before running browser tests or screenshots.

## Required checks

From the repo root:

```bash
pnpm check
```

That runs lint, typecheck, unit tests and build. CI runs the same command through the shared checks workflow.

## Screenshots

```bash
pnpm screenshots
```

Captures the routes in `screenshots.config.json` or `scripts/screenshots.config.json` at the configured viewports into the configured output directory (gitignored). Reuses a server already on the configured base URL, otherwise starts `startCommand` when the config provides one. The script has a hard timeout so it cannot hang.

When a state needs clicking through, commit a scenario under `scripts/scenarios/` and list it under `scenarios` in the screenshots config, so the next session reuses it. `pnpm screenshots <name>` captures one scenario. What a scenario receives is in the [dev-config README](https://github.com/philcon93/dev-config#screenshots).

Check both widths before considering UI work done.

## Test readiness

Wait for a component's ready signal (visible role, text, `data-ready`, network idle tied to that view) before asserting or sending the next event. Do not retry clicks or keypresses hoping the UI will catch up.

## Live check

Tests can pass while the live site is broken. After a merge reaches production, and before saying that a change is live, open the live site and use the thing that changed.

## Flaky suites

Re-run a failing or suspect suite with the repeat command instead of looping by hand:

```bash
pnpm test:repeat
pnpm test:repeat 10 test
```

Default is 5 repeats of `pnpm test`.
