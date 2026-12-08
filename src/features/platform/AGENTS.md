# Platform Admin workspace (`src/features/platform/`)

## What
`/platform/tenants`, `/platform/plans-entitlements` and `/platform/archive`.

## How
`legacy-tenant-actions.tsx` is a temporary bridge: All Tenants reads the API, but its row actions still run `TenantModals` on the old store. `tenant` imports `TenantModals` too. Plan Editor UX lives in `PlanModals.tsx` + `PlanModals.module.css` (single-screen Discord-style layout without inner scroll) and `PlansEntitlementsView.module.css` (opaque card badge), keyed per plan id so switching tiers always mounts fresh state.

## Why
Qrew's own team manages tenants and subscription plans here.

## Data
- All Tenants: `GET /platform/tenants`, `GET /platform/tenants/{tenantId}/offices` (`src/contracts/proposed/platform-tenants.ts`).
- Plans & Entitlements: `/platform/subscription-plans` (list, get, tenants, create, update, delete, reset) (`src/contracts/proposed/subscription-plans.ts`).
- Archive and the tenant action modals: old store (not migrated).
