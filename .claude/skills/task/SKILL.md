---
name: task
description: Take one GitHub issue from start to a draft pull request - read it, branch from main, post a plan on the issue and wait for approval, implement with tests, run the checks, review, push and open a draft PR. Use when asked to work on, implement or "/task" an issue number.
---

# /task <issue-number>

The whole loop for one issue. Follow the hard rules in the root `AGENTS.md` (Git) at every step.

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

## 4. Plan, post it, stop

Read the code the issue touches, the nearest `AGENTS.md` of each folder you will edit, and
`.agents/rules/ui-design-standards.md` for any UI work. Write a plan:

- what you found (existing views, store functions, seed data and routes involved);
- the workspace(s) affected (`platform`, `super-admin`, `tenant`, `tenant-super-admin`, `office`,
  `office-admin`, `office-config`, `department`, `member`) and the routes;
- files to change and the approach;
- the data the screen reads and writes, and the rules it implies for the future backend
  (validation, allowed status changes, who may do it). The prototype is the spec for the
  backend team, so say these out loud instead of leaving them inside a `mutate()` call;
- tests (happy / edge / error) and how you will verify in the browser;
- open questions, each with your default answer.

If the issue needs a product decision nobody has made, ask instead of guessing. Post it:

```sh
gh issue comment <n> --body-file <plan.md>
```

Then **stop and wait for approval**, unless the owner told you to continue without it. When the
approval comes with amendments, post them as a comment on the issue before implementing.

## 5. Implement

- Follow the approved plan; if it has to change, say so and why.
- Add or update tests in happy / edge / error sections (`test-suite` skill).
- Update the `AGENTS.md` of every folder whose behaviour changed.
- Commit as you go with conventional messages (`<type>(<scope>): <what>`). No AI attribution:
  no `Co-Authored-By` trailer for an AI and no "Generated with" line, in commits or the PR.

## 6. Check

Run the `pre-pr-check` skill (the same steps as CI `verify`). Fix every failure and run them again.
Report results honestly. Never use `--no-verify`; if a git hook fails, fix the cause or stop and
ask.

## 7. Review

- **Claude Code:** run the `reviewer` subagent (`.claude/agents/reviewer.md`) on the branch.
- **Other tools (Antigravity and others):** go through [`review-checklist.md`](review-checklist.md)
  yourself, against `git diff origin/main...HEAD`.

Fix every blocker and should-fix; fix nits or list them as left open. Re-run step 6 after fixes.

## 8. Push and open a draft PR

```sh
git push -u origin <type>/<n>-<slug>
gh pr create --draft --base main --title "<type>(<scope>): <what>" --body-file <pr.md>
```

The body follows `.github/pull_request_template.md`, with `Closes #<n>`, real "How to test"
steps (with the Vercel preview URL once it exists) and the definition-of-done boxes you actually
met ticked.

## 9. Report

The PR URL, the check results, the review findings and what you did about them, and anything
left open. Never mark the PR ready for review and never merge it: people do both.
