# Office Config workspace (`src/features/office-config/`)

## What
`/office-config/[tenantSlug]/[officeSlug]/[view]`: `OfficeConfigRouteView` picks overview, section config, invoice templates, roles and permissions, or QrewFlow.

## How
The invoice header grid logic is pure code in `header-grid.ts` (tested). Renaming a field also clears that field's data held by `office`.

## Why
Where an office's sections, fields, documents and roles are set up.

## Data
Old store (not migrated for role CRUD, #77). `useQrewStore` for office roles; the permission catalog reads `GET /api/v1/permission-catalog?scope=office` via `usePermissionCatalog()` (`src/contracts/proposed/permission-catalog.ts`), resolving both canonical keys and `legacyKeys[]` against existing store roles.
