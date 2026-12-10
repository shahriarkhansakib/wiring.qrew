# Office Config workspace (`src/features/office-config/`)

## What
`/office-config/[tenantSlug]/[officeSlug]/[view]`: `OfficeConfigRouteView` picks overview, section config, invoice templates, roles and permissions, or QrewFlow.

## How
The invoice header grid logic is pure code in `header-grid.ts` (tested). Renaming a field also clears that field's data held by `office`. Office Roles & Permissions is split into `OfficeRolesPermissionsView.tsx`, `useOfficeRolesStudio.ts`, `OfficeRoleListRail.tsx`, `OfficeRolePermissionsPanel.tsx`, `OfficeRoleStaffPanel.tsx`, `OfficeRoleModals.tsx`, `office-roles-helpers.ts`, and `OfficeRolesPermissionsView.module.css`.

## Why
Where an office's sections, fields, documents and roles are set up.

## Data
- **Office Roles & Permissions (`/office-config/[tenantSlug]/[officeSlug]/roles-permissions`):** Migrated to `src/api` hooks (`useOfficeRoles`, `useCreateOfficeRole`, `useUpdateOfficeRole`, `useDuplicateOfficeRole`, `useResetOfficeRole`, `useDeleteOfficeRole`, `useAssignOfficeRoleMember`, `useUpdateOfficeRoleMember`, `useRemoveOfficeRoleMember`) and `usePermissionCatalog({ scope: "office" })` (`src/contracts/proposed/office-roles.ts`, `src/contracts/proposed/permission-catalog.ts`).
  - **Rules:**
    - Built-in system roles (`isSystem: true`) cannot be renamed or deleted (`409 ROLE_BUILT_IN`), though their permissions/color/description can be updated or reset to factory baseline (`POST .../reset`).
    - Custom role `name` (2–80 chars) must be unique per office (case-insensitive → `422 VALIDATION_ERROR` with `details[].field = "name"`). Renaming a custom role keeps `officeStaff` role assignments synchronized.
    - Deleting a custom role currently assigned to any office staff returns `409 ROLE_IN_USE`.
    - `permissions[]` entries validate against `PermissionKeySchema` (`<scope>:<resource>:<action>`).
    - Assigning/reassigning/removing office staff (`.../roles/members`) requires a valid `userId` belonging to the parent tenant (`404 USER_NOT_FOUND` for unknown or cross-tenant users, `409 MEMBER_ALREADY_ASSIGNED` on duplicate assignment).
    - Who may edit roles: not enforced yet in mock mode (#3).
- **Other views:** Old store (not migrated, #75/#76).
