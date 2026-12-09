# Landing pages (`src/features/landing/`)

## Data

Migrated to the `/api/v1` layer (`usePlatformLanding`, `useTenantLanding` from `@/api`; contracts in `src/contracts/proposed/landing.ts`; MSW handlers in `src/mocks/handlers/landing.ts`). No imports from `useQrewStore`, `@/lib/data-store`, or `@/lib/seed-data`.

| Endpoint | Visibility | Response | Errors |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/landing/platform` | Public (no auth) | `200 PlatformLandingDto` (`brandName`, `domain`, `heroTitle`, `highlights[]`) | `500` / network (inline `Alert` with Retry) |
| `GET /api/v1/landing/tenants/{tenantSlug}` | Public (no auth) | `200 TenantLandingDto` (extends qrew1 `TenantPortalSummaryDto` with `domain`, `lifecycleStatus`, `officeCount`, `memberCount`, public Theme Package `branding`, and workspace `links`) | `422 VALIDATION_ERROR` (invalid slug), `404 TENANT_NOT_FOUND` (renders `RouteNotFound`), `500` (inline `Alert` with Retry) |

Backend rules:
- **Public vs signed-in boundary:** Both landing endpoints are public and expose only non-sensitive branding, summary counts, and navigation links. Never return member PII, billing/plan secrets, or internal office configurations. Links to Tenant Admin Panel, Manage Offices Directory, and Staff Workspace target signed-in workspaces (RBAC enforced in issue #3).
- **Theme Package branding:** `branding.allowModeSwitch` comes from the tenant's delivered Theme Package (`defaultPresetId`, `defaultMode`, `allowModeSwitch`); the light/dark toggle is hidden when disabled.
- **Slug resolution:** `tenantSlug` is validated against qrew1 `SlugSchema`; unknown slugs return `404 TENANT_NOT_FOUND` (never fall back to another tenant).
- **Empty & loading states:** Loading renders `Skeleton` placeholders (`aria-busy="true"`). `?mock_empty=1` returns `highlights: []` on platform landing (rendering `EmptyState`) and `0` counts on tenant landing.

## What
`/` (`PlatformLandingView`) and `/tenant-landing/[tenantSlug]` (`TenantLandingRouteView` → `TenantLandingView`), styled with `Landing.module.css` and `@/components/ui` primitives.

## How
`PlatformLandingView` reads platform landing content via `usePlatformLanding()`. `TenantLandingRouteView` resolves `tenantSlug` directly via `useTenantLanding(tenantSlug)`, renders `RouteNotFound` on `404`, an inline retryable `Alert` on other errors, and passes the validated `TenantLandingDto` into `TenantLandingView`.

## Why
The public face of Qrew and of each tenant, showing the backend team the exact public branding contract and error/loading states without depending on client-side store state.
