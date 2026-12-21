# Docs workspace (`src/features/docs/`)

## What
`/docs` engineering reference workspace:
- `/docs/ui-components/design-system` and `/docs/ui-components/table` (delegating to `src/features/ui-components/`)
- `/docs/database-schema` (`DatabaseSchemaView` + `JsonbContractsPanel` — Liam ERD iframe via `/api/docs/erd/index.html` and the 9 `JSONB` contracts from `docs/schema/jsonb-manifest.json`)

## How
- Server page wrappers under `src/app/(workspace)/docs/` load build-time artifacts via `src/lib/docs-assets.ts` (`loadDatabaseSchemaAssets`) and pass typed results to client views.
- `DatabaseSchemaView` mounts `/api/docs/erd/index.html` in a responsive iframe and `JsonbContractsPanel` provides client-side search, `kind` filtering, and expandable JSON Schema Draft 2020-12 previews.
- Missing or unreadable build-time assets render an `@/components/ui` `Alert` with regeneration commands (`pnpm schema:erd`, `pnpm schema:jsonb`).
- When `NEXT_PUBLIC_API_MODE=http`, `src/app/(workspace)/docs/layout.tsx`, `/api/docs/erd/*` and `getWorkspaceSwitcherLinks()` hide and return 404 for all `/docs` routes.

## Why
Unifies Qrew's internal Design System and planned `qrew1` PostgreSQL ERD in one non-customer workspace gated out of production `http` builds.

## Data
Read-only build-time artifacts (`docs/schema/erd/*`, `docs/schema/jsonb-manifest.json`); no customer or runtime store mutations.
