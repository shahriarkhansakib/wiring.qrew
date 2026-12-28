# Qrew Project Context & Domain Model

## Active Application Scope
- **All active application code lives at the repository root** (`src/` + `public/`, Next.js App Router + TypeScript).
  - `src/app/` — Next.js App Router layouts, landing pages, and workspace routes.
  - `src/components/` — Shell (`AppShell`, `Sidebar`, `Topbar`, `PersonaModal`), providers (`StoreProvider`, `QrewThemeProvider`, `ShellLayoutProvider`, `UiFeedbackProvider`), theme UI, and shared UI primitives.
  - `src/features/` — Workspace-specific feature views and modals (`landing`, `platform`, `super-admin`, `tenant`, `office-config`, `department`, `member`, `ui-components`, `profile`).
  - `src/lib/` — Client data store, seed data, routes, workspace config, theme config, theme governance, DAG formula engine and the copied invoice formula engine (`formula/`).
  - `src/styles/` — Shared design tokens bridge, shell, component, and workspace stylesheets.
  - `src/contracts/` — Zod API contracts: copied verbatim from qrew1 `@qrew/contracts`, plus marked proposed additions; see [`src/contracts/AGENTS.md`](src/contracts/AGENTS.md).
  - `src/api/` — Typed `/api/v1` client, `ApiError` and TanStack Query hooks that screens use; see [`src/api/AGENTS.md`](src/api/AGENTS.md).
  - `src/mocks/` — MSW mock backend answering `/api/v1` from `DataStore`, with delay and error injection; see [`src/mocks/AGENTS.md`](src/mocks/AGENTS.md).
  - `src/theme/` — Portable unified theme engine (`@earatul/theme` source copy); see [`src/theme/AGENTS.md`](src/theme/AGENTS.md) for strict boundary and token-generation rules.

## What Qrew Is
Qrew is a multi-tenant B2B SaaS platform (`Platform → Tenant → Office → Department → Member`) that delivers tailored webapp access to registered, paying tenants:
- **Qrew Team / Platform** builds and customizes each tenant's version of the webapp individually to match that tenant's contract, branding, and operational requirements.
- **Platform Admin & Super Admin** are Qrew's internal workspaces for managing tenants, platform access, permissions, and tenant-specific deliverables.
- **Tenant / Office / Department / Member** workspaces are the customer-facing environments scoped strictly to a specific tenant.

## Theme System & Deliverable Model
- **Super Admin (`/super-admin/theme-settings`)** is Qrew's internal workbench/toolbox where the Qrew team assembles an individual **Theme Package** as a contract deliverable for each specific tenant:
  - Craft custom presets specifically for that tenant and choose which built-in/library presets are bundled into that tenant's package.
  - Set that tenant's deliverable default preset, color mode, and optional workspace/route rules.
  - Configure which customization features are available to that tenant using **checkbox-based feature permissions** (defaulting from the tenant's subscription tier, or overridden permanently/temporarily by Super Admin).
  - Live Qrew workspaces (`platform`, `super-admin`, `tenant`, `tenant-landing`, `tenant-super-admin`, `office`, `office-admin`, `office-config`, `department`, `member`, `ui-components`) **always keep their own Qrew workspace colors** and are never altered by Super Admin's Theme Package workbench; each tenant's delivered Theme Package gates `/profile?tab=appearance` and mode switching for that tenant's scope, strictly isolated from other tenants and Qrew's internal panels.
- **Office Configuration Center (`/office-config/.../theme`, mock mode only)** may choose the office's default theme preset and color mode strictly within the tenant's delivered Theme Package (pick only, never editing the package); effective precedence is personal override (if allowed) → office default (if still bundled) → package default.
- **Profile → Appearance (`/profile?tab=appearance`)** (plus the quick Light/Dark mode toggle in the Topbar) is strictly for individual users to change or override appearance **only for themselves**, bounded by the presets and feature checkboxes bundled in their active tenant's delivered Theme Package.
- Theme customization studio/package controls must **not** live in the global Topbar (only the quick Light/Dark toggle remains in the Topbar).
- **Theme Token & Dark Mode Convention**:
  - Always use `src/theme` Tier 2 semantic CSS variables (`--bg-*`, `--text-*`, `--border-*`, `--accent-*`, `--status-*`, `--radius-*`, `--shadow-*`, `--focus-ring`) — never legacy `--color-*` or `--panel-accent*` variables.
  - Dark mode selectors must target `html[data-mode="dark"]` (never `[data-theme="dark"]`).

## Local Commands
- Run commands from the repository root:
  - `pnpm dev` — development server (http://localhost:3000)
  - `pnpm lint` — inline ESLint config guard, then ESLint (Next.js + design system rules, checked against `eslint-suppressions.json`)
  - `pnpm lint:prune` — prune unused ESLint suppressions (`eslint --prune-suppressions`)
  - `pnpm lint:css` — global stylesheet and plain feature/component CSS lock, then Stylelint design system check against `stylelint-baseline.json`
  - `pnpm lint:css:baseline` — regenerate `stylelint-baseline.json` after fixing CSS violations
  - `pnpm typecheck` — generates Next.js route types (`next typegen`), then `tsc --noEmit`
  - `pnpm test` — Vitest unit tests (`src/**/*.test.ts`)
  - `pnpm test:scripts` — tests for the repository scripts in `scripts/`
  - `pnpm check:size` — file size budget against `file-size-exceptions.json` (`--write` updates it)
  - `pnpm check:contracts` — SHA-256 integrity manifest lock on `src/contracts/qrew1/` and `src/lib/formula/`, `@upstream` header on every proposed contract, a contract test for every mock handler, and no API spec or endpoint registry (Qrew's own `/api/openapi.json` is the only one)
  - `pnpm build` — production build
  - `pnpm agents:sync` / `pnpm agents:check` — regenerate / check the Claude Code files (see "Agent configuration"); the check also requires every feature folder's `AGENTS.md`
- Don't run `next build` locally: CI builds every PR. Run it only when the change touches routing, config or `next.config.ts` (`pre-pr-check` skill), or when asked.

## Feature structure
Each folder in `src/features/` has its own `AGENTS.md` (`## What`, `## How`, `## Why`, `## Data`), keeps its files within the size budget or records why not, does not import another feature's internals and keeps screen-specific styles in CSS Modules. CI checks all of these (including blocking new global stylesheets and new plain `.css` files under `src/features/` and `src/components/`).

- Layout, rules and the reason for each: [`.agents/references/feature-structure.md`](.agents/references/feature-structure.md).
- Refactoring a screen: the [`refactor-screen`](.agents/skills/refactor-screen/SKILL.md) skill.

## Design system enforcement
CI enforces the design system on all new and changed UI code while ratcheting down existing violations recorded in `eslint-suppressions.json` and `stylelint-baseline.json`:

- **ESLint (`pnpm lint`)** checks every `.ts`/`.tsx` file under `src/` except `src/components/ui/**` and `src/theme/**`:
  - No raw `<button>`, `<input>`, `<select>`, or `<textarea>` elements (use `@/components/ui` primitives).
  - No hand-made `<table>`, `<dialog>` or `role="dialog"` / `"alertdialog"` / `"tablist"` / `"menu"` / `"switch"` (`qrew-ui/use-shared-components`; the message names the shared component). Exempt by path in `eslint.config.mjs`: the invoice document and paper, the two matrices, the field editor grid and the component gallery.
  - No inline `style` props (move styles into a CSS class with design tokens; setting CSS custom properties only via `style={{ "--local-name": value }}` is allowed).
  - No hard-coded hex colour string literals (use Tier 2 semantic CSS variables; `src/lib/**` and `**/__tests__/**` are exempt from the hex literal check).
  - No `@/lib/data-store`, `StoreProvider` or `@/lib/seed-data` imports in `src/features/**` (`no-restricted-imports`; use the `@/api` hooks, see "Data layer" below).
  - No `fetch` (also `window.fetch` and the like) outside `src/api/client.ts`; tests are exempt. This rule covers all of `src/`, primitives and theme included.
  - **UI terminology (`qrew-terms/no-legacy-terms`, `qrew-terms/no-hardcoded-domain-terms`)**: Display copy in `src/features/**` and `src/components/**` gets its tenant, office and member words from `@/lib/terms` (`useTerms()` in React components/hooks; `terms` / `getTerm()` / `formatTermCount()` / `withArticle()` in plain modules). Compound names follow the term (`${terms.Office} Admin`, `${terms.Tenant} Super Admin`). `no-legacy-terms` fails on hard-coded `"shop"` / `"store"` (and the like); `no-hardcoded-domain-terms` fails on hard-coded whole-word `tenant(s)`, `office(s)`, `member(s)` in any case, except `src/features/ui-components/**` (the gallery's sample data). Product and customer words (such as `"storefront"`, `"store pickup"`, `"Microsoft Office"`, listed in the rule allowlists), routes, slugs, IDs, permission keys (`office.workspace.read`), contract fields, API paths, CSS classes, test ids, a lone lowercase or ALL-CAPS key and `src/lib` seed data stay unchanged. Add a new phrase to the allowlist only if the word is not our term.
  - Disable comments cannot bypass `no-restricted-syntax`, `no-restricted-imports`, the `fetch` rules, the import boundaries, the shared component rule, or the UI terminology guards (`@eslint-community/eslint-comments/no-restricted-disable`), and inline rule-config comments (`/* eslint rule: "off" */`) are not allowed (`eslint-comments/no-use`).
- **Stylelint (`pnpm lint:css`)** checks `src/**/*.css` except `src/theme/**` (with `ignoreDisables: true`):
  - `color-no-hex` everywhere except `src/styles/tokens.css`.
  - Colour properties (`color`, `background`, `background-color`, `border*-color`, `outline-color`, `fill`, `stroke`, `box-shadow`) require `var(--…)`, `currentColor`, `transparent`, `inherit` (or `none` / token-backed functions).
  - Scale properties (`padding*`, `margin*`, `gap`, `row-gap`, `column-gap`, `font-size`, `font-weight`, `line-height`, `z-index`, `transition-duration`, `animation-duration`) require `var(--…)` or `calc()` on tokens (`0`, `1px`, `auto`, `100%`, `inherit`, `initial`, `unset` allowed); raw durations in `transition` / `animation` shorthands are disallowed.
  - Colours inside `border*` and `outline` shorthands come from a token (`qrew/border-colors`): `1px solid var(--border-subtle)`.
  - Breakpoints: only `max-width: 639px | 1023px | 1439px` and `min-width: 640px | 1024px | 1440px`, without range syntax.
  - `qrew/no-ad-hoc-tokens`: custom properties are defined only in `src/styles/tokens.css` and `src/theme`, except `--local-*` in a CSS Module.
  - `qrew/known-tokens`: `var(--name)` names a token declared by `src/styles/tokens.css` or the theme engine. `--local-*` (also set from JSX with no CSS definition), `--font-geist-*` and `--tw-*` are exempt.
- **How to fix violations:** Replace raw controls with `@/components/ui` primitives, replace inline `style` props and raw CSS values with classes using Tier 2 semantic tokens (`src/theme`) and scale tokens (`src/styles/tokens.css`), and use `style={{ "--local-name": value }}` only for dynamic CSS custom properties (read it with `var(--local-name)`).
- **Strict ratchet rule:** **Suppressions and baselines are never added or raised by hand.** When you fix existing violations, CI fails until you prune/update the baseline (`pnpm lint:prune` / `eslint --prune-suppressions` for ESLint; `pnpm lint:css:baseline` for Stylelint).
- **Merge conflicts:** When `eslint-suppressions.json` or `stylelint-baseline.json` conflicts between two PRs, regenerate it (`eslint --prune-suppressions` / `pnpm lint:css:baseline`) after merging `main`; never resolve it by hand.

## Purpose of this repository
`wiring.qrew` is the **frontend prototype and the spec** for the production app (`qrew1`). Every screen here shows the backend team what to build. A screen is done only when the data it reads and writes, the rules behind each action (validation, allowed status changes, who may do it) and its loading, empty and error states are visible, in the code or in the issue. Data lives in the browser (`src/lib/data-store.ts`, `localStorage`); there is no backend and no real access control yet (see issue #3).

### Data layer
- **Ids and routes:** record ids are UUIDv7; tenant and office routes use slugs, resolved to ids at the route boundary. Rules: [`src/contracts/AGENTS.md`](src/contracts/AGENTS.md) ("Slugs and ids").
- **New and migrated screens read and write through `src/api` hooks** (`useTenants()`, ...), never `fetch`, `DataStore` or `useQrewStore`. The hooks call `/api/v1`, which a mock backend (MSW, `src/mocks/`) answers from `DataStore` in the browser; `NEXT_PUBLIC_API_MODE=http` points them at the real qrew1 API instead. Contracts live in `src/contracts/` (copied qrew1 schemas are never edited; UI needs beyond qrew1 go into marked proposed additions).
- **Unmigrated screens keep using the old store** (`useQrewStore()` / `mutate()`) unchanged; each screen moves to the API in its own refactor issue. Both layers share one `DataStore`, so they stay in step.
- Migrated so far: Platform → All Tenants (`/platform/tenants`), Platform → Plans & Entitlements (`/platform/plans-entitlements`).
- **ESLint enforces this in `src/features/**`:** `no-restricted-imports` blocks `@/lib/data-store`, `StoreProvider` and `@/lib/seed-data` (feature tests may import seed data), type imports included (types come from `@/lib/types`), and disable comments cannot bypass it. Unmigrated imports are baselined in `eslint-suppressions.json`; the only config exemptions are feature tests (seed data) and the temporary All Tenants bridge (`platform/legacy-tenant-actions.tsx`, `StoreProvider` only).
- **Typecheck enforces the contracts:** `apiFetch` requires a `schema`, with `schema: null` only for responses with no body (204).
- **HTTP-allowed screens rule:** A screen in `HTTP_ALLOWED_VIEWS` may only call endpoints whose request and response schemas come from `src/contracts/qrew1/`. Proposed contracts are for mock mode and for screens not yet allowed. Verify the route in the Qrew repo, not the mock.
- **Contract and mock changes need the code owner's review** (`.github/CODEOWNERS`: `src/contracts/`, `src/mocks/`).

## How to work here
- Every change starts from a GitHub issue with **Acceptance criteria** (issue forms in `.github/ISSUE_TEMPLATE/`).
- Plan first: read the issue and every comment, post a short plan on the issue, then implement. Stop and wait only when an open question would change product behaviour (what a user sees or can do, a product decision nobody has made) or the owner asked you to wait. Agents use the `task` skill for the whole loop.
- Tests use **happy paths**, **edge cases**, **error cases** sections (`test-suite` skill).
- Before pushing, run the quick checks that match the diff, once (`pre-pr-check` skill; the full CI run is the gate). Review the branch (`reviewer` subagent in Claude Code, or `.agents/skills/task/review-checklist.md` in other tools) only when the diff touches contracts, mocks, the API layer, access or permission policies, the data store, scripts, config or CI (`task` skill, step 7); the owner reviews every PR.
- No screenshots on logic/data-only PRs (a person checks the Vercel preview), **except** PRs touching `src/components/shell/`, `src/styles/`, any `*.module.css`, or `next.config.ts` (or when the issue or a reviewer explicitly asks) **must** run `pnpm test:smoke` and attach light, dark, `360px`, and `1366px` screenshots to the PR.

## Git
Trunk-based: `main` is the only long-lived branch. Every change flows **issue → branch → plan on the issue → draft PR into `main` → CI `verify` → squash merge**.

- Branch from the latest `origin/main` (`git fetch origin && git switch -c <type>/<issue>-<slug> origin/main`), for example `feat/14-office-invoice-list` or `fix/22-tenant-id-alias`. This works in a plain clone and in a worktree. Several issues run in parallel, each in its own worktree that the owner creates and removes (`task` skill, "Working in a worktree").
- Conventional commits: `<type>(<scope>): <what>` (`feat(office-config): add field rename warning`). Types: `feat`, `fix`, `chore`, `docs`, `refactor`, `test`. Commit freely on the branch; the PR is squash-merged into one commit titled with the PR title.
- Push the branch and open a **draft** PR into `main` with `Closes #<n>`, filling in the PR template. The description says **what changed and why**, and how to test it (with the Vercel preview URL).
- `main` requires the branch to be up to date: bring in new `main` commits with `git fetch origin && git merge origin/main` (or the **Update branch** button on the PR). Never rebase a pushed branch.
- When a git hook fails, stop, fix the cause or ask; never skip it.
- **No AI attribution.** Never add `Co-Authored-By` trailers for an AI, "Generated with …" lines, or similar stamps to commits, PR titles or PR descriptions.

### Who merges
People merge, following the team's agreed rules; GitHub requires no approval, except the code owner's review for the paths in `.github/CODEOWNERS`. **Agents never merge.**

### Hard rules (agents)
Never merge a PR (including through `gh api`), never approve one, never mark a PR ready for review, never push to `main`, never force-push (including `+refspec`), never rebase, never `git reset --hard`, never discard someone's local work (`git restore .`, `git checkout -- .` or `-f`, `git clean -fd`, `git stash drop` or `clear`, `git switch --discard-changes` or `-f`, `git branch -D` / `-f` / `-M` / `-C`), never remove or move a worktree (`git worktree remove` / `move`), never delete remote branches, never skip hooks (`--no-verify`, `-n`), never read `.env*` files other than `.env.example`, and never tick **"I can explain every line"** in a PR (it is the human reviewer's statement).

Claude Code backs the Git and `.env` rules with `permissions.deny` in `.claude/settings.json` and the `scripts/agent-guard.mjs` `PreToolUse` hook; the same file turns off AI attribution. They are a best-effort speed bump: a git alias, a script or a command written another way can get around them. The real enforcement is GitHub's `protect-main` ruleset: PR required, code owner review for the paths in `.github/CODEOWNERS`, CI `verify` and Vercel must pass, branch up to date, squash only, linear history, no force push, no deletion.

## Agent configuration
- **Sources (edit these):** `AGENTS.md` files, `.agents/rules/` (always-on or glob rules), `.agents/skills/` (skills), `.agents/claude-code.md` (Claude-Code-only notes).
- **Reference documents:** `.agents/references/` (read on demand through a skill's index, not mirrored into `.claude/`).
- **Generated (never edit):** `CLAUDE.md` next to every `AGENTS.md`, `.claude/rules/`, `.claude/skills/` and `.claude/.generated-manifest.json`, written by `pnpm agents:sync`. CI fails when they are out of date.
- **Hand-written Claude Code files:** `.claude/settings.json` and `.claude/agents/reviewer.md`.

## Skills (in `.agents/skills/`)
- `task` — one issue from plan to draft PR.
- `pre-pr-check` — the quick CI checks, run locally before pushing.
- `refactor-screen` — the ordered recipe for refactoring one screen.
- `test-suite` — where tests go and the happy / edge / error shape.
- `web-standards` — index of vetted local web-platform guides (accessibility, forms, UI components, CSS, security) in `.agents/references/web-standards/`; Qrew's rules win where they differ.
- `unslop` — third-party UI skill, pinned in `skills-lock.json`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
