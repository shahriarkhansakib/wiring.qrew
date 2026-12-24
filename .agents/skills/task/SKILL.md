---
name: task
description: Take one GitHub issue from start to a draft pull request - read it, branch from main, post a plan on the issue, implement with tests (stopping only when an open question would change product behaviour), run the quick checks, review, push and open a draft PR. Use when asked to work on, implement or "/task" an issue number.
---

# /task <issue-number>

The whole loop for one issue. Follow the hard rules in the root `AGENTS.md` (Git) at every step.
Keep tokens for the work: CI `verify` is the full gate, so don't run or read back what it already
does, and keep write-ups short.

## 1. Read the issue

```sh
gh issue view <n> --comments
```

Read the body and **every comment**: later comments may approve, amend or narrow the plan.

## 2. Refuse to start when

- `git status --porcelain` prints anything (the working tree is dirty). Report the files and stop;
  never stash, reset or discard someone's changes.
- The issue is closed (`state !== "OPEN"`).
- An open PR already exists for `#<n>` (`gh pr list --state open --search "<n>"`).
- The latest comment marks the issue blocked or waiting on plan revision / owner decision.
- The issue has no **Acceptance criteria** section, or the section is empty. Ask the owner to add
  them and stop.

## 3. Branch from the latest `origin/main`

```sh
git fetch origin
git switch -c <type>/<n>-<slug> origin/main   # e.g. feat/14-office-invoice-list, fix/22-tenant-id-alias
```

`<type>` is a conventional commit type (`feat`, `fix`, `chore`, `docs`, `refactor`, `test`).
`<slug>` is two to four lowercase words from the issue title, joined with `-`. Branch from
`origin/main`, never from a local `main`: it works the same in a plain clone and in a worktree
(where `main` is usually checked out elsewhere), and it never touches `main`.

If you are already on a clean branch named for this issue (the owner created the worktree with it),
keep it. To **resume an existing open issue branch**, switch to it, `git fetch origin` and
`git merge origin/main`; if `eslint-suppressions.json` or `stylelint-baseline.json` conflicts,
regenerate them with `pnpm lint:prune` / `pnpm lint:css:baseline` instead of resolving by hand.
Never reuse a branch from an already-merged PR.

### Working in a worktree

Several issues usually run at once, each in its own worktree that the owner creates
(`git worktree add ../wiring-<n> -b <branch> origin/main`). In a worktree:

- Stay inside this folder. Never edit, switch, move or remove another worktree (`git worktree
  remove` / `move` are blocked); the owner removes worktrees after the merge.
- `.env*` files are not copied into a new worktree, and you never read them: if the task needs one,
  ask the owner to copy it.
- Another worktree may be using port 3000: start `pnpm dev` and `pnpm test:smoke` on a free port
  (`-p 3001` and up) when 3000 is taken.
- `git stash` is shared by every worktree: never pop or drop a stash that is not this issue's.
- Run `pnpm install` once if `node_modules` is missing.

## 4. Plan, post it, continue

Read only the code the issue touches (search large files such as `workspace-config.ts`,
`routes.ts` or the contracts with `rg` instead of reading them whole), the nearest `AGENTS.md` of each folder you will edit, the
`refactor-screen` skill for per-screen refactor issues, and `.agents/rules/ui-design-standards.md`
for any UI work. Write a plan of **at most about one page** that covers only what the issue doesn't
already say; don't restate the issue:

- what you found (views, store functions, contracts, seed data, workspaces and routes involved),
  including any data or backend rule (validation, allowed status changes, who may do it) the
  issue leaves out. The prototype is the spec for the backend team;
- files to change and the approach;
- the tests (happy / edge / error);
- open questions, each with your default answer.

Write `<plan.md>` in the OS temp directory (never inside the repository working tree) and post it:

```sh
gh issue comment <n> --body-file <temp-dir/plan.md>
```

Then **continue implementing** with your default answers. This is the default.

**Stop and wait** for the owner's answer instead when an open question would change **product
behaviour** (what a user sees or can do, a product decision nobody has made), or when the owner
asked you to wait. When an answer comes with amendments that are not on the issue yet, post them
as a comment before implementing them.

## 5. Implement

- Follow the plan (and the `refactor-screen` skill for per-screen refactor issues); if the plan has
  to change, say so and why.
- Add or update tests in happy / edge / error sections (`test-suite` skill). While iterating, run
  only the test files you are writing (`pnpm exec vitest run <path>`); the full checks run once in
  step 6.
- Update the `AGENTS.md` of every folder whose behaviour changed. Whenever any `AGENTS.md` or
  `.agents/` file is edited, run `pnpm agents:sync` and commit the generated `.claude/` and
  `CLAUDE.md` files.
- Commit as you go with conventional messages (`<type>(<scope>): <what>`). No AI attribution:
  no `Co-Authored-By` trailer for an AI and no "Generated with" line, in commits or the PR.
- No screenshots on logic/data-only PRs (a person checks the Vercel preview), **except** PRs
  touching `src/components/shell/`, `src/styles/`, any `*.module.css`, or `next.config.ts` (or when
  the issue or a reviewer explicitly asks) **must** run `pnpm test:smoke` and attach light, dark,
  and `360px` / `1366px` screenshots to the PR.

## 6. Check (quick, quiet)

Run the `pre-pr-check` skill: the quick checks, with output kept to failures. CI `verify` runs the
full suite and the build on every push, and it is the gate. When CI fails, fix the cause and
re-run locally only what failed.

Fix every failure and run that check again. Report results honestly. Never use `--no-verify`; if a
git hook fails, fix the cause or stop and ask.

## 7. Review (risky diffs only)

Run a review **only when the diff touches** `src/contracts/`, `src/mocks/`, `src/api/`,
`src/lib/access.ts` or route/nav permission policies, the data store or seed data, `scripts/`,
lint or CI config, or `next.config.ts`. Otherwise skip it: the owner reviews every PR.

- **Claude Code:** run the `reviewer` subagent (`.claude/agents/reviewer.md`) on the branch.
- **Other tools (Antigravity and others):** go through [`review-checklist.md`](review-checklist.md)
  on `git diff origin/main...HEAD`.

Fix every blocker and should-fix; fix nits or list them as left open. Re-run only the checks the
fixes touch.

## 8. Push and open a draft PR

Write `<pr.md>` in the OS temp directory (never inside the repository working tree), then push and
create the draft PR:

```sh
git push -u origin <type>/<n>-<slug>
gh pr create --draft --base main --title "<type>(<scope>): <what>" --body-file <temp-dir/pr.md>
```

The body follows `.github/pull_request_template.md`, contains `Closes #<n>`. Keep it short and don't
restate the plan:

- **Summary:** 5-10 lines on what changed and why, then a **Read these closely:** line listing the
  hand-written logic files (not generated files, the lockfile or baselines).
- **How to test:** list the route(s) and a short click path (omit uncreated Vercel preview URLs at
  `gh pr create` time rather than guessing them), then a **Checks:** line with the local results,
  for example `Checks: lint, lint:css, typecheck, test: pass`.
- **Screenshots:** attach light, dark, `360px`, and `1366px` screenshots (plus `pnpm test:smoke` output) when
  touching `src/components/shell/`, `src/styles/`, any `*.module.css`, or `next.config.ts`, or when
  the issue or a reviewer explicitly asks. Delete the section on logic/data-only PRs.
- **Backend notes:** keep the section, briefly; write "none" when nothing applies.
- Tick only the definition-of-done boxes you actually met. Leave the Vercel preview and theme
  boxes to the human who checks them, and never tick "I can explain every line": it is the human
  reviewer's statement.

### Then watch CI once

```sh
gh pr checks <pr> --watch
```

- Green: go to step 9.
- Red: read only the failed step's log. If your diff caused it, fix the cause, re-run that check
  locally, push, and watch again. **At most two fix rounds**; then stop and report what is left.
- Red for another reason (also red on `main`, network or runner trouble): don't change code for it.
  Report it.
- Never make CI pass by weakening it: no skipped or loosened test, no raised baseline or budget, no
  edited workflow.
- Don't act on review comments here. The owner sends those separately.

## 9. Report

The PR URL, the check results, the review findings and what you did about them, anything left open,
and an explicit flag if CODEOWNERS review is required (any change under `src/contracts/` or
`src/mocks/`). Never mark the PR ready for review and never merge it: people do both.
