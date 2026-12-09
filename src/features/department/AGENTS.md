# Department workspace (`src/features/department/`)

## Data
None. Departments are optional per office and not specified yet; if departments are ever built, start with a contract in `src/contracts/`.

## What
Optional workspace at `/department/[deptId]/[view]`. Not every office has departments; the route, `routes.department`, `workspace-config` / theme entries, and sidebar links remain intact so the `Office → Department → Member` hierarchy stays navigable.

## How
`DepartmentView` renders a placeholder only (`PageHeader` + `EmptyState` from `@/components/ui`) for any `deptId` or `view` segment, with no store, API hooks, or modals.

## Why
Product decision (#79): departments are optional per office and are not implemented properly right now, so the workspace stays an empty placeholder without backend contracts or mocks.
