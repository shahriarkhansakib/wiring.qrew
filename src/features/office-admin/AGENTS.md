# Office Admin (`src/features/office-admin/`)

## Data
Migrated to `@/api` hooks (`useOfficeRoles`, `useOfficeMembers`) backed by `src/contracts/qrew1/authz.ts` and `src/contracts/qrew1/tenancy.ts`. No `useQrewStore`, `data-store`, or `seed-data` imports.

- **Contracts:**
  - `src/contracts/qrew1/authz.ts`: `RoleDtoSchema` (`GET /api/v1/tenants/{tenantId}/offices/{officeId}/roles`)
  - `src/contracts/qrew1/tenancy.ts`: `OfficeAssignmentDtoSchema` (`GET /api/v1/tenants/{tenantId}/offices/{officeId}/members`)

## What
- `/office-admin/[tenantSlug]/[officeSlug]/overview`: `OfficeAdminOverviewView` renders the minimal Office Admin dashboard (roles count, active members count, and mock-only delivery/payment settings status hidden in `http` mode).
- Other `/office-admin/[tenantSlug]/[officeSlug]/[view]` routes fall back to `BlankTitledPage`.

## How
- `OfficeAdminRouteView.tsx` resolves `{ tenantSlug, officeSlug }` to `{ tenantId, officeId }` via `useRouteResolution`.
- `OfficeAdminOverviewView.tsx` gates each tile with `useCan()` and provides loading, empty, and error states.
- Screen styles live in `OfficeAdminOverviewView.module.css` using Tier 2 semantic and scale tokens.

## Why
Gives Office Admins a minimal, permission-aware landing dashboard backed by real Qrew endpoints in `http` mode without faking unimplemented settings tiles.
