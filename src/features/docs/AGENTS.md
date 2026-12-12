# Docs workspace (`src/features/docs/`)

## What
`/docs` engineering reference workspace:
- `/docs/ui-components/design-system` and `/docs/ui-components/table` (delegating to `src/features/ui-components/`)
- `/docs/api-contracts` (`ApiContractsView` — Scalar OpenAPI 3.1 explorer hitting MSW)
- `/docs/database-schema` (`DatabaseSchemaView` + `JsonbContractsPanel` — Liam ERD iframe via `/api/docs/erd/index.html` and the 9 `JSONB` contracts from `docs/schema/jsonb-manifest.json`)

## How
- Server page wrappers under `src/app/(workspace)/docs/` load build-time artifacts via `src/lib/docs-assets.ts` (`loadOpenApiSpec`, `loadDatabaseSchemaAssets`) and pass typed results to client views.
- `ApiContractsView` dynamically imports `@scalar/api-reference-react` (`ssr: false`), initializes MSW via `ensureMockReady()` for live "Try it out" requests, and syncs light/dark mode with `useTheme().resolvedMode`.
- `DatabaseSchemaView` mounts `/api/docs/erd/index.html` in a responsive iframe and `JsonbContractsPanel` provides client-side search, `kind` filtering, and expandable JSON Schema Draft 2020-12 previews.
- Missing or unreadable build-time assets render an `@/components/ui` `Alert` with regeneration commands (`pnpm spec:openapi`, `pnpm schema:erd`, `pnpm schema:jsonb`).
- When `NEXT_PUBLIC_API_MODE=http`, `src/app/(workspace)/docs/layout.tsx`, `/api/docs/erd/*`, `next.config.ts` (`beforeFiles` `/spec/*` gate), and `getWorkspaceSwitcherLinks()` hide and return 404 for all `/docs` routes and spec assets.

## Why
Unifies Qrew's internal Design System, OpenAPI 3.1 contract explorer, and planned `qrew1` PostgreSQL ERD in one non-customer workspace gated out of production `http` builds.

## Data
Read-only build-time artifacts (`public/spec/openapi.json`, `docs/schema/erd/*`, `docs/schema/jsonb-manifest.json`); no customer or runtime store mutations.
