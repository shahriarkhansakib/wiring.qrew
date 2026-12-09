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
- **Platform Access** (`SuperAdminPlatformAccessView.tsx`, `PlatformAccessModals.tsx`, `platform-access-helpers.ts`):
  - Endpoints: `GET /api/v1/super-admin/platform-users`, `GET /api/v1/super-admin/platform-roles`, `POST /api/v1/super-admin/platform-users`, `PATCH /api/v1/super-admin/platform-users/{userId}`, `DELETE /api/v1/super-admin/platform-users/{userId}`.
  - Contract file: `src/contracts/proposed/platform-access.ts`.
  - Rules:
    - **Role validation (`422`):** Creating or updating a platform user requires an existing platform role (`"Platform Owner"`, `"Platform Admin"`, `"Platform User"` — consistent with `roles.platform` and #89); unknown role names fail with `422 VALIDATION_ERROR`.
    - **Duplicate email (`409`):** Direct account creation rejects existing emails (case-insensitive) with `409 EMAIL_ALREADY_REGISTERED`.
    - **Separation of duties (`409`):** A user holding `"Tenant Admin"` membership cannot be assigned `"Platform Owner"` (`409 PLATFORM_ROLE_CONFLICT`).
    - **Last platform admin protection (`409`):** Demoting, suspending, or deleting an account fails with `409 LAST_PLATFORM_ADMIN` if it would leave `0` active `"Platform Owner"` users or `0` combined active `"Platform Owner"` + `"Platform Admin"` users.
    - **Permissions:** `platform:access:read` / `platform:access:manage` (not enforced in mock yet; tracked in #3).
- **Platform Settings** (`SuperAdminPlatformSettingsView.tsx`, `platform-settings-helpers.ts`):
  - Endpoints: `GET /api/v1/super-admin/platform-settings`, `PATCH /api/v1/super-admin/platform-settings`.
  - Contract file: `src/contracts/proposed/platform-settings.ts`.
  - Rules:
    - **Locked policies (`409`):** Ten baseline safety invariants (`mfaRequirement`, `reauthForSensitiveActions`, `revokeSessionsOnRoleChange`, `platformRootDomain`, `tenantSubdomainFormat`, `customDomainVerificationRequired`, `tlsEnforcement`, `coreSecurityEventLogging`, `sensitiveActionLogging`, `adminAuditOwnActions`) cannot be modified (`409 PLATFORM_SETTING_LOCKED`).
    - **Editable settings (`422`):** Nine settings (lockout threshold `1–20`, password policy, admin session lifetime `1–168h`, idle timeout `5–1440m`, concurrent sessions `1–20`, audit log retention `30–3650d`, plus the three *Data Retention & Recovery* fields) enforce typed bounds (`422 VALIDATION_ERROR`) and log audit entries on save.
    - **Permissions:** `platform:settings:read` / `platform:settings:manage` (not enforced in mock yet; tracked in #3).
- **Permission Catalog:** static `permission-catalog-data.ts`.

## What
`/super-admin/platform-access`, `permission-catalog`, `platform-settings`, `theme-settings`.

## How
Platform Access (`SuperAdminPlatformAccessView.module.css`) and Platform Settings (`SuperAdminPlatformSettingsView.module.css`) compose `@/components/ui` primitives (`PageHeader`, `Grid`, `StatCard`, `Section`, `DataTable`, `Modal`, `ConfirmDialog`, `Input`, `Select`, `Button`, `Alert`, `Skeleton`, `EmptyState`, `Badge`) with loading, empty, error, and forbidden states. Theme Settings assembles one tenant's Theme Package via `@/api` hooks and `SuperAdminThemeSettingsView.module.css`; it never restyles Qrew's own workspaces (root `AGENTS.md`). `office-config` imports the permission catalog from here. Permission Catalog groups each category's items into separate 2-column tag bands (`View`, `Modify`, `Destructive`) via `SuperAdminPermissionCatalogView.module.css` with inline per-tag quick toggles and multi-select type filters.

## Why
Qrew's internal controls: platform users, permissions and tenant deliverables.
