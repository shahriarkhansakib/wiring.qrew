# Tenant workspace (`src/features/tenant/`)

## What
`/tenant/[tenantSlug]/[view]`: `TenantRouteView` picks overview, offices, members, roles or settings. `TenantSettingsRouteView` also mounts `TenantSettingsView` at `/tenant-super-admin/[tenantSlug]/setting`.

## How
- **Roles & Permissions** (`TenantRolesView.tsx`, `useTenantRolesStudio.ts`, `TenantRoleListRail.tsx`, `TenantRoleEditorPanel.tsx`, `TenantRoleDisplayTab.tsx`, `TenantRolePermissionsTab.tsx`, `role-studio-utils.ts`, `TenantRolesView.module.css`): split master-detail role studio backed by `src/api` hooks (`useTenantRoles`, `usePermissionCatalog`, `useCreateTenantRole`, `useUpdateTenantRole`, `useDeleteTenantRole`) and `@/components/ui` primitives.
- **Settings** (`TenantSettingsView.tsx`, `TenantSettingsView.module.css`): organization profile, custom domain, and plan summary backed by `useTenantSettings` and `useUpdateTenantSettings`.
- **Overview, Offices, Members** (`TenantOverviewView.tsx`, `TenantOfficesView.tsx`, `TenantMembersView.tsx`, `TenantMemberOfficeModals.tsx`): still on the old store (separate issue; `TenantOfficesView` and `TenantOverviewView` have baselined `platform/TenantModals` imports).

## Why
A tenant manages its offices, people, roles and settings.

## Data
### Roles & Permissions (`/tenant/[tenantSlug]/roles`) and Settings (`/tenant/[tenantSlug]/settings`)
Migrated to `src/api` hooks and MSW mocks (`src/contracts/proposed/tenant-roles.ts`, `src/contracts/proposed/tenant-settings.ts`, `src/contracts/proposed/permission-catalog.ts`).

- **Roles endpoints:** `GET /api/v1/tenants/{tenantId}/roles`, `POST /api/v1/tenants/{tenantId}/roles`, `PATCH /api/v1/tenants/{tenantId}/roles/{roleId}`, `DELETE /api/v1/tenants/{tenantId}/roles/{roleId}`, plus `GET /api/v1/permission-catalog` for the canonical `<scope>:<resource>:<action>` catalog (reconciling legacy keys via `legacyKeys[]`).
  - **Rules:**
    - System preset roles (`isSystem: true`) are read-only (`409 ROLE_BUILT_IN` on `PATCH` or `DELETE`).
    - Role `name` (2–80 chars) and `key` (2–63 lowercase slug chars) must be unique per tenant (case-insensitive); duplicates return `422 VALIDATION_ERROR` with `details[].field`. `key` is immutable after creation (rejected as an unknown field on `PATCH`).
    - `permissions[]` entries must match `PermissionKeySchema` (`<scope>:<resource>:<action>`, `422` otherwise).
    - `scopeType: "office"` requires a UUIDv7 `officeId` belonging to `tenantId` (`422` if missing, `404 OFFICE_NOT_FOUND` if missing/cross-tenant); `scopeType: "tenant"` rejects a non-null `officeId` (`422`).
    - Deleting a role assigned to any tenant member or office staff returns `409 ROLE_IN_USE`. Renaming an in-use role keeps tenant member and office staff role assignments synchronized.
    - Duplicating a role opens create mode prefilled with `"<name> Copy"` and submits `POST /api/v1/tenants/{tenantId}/roles`.
    - Who may edit roles: not enforced in mock mode (#3).
- **Settings endpoints:** `GET /api/v1/tenants/{tenantId}/settings`, `PATCH /api/v1/tenants/{tenantId}/settings` (`TenantSettingsDto` extends `qrew1` `TenantDtoSchema` additively).
  - **Rules:**
    - `PATCH` requires at least one of `name` (2–120 chars) or `domain` (valid domain format); invalid input returns `422 VALIDATION_ERROR` with `details[].field`.
    - `domain` must be unique across tenants (case-insensitive); a collision returns `409 TENANT_DOMAIN_TAKEN`.
    - Plan pricing uses integer minor units (`monthlyPriceMinor`, `annualPriceMinor` + ISO 4217 `currency`) formatted via `formatMoney()`.
    - Who may edit settings: not enforced in mock mode (#3).

### Overview, Offices & Members
Old store (not migrated). `useQrewStore`.
