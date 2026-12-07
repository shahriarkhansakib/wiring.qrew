# Landing pages (`src/features/landing/`)

## What
`/` (`PlatformLandingView`) and `/tenant-landing/[tenantSlug]` (`TenantLandingRouteView` → `TenantLandingView`).

## How
The route view resolves the slug to an id and shows "not found" for an unknown slug.

## Why
The public face of Qrew and of each tenant.

## Data
Tenant landing: old store (not migrated). `useQrewStore`. The platform landing page reads no data.
