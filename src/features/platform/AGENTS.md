# Platform Admin workspace (`src/features/platform/`)

## Data

- **All Tenants & Archive** (`PlatformTenantsView.tsx`, `PlatformArchiveView.tsx`, `TenantFormModals.tsx`, `TenantInfoAndDeleteModals.tsx`):
  - Endpoints: `GET /api/v1/platform/tenants`, `POST /api/v1/platform/tenants`, `PATCH /api/v1/platform/tenants/{tenantId}`, `POST /api/v1/platform/tenants/{tenantId}/archive`, `DELETE /api/v1/platform/tenants/{tenantId}`, `GET /api/v1/platform/tenants/{tenantId}/offices`, `POST /api/v1/platform/tenants/{tenantId}/offices`.
  - Contract file: `src/contracts/proposed/platform-tenants.ts`.
  - Rules:
    - **Slug uniqueness & format:** `TenantSlugSchema` requires lowercase alphanumeric + hyphens (`^[a-z0-9]+(?:-[a-z0-9]+)*$`, 2–64 chars). Duplicate tenant or office slug returns `409 TENANT_SLUG_CONFLICT` / `OFFICE_SLUG_CONFLICT`; omitted slug is auto-generated uniquely.
    - **Plan assignment:** Platform Admin assigns/updates `planKey` on create/update; plan catalog comes from `GET /api/v1/platform/subscription-plans`.
    - **Archiving & read-only offices:** Archiving (`{ archived: true }`) sets `status` / `lifecycleStatus` to `suspended`. Archived tenants are read-only (`POST .../offices` rejects with `409 TENANT_ARCHIVED`). Restoring (`{ archived: false }`) returns the tenant to `active`.
    - **Permanent deletion:** Allowed only from Archive (`409 TENANT_NOT_ARCHIVED` if not suspended) and only when the tenant has 0 offices (`409 TENANT_NOT_EMPTY` otherwise).
    - **Validation & permissions:** Invalid payloads/IDs return `422 VALIDATION_ERROR`; unknown IDs return `404 TENANT_NOT_FOUND`. Permissions (`platform:tenants:read`, `platform:tenants:manage`) are not enforced in the mock yet (tracked in #3).
- **Plans & Entitlements** (`PlansEntitlementsView.tsx`, `PlanModals.tsx`, `PlanTenantsPanel.tsx`): `/api/v1/platform/subscription-plans` (`src/contracts/proposed/subscription-plans.ts`).

## What
`/platform/tenants`, `/platform/plans-entitlements` and `/platform/archive`.

## How
Plan Editor UX lives in `PlanModals.tsx` + `PlanModals.module.css` (single-screen Discord-style layout without inner scroll) and `PlansEntitlementsView.module.css` (opaque card badge), keyed per plan id so switching tiers always mounts fresh state. Tenant modals live in `TenantFormModals.tsx` and `TenantInfoAndDeleteModals.tsx` with `PlatformModals.module.css`. `PlatformArchiveView.tsx` uses `PlatformArchiveView.module.css`.

## Why
Qrew's own team manages tenants, archived organizations, and subscription plans here.
