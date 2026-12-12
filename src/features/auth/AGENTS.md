# Authentication (`src/features/auth/`)

## Data
Migrated to `@/api` hooks (`useDemoAuthPresets`, `useSignIn`, `useSignOut`, `useResendVerificationEmail`, `useTenantSignIn`, `useTenantSignOut`, `useInvitationPreview`, `useAcceptInvitation`) and MSW mock handlers (`src/mocks/handlers/auth.ts`). No `useQrewStore`, `data-store`, or `seed-data` imports, and no demo passwords live in UI components.

- **Contracts:**
  - `src/contracts/qrew1/auth.ts`: `AuthenticatedUserDtoSchema`, `SessionResponseDtoSchema`
  - `src/contracts/proposed/auth.ts`: `SignInRequestSchema`, `BetterAuthSignInResponseSchema`, `ResendVerificationEmailRequestSchema`, `AccessContextDtoSchema`, `TenantLoginRequestSchema`, `TenantLoginResponseDtoSchema`, `InvitationPreviewDtoSchema`, `InvitationAcceptRequestSchema`, `InvitationAcceptResponseDtoSchema`, `DemoAuthPresetDtoSchema`, `DemoAuthPresetListResponseSchema`, `AUTH_ERROR_CODES`
- **Endpoints & Rules:**
  - `POST /api/auth/sign-in/email` → `200 BetterAuthSignInResponse`, followed by `GET /api/v1/access-context` → `200 AccessContextDto` (same-origin via `QREW_BACKEND_ORIGIN` rewrite in `http` mode). Unverified emails return `403 EMAIL_NOT_VERIFIED` and surface a resend verification action (`POST /api/auth/send-verification-email`).
  - `POST /api/auth/sign-out` → `204` (universal sign-out).
  - `POST /api/v1/t/{tenantSlug}/auth/login` → `200 TenantLoginResponseDto`, `POST /api/v1/t/{tenantSlug}/auth/logout` → `204`, `GET /api/v1/t/{tenantSlug}/me/access` → `200 AccessSnapshotDto`.
  - `GET /api/v1/t/{tenantSlug}/invitations/preview?token=` → `200 InvitationPreviewDto` (`404 INVITATION_INVALID`, `410 INVITATION_EXPIRED`); `POST /api/v1/t/{tenantSlug}/invitations/accept` → `200 InvitationAcceptResponseDto`.
  - `GET /api/v1/auth/demo-presets` → `200 DemoAuthPresetDto[]` (mock mode only). `SignInView` hides the Demo Credentials section when `API_MODE !== "mock"`.

## What
- `/sign-in` (`SignInView`): universal Better Auth sign-in for shop owners and platform admins.
- `/sign-up` (`SignUpView`): sales-led onboarding notice (self-service registration is not offered).
- `/t/[slug]/sign-in` (`TenantSignInView`): tenant staff member sign-in.
- `/t/[slug]/invitations/accept` (`InvitationAcceptView`): staff invitation preview and acceptance.

## How
- `AuthNavbar.tsx` provides the shared auth topbar using `@/components/ui` `Button` and `Auth.module.css`.
- `auth-helpers.ts` holds `extractAuthApiErrors`, schema-backed blur field validators, `resolvePostSignInDestination`, and switcher item mapping.
- `src/lib/auth-redirect.ts` centralizes safe `?next=` validation, public auth path detection, sign-in URL resolution (`/sign-in` vs `/t/{slug}/sign-in`), and `defaultRedirectPath` mapping.
- `AccessProvider` wires `setOnUnauthorized` to redirect on `401` with `?next=` preserved; `RouteGuard` redirects unauthenticated users in `http` mode so no workspace route renders without a session.

## Why
Aligns universal and tenant-member authentication with Qrew's ADR-0007 identity split and Better Auth endpoints in `http` mode while preserving mock-mode demo presets for design work.
