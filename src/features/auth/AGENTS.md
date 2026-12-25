# Authentication (`src/features/auth/`)

## Data
Migrated to `@/api` hooks (`useDemoAuthPresets`, `useSignIn`, `useVerifySignInTwoFactor`, `useSignOut`, `useResendVerificationEmail`, `useRequestPasswordReset`, `useResetPassword`, `useTenantSignIn`, `useTenantVerifyTwoFactor`, `useClientHost`, `useTenantSignOut`, `useTenantForgotPassword`, `useTenantResetPassword`, `useInvitationPreview`, `useAcceptInvitation`) and MSW mock handlers (`src/mocks/handlers/auth.ts`). No `useQrewStore`, `data-store`, or `seed-data` imports, and no demo passwords live in UI components.

- **Contracts:**
  - `src/contracts/qrew1/auth.ts`: `AuthenticatedUserDtoSchema`, `SessionResponseDtoSchema`
  - `src/contracts/qrew1/platform.ts`: `AccessContextDtoSchema`
  - `src/contracts/qrew1/tenancy.ts`: `TenantMemberLoginRequestSchema`, `InvitationPreviewDtoSchema`, `AcceptTenantInvitationRequestSchema`, `AcceptInvitationResponseDtoSchema`, `TenantMemberForgotPasswordRequestSchema`, `TenantMemberResetPasswordRequestSchema`, `TenantPortalAccessContextDtoSchema`
  - `src/contracts/proposed/auth.ts`: `SignInRequestSchema`, `BetterAuthSignInResponseSchema`, `ResendVerificationEmailRequestSchema`, `DemoAuthPresetDtoSchema`, `DemoAuthPresetListResponseSchema`, `AUTH_ERROR_CODES`
- **Endpoints & Rules:**
  - `POST /api/auth/sign-in/email` → `200 BetterAuthSignInResponse`, followed by `GET /api/v1/access-context` → `200 AccessContextDto` (same-origin via `QREW_BACKEND_ORIGIN` rewrite in `http` mode). When two-factor authentication is active, Better Auth returns `{ twoFactorRedirect: true }` with no session yet; `SignInView` renders `TwoFactorVerifyStep` to submit a 6-digit TOTP code (`POST /api/auth/two-factor/verify-totp`) or single-use backup code (`POST /api/auth/two-factor/verify-backup-code`), handling wrong-code, exhausted-challenge (`400 TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE`), and 15-minute lockout (`429 ACCOUNT_TEMPORARILY_LOCKED`) errors plus `Escape`/back navigation. Unverified emails return `403 EMAIL_NOT_VERIFIED` and surface a resend verification action (`POST /api/auth/send-verification-email` with `callbackURL` `/sign-in?verified=1`). At launch, no verification email is sent (onboarding CLI provisions owners with `emailVerified: true`, staff use tenant-local accounts via invitation acceptance, and self sign-up is disabled).
  - `POST /api/auth/request-password-reset` → `200` (neutral response; `redirectTo` points to `/reset-password`); `POST /api/auth/reset-password` → `200` (updates password for the token's account and clears query cache; leaves any unrelated browser session untouched until next sign-in).
  - `POST /api/auth/sign-out` → `204` (universal sign-out).
  - `POST /api/v1/t/{tenantSlug}/auth/login` → `200 TenantPortalAccessContextDto` or `{ twoFactorRequired: true }` (then `POST .../auth/two-factor` `{ code, method }`), `POST /api/v1/t/{tenantSlug}/auth/logout` → `204`, `GET /api/v1/t/{tenantSlug}/me/access` → `200 AccessSnapshotDto`.
  - `POST /api/v1/t/{tenantSlug}/auth/forgot-password` → `200 { accepted: true, message }` (neutral anti-enumeration response); `POST /api/v1/t/{tenantSlug}/auth/reset-password` → `200 { reset: true }` (clears query cache; Qrew revokes member sessions and clears the member session cookie).
  - `GET /api/v1/t/{tenantSlug}/invitations/preview?token=` → `200 InvitationPreviewDto` (renders form for `status: "pending"`, clear status alerts with next steps for `accepted`/`expired`/`revoked`, and `"This invitation link is not valid."` on 404); `POST /api/v1/t/{tenantSlug}/invitations/accept` → `200 AcceptInvitationResponseDto` (redirects via `defaultRedirectPath`; office invitations offer an "I already have an account here" option that submits `{ token }` and keeps the existing tenant role and password unchanged; Qrew opens a session for a new account only, so `resolveAcceptedInvitationDestination` sends everyone else to sign-in with `?reason=existing_account`).
  - `GET /api/v1/auth/demo-presets` → `200 DemoAuthPresetDto[]` (mock mode only). `SignInView` hides the Demo Credentials section when `API_MODE !== "mock"`.

## What
- `/sign-in` (`SignInView`): universal Better Auth sign-in for shop owners and platform admins (displays `?reset=1` / `?verified=1` confirmation banners).
- `/forgot-password` (`ForgotPasswordView`) & `/reset-password?token=` (`ResetPasswordView`): universal Better Auth password setup (onboarding CLI links) and password reset.
- `/sign-up` (`SignUpView`): sales-led onboarding notice (self-service registration is not offered).
- `/t/[slug]/sign-in` (`TenantSignInView`): company sign-in for members and owners.
- `/t/[slug]/forgot-password` (`TenantForgotPasswordView`) & `/t/[slug]/reset-password?token=` (`TenantResetPasswordView`): tenant staff password recovery.
- `/t/[slug]/invitations/accept` (`InvitationAcceptView`): staff invitation preview and acceptance.

## How
- `useCapturedResetToken.ts` reads the `?token=` once into state and strips it from the URL with `history.replaceState`; both reset-password pages also set `referrer: "no-referrer"` in their metadata so the token is never sent as a referrer.
- `AuthNavbar.tsx` provides the shared auth topbar using `@/components/ui` `Button` and `Auth.module.css`.
- `auth-helpers.ts` holds `extractAuthApiErrors`, schema-backed blur field validators, `resolveUniversalPostSignInDestination` / `resolveTenantPostSignInDestination` / `resolvePostSignInDestination` / `resolvePostInvitationAcceptDestination` (delegating to `resolveLanding` in `src/lib/landing.ts`), and switcher item mapping. In `http` mode a member who cannot open the tenant overview (`entryScope: "office"` or no tenant permission, `src/lib/member-landing.ts`) is never sent there, `?next=` included.
- `/t/[slug]/workspace` (`TenantWorkspaceView`, rules in `tenant-workspace-state.ts`, chooser UI in `TenantWorkspaceChooser.tsx`): delegates to `resolveLanding` to redirect to the tenant overview or single active office, render the cards/list workspace chooser (remembered in `localStorage`) when multiple offices or tenant+office access apply, show `"You have no access yet"` with Sign out when nothing is granted, or show a retry state when the lookup fails.
- `src/lib/auth-redirect.ts` centralizes safe `?next=` validation, public auth path detection, sign-in URL resolution (`/sign-in` vs `/t/{slug}/sign-in`), Qrew `defaultRedirectPath` / invitation `signInPath` parsing, and safe session-home fallbacks.
- `AccessProvider` wires `setOnUnauthorized` to redirect on `401` with `?next=` preserved — suppressing redirects while an explicit sign-out is in flight (`isSigningOut()`) and attaching `?reason=session_expired` (displaying `"Your session ended, sign in again."` on `/sign-in` and `/t/[slug]/sign-in`) only when the tab previously held an active session; opening a protected URL while already signed out redirects to `?next=<path>` with no notice. It tracks snapshot expiry via server lifetime (`expiresAt - issuedAt` from `dataUpdatedAt`) in client effects/timers rather than render, and triggers background refresh when expired (exposing loading state until refresh succeeds or fails); `RouteGuard` redirects unauthenticated users in `http` mode (except while signing out) so no workspace route renders without a session.

## Client addresses (ADR-0012)
- `useClientHost()` (`@/api`) tells which address is open, by the same `isQrewHost` rule as the proxy (`src/lib/client-host.ts`): `qrew` (localhost, IP or dotless host, `*.vercel.app`, `*.github.io`), `client` (looked up with `GET /api/v1/public/hosts/{hostname}`), `pending` or `unknown`. Only `qrew` shows the Qrew brand.
- On any other address the four company pages show the client's logo (else its display name) and no `/t/{slug}`, landing, account hub, platform or universal sign-in link. `portal-identity.tsx` holds the copy that changes.
- One form signs in members and owners. When the login answers `{ twoFactorRequired: true }`, `TenantSignInView` shows `TwoFactorVerifyStep` and posts to `.../auth/two-factor`.
- Mock mode: `http://app.sst.localhost:3000/t/sst/sign-in` is the demo client address.
- In `http` mode `src/proxy.ts` (#274) handles the tab title and icon, the "isn't set up" page and other tenants' paths, and sets the cookie `universalSignInPath()` reads to choose the sign-in page.

## Why
Aligns universal and tenant-member authentication with Qrew's ADR-0007 identity split and Better Auth endpoints in `http` mode while preserving mock-mode demo presets for design work.
