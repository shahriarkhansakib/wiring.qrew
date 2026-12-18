# Landing pages (`src/features/landing/`)

## Data

- **In `http` mode (real Qrew API):**
  - `/` (`PlatformLandingView`) renders a static public landing page with no landing API call (`usePlatformLanding({ enabled: false })`). It probes `useAccessSnapshot({ enabled: true })` (`GET /api/v1/me/access`) so a signed-in visitor is redirected via `resolveLanding` (platform admin → `/platform/overview`, everyone else → `/account/hub`).
  - `/tenant-landing/[tenantSlug]` (`TenantLandingRouteView` → `HttpTenantLandingView`) normalizes the slug to lowercase and reads `GET /api/v1/t/{tenantSlug}` via `useTenantPortalSummary` (`TenantPortalSummaryDtoSchema` in `src/contracts/qrew1/tenancy.ts`), showing the tenant name and a Sign in link to `/t/{slug}/sign-in`. Only a `404` renders `RouteNotFound`; all other errors (500, network) render the inline retryable `Alert`.
- **In `mock` / `hybrid` mode:**
  - Uses `usePlatformLanding` and `useTenantLanding` (`src/contracts/proposed/landing.ts`; MSW handlers in `src/mocks/handlers/landing.ts`). No imports from `useQrewStore`, `@/lib/data-store`, or `@/lib/seed-data`.

| Endpoint | Visibility | Mode | Response | Errors |
| :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/t/{tenantSlug}` | Public (no auth) | `http` | `200 TenantPortalSummaryDto` (`id`, `name`, `slug`, `status`) | `404 TENANT_NOT_FOUND` (renders `RouteNotFound`), `500` / network (inline `Alert` with Retry) |
| `GET /api/v1/landing/platform` | Public (no auth) | `mock` / `hybrid` | `200 PlatformLandingDto` (`brandName`, `domain`, `heroTitle`, `highlights[]`) | `500` / network (inline `Alert` with Retry) |
| `GET /api/v1/landing/tenants/{tenantSlug}` | Public (no auth) | `mock` / `hybrid` | `200 TenantLandingDto` (extends qrew1 `TenantPortalSummaryDto` with `domain`, `lifecycleStatus`, `officeCount`, `memberCount`, public Theme Package `branding`, and workspace `links`) | `422 VALIDATION_ERROR` (invalid slug), `404 TENANT_NOT_FOUND` (renders `RouteNotFound`), `500` (inline `Alert` with Retry) |

Backend rules:
- **Public vs signed-in boundary:** All landing endpoints are public and expose only non-sensitive branding, summary counts (mock mode), and navigation links. Never return member PII, billing/plan secrets, or internal office configurations.
- **Theme Package branding:** In mock mode `branding.allowModeSwitch` comes from the tenant's delivered Theme Package (`defaultPresetId`, `defaultMode`, `allowModeSwitch`); the light/dark toggle is hidden when disabled.
- **Slug resolution:** `tenantSlug` is trimmed and lowercased before querying; unknown slugs return `404 TENANT_NOT_FOUND` (never fall back to another tenant).
- **Empty & loading states:** Loading renders `Skeleton` placeholders (`aria-busy="true"`). `?mock_empty=1` returns `highlights: []` on mock platform landing (rendering `EmptyState`) and `0` counts on mock tenant landing.

## What
`/` (`PlatformLandingView`) and `/tenant-landing/[tenantSlug]` (`TenantLandingRouteView` → `HttpTenantLandingView` in `http` mode, `TenantLandingView` in `mock`/`hybrid` mode), styled with `Landing.module.css` and `@/components/ui` primitives.

## How
`PlatformLandingView` renders a static public landing in `http` mode (redirecting signed-in visitors via `useAccessSnapshot` + `resolveLanding`) and reads `usePlatformLanding()` in `mock`/`hybrid` mode. `TenantLandingRouteView` resolves `tenantSlug` via `useTenantPortalSummary(tenantSlug)` in `http` mode or `useTenantLanding(tenantSlug)` in `mock`/`hybrid` mode, renders `RouteNotFound` on `404`, an inline retryable `Alert` on other errors, and passes the validated DTO into `HttpTenantLandingView` / `TenantLandingView`.

## Why
The public face of Qrew and of each tenant: real production deployments get a static `/` and a real-API tenant portal landing without proposed endpoints, while `mock` mode keeps showing the full prototype spec.
