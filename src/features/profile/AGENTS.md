# Profile (`src/features/profile/`)

## Data
Migrated to `@/api` hooks. In `API_MODE === "http"`, `ProfileView` loads identity from `useMe()`, hides the proposed `Appearance` tab and proposed profile fields, updates name/password through Better Auth (`useBetterAuthUpdateUser` -> `POST /api/auth/update-user`, `useBetterAuthChangePassword` -> `POST /api/auth/change-password`), and manages TOTP 2FA through Better Auth (`useBetterAuthEnableTwoFactor` -> `POST /api/auth/two-factor/enable`, `useBetterAuthVerifyTwoFactorEnrollment` -> `POST /api/auth/two-factor/verify-totp`, `useBetterAuthDisableTwoFactor` -> `POST /api/auth/two-factor/disable`, displaying backup codes once upon enrollment). In `mock` mode, it uses `useProfile`, `useUpdateProfile`, `useResetProfile`, `useChangePassword`, `useEnrollTwoFactor`, `useConfirmTwoFactor`, `useTwoFactorBackupCodes`, `useDisableTwoFactor`, `useProfileAppearance`, `useUpdateProfileAppearance`, `useResetProfileAppearance` and MSW mock handlers (`src/mocks/handlers/profile.ts`). No `useQrewStore`, `data-store`, or `seed-data` imports.

- **Contract file:** [`src/contracts/proposed/profile.ts`](../../contracts/proposed/profile.ts) (`@upstream pending`, Issue #81) + [`src/contracts/proposed/theme-packages.ts`](../../contracts/proposed/theme-packages.ts).
- **Endpoints & Rules:**
  - `GET /api/v1/profile?workspace&tenantId&officeId&deptId&userId` → `200 ProfileDto | null` (`null` on `?mock_empty=1`). Resolves user profile details and workspace navigation target (`backHref`, `workspaceTitle`, `scopeId`). Rejects invalid context parameters with `422 VALIDATION_ERROR` and unknown `tenantId`/`userId` with `404 PROFILE_NOT_FOUND`.
  - `PATCH /api/v1/profile?...` → `200 ProfileDto`. Validates `name` (trimmed 1–120 chars), `email` (valid email, ≤ 160), optional `phone` (≤ 40), `address` (≤ 200), `bio` (≤ 500), `avatarBg`, and `photo` (PNG/JPEG/WebP data URL or HTTP(S) URL, max 2 MB) with `422 VALIDATION_ERROR`. Rejects emails owned by another user with `409 EMAIL_ALREADY_REGISTERED`.
  - `DELETE /api/v1/profile?...` → `200 ProfileDto`. Removes custom profile overrides for the caller's active panel and restores workspace defaults.
  - `POST /api/v1/profile/password?...` → `200 { updated: true, updatedAt }`. Requires `currentPassword`, `newPassword` (`8–128` chars, distinct from `currentPassword`), and matching `confirmPassword` (`422 VALIDATION_ERROR`). Incorrect `currentPassword` returns `422 INVALID_CURRENT_PASSWORD`.
  - **Two-Factor Authentication (2FA):**
    - `POST /api/v1/profile/two-factor/enroll?...` → `200 { enrollmentId, otpauthUri, manualKey, expiresAt }` (runtime-generated Base32 setup key; never stored in seed data or tests). Returns `409 TWO_FACTOR_ALREADY_ENABLED` if already enabled.
    - `POST /api/v1/profile/two-factor/confirm?...` (`{ code }`) → `200 { enabled: true, backupCodes, updatedAt }`. Strips whitespace and requires 6 digits (`422 VALIDATION_ERROR`), requires an active enrolment (`409 TWO_FACTOR_NOT_ENROLLED`), rejects already-enabled accounts (`409 TWO_FACTOR_ALREADY_ENABLED`), and rejects invalid TOTP codes (`422 INVALID_TWO_FACTOR_CODE`).
    - `GET /api/v1/profile/two-factor/backup-codes?...` → `200 { backupCodes }`. Returns `409 TWO_FACTOR_NOT_ENABLED` when 2FA is off.
    - `POST /api/v1/profile/two-factor/disable?...` → `200 { enabled: false, updatedAt }`. Returns `409 TWO_FACTOR_NOT_ENABLED` when 2FA is off.
  - **Personal Appearance (bounded by Tenant Theme Package, per-user isolated):**
    - `GET /api/v1/profile/appearance?...` → `200 ProfileAppearanceDto | null` (`null` on `?mock_empty=1`). Returns the caller's personal overrides for the active `scopeId` (`tenantId` or `__platform__`), bundled presets, and `effectiveFeatures`.
    - `PUT /api/v1/profile/appearance?...` → `200 ProfileAppearanceDto`. Enforces the tenant's delivered `TenantThemePackage`:
      - Changing `globalMode` when `!effectiveFeatures.allowModeSwitch` → `403 APPEARANCE_FEATURE_DISABLED`.
      - Selecting `presetId` when `!effectiveFeatures.allowPresetSwitch && !effectiveFeatures.allowSeedBuilder` → `403 APPEARANCE_FEATURE_DISABLED`.
      - Selecting a `presetId` not in the package's bundled presets (or caller's `customPresets` when `allowSeedBuilder` is enabled) → `422 VALIDATION_ERROR`.
      - Modifying `customPresets` when `!effectiveFeatures.allowSeedBuilder`, token `overrides` when `!effectiveFeatures.allowTokenOverrides`, or `customRules`/`useCustomRules` when `!effectiveFeatures.allowWorkspaceRules` → `403 APPEARANCE_FEATURE_DISABLED`.
    - `POST /api/v1/profile/appearance/reset?...` → `200 ProfileAppearanceDto`. Resets only the caller's personal overrides for the active `scopeId`.
  - **Access control note:** All endpoints act on the authenticated caller (`self`). Mock enforces validation, package bounds, and state transitions; real session/RBAC enforcement is tracked in issue #3.

## What
`/profile?tab=profile|appearance|security` (`ProfileView`); workspace and context IDs come from query parameters, falling back to `qrew_active_workspace` / `qrew_active_context` in `sessionStorage`, else `platform`.

## How
- [`ProfileView.tsx`](ProfileView.tsx) renders the `PageHeader`, sidebar tab navigation, and loading/empty/error/forbidden states, delegating each tab to [`components/ProfileTabForm.tsx`](components/ProfileTabForm.tsx) (with [`components/AvatarPickerPopover.tsx`](components/AvatarPickerPopover.tsx)), [`components/AppearanceTab.tsx`](components/AppearanceTab.tsx), and [`components/SecurityTab.tsx`](components/SecurityTab.tsx).
- [`components/TwoFactorModals.tsx`](components/TwoFactorModals.tsx) hosts `TwoFactorSetupModal` and `BackupCodesModal` (with [`components/TwoFactorPasswordModal.tsx`](components/TwoFactorPasswordModal.tsx) for `http`-mode password confirmation) using `@/components/ui` `Modal`, `Input`, `Button`, `Alert`, and `Skeleton`.
- [`profile-helpers.ts`](profile-helpers.ts) holds context resolution, client validation, API error mapping, avatar swatches, and appearance sync payload helpers.
- Screen styles live in [`ProfileView.module.css`](ProfileView.module.css) and [`components/SecurityTab.module.css`](components/SecurityTab.module.css) using Tier 2 semantic and scale tokens.

## Why
Lets each user manage their own profile details, personal theme appearance (within their tenant's delivered Theme Package), password, and two-factor authentication without affecting other users or tenants.
