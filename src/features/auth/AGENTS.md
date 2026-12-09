# Sign in and sign up (`src/features/auth/`)

## Data
Migrated to `@/api` hooks (`useDemoAuthPresets`, `useSignIn`, `useSignUp`) and MSW mock handlers (`src/mocks/handlers/auth.ts`). No `useQrewStore`, `data-store`, or `seed-data` imports, and no demo passwords live in UI components.

- **Contracts:**
  - `src/contracts/qrew1/auth.ts`: `AuthenticatedUserDtoSchema`, `SessionResponseDtoSchema`
  - `src/contracts/proposed/auth.ts`: `SignInRequestSchema`, `SignUpRequestSchema`, `AuthSessionResponseDtoSchema` (`SessionResponseDto` + `defaultRedirectPath`), `DemoAuthPresetDtoSchema`, `DemoAuthPresetListResponseSchema`, `AUTH_ERROR_CODES`
- **Endpoints & Rules:**
  - `POST /api/v1/auth/sign-in` → `200 AuthSessionResponseDto`. Validates trimmed `email` and `password` (`1–128` chars → `422 VALIDATION_ERROR` with `details[].field`; `400` if non-JSON). Verifies email (case-insensitive) and password against mock seed accounts or accounts created via sign-up; unknown email or wrong password returns `401 INVALID_CREDENTIALS` (`"Invalid email or password"`). Updates active session user and returns `defaultRedirectPath` (demo workspace `href`, `/platform/overview` for `Platform Owner`, or `/account/hub`).
  - `POST /api/v1/auth/sign-up` → `201 AuthSessionResponseDto`. Validates `name` (trimmed `2–120` chars), trimmed `email`, and `password` (`8–128` chars) → `422 VALIDATION_ERROR` (`400` if non-JSON). Rejects duplicate email (case-insensitive) with `409 EMAIL_ALREADY_REGISTERED` (`details[].field = "email"`). Creates a `Platform User`, records a `SIGN_UP` audit log, stores the mock password credential, and returns `defaultRedirectPath: "/account/hub"`.
  - `GET /api/v1/auth/demo-presets` → `200 DemoAuthPresetDto[]` (mock mode only). Reads fictional demo accounts exclusively from `src/mocks/demo-credentials.ts`; `SignInView` hides the Demo Credentials section when `API_MODE !== "mock"`.

## What
`/sign-in` (`SignInView`) and `/sign-up` (`SignUpView`).

## How
- `AuthNavbar.tsx` provides the shared auth topbar using `@/components/ui` `Button` and `Auth.module.css`.
- `WorkspaceSwitcherPills` (`src/components/shell/WorkspaceSwitcherPills.tsx`) reads non-secret navigation metadata from `src/components/shell/workspace-switcher-links.ts` in `navigate` mode and accepts API-loaded `DemoAuthPresetDto` items in `SignInView`'s `select` mode.
- `auth-helpers.ts` holds `extractAuthApiErrors`, schema-backed blur field validators, and switcher item mapping.
- `src/styles/landing.css` remains intact for shared landing/auth shell styling; auth-specific primitive overrides live in `Auth.module.css`.

## Why
Routes sign-in, sign-up, and demo credential loading through typed API contracts and mock backend state. Real authentication and permission enforcement remain out of scope (issue #3).
