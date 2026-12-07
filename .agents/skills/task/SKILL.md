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
- The issue has no **Acceptance criteria** section, or the section is empty. Ask the owner to add
  them and stop.

## 3. Branch from an up-to-date `main`

```sh
git switch main
git pull --ff-only
git switch -c <type>/<n>-<slug>      # e.g. feat/14-office-invoice-list, fix/22-tenant-id-alias
```

`<type>` is a conventional commit type (`feat`, `fix`, `chore`, `docs`, `refactor`, `test`).
`<slug>` is two to four lowercase words from the issue title, joined with `-`.

## 4. Plan, post it, continue

Read the code the issue touches, the nearest `AGENTS.md` of each folder you will edit, and
`.agents/rules/ui-design-standards.md` for any UI work. Write a plan of **at most about one page**
that covers only what the issue doesn't already say; don't restate the issue:

- what you found (views, store functions, contracts, seed data, workspaces and routes involved),
  including any data or backend rule (validation, allowed status changes, who may do it) the
  issue leaves out. The prototype is the spec for the backend team;
- files to change and the approach;
- the tests (happy / edge / error);
- open questions, each with your default answer.

Post it:

```sh
gh issue comment <n> --body-file <plan.md>
```

Then **continue implementing** with your default answers. This is the default.

**Stop and wait** for the owner's answer instead when an open question would change **product
behaviour** (what a user sees or can do, a product decision nobody has made), or when the owner
asked you to wait. When an answer comes with amendments that are not on the issue yet, post them
as a comment before implementing them.

## 5. Implement

- Follow the plan; if it has to change, say so and why.
- Add or update tests in happy / edge / error sections (`test-suite` skill).
- Update the `AGENTS.md` of every folder whose behaviour changed.
- Commit as you go with conventional messages (`<type>(<scope>): <what>`). No AI attribution:
  no `Co-Authored-By` trailer for an AI and no "Generated with" line, in commits or the PR.
- **No browser click-through and no screenshots**, unless the issue or a reviewer asks for one.
  The human checks the Vercel preview.

## 6. Check (quick, quiet)

Run the `pre-pr-check` skill: the quick checks, with output kept to failures. CI `verify` runs the
full suite and the build on every push, and it is the gate. When CI fails, fix the cause and
re-run locally only what failed.

Fix every failure and run that check again. Report results honestly. Never use `--no-verify`; if a
git hook fails, fix the cause or stop and ask.

## 7. Review

- **Claude Code:** run the `reviewer` subagent (`.claude/agents/reviewer.md`) on the branch.
- **Other tools (Antigravity and others):** go through [`review-checklist.md`](review-checklist.md)
  yourself, against `git diff origin/main...HEAD`.

Fix every blocker and should-fix; fix nits or list them as left open. Re-run the checks the fixes
touch.

## 8. Push and open a draft PR

```sh
git push -u origin <type>/<n>-<slug>
gh pr create --draft --base main --title "<type>(<scope>): <what>" --body-file <pr.md>
```

The body follows `.github/pull_request_template.md`, with `Closes #<n>`. Keep it short and don't
restate the plan:

- **Summary:** 5-10 lines on what changed and why, then a **Read these closely:** line listing the
  hand-written logic files (not generated files, the lockfile or baselines).
- **How to test:** the Vercel preview link (once it exists) and a short click path, then a
  **Checks:** line with the local results, for example
  `Checks: lint, lint:css, typecheck, test: pass`.
- **Screenshots:** delete the section unless the issue or a reviewer asked for screenshots.
- **Backend notes:** keep the section, briefly; write "none" when nothing applies.
- Tick only the definition-of-done boxes you actually met. Leave the Vercel preview and theme
  boxes to the human who checks them, and never tick "I can explain every line": it is the human
  reviewer's statement.

## 9. Report

The PR URL, the check results, the review findings and what you did about them, and anything
left open. Never mark the PR ready for review and never merge it: people do both.
