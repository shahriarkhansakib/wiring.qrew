# Super Admin workspace (`src/features/super-admin/`)

## Data

- **Theme Settings** (`SuperAdminThemeSettingsView.tsx`, `ThemePackageControls.tsx`, `ThemePresetBundleSection.tsx`, `ThemeFeatureAccessSection.tsx`):
  - Endpoints: `GET /api/v1/super-admin/tenants/{tenantId}/theme-package`, `PUT /api/v1/super-admin/tenants/{tenantId}/theme-package`, `POST /api/v1/super-admin/tenants/{tenantId}/theme-package/reset`, plus `GET /api/v1/platform/tenants` for the tenant selector.
  - Contract file: `src/contracts/proposed/theme-packages.ts`.
  - Rules:
    - **One package per tenant:** Each package belongs to exactly one `tenantId`; Qrew's own internal workspaces keep their own colors and are never restyled by tenant packages.
    - **Bundle & default preset validation:** At least 1 preset must be in `includedBuiltInIds` or `packagePresets`. If `defaultPresetId` is non-null, it must exist in the bundle (`422 VALIDATION_ERROR` otherwise).
    - **Temporary override expiration:** When `featureAccessMode === "custom"` and `grantType === "temporary"`, `grantExpiresAt` must be a valid date (`422 VALIDATION_ERROR`). Once expired, `overrideExpired` is `true` and `effectiveFeatures` falls back to the tenant's plan default.
    - **Permissions:** Only Qrew's Super Admin team may edit tenant theme packages (`platform:themes:manage`, not enforced in mock yet; tracked in #3).
- **Platform Access:** old store (not migrated).
- **Permission Catalog:** static `permission-catalog-data.ts`. **Platform Settings:** hard-coded placeholder values.

## What
`/super-admin/platform-access`, `permission-catalog`, `platform-settings`, `theme-settings`.

## How
Theme Settings assembles one tenant's Theme Package via `@/api` hooks and `SuperAdminThemeSettingsView.module.css`; it never restyles Qrew's own workspaces (root `AGENTS.md`). `office-config` imports the permission catalog from here. Permission Catalog groups each category's items into separate 2-column tag bands (`View`, `Modify`, `Destructive`) via `SuperAdminPermissionCatalogView.module.css` with inline per-tag quick toggles and multi-select type filters.

## Why
Qrew's internal controls: platform users, permissions and tenant deliverables.
