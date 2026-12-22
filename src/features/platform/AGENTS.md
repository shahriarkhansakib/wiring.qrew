# Platform Admin workspace (`src/features/platform/`)

## Data

- **Overview** (`PlatformOverviewView.tsx`, `PlatformOverviewView.module.css`):
  - Endpoint: `GET /api/v1/platform/summary` (`usePlatformSummary()`, gated by `useCan("platform.read", { type: "platform" })`).
  - Contract: `src/contracts/qrew1/platform.ts` (`PlatformSummaryDtoSchema`).
  - Shows total/active/suspended tenants, active office count, and up to 5 "Recently created tenants" (linking to `/platform/tenants`, never to customer-only `/tenant/...` routes).
- **All Tenants & Archive** (`PlatformTenantsView.tsx`, `PlatformArchiveView.tsx`, `TenantFormModals.tsx`, `TenantInfoAndDeleteModals.tsx`):
  - Endpoints: `GET /api/v1/platform/tenants?page&pageSize`, `GET /api/v1/platform/tenants/{tenantId}/offices?page&pageSize`, and `PATCH /api/v1/platform/tenants/{tenantId}/status` (Qrew), plus proposed `POST /api/v1/platform/tenants`, `PATCH /api/v1/platform/tenants/{tenantId}`, `POST /api/v1/platform/tenants/{tenantId}/archive`, `DELETE /api/v1/platform/tenants/{tenantId}`, `POST /api/v1/platform/tenants/{tenantId}/offices` (hidden in `API_MODE === "http"`, where actions are gated by `useCan("platform.tenant.manage")`).
  - Contract files: `src/contracts/qrew1/platform.ts` (`PaginatedPlatformTenantsResponseSchema`, `PlatformTenantListItemDtoSchema`, `PaginatedPlatformTenantOfficesResponseSchema`, `PlatformTenantOfficeDtoSchema`, `UpdatePlatformTenantStatusRequestSchema`) and `src/contracts/proposed/platform-tenants.ts` (proposed write requests/responses).
  - Rules:
    - **Pagination & client-side search:** `useTenants()` and `useTenantOffices()` request `page=1&pageSize=100` (`{ items, meta }`). Client-side search on All Tenants covers the first 100 tenants returned by the server (accepted for launch).
    - **HTTP mode field gaps:** Qrew's `PlatformTenantListItemDto` omits `ownerEmail` (delete confirmation falls back to `slug`) and returns a placeholder `planKey` (`"enterprise"`) until Qrew#10 lands; `OwnerProfileModal` and `PlatformArchiveView` display `"—"` for `Plan` in `API_MODE === "http"`.
    - **Slug uniqueness & format:** `TenantSlugSchema` requires lowercase alphanumeric + hyphens (`^[a-z0-9]+(?:-[a-z0-9]+)*$`, 2–64 chars). Duplicate tenant or office slug returns `409 TENANT_SLUG_CONFLICT` / `OFFICE_SLUG_CONFLICT`; omitted slug is auto-generated uniquely.
    - **Plan assignment:** Platform Admin assigns/updates `planKey` on create/update; plan catalog comes from `GET /api/v1/platform/subscription-plans`.
    - **Archiving & read-only offices:** Archiving (`{ archived: true }`) sets `status` / `lifecycleStatus` to `suspended`. Archived tenants are read-only (`POST .../offices` rejects with `409 TENANT_ARCHIVED`). Restoring (`{ archived: false }`) returns the tenant to `active`.
    - **Permanent deletion:** Allowed only from Archive (`409 TENANT_NOT_ARCHIVED` if not suspended) and only when the tenant has 0 offices (`409 TENANT_NOT_EMPTY` otherwise).
    - **Tenant & Office Config links:** Platform views never link to customer-only workspaces (`/tenant`, `/office`, `/office-config`, etc., which show `AdminCustomerAccessDenied`). In All Tenants, tenant-row and office-row config links (a gear plus a visible "Tenant config" / "Office config" label from `useTerms()`) go to `/platform/tenants/[tenantSlug]/config` and `/platform/tenants/[tenantSlug]/offices/[officeSlug]/config` via `resolveAdminTenantConfigHref` and `resolveAdminOfficeConfigHref`.
    - **Validation & permissions:** Invalid payloads/IDs return `422 VALIDATION_ERROR`; unknown IDs return `404 TENANT_NOT_FOUND`. Permissions (`platform.tenant.read`, `platform.tenant.manage`) are not enforced in the mock yet (tracked in #3).
- **Plans & Entitlements** (`PlansEntitlementsView.tsx`, `PlanCardsGrid.tsx`, `PlanEntitlementMatrix.tsx`, `PlanTenantsPanel.tsx`, `PlanEditorModal.tsx`, `PlanEditorEntitlementsSection.tsx`, `PlanDeleteModal.tsx`, `PlanModals.tsx`, `plans-helpers.ts`):
  - Endpoints: `GET /api/v1/platform/subscription-plans`, `GET .../subscription-plans/{planId}`, `GET .../subscription-plans/{planId}/tenants`, `POST .../subscription-plans`, `PATCH .../subscription-plans/{planId}`, `DELETE .../subscription-plans/{planId}?reassignTo={planId}`, `POST .../subscription-plans/reset`.
  - Contract file: `src/contracts/proposed/subscription-plans.ts`.
  - Rules:
    - **Built-in immutability & delete protection:** Built-in plans (`isCustom: false`) reject `name`/`key` changes with `400 PLAN_BUILT_IN_IMMUTABLE` and reject deletion with `409 PLAN_BUILT_IN`. Custom plans with enrolled tenants require `?reassignTo={planId}` (`409 PLAN_IN_USE` otherwise).
    - **Uniqueness:** Plan `name` and `key` are unique case-insensitively (`409 PLAN_NAME_TAKEN`).
    - **Money & Best Choice:** Prices are integer minor units (`monthlyPriceMinor`, `annualPriceMinor`) in the plan's ISO 4217 `currency`, formatted with `formatMoney()` and parsed with `parseMajorInput()`. Setting `isPopular: true` promotes that plan and clears `isPopular` on all other plans.
    - **Permissions:** `platform.plan.read` and `platform.plan.update` are not enforced in mock mode yet (#3).

- **Build coverage** (`PlatformBuildCoverageView.tsx`, `PlatformBuildCoverageView.module.css`):
  - Derives every canonical prototype route from `ROUTE_POLICIES` (`src/lib/route-policies.ts`) and marks each **Live** (`HTTP_ALLOWED_VIEWS` in `src/lib/http-route-availability.ts`) or **Under construction** (mock-only) via `src/lib/build-coverage.ts`.
  - No API calls; renders immediately even while the access snapshot is loading. Gated by `platform.read` on `/platform/coverage`.

- **Tenant Config & Office Config** (`PlatformTenantConfigView.tsx`, `PlatformTenantLabelsSection.tsx`, `PlatformStructureWordsFields.tsx`, `platform-tenant-labels-helpers.ts`, `PlatformTenantPlanQuotaPanel.tsx`, `PlatformOfficeConfigView.tsx`, `PlatformOfficeModuleConfigView.tsx`, `platform-module-catalog.ts`, `PlatformModuleConfigView.module.css`):
  - Routes: `/platform/tenants/[tenantSlug]/config` (`platform.tenant.module.read` / `.update`), `/platform/tenants/[tenantSlug]/offices/[officeSlug]/config` (`platform.office.module.read` / `.update`), and `/platform/tenants/[tenantSlug]/offices/[officeSlug]/config/[moduleKey]` (platform mirror of `OfficeModuleConfigView`, accessible regardless of `office_config`).
  - Endpoints: `GET/PUT /api/v1/platform/tenants/{tenantId}/modules`, `GET/PUT /api/v1/platform/tenants/{tenantId}/offices/{officeId}/modules` (`src/contracts/qrew1/modules.ts`), `GET/PUT /api/v1/platform/tenants/{tenantId}/labels`, `GET/PUT /api/v1/platform/tenants/{tenantId}/offices/{officeId}/modules/{moduleKey}/config`, and platform field-definition mirrors (`src/contracts/qrew1/module-config.ts` & `commerce.ts`, live in `http` mode), plus mock-only `Plan & Quota` (gated on `API_MODE !== "http"`).
  - Rules:
    - Tenant Config lists all 19 active modules (including `office_config` under `"Admin page"`) from `OFFICE_MODULE_DEPENDENCIES` with both `Requires:` and `Required by:` hints, manages tenant-level `granted` modules, renders **Tenant Labels & Structure Words** (`qrew1` Qrew #100, live in `http` mode, saving module labels for the tenant interface and `Tenant`/`Office`/`Member` structure words together via `PUT /platform/tenants/{tenantId}/labels` with `409 CONFIG_VERSION_CONFLICT` reload + diff), and (outside `http` mode) renders **Plan & Quota** (read-only). Tenant module labels apply only to the tenant interface and never inherit into office labels.
    - Office Config lists only `tenantGranted` modules (with category badges and `Requires:` / `Required by:` hints); **Granted** and **Enabled** are two separate choices, each explained in one line: granting never switches a module on, and Enabled needs Granted. Every save sends both lists; a refused save names the missing module. Every granted module links to `/platform/tenants/[tenantSlug]/offices/[officeSlug]/config/[moduleKey]` regardless of `office_config`; one with only a navigation label says its settings will appear there.
    - Dependency violations return `409 MODULE_DEPENDENCY_MISSING` or `409 MODULE_HAS_DEPENDENTS`; revoking a tenant module cascades to all offices in that tenant.

## What
`/platform/overview`, `/platform/tenants`, `/platform/tenants/[tenantSlug]/config`, `/platform/tenants/[tenantSlug]/offices/[officeSlug]/config`, `/platform/tenants/[tenantSlug]/offices/[officeSlug]/config/[moduleKey]`, `/platform/plans-entitlements`, `/platform/archive` and `/platform/coverage`.

## How
Plan Editor UX lives in `PlanEditorModal.tsx`, `PlanEditorEntitlementsSection.tsx`, `PlanDeleteModal.tsx` (re-exported via `PlanModals.tsx`) + `PlanModals.module.css` (single-screen Discord-style layout without inner scroll), while `PlansEntitlementsView.tsx`, `PlanCardsGrid.tsx`, `PlanEntitlementMatrix.tsx`, and `PlanTenantsPanel.tsx` use `PlansEntitlementsView.module.css` and `PlanTenantsPanel.module.css`, keyed per plan id so switching tiers always mounts fresh state. Tenant modals live in `TenantFormModals.tsx` and `TenantInfoAndDeleteModals.tsx` with `PlatformModals.module.css`. `PlatformArchiveView.tsx` uses `PlatformArchiveView.module.css`.

## Why
Qrew's own team manages tenants, archived organizations, and subscription plans here.
