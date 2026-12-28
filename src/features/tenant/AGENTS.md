# Tenant workspace (`src/features/tenant/`)

## What
`/tenant/[tenantSlug]/[view]`: `TenantRouteView` picks overview, offices, members, roles or settings. `TenantSettingsRouteView` also mounts `TenantSettingsView` at `/tenant-super-admin/[tenantSlug]/setting`.

## How
- **Overview** (`TenantOverviewView.tsx`, `TenantOverviewView.module.css`): tenant summary header and permission-gated KPI tiles (offices, members, pending invitations; no office business numbers) composed from `useTenantPortalSummary` and `useTenantSummary`. Omitted fields are hidden (never shown as 0).
- **Offices** (`TenantOfficesView.tsx`, `OfficeRowMenu.tsx` (the row's "more" menu), `TenantOfficesView.module.css`, `CreateOfficeModalContent` and `EditOfficeModalContent` in `TenantWorkspaceModals.tsx`): searchable branch office directory with create, edit, archive/activate, and deep-link navigation into Office / Office Admin / Office Config workspaces, backed by `useTenantWorkspaceOffices`, `useCreateTenantWorkspaceOffice`, and `useUpdateTenantWorkspaceOffice`, gated by `useCan("office.create" / "office.update")`; Archive / Activate is offered only to the Tenant Owner (`tenant.owner.manage`). An Owner column (`OfficeOwnerCell.tsx`) shows the owner or **No owner yet**; `tenant.office.assign_owner` adds **Assign owner** / **Change owner** (`AssignOfficeOwnerModal.tsx`, `useAssignOfficeOwner`), where changing confirms who loses and who gains access.
- **Members** (`TenantMembersView.tsx`, `TenantMembersView.module.css`, `InviteTenantMemberModalContent` / `ChangeTenantRoleModalContent` / `ManageOfficeAssignmentsModalContent` in `TenantMemberOfficeModals.tsx`): tenant membership table with multi-office role assignments, pending invitations list + revoke, staff invitation (with optional office + office role), role reassignment, suspend/activate, and permanent removal, backed by `useTenantMembers`, `useTenantInvitations`, `useInviteTenantMember`, `useRevokeTenantInvitation`, `useUpdateTenantMembershipRole`, `useUpdateTenantMemberStatus`, `useRemoveTenantMember`, `useAssignableOfficeRoles`, `useAddTenantMemberToOffice`, and `useUpdateOfficeAssignment`, gated by `useCan()` on Qrew dot keys.
- Invitation status badges: `accepted` success (green), `pending` neutral, `expired` / `revoked` danger (red).
- **Roles & Permissions** (`TenantRolesView.tsx`, `useTenantRolesStudio.ts`, `TenantRoleListRail.tsx`, `TenantRoleEditorPanel.tsx`, `TenantRoleDisplayTab.tsx`, `TenantRolePermissionsTab.tsx`, `TenantRoleMembersTab.tsx`, `role-studio-utils.ts`, `TenantRolesView.module.css`): split master-detail role studio backed by Qrew's role and member-role endpoints (`useTenantRoles`, `usePermissionCatalog`, `useCreateTenantRole`, `useUpdateTenantRole`, `useDeleteTenantRole`, `useUpdateTenantMembershipRole`, `useAttachTenantMemberCustomRole`, `useDetachTenantMemberCustomRole`), `useCan()` permission gates, sensitive-key badges, and `@/components/ui` primitives.
- **Settings** (`TenantSettingsView.tsx`, `TenantSettingsView.module.css`): organization profile, custom domain, and plan summary backed by `useTenantSettings` and `useUpdateTenantSettings`.
- **Shared helpers & not-found** (`tenant-workspace-utils.ts`, `TenantNotFoundCard.tsx`): lifecycle label formatting, ISO date formatting, field-error mapping, and `TENANT_NOT_FOUND` recovery card.

## Why
A tenant manages its offices, people, roles and settings.

## Data
### Overview, Offices & Members (`/tenant/[tenantSlug]/overview`, `/offices`, `/members`)
Uses Qrew's verbatim contracts in `src/contracts/qrew1/tenancy.ts` (`TenantPortalSummaryDtoSchema`, `OfficeDtoSchema`, `OfficeWithOwnerDtoSchema`, `AssignOfficeOwnerRequestSchema`, `AssignableOfficeRoleDtoSchema`, `AddTenantMemberToOfficeRequestSchema`, `CreateOfficeRequestSchema`, `UpdateOfficeRequestSchema`, `TenantMemberDtoSchema`, `TenantInvitationDtoSchema`, `CreateInvitationRequestSchema`, `UpdateMemberStatusRequestSchema`, `OfficeAssignmentDtoSchema`, `AssignOfficeMemberRequestSchema`, `UpdateOfficeAssignmentRequestSchema`).

- **Overview:** Composed from `GET /api/v1/t/{tenantSlug}` and `GET /api/v1/tenants/{tenantId}/summary` (`TenantSummaryDtoSchema`).
- **Offices endpoints:** `GET /api/v1/tenants/{tenantId}/offices`, `POST /api/v1/tenants/{tenantId}/offices`, `PATCH /api/v1/tenants/{tenantId}/offices/{officeId}`.
  - `POST` requires `name` (2–120 chars), `slug` (`SlugSchema`), and optional `currency`; duplicate `slug` returns `409 OFFICE_SLUG_CONFLICT`.
  - `PATCH` updates `name`, `slug`, or `status` (`"active"` | `"archived"`). Sending `status` is Tenant Owner only (`403 OFFICE_ARCHIVE_OWNER_ONLY`).
- **Members & Invitations endpoints:** `GET /api/v1/tenants/{tenantId}/members`, `GET/POST /api/v1/tenants/{tenantId}/invitations`, `DELETE /api/v1/tenants/{tenantId}/invitations/{invitationId}`, `PATCH /api/v1/tenants/{tenantId}/members/{membershipId}/status`, `DELETE /api/v1/tenants/{tenantId}/members/{membershipId}`, plus `/tenants/{tenantId}/offices/{officeId}/members[/{assignmentId}]` for multi-office assignments.
  - Inviting an existing member or duplicating a pending invitation returns `409`.
  - Suspending, revoking, demoting, or removing the last active owner/admin returns `409 LAST_OWNER_PROTECTED`.
  - A member may hold no role ("No role"); role selects never offer an owner role (`src/lib/role-options.ts`).
  - A Tenant Owner is changed or suspended only by a Tenant Owner (`403 OWNER_PROTECTION_DENIED`) and is never deleted outright (`403 OWNER_DELETE_FORBIDDEN`).
  - Changing or revoking an office role is an office route: offered only for offices the signed-in person is assigned to, and never for the office owner.
  - Adding to an office is a tenant route (`GET .../offices/{officeId}/assignable-roles`, `POST .../tenant-members`, `tenant.office.member.assign`): any active office the person is not in, with one of its roles (required, never Office Owner). A current member answers `409 OFFICE_MEMBER_ALREADY_EXISTS`.
  - Ownership: `PUT .../offices/{officeId}/owner` (`tenant.office.assign_owner`) sets any active tenant person, the Tenant Owner included; the previous owner stays in the office without a role. A person who owns an office cannot be suspended or removed (`409 OFFICE_OWNER_PROTECTED`).

### Roles & Permissions (`/tenant/[tenantSlug]/roles`) and Settings (`/tenant/[tenantSlug]/settings`)
Migrated to `src/api` hooks and MSW mocks using Qrew's verbatim contracts in `src/contracts/qrew1/authz.ts` (`RoleDtoSchema`, `CreateCustomRoleRequestSchema`, `UpdateCustomRoleRequestSchema`, `PermissionCatalogItemDtoSchema`) and `src/contracts/qrew1/tenancy.ts` (`UpdateMemberRoleRequestSchema`, `AssignCustomRoleRequestSchema`, `AttachedRoleDtoSchema`), plus `src/contracts/proposed/tenant-settings.ts`.

- **Roles & Member Role Assignment endpoints:** `GET/POST /api/v1/tenants/{tenantId}/roles`, `PATCH/DELETE /api/v1/tenants/{tenantId}/roles/{roleId}`, `PATCH /api/v1/tenants/{tenantId}/members/{membershipId}/role`, `POST/DELETE /api/v1/tenants/{tenantId}/members/{membershipId}/custom-roles[/{roleId}]`, plus `GET /api/v1/permissions`.
  - **Rules:**
    - The editor lists tenant and shared permissions only, never owner-only ones. The office list links into an office only for a person assigned there.
    - System preset roles (`isSystem: true`) are strictly read-only (`409 ROLE_BUILT_IN` on `PATCH` or `DELETE`).
    - Role `name` (2–100 chars) and `key` (2–63 lowercase slug chars) must be unique per tenant (case-insensitive → `409 CONFLICT` with `details[].field`). `key` is immutable after creation.
    - `permissions[]` entries are validated against the active permission catalog and the role's scope (unknown keys `422 VALIDATION_ERROR` with `details[].field = "permissions"`, another scope `403 PERMISSION_SCOPE_INELIGIBLE`, owner-only `403 PERMISSION_OWNER_ONLY`); roles with zero permissions (`[]`) are allowed.
    - Deleting a role assigned as a base role or attached custom role returns `409 ROLE_IN_USE`.
    - Role updates, deletions, and member role changes invalidate `queryKeys.account.access()` so the active user's access snapshot refetches immediately.
    - Actions are gated with `useCan()` on Qrew dot keys (`tenant.role.create`, `tenant.role.update`, `tenant.role.grant_permission`, `tenant.role.delete`, `tenant.member.assign_role`).
- **Settings endpoints:** `GET /api/v1/tenants/{tenantId}/settings`, `PATCH /api/v1/tenants/{tenantId}/settings` (`TenantSettingsDto` extends `qrew1` `TenantDtoSchema` additively).
  - **Rules:**
    - `PATCH` requires at least one of `name` (2–120 chars) or `domain` (valid domain format); invalid input returns `422 VALIDATION_ERROR` with `details[].field`.
    - `domain` must be unique across tenants (case-insensitive); a collision returns `409 TENANT_DOMAIN_TAKEN`.
    - Plan pricing uses integer minor units (`monthlyPriceMinor`, `annualPriceMinor` + ISO 4217 `currency`) formatted via `formatMoney()`.
    - Who may edit settings: not enforced in mock mode (`#3`).

## Client wording
Clients never read an internal code here: no UUIDs, role keys or permission keys. Permissions show `permissionLabel()` (`src/lib/permission-sensitivity.ts`); search still matches the key, for support. A new role's key is made from its name, and the "Short name" field appears only when that fails (a name without Latin letters, or a key the server refuses). Office Admin → Roles follows the same rule. Platform screens keep the codes.
