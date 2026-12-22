# Account Hub (`src/features/account/`)

## Data
Migrated to `@/api` hooks (`useMe`, `useAccountTenants`, `useTenantPortalSummary`, `useTenantAuditLogs`, and `api.tenant.workspace.listMyOffices` via `useQueries`) and MSW mock handlers (`src/mocks/handlers/account.ts`). No direct `useQrewStore`, `data-store`, or `seed-data` imports.

- **Contracts:**
  - `src/contracts/qrew1/auth.ts`: `SessionResponseDtoSchema`, `AuthenticatedUserDtoSchema`
  - `src/contracts/qrew1/tenancy.ts`: `SlugSchema`, `TenantDtoSchema`, `TenantWithRoleDtoSchema`, `OfficeWithRoleDtoSchema`, `TenantPortalSummaryDtoSchema`
  - `src/contracts/qrew1/authz.ts`: `AuditScopeTypeSchema`, `AuditLogDtoSchema`, `AuditLogQuerySchema`
  - `src/contracts/proposed/account-hub.ts`: `TenantAuditLogListResponseSchema`, route param schemas
- **Endpoints & Rules:**
  - `GET /api/v1/me` → `200 SessionResponseDto`. Returns the signed-in universal user and `mfaEnabled`. `401 UNAUTHORIZED` redirects to `/sign-in`. In mock mode (`API_MODE === "mock"`), `AccountHubView` also falls back to Profile's `qrew_2fa_*` `localStorage` flag until Profile is migrated.
  - `GET /api/v1/tenants` → `200 TenantWithRoleDto[]`. Lists tenants owned by or assigned to the signed-in universal user. An office opens only with an active assignment: a row listed for a tenant permission says "Not assigned to you", and an assignment without a role shows "No role". `401` redirects to `/sign-in`; `403 FORBIDDEN` renders a non-retry warning `Alert` in each segment.
  - `GET /api/v1/tenants/{tenantId}/my-offices` → `200 OfficeWithRoleDto[]`. Loaded per active tenant; grouped under the owning tenant name (falling back to the loaded tenants list when an office row has no `tenantName`). Failed office requests show a segment-scoped error `Alert` with a retry for the failed queries only.
  - `GET /api/v1/t/{tenantSlug}` → `200 TenantPortalSummaryDto`. Validates `SlugSchema` (`422` if malformed) and looks up the slug (`404 TENANT_NOT_FOUND` when unknown). Suspended tenants (`status: "suspended"`) still resolve and redirect to `/tenant/{slug}/overview`.
  - `GET /api/v1/tenants/{tenantId}/audit-logs?limit=4` → `200 AuditLogDto[]`. Validates UUIDv7 `tenantId` + query (`422`), `404 TENANT_NOT_FOUND` if missing, and requires `shared.audit.event.read` on backend. Displays `metadata.description` (or `${action} ${targetType}`).

## What
`/account/hub` (`AccountHubView`, with `/account/tenants` redirecting to `/account/hub`) and `/t/[slug]` (`TenantSlugRedirectClient`).

## How
- `AccountHubView.tsx` filters active memberships (`filterActiveMemberships`), loads active offices per tenant via `listMyOffices`, and renders two segments:
  - `AccountOrganizationsSection.tsx` (**My tenants**) with a `localStorage`-persisted Cards/List `Tabs` toggle (`readViewModePreference` / `writeViewModePreference`) and `MonitoringModalContent.tsx`.
  - `AccountOfficesSection.tsx` (**My offices**) grouped under each tenant via `groupOfficesByTenant` (preserving zero-office tenants with `"No offices yet"`), with independent loading/empty/error states.
- `TenantSlugRedirectClient.tsx` (`/t/[slug]`) resolves via `resolveLanding` in `http` mode using `/t/{slug}/access-context` and `my-offices`. A `401` goes to `/sign-in`, or to `/t/{slug}/sign-in` on a client address.
- `account-helpers.ts` holds `groupOfficesByTenant`, `422`/`409`/`401` error mapping, audit log formatting, and mock-mode `qrew_2fa_*` helper.
- Screen styles live in `AccountHub.module.css` using Tier 2 semantic and scale tokens, with `min-width: 0` truncation on tenant and office titles.

## Why
Gives a signed-in Qrew Account holder one minimal chooser page to pick a tenant or an office, with each office clearly grouped under its owning tenant, and resolves `/t/[slug]` portal entry URLs.
