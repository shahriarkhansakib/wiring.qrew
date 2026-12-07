# Office workspace (`src/features/office/`)

## What
`/office/[tenantSlug]/[officeSlug]/[view]`: `OfficeRouteView` → `OfficeWorkspaceView` (`OfficeEcommerceViews`).

## How
Staff and standard record views are in `OfficeStaffAndStandardViews`. `office-config` imports `ecommerceController` and a field helper from here (baselined boundary violations).

## Why
Day-to-day office work: staff, records and the e-commerce operations.

## Data
Old store (not migrated). `useQrewStore`, plus its own stores in `localStorage`: `qrew_office_ecommerce_v1` (`ecommerce-data.ts`, `useEcommerceStore.ts`), `qrew_office_staff_meta_v2` and `qrew_office_standard_records_v2`.
