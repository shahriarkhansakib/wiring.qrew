# Office Admin (`src/features/office-admin/`)

## Data
- **Overview, Staffs Management, and Roles:** Migrated to `@/api` hooks (`useOfficeRoles`, `useOfficeModules`, `useOfficeMembers`, `useCreateOfficeRole`, `useUpdateOfficeRole`, `useDeleteOfficeRole`, `useAssignOfficeMember`, `useUpdateOfficeAssignment`, `useAttachOfficeCustomRole`, `useDetachOfficeCustomRole`, `usePermissionCatalog`, `useTenantMembers`) backed by `src/contracts/qrew1/authz.ts`, `src/contracts/qrew1/commerce.ts`, and `src/contracts/qrew1/tenancy.ts`. No `useQrewStore`, `data-store`, or `seed-data` imports.
- **Delivery & Payment Settings (mock mode only):** Wired to `@/api` hooks (`useOfficeDeliverySettings`, `useUpdateOfficeDeliverySettings`, `useOfficePaymentSettings`, `useUpdateOfficePaymentSettings`) backed by `src/contracts/proposed/office-admin-settings.ts`. Out of `HTTP_ALLOWED_VIEWS`.

## What
- `/office-admin/[tenantSlug]/[officeSlug]/overview`: `OfficeAdminOverviewView` renders the Office Admin dashboard (roles count linking to `roles`, active members count linking to `staffs-management`, and mock-only delivery/payment settings tiles hidden in `http` mode).
- `/office-admin/[tenantSlug]/[officeSlug]/staffs-management` (`staff`): `OfficeAdminStaffView` assigns tenant members to office roles, updates base roles, attaches/detaches custom office roles, and revokes assignments. The owner is marked and offers no role change or removal; **Transfer ownership** (`TransferOfficeOwnershipModal.tsx`, `office.owner.transfer` or `tenant.office.assign_owner`) moves it to another active office member after a confirmation (`POST .../offices/{officeId}/ownership/transfer`). Office invitations are not built yet (Qrew#140).
- `/office-admin/[tenantSlug]/[officeSlug]/roles` (`roles-permissions`): `OfficeAdminRolesView` (with `OfficeAdminRoleModals.tsx` and `office-admin-roles-helpers.ts`) renders a read-only role list when `officeAdminRoleManagement` is `false`, or allows create/edit/delete of custom roles when `officeAdminRoleManagement` is `true` (showing `403 ROLE_MANAGEMENT_DISABLED` inline if returned). Office Admin routes never require `office_config`.
- `/office-admin/[tenantSlug]/[officeSlug]/delivery-settings`: `OfficeDeliverySettingsView` configures web and staff order delivery fee rules (`flat`, `free_above`, `disabled`) with a checkout fee preview (mock mode only).
- `/office-admin/[tenantSlug]/[officeSlug]/payment-settings`: `OfficePaymentSettingsView` manages Cash on Delivery settings while marking online payment gateways as coming later (mock mode only).
- Other `/office-admin/[tenantSlug]/[officeSlug]/[view]` routes fall back to `BlankTitledPage`.

## How
- `OfficeAdminRouteView.tsx` resolves `{ tenantSlug, officeSlug }` to `{ tenantId, officeId }` via `useRouteResolution`.
- `OfficeAdminOverviewView.tsx`, `OfficeAdminStaffView.tsx`, `OfficeAdminRolesView.tsx`, `OfficeDeliverySettingsView.tsx`, and `OfficePaymentSettingsView.tsx` gate actions with `useCan()` and provide loading, empty, and error states.
- Pure helpers (`office-admin-roles-helpers.ts`, `office-admin-settings-helpers.ts`) are tested in `__tests__/office-admin-roles.test.ts`, `__tests__/office-delivery-settings.test.ts`, and `__tests__/office-payment-settings.test.ts`.
- Screen styles live in CSS Modules using Tier 2 semantic and scale tokens.

## Why
Separates who may do what and how the office trades (member role assignment, delegated role management, delivery, payments) from the daily office workspace and Office Configuration Center.
