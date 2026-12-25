# Review checklist

Review `git diff origin/main...HEAD` (and `git log origin/main..HEAD`) against the issue. Report
each finding as **blocker**, **should-fix** or **nit**, with `file:line` and one sentence on what
is wrong and why. Report "no findings" for a section only after checking it.

## Scope

Review hand-written code and tests. Skip `pnpm-lock.yaml`, the generated agent files
(`CLAUDE.md`, `.claude/rules/`, `.claude/skills/`, the manifest) and the baseline/suppression
files (`eslint-suppressions.json`, `stylelint-baseline.json`) unless the diff changes behaviour
there; a baseline that grows does. Don't check what CI `verify` enforces mechanically (formatting,
lint, types); do check design rules in files lint skips (`src/components/ui/`, `src/theme/`).

## Correctness

- Does the change do what the issue's acceptance criteria say, and nothing unrelated?
- Error paths, empty inputs, `null`/`undefined`, off-by-one, dates and time zones, repeated
  actions (saving twice, deleting something already deleted).
- Changes to `src/lib/types.ts` or the seed data update every view, store function and test
  that uses them.
- Money is handled as an integer in the smallest unit until it is displayed; no float arithmetic
  on amounts.

## The prototype as a spec

This repository shows the backend team what to build, so a screen is only done when its rules
are visible.

- New and migrated screens read and write through `src/api` hooks, with their shapes in
  `src/contracts/`; never `fetch`, `DataStore` or `useQrewStore`.
- A new `no-restricted-imports` suppression or `eslint.config.mjs` exemption that lets a feature
  file import `data-store`, `StoreProvider` or `seed-data` is a **blocker**.
- `schema: null` on an endpoint that answers with a body is a **blocker**: the response goes
  unchecked.
- A change that removes or narrows the `src/contracts/` or `src/mocks/` entries in
  `.github/CODEOWNERS` is a **blocker**.
- On unmigrated screens, every new write goes through a named store method (`s.createX(...)`,
  `s.updateX(...)`) inside `mutate()`, not an anonymous closure that edits the store directly. The
  method name is the future API command.
- Validation, allowed status changes and who may perform the action are written down in the issue
  or the PR, not only implied by the UI.
- Loading, empty and error states exist where a real backend would make them happen.
- Routes carry tenant and office slugs, resolved to ids at the route boundary
  (`src/lib/route-resolver.ts`); no hard-coded or aliased ids outside `SEED_IDS`, and an unknown
  slug or id is "not found", never another record.

- A hand edit in `src/contracts/qrew1/` (anything but a re-copy from qrew1) is a **should-fix**;
  changes go in `src/contracts/proposed/` (see `src/contracts/AGENTS.md`, "Contract lifecycle").
- A screen in `HTTP_ALLOWED_VIEWS` calling an endpoint whose request or response schema comes
  from `src/contracts/proposed/` (or a route not verified in Qrew) is a **blocker**.

## Security and data

- No secrets, tokens, `.env` content or real personal or client data in code, seed data, tests or
  docs. Demo data is fictional.
- No network calls to an external host or real API. Lint allows `fetch` only in `src/api/client.ts`.
- Output is rendered by React (no `dangerouslySetInnerHTML` with seed or user text).
- Client-side hiding is UX, not access control; nothing claims to enforce permissions that it
  does not (see issue #3).

## Architecture (root `AGENTS.md`)

- Workspace views live in `src/features/<workspace>/`; routes in `src/app/` stay thin and only
  dispatch to a view.
- Shared state goes through `src/lib/data-store.ts` and `StoreProvider`; no new `localStorage`
  keys from components.
- Server Components by default; `'use client'` only where interaction needs it.
- Nothing edits `src/theme/` without following `src/theme/AGENTS.md`.

## Feature structure (`.agents/references/feature-structure.md`)

- A new entry or a raised `ceiling` in `file-size-exceptions.json` without a convincing reason is a
  **should-fix**.
- A new `qrew/import-boundaries` suppression, or a new allowlist entry in
  `scripts/check-global-styles.mjs` (global styles or plain feature/component `.css`), is a **blocker**.
- A feature's `AGENTS.md`, `## Data` above all, matches what the changed screens do.
- Screen-specific CSS is a CSS Module next to its component, not new rules in `src/styles/`.

## UI (`.agents/rules/ui-design-standards.md`)

- A new component that duplicates a primitive (`src/components/ui/`) or a layout primitive is a
  **should-fix**. Lint catches only hand-made tables, dialogs, tab lists, menus and switches.
- Does this add a third copy of a pattern, or rebuild something `src/components/ui` already has?
  That is a **should-fix**: the third copy moves to `src/components/ui` and all three use it.
- A shared component gains an option that only one screen uses: **should-fix**.
- Tier 2 semantic tokens only (`--bg-*`, `--text-*`, `--border-*`, `--accent-*`, `--status-*`,
  `--radius-*`, `--shadow-*`, `--focus-ring`); no hard-coded colours and no legacy `--color-*` or
  `--panel-accent*` variables. Dark mode targets `html[data-mode="dark"]`.
- Light and dark themes both work; layouts hold at 360, 768, 1366, 1440 and 1920px
  (`ui-design-standards.md`, section 1, says what each width must reach).
- Every interactive element is keyboard-reachable, has an accessible name and a visible focus
  state; text contrast meets WCAG 2.2 AA.
- `calc()` / `min()` / `max()` / `clamp()` only combine tokens and plain numbers, never raw `px`.
- No colored/highlighted left borders (`border-left: 3px solid ...`) anywhere in the UI.
- A PR that grows `eslint-suppressions.json` or `stylelint-baseline.json` is a **blocker**; new
  violations must be fixed, and fixed violations must prune/update the baseline.
- If the diff touches `src/components/shell/`, `src/styles/`, any `*.module.css`, or `next.config.ts`
  (or if the issue or a reviewer explicitly asks), `pnpm test:smoke` must be run and light, dark,
  and `360px` / `1366px` screenshots attached to the PR (**should-fix** if missing). Logic/data-only PRs do
  not need screenshots.

## Tests

- New or changed behaviour has tests; new or changed suites use **happy paths**, **edge cases**,
  **error cases** sections, in that order.

## Docs and workflow

- Every changed folder's `AGENTS.md` still describes what the code does.
- Edits to agent instructions are in `AGENTS.md` / `.agents/`, with `pnpm agents:sync` run.
- Commits and the PR carry no AI attribution; the PR description says what changed and why.
