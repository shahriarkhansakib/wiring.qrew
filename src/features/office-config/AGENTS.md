# Office Config workspace (`src/features/office-config/`)

## What
`/office-config/[tenantSlug]/[officeSlug]/[view]`: `OfficeConfigRouteView` picks overview, section config, invoice templates, roles and permissions, or QrewFlow.

## How
The invoice header grid logic is pure code in `header-grid.ts` (tested). Renaming a field also clears that field's data held by `office`.

## Why
Where an office's sections, fields, documents and roles are set up.

## Data
Old store (not migrated). `useQrewStore`; the permission catalog comes from `super-admin/permission-catalog-data.ts`.
