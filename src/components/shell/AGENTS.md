# App Shell (`src/components/shell/`)

Navigation shell around authenticated workspace routes (`AppShell`, `Sidebar`, `Topbar`) plus shell modals, route fallbacks, and workspace switcher pills.

## Styling & CSS Modules

- All shell layout and chrome styles live in colocated CSS Modules (`AppShell.module.css`, `Sidebar.module.css`, `SidebarPanels.module.css`, `Topbar.module.css`, `TopbarMockControls.module.css`, `TopbarNotifications.module.css`, `TopbarUserMenu.module.css`, `PersonaModal.module.css`, `RouteNotFound.module.css`, `RouteSuspenseFallback.module.css`) with **zero Stylelint violations** and **zero raw scale/color tokens**.
- `Sidebar.tsx` delegates nav/footer rendering to `SidebarNavSection.tsx` and collapse persistence to `sidebar-collapsed-store.ts`.
- `src/styles/shell.css` has been removed; there is no global shell stylesheet.
- Global document state selectors are scoped explicitly with `:global(...)`:
  - `html[data-sidebar-collapsed="true"]` — set synchronously by `SIDEBAR_PREPAINT_SCRIPT` in `src/app/layout.tsx` before hydration and kept in sync by `Sidebar.tsx` so collapsed desktop widths apply with zero flash.
  - `body.is-resizing` — disables sidebar/main-wrapper width transitions during pointer drag resize.
  - `body.profile-mode` — hides the sidebar and reveals the compact topbar brand on `/profile`.
  - `body.density-compact` — reduces sidebar nav item height to `--control-h-md`.
- `WorkspaceSwitcherPills.tsx` is shared with `landing` and `auth` (`TenantLandingView.tsx` and `src/styles/landing.css` override `.workspace-tabs` / `.workspace-tab` / `.ws-tab-indicator`), so its shared rules live in `src/styles/components.css` until `landing`/`auth` migrate to CSS Modules.

## Mock-Only Topbar Controls

- `TopbarMockControls.tsx` (`TopbarMockControls.module.css` + `topbar-mock-controls.ts`) renders in `Topbar.tsx` **only** when `API_MODE === "mock"` (`src/api/config.ts`); when `NEXT_PUBLIC_API_MODE=http`, nothing renders.
- Controls (`Delay`, `Error` picker for `500` / `403` / `500 (1× Retry)`, and `Empty` on desktop `>= 640px`; collapsed `Mock` popover on `< 640px`) sync the page query string (`?mock_delay=1500`, `?mock_error`, `?mock_error_times`, `?mock_empty=1`) via `router.replace(..., { scroll: false })` while preserving unrelated params, then reset `resetInjectedErrorCount()` and invalidate TanStack Query (`queryClient.invalidateQueries()`).
- `PersonaModal.tsx` (`DEMO_PERSONAS_ENABLED` / `isDemoPersonasEnabled()`) is likewise gated to `API_MODE !== "http"`.

## Route Authorization & Navigation Filtering

- `RouteGuard.tsx` wraps the authenticated shell inside `AppShell.tsx` **after** `RouteSuspenseFallback` and `RouteNotFound` (404), evaluating `getRoutePolicy` (`src/lib/route-policies.ts`) against `useAccess()` (`AccessSnapshot`). Unknown slugs still render `RouteNotFound` (404); loading snapshots render `RouteSuspenseFallback`; unauthorized valid routes render `AccessDenied` (403, `@/components/ui`). In `http` mode, tenant and office routes render `TenantAccessDenied` instead: links to the session's offices and, if allowed, the overview (`tenant-access-links.ts`), plus Sign out; the Qrew home link only when the session can return to the universal hub. Sign-out (`useShellSignOut`, `Topbar`) uses the tenant logout whenever the session is a member's, on tenant and office routes too.
- `Sidebar.tsx` / `SidebarNavSection.tsx` and `WorkspaceSwitcherPills.tsx` filter navigation items, footer actions, and office/department pickers against `AccessSnapshot`: `no-grant` items are hidden, and `not-entitled` / `expired` items are rendered disabled with an explanatory `Tooltip`.
- In `http` mode `getRoutePolicy` returns `null` for every screen not in the allow-list `HTTP_ALLOWED_VIEWS` (`src/lib/http-route-availability.ts`: only views that call a real Qrew endpoint, plus profile), so the guard shows `AccessDenied` and the sidebar and switcher hide them; new screens stay hidden until added on purpose. Code stays for `mock` / `hybrid`.

## http mode: no demo data or demo chrome

- `useShellData` (`useShellData.ts`) feeds `AppShell`: in `mock`/`hybrid` it is the browser `DataStore` as before; in `http`, tenant/office routes resolve identity first from `GET /api/v1/t/{slug}/access-context` (`useTenantAccessContext`, `skipUnauthorizedRedirect: true`) so tenant-local members (`qrew_member_session`) never hit `/me` or `/tenants` (which return 401 for member sessions), falling back to `useMe()` only for universal sessions when `/t/{slug}/access-context` returns 401; account/platform routes use `useMe()` and `useAccountTenants()`. Route slugs use `useTenantPortalSummary(slug)` and `useMyOffices(tenantId)` (`GET /tenants/{id}/my-offices`: staff lack `office:list`, so `/offices` is never requested for a route), built into a throwaway in-memory `DataStore` by `buildHttpShellData` (`http-shell-data.ts`), so the sidebar and pickers keep one code path. The `/office` and `/tenant` route views call `useRouteResolution` (API-backed in http, shared query cache).
- **Platform administrators (#164):** Qrew keeps admin and customer accounts apart, and `GET /tenants` answers an admin 403 `PLATFORM_ADMIN_CUSTOMER_ACCESS_DENIED`. So `useShellData(target, { workspace, isProfile })` calls `/tenants` only off the `platform` / `super-admin` routes (those build the shell from `/me` alone), reads `useAccess().snapshot` (which selects `/t/{slug}/me/access` for tenant-local member sessions and `/me/access` for universal sessions), and treats that 403 code as "admin", never as an error. `resolveAdminOutcome` then gives shell state `redirect` (admin on `/account/*` goes to `/platform/tenants`; `/` and sign-in both pass through `/account/hub`) or `admin-denied` (`AdminCustomerAccessDenied` on a tenant/office route: link back to All Tenants plus Sign out).
- **No dead-end errors:** `ShellError` always shows **Sign out** next to **Try again** (`useShellSignOut`: tenant sign-out on `/t/{slug}`, universal otherwise, no confirm dialog) and a human message from `describeShellError` (known codes only; unknown errors get a generic line, never the raw API text).
- `resolveHttpRoute` maps a 404 to `RouteNotFound`, a 401 to sign-in (`apiFetch` redirects), and any other failure to `ShellError` (never a demo fallback). Department and member routes are not found in http (no API yet). Office DTOs carry no mode, so an API office is an e-commerce office until the backend adds one.
- `buildWorkspaceContext` is `strict` in http: only ids the route resolved, no seed ids and no first-tenant or first-office fallback, so profile links carry no demo ids. `getPanelUserInfo` and the account sidebar use `ctx.identity` (session user) and ignore panel overrides.
- In http the topbar drops the domain URL badge, the notifications bell, the `Qrew Landing` link; `PersonaModal` and `QrewChatbot` are already off, and the sign-in navbar hides Sign Up. The `Account & Security` topbar button is removed in every mode (Profile → Security covers it).
- `DataStore` starts empty in http (`EMPTY_DATA` in `src/lib/store-defaults.ts`); `LocalStorageQrewRepository` clears a seeded `localStorage` copy and never writes.
