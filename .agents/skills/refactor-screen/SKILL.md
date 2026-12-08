---
name: refactor-screen
description: The ordered recipe for refactoring one screen - contract, src/api hooks, loading/empty/error states, primitives and tokens, removing its global CSS, splitting large files, its AGENTS.md section and tests. Use for any per-screen refactor issue, or when moving a screen off the old store.
---

# Refactor one screen

Read `.agents/references/feature-structure.md` first. Work through the steps in order; each one
builds on the one before. The `task` skill still runs the issue (branch, plan, checks, PR).

1. **Contract.** Use the schema copied from qrew1 in `src/contracts/qrew1/`. What qrew1 does not
   have goes in `src/contracts/proposed/` with its `@upstream` header (see `src/contracts/AGENTS.md`).
2. **`src/api` hooks.** Add endpoints and hooks (`src/api/AGENTS.md`) and mock handlers with their
   contract test (`src/mocks/AGENTS.md`). The screen stops using `useQrewStore`, `data-store` and `seed-data`.
3. **States.** Loading, empty and error states, using the mock backend's delay and error injection.
4. **Primitives and tokens.** Replace raw controls, repeated layout blocks, and inline styles
   with `@/components/ui` primitives (`Stack`, `Grid`, `PageHeader`, `Toolbar`, `Section`,
   `DescriptionList`, `EmptyState`, plus controls/surfaces; `AppShell` owns the outer page
   container) and tokens. Drive this screen's entries in `eslint-suppressions.json` to 0
   (`pnpm lint:prune`).
5. **Global CSS.** Delete the screen's rules from `src/styles/`. Most should not move anywhere; keep
   only what is specific to the screen, in a CSS Module next to its component. Then run
   `pnpm lint:css:baseline`, and drop a deleted file from `scripts/check-global-styles.mjs`.
6. **Size.** Split files until they are under the budget, or write the reason in
   `file-size-exceptions.json`. Run `pnpm check:size --write`.
7. **Docs.** Rewrite the screen's part of the feature's `AGENTS.md`, `## Data` first: endpoints,
   contract files, and the rules behind each action (validation, status changes, who may do it).
8. **Tests.** Happy paths, edge cases, error cases (`test-suite` skill).
