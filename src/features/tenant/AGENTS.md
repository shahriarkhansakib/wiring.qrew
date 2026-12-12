# Tenant workspace (`src/features/tenant/`)

## What
`/tenant/[tenantSlug]/[view]`: `TenantRouteView` picks overview, offices, members, roles or settings. `TenantSettingsRouteView` also mounts `TenantSettingsView` at `/tenant-super-admin/[tenantSlug]/setting`.

## How
- **Overview** (`TenantOverviewView.tsx`, `TenantOverviewView.module.css`): tenant summary header, KPI cards, branch office summary table, and member list backed by `useTenantOverview`, `useUpdateTenant`, and `EditTenantModalContent` (`TenantWorkspaceModals.tsx`).
- **Offices** (`TenantOfficesView.tsx`, `TenantOfficesView.module.css`, `CreateOfficeModalContent` and `EditOfficeModalContent` in `TenantWorkspaceModals.tsx`): searchable branch office directory with create, edit, suspend/activate, delete, and deep-link navigation into Office / Office Admin / Office Config workspaces, backed by `useTenantWorkspaceOffices`, `useCreateTenantWorkspaceOffice`, `useUpdateTenantWorkspaceOffice`, and `useDeleteTenantWorkspaceOffice`.
- **Members** (`TenantMembersView.tsx`, `TenantMembersView.module.css`, `AddTenantMemberModalContent` / `ChangeTenantRoleModalContent` in `TenantMemberOfficeModals.tsx`): tenant membership table with role badges, member invitation/addition, role reassignment, and cascade removal backed by `useTenantMembers`, `useAddTenantMember`, `useUpdateTenantMemberRole`, and `useRemoveTenantMember`.
- **Roles & Permissions** (`TenantRolesView.tsx`, `useTenantRolesStudio.ts`, `TenantRoleListRail.tsx`, `TenantRoleEditorPanel.tsx`, `TenantRoleDisplayTab.tsx`, `TenantRolePermissionsTab.tsx`, `TenantRoleMembersTab.tsx`, `role-studio-utils.ts`, `TenantRolesView.module.css`): split master-detail role studio backed by Qrew's role and member-role endpoints (`useTenantRoles`, `usePermissionCatalog`, `useCreateTenantRole`, `useUpdateTenantRole`, `useDeleteTenantRole`, `useUpdateTenantMembershipRole`, `useAttachTenantMemberCustomRole`, `useDetachTenantMemberCustomRole`), `useCan()` permission gates, sensitive-key badges, and `@/components/ui` primitives.
- **Settings** (`TenantSettingsView.tsx`, `TenantSettingsView.module.css`): organization profile, custom domain, and plan summary backed by `useTenantSettings` and `useUpdateTenantSettings`.
- **Shared helpers & not-found** (`tenant-workspace-utils.ts`, `TenantNotFoundCard.tsx`): lifecycle label formatting, ISO date formatting, field-error mapping, and `TENANT_NOT_FOUND` recovery card.

## Why
A tenant manages its offices, people, roles and settings.

## Data
### Overview, Offices & Members (`/tenant/[tenantSlug]/overview`, `/offices`, `/members`)
Migrated to `src/api` hooks and MSW mocks (`src/contracts/proposed/tenant-workspace.ts`, reusing `TenantDtoSchema`, `OfficeDtoSchema`, and `SlugSchema` from `src/contracts/qrew1/tenancy.ts` and `TenantLifecycleStatusSchema` / `OfficeLifecycleStatusSchema` from `src/contracts/proposed/platform-tenants.ts`).

- **Overview endpoint:** `GET /api/v1/tenants/{tenantId}/overview` (`TenantOverviewDto`). Tenant status toggle (`Active` <-> `Suspended`) and plan/status edits call `PATCH /api/v1/platform/tenants/{tenantId}` (`useUpdateTenant`).
  - **Rules:**
    - Returns `404 TENANT_NOT_FOUND` for unknown `tenantId`; malformed UUIDv7 returns `422 VALIDATION_ERROR`.
    - Who may read or update overview: not enforced in mock mode (`#3`).
- **Offices endpoints:** `GET /api/v1/tenants/{tenantId}/offices`, `POST /api/v1/tenants/{tenantId}/offices`, `PATCH /api/v1/tenants/{tenantId}/offices/{officeId}`, `DELETE /api/v1/tenants/{tenantId}/offices/{officeId}`.
  - **Rules:**
    - `POST` requires trimmed `name` (1–160 chars), optional `slug` (`SlugSchema`), and optional `location` (max 200 chars); unknown fields are rejected (`.strict()`, `422 VALIDATION_ERROR`).
    - Creating, updating, or deleting an office under a suspended tenant returns `409 TENANT_ARCHIVED`.
    - Office `slug` must be unique within the tenant (case-insensitive); user-supplied clashes return `409 OFFICE_SLUG_CONFLICT` (`details[].field = "slug"`), while omitted slugs auto-generate a unique slug within the tenant.
    - `PATCH` requires at least one of `name`, `location`, or `lifecycleStatus` (`"active"` | `"suspended"` | `"archived"`) and validates that `officeId` belongs to `tenantId` (`404 OFFICE_NOT_FOUND` on unknown or cross-tenant office ids).
    - `DELETE` verifies `officeId` belongs to `tenantId`, requires `lifecycleStatus === "archived"` (`409 OFFICE_NOT_ARCHIVED` otherwise), revokes all `officeStaff` rows for that office, and deletes the office (`204`).
    - One currency per office is governed separately in `GET`/`PATCH /api/v1/offices/{officeId}/settings` (`src/contracts/proposed/office-settings.ts`).
    - Who may create/edit/delete offices: not enforced in mock mode (`#3`).
- **Members endpoints:** `GET /api/v1/tenants/{tenantId}/members` (`TenantMembersDirectoryDto` with `members`, `assignableRoles`, and optional mock-only `candidateUsers` — never returned by `qrew1`, which invites by `email`), `POST /api/v1/tenants/{tenantId}/members`, `PATCH /api/v1/tenants/{tenantId}/members/{userId}`, `DELETE /api/v1/tenants/{tenantId}/members/{userId}`.
  - **Rules:**
    - Adding, updating, or removing members under a suspended tenant returns `409 TENANT_ARCHIVED`.
    - `POST` requires either `userId` (UUIDv7) or `email` (valid email format), optional `name`, and required `tenantRole` (`.strict()`, `422 VALIDATION_ERROR`). Unknown `userId` returns `404 USER_NOT_FOUND`.
    - Both `POST` and `PATCH` validate `tenantRole` against the tenant's assignable roles (`Tenant Member`, `Tenant Manager`, `Tenant Admin`, and custom tenant studio roles); unknown roles return `422 VALIDATION_ERROR` (`details[].field = "tenantRole"`).
    - Duplicate membership in the same tenant returns `409 MEMBER_ALREADY_EXISTS`.
    - **Last Tenant Admin guard:** `PATCH` (demoting from `Tenant Admin`) and `DELETE` return `409 LAST_TENANT_ADMIN` if the operation would leave `0` active `Tenant Admin` memberships.
    - **Platform Owner separation:** A user with `platformRole === "Platform Owner"` cannot be assigned the `"Tenant Admin"` role on add or update (`409 PLATFORM_OWNER_RESTRICTED`, `details[].field = "tenantRole"`).
    - `DELETE` removes the `tenantMembers` row and cascades removal to all `officeStaff` assignments in child offices of that tenant (`204`).
    - Who may manage tenant members: not enforced in mock mode (`#3`).

### Roles & Permissions (`/tenant/[tenantSlug]/roles`) and Settings (`/tenant/[tenantSlug]/settings`)
Migrated to `src/api` hooks and MSW mocks using Qrew's verbatim contracts in `src/contracts/qrew1/authz.ts` (`RoleDtoSchema`, `CreateCustomRoleRequestSchema`, `UpdateCustomRoleRequestSchema`, `PermissionCatalogItemDtoSchema`) and `src/contracts/qrew1/tenancy.ts` (`UpdateMemberRoleRequestSchema`, `AssignCustomRoleRequestSchema`, `AttachedRoleDtoSchema`), plus `src/contracts/proposed/tenant-settings.ts`.

- **Roles & Member Role Assignment endpoints:** `GET/POST /api/v1/tenants/{tenantId}/roles`, `PATCH/DELETE /api/v1/tenants/{tenantId}/roles/{roleId}`, `PATCH /api/v1/tenants/{tenantId}/members/{membershipId}/role`, `POST/DELETE /api/v1/tenants/{tenantId}/members/{membershipId}/custom-roles[/{roleId}]`, plus `GET /api/v1/permissions`.
  - **Rules:**
    - System preset roles (`isSystem: true`) are strictly read-only (`409 ROLE_BUILT_IN` on `PATCH` or `DELETE`).
    - Role `name` (2–100 chars) and `key` (2–63 lowercase slug chars) must be unique per tenant (case-insensitive → `409 CONFLICT` with `details[].field`). `key` is immutable after creation.
    - `permissions[]` entries are validated against the active permission catalog and the role's scope (`422 VALIDATION_ERROR` with `details[].field = "permissions"` for unknown/ineligible keys); roles with zero permissions (`[]`) are allowed.
    - Deleting a role assigned as a base role or attached custom role returns `409 ROLE_IN_USE`.
    - Role updates, deletions, and member role changes invalidate `queryKeys.account.access()` so the active user's access snapshot refetches immediately.
    - Actions are gated with `useCan()` on Qrew dot keys (`tenant.role.create`, `tenant.role.update`, `tenant.role.grant_permission`, `tenant.role.delete`, `tenant.member.assign_role`).
- **Settings endpoints:** `GET /api/v1/tenants/{tenantId}/settings`, `PATCH /api/v1/tenants/{tenantId}/settings` (`TenantSettingsDto` extends `qrew1` `TenantDtoSchema` additively).
  - **Rules:**
    - `PATCH` requires at least one of `name` (2–120 chars) or `domain` (valid domain format); invalid input returns `422 VALIDATION_ERROR` with `details[].field`.
    - `domain` must be unique across tenants (case-insensitive); a collision returns `409 TENANT_DOMAIN_TAKEN`.
    - Plan pricing uses integer minor units (`monthlyPriceMinor`, `annualPriceMinor` + ISO 4217 `currency`) formatted via `formatMoney()`.
    - Who may edit settings: not enforced in mock mode (`#3`).
