# Office Admin (`src/features/office-admin/`)

## Data
- **Overview & Roles and Permissions:** Migrated to `@/api` hooks (`useOfficeRoles`, `useOfficeMembers`, `useCreateOfficeRole`, `useUpdateOfficeRole`, `useDeleteOfficeRole`, `useAssignOfficeMember`, `useUpdateOfficeAssignment`, `useAttachOfficeCustomRole`, `useDetachOfficeCustomRole`, `usePermissionCatalog`, `useTenantMembers`) backed by `src/contracts/qrew1/authz.ts` and `src/contracts/qrew1/tenancy.ts`. No `useQrewStore`, `data-store`, or `seed-data` imports.
- **Delivery & Payment Settings (mock mode only):** Wired to `@/api` hooks (`useOfficeDeliverySettings`, `useUpdateOfficeDeliverySettings`, `useOfficePaymentSettings`, `useUpdateOfficePaymentSettings`) backed by `src/contracts/proposed/office-admin-settings.ts`.

## What
- `/office-admin/[tenantSlug]/[officeSlug]/overview`: `OfficeAdminOverviewView` renders the minimal Office Admin dashboard (roles count, active members count, and mock-only delivery/payment settings tiles hidden in `http` mode).
- `/office-admin/[tenantSlug]/[officeSlug]/roles-permissions` (`roles`): `OfficeRolesPermissionsView` (split into `useOfficeRolesStudio.ts`, `OfficeRoleListRail.tsx`, `OfficeRolePermissionsPanel.tsx`, `OfficeRoleStaffPanel.tsx`, `OfficeRoleModals.tsx`, `office-roles-helpers.ts`, `OfficeRolesPermissionsView.module.css`).
- `/office-admin/[tenantSlug]/[officeSlug]/delivery-settings` (`delivery`): `OfficeDeliverySettingsView` configures web and staff order delivery fee rules (`flat`, `free_above`, `disabled`) with a checkout fee preview.
- `/office-admin/[tenantSlug]/[officeSlug]/payment-settings` (`payment`): `OfficePaymentSettingsView` manages Cash on Delivery settings while marking online payment gateways as coming later.
- Other `/office-admin/[tenantSlug]/[officeSlug]/[view]` routes fall back to `BlankTitledPage`.

## How
- `OfficeAdminRouteView.tsx` resolves `{ tenantSlug, officeSlug }` to `{ tenantId, officeId }` via `useRouteResolution`.
- `OfficeAdminOverviewView.tsx`, `OfficeRolesPermissionsView.tsx`, `OfficeDeliverySettingsView.tsx`, and `OfficePaymentSettingsView.tsx` gate actions with `useCan()` and provide loading, empty, and error states.
- Screen styles live in CSS Modules using Tier 2 semantic and scale tokens.

## Why
Separates who may do what and how the office trades (roles, permissions, delivery, payments) from the daily office workspace and office configuration center.
