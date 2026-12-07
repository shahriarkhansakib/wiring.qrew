# Tenant workspace (`src/features/tenant/`)

## What
`/tenant/[tenantSlug]/[view]`: `TenantRouteView` picks overview, offices, members, roles or settings.

## How
Role logic is in `role-studio-utils.ts` with its default permissions in `permissions.json`. The offices and overview views import `platform/TenantModals` (baselined boundary violations).

## Why
A tenant manages its offices, people, roles and settings.

## Data
Old store (not migrated). `useQrewStore`; custom permissions are kept in `localStorage` (`qrew_tenant_custom_permissions_v1`).
