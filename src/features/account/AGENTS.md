# Account Hub (`src/features/account/`)

## Data
Migrated to `@/api` hooks (`useMe`, `useAccountTenants`, `useCreateAccountTenant`, `useTenantPortalSummary`, `useTenantAuditLogs`) and MSW mock handlers (`src/mocks/handlers/account.ts`). No direct `useQrewStore`, `data-store`, or `seed-data` imports.

- **Contracts:**
  - `src/contracts/qrew1/auth.ts`: `SessionResponseDtoSchema`, `AuthenticatedUserDtoSchema`
  - `src/contracts/qrew1/tenancy.ts`: `SlugSchema`, `CreateTenantRequestSchema`, `TenantDtoSchema`, `TenantWithRoleDtoSchema`, `TenantPortalSummaryDtoSchema`
  - `src/contracts/qrew1/authz.ts`: `AuditScopeTypeSchema`, `AuditLogDtoSchema`, `AuditLogQuerySchema`
  - `src/contracts/proposed/account-hub.ts`: `TenantAuditLogListResponseSchema`, route param schemas
- **Endpoints & Rules:**
  - `GET /api/v1/me` → `200 SessionResponseDto`. Returns the signed-in universal user and `mfaEnabled`. `401 UNAUTHORIZED` redirects to `/sign-in`. In mock mode (`API_MODE === "mock"`), `AccountHubView` also falls back to Profile's `qrew_2fa_*` `localStorage` flag until Profile is migrated.
  - `GET /api/v1/tenants` → `200 TenantWithRoleDto[]`. Lists tenants owned by or assigned to the signed-in universal user. `401` redirects to `/sign-in`; `403 FORBIDDEN` renders a non-retry warning `Alert`.
  - `POST /api/v1/tenants` → `201 TenantWithRoleDto` (mock mode only; hidden in `API_MODE === "http"` due to sales-led onboarding). Requires `name` (trimmed `2–120` chars) and `slug` (`2–63`, `^[a-z0-9]+(?:-[a-z0-9]+)*$`) → `422 VALIDATION_ERROR` with per-field `details[]` (`400` if non-JSON). Rejects duplicate `slug` with `409 TENANT_SLUG_TAKEN`.
  - `GET /api/v1/t/{tenantSlug}` → `200 TenantPortalSummaryDto`. Validates `SlugSchema` (`422` if malformed) and looks up the slug (`404 TENANT_NOT_FOUND` when unknown). Suspended tenants (`status: "suspended"`) still resolve and redirect to `/tenant/{slug}/overview`.
  - `GET /api/v1/tenants/{tenantId}/audit-logs?limit=4` → `200 AuditLogDto[]`. Validates UUIDv7 `tenantId` + query (`422`), `404 TENANT_NOT_FOUND` if missing, and requires `shared.audit.event.read` on backend. Displays `metadata.description` (or `${action} ${targetType}`).

## What
`/account/hub`, `/account/tenants` (`AccountHubView`), and `/t/[slug]` (`TenantSlugRedirectClient`).

## How
- `AccountHubView.tsx` filters active memberships (`filterActiveMemberships`), loads active offices per tenant via `listMyOffices` (`filterActiveAccountOffices`), and composes `AccountOrganizationsSection.tsx` (with a `localStorage`-persisted Cards/List toggle), `CreateTenantForm.tsx` (shared inline form + `CreateTenantModal`), and `MonitoringModalContent.tsx`.
- `TenantSlugRedirectClient.tsx` (`/t/[slug]`) resolves via `resolveLanding` in `http` mode using `/t/{slug}/access-context` and `my-offices`.
- `account-helpers.ts` holds pure filtering, summary counts, `422`/`409`/`401` error mapping, audit log formatting, and mock-mode `qrew_2fa_*` helper.
- Screen styles live in `AccountHub.module.css` using Tier 2 semantic and scale tokens.

## Why
Lets a universal Qrew Account holder inspect their organizations, monitor recent tenant activity, create new `/t/<slug>` sub-platforms, and resolve `/t/[slug]` portal entry URLs.
