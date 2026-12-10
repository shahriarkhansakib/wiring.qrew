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
- `AppShell.tsx` keeps the `content-area` class name alongside `styles.contentArea` on `<main id="main-content">` only so `src/styles/office-config.css` (`#main-content.content-area.studio-mode`) continues working until the `office-config` refactor.
- `WorkspaceSwitcherPills.tsx` is shared with `landing` and `auth` (`TenantLandingView.tsx` and `src/styles/landing.css` override `.workspace-tabs` / `.workspace-tab` / `.ws-tab-indicator`), so its shared rules live in `src/styles/components.css` until `landing`/`auth` migrate to CSS Modules.

## Mock-Only Topbar Controls

- `TopbarMockControls.tsx` (`TopbarMockControls.module.css` + `topbar-mock-controls.ts`) renders in `Topbar.tsx` **only** when `API_MODE === "mock"` (`src/api/config.ts`); when `NEXT_PUBLIC_API_MODE=http`, nothing renders.
- Controls (`Delay`, `Error` picker for `500` / `403` / `500 (1× Retry)`, and `Empty` on desktop `>= 640px`; collapsed `Mock` popover on `< 640px`) sync the page query string (`?mock_delay=1500`, `?mock_error`, `?mock_error_times`, `?mock_empty=1`) via `router.replace(..., { scroll: false })` while preserving unrelated params, then reset `resetInjectedErrorCount()` and invalidate TanStack Query (`queryClient.invalidateQueries()`).
