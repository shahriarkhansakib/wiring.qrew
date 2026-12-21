---
name: pre-pr-check
description: Run the quick CI checks locally with quiet output (CI runs the full gate), then confirm the issue branch is safe to push and open as a draft pull request into main. Use before saying a task is finished, before pushing, and before opening a PR.
---

# Pre-PR check

## 1. Run the quick checks

**The full CI run is the gate:** the `verify` job in `.github/workflows/ci.yml` waits for the parallel `checks`
and `build` jobs, which together run every step, including the build, on every pull request
(the smoke render check only when the diff touches the shell, styles, a CSS Module or
`next.config.ts`). Locally you run only the quick checks below, in the
CI's order. If CI changes, follow `ci.yml` and update this list. Run them from the repository
root, report each result honestly (failures too), stop at the first failure, fix it, and start
again from that step. Run each check **once, at the end of the task**, and skip a check whose
"When" does not match the diff (`git diff --name-only origin/main...HEAD`): CI runs every step
anyway. When CI fails, fix the cause and re-run locally only what failed.

| CI step | Local command | When |
| --- | --- | --- |
| Install dependencies | `pnpm install --frozen-lockfile` (if it fails, run `pnpm install` and commit `pnpm-lock.yaml`) | `package.json` or the lockfile changed |
| Lint | `pnpm lint` | always |
| Lint CSS | `pnpm lint:css` | a `.css` file changed |
| Check CSS Module keys | `pnpm check:css-modules` | a `.css` or `.tsx` file changed |
| Check file size budget | `pnpm check:size` | always |
| Check API contracts | `pnpm check:contracts` | `src/contracts/` or `src/mocks/` changed |
| Check OpenAPI spec and mock route coverage | `pnpm spec:openapi:check` (a mock route is missing: add it to `src/contracts/registry/`, then `pnpm spec:openapi` and commit the result) | `src/contracts/` or `src/mocks/` changed |
| Check DB schema | `pnpm schema:check` | `docs/schema/` or `src/contracts/` changed |
| Check agent config is in sync | `pnpm agents:check` (if it fails, run `pnpm agents:sync` and commit the result) | agent files changed (`AGENTS.md`, `CLAUDE.md`, `.agents/`, `.claude/`), `scripts/`, or a feature folder added |
| Test repository scripts | `pnpm test:scripts --reporter=dot` | agent files, `scripts/` or a lint config changed |
| Typecheck | `pnpm typecheck` | always |
| Run unit tests | `pnpm exec vitest related --run --reporter=dot <changed src files>` (tests that import the changed files); the full `pnpm test` only when `src/lib/`, `src/api/`, `src/contracts/`, `src/mocks/` or a config changed | always |
| Build + warning check | `pnpm build` (piped to log) + `node scripts/check-build-warnings.mjs <log>` | when touching routing (`src/app/` routes), config files, `next.config.ts`, `src/components/shell/`, `src/styles/`, or any `*.module.css`; otherwise CI covers it |
| Smoke render | `pnpm test:smoke` | when touching `src/components/shell/`, `src/styles/`, any `*.module.css`, or `next.config.ts`, or when the issue or a reviewer explicitly asks (attach light, dark, and `375px` screenshots to the PR; no screenshots on logic/data-only PRs) |

## 2. Confirm before pushing

- You are on an issue branch named `<type>/<issue>-<slug>`, never `main`
  (`git branch --show-current`).
- Commits use conventional messages (`<type>(<scope>): <what>`) with no AI attribution. Several
  commits are fine: the PR is squash-merged.
- Every changed folder's `AGENTS.md` still describes what the code does.
- New or changed test suites use happy / edge / error sections.
- `git diff origin/main...HEAD` contains no `.env` file, no secret, key, token or password, no
  real personal or client data, no network call, no debug logs and no unrelated changes. Never
  open a `.env` file to check; check the diff.

## 3. Push and open the draft PR

```sh
git push -u origin <type>/<issue>-<slug>
gh pr create --draft --base main --title "<type>(<scope>): <what>" --body-file <pr.md>
```

Write `<pr.md>` in the OS temp directory (never inside the repository working tree). `<pr.md>` follows `.github/pull_request_template.md`, contains `Closes #<issue>` and has the short shape the `task` skill describes (step 8): summary, read these closely, click path (omit uncreated Vercel preview URLs at `gh pr create` time), and checks. Report the PR URL, the check results from step 1 in one line, anything left open, and whether CODEOWNERS review is required (`src/contracts/`, `src/mocks/`).

Never push to `main`, never force-push, never rebase, amend or reset pushed commits, never skip
hooks (`--no-verify`), never mark the PR ready for review, and never merge. If a hook fails,
stop, fix the cause or ask.
