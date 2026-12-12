# Shared Styles (`src/styles/`)

Global CSS loaded from `src/app/globals.css`. No new stylesheets may be added here and no new `@import` may be added to `src/app/globals.css` (`pnpm lint:css` via `scripts/check-global-styles.mjs`). New screen styles belong in a CSS Module (`Foo.module.css`) next to the component, using `@/components/ui` primitives and design tokens.

## CSS Modules

- Colocated `*.module.css` files are the standard place for component and screen styles.
- Inside a CSS Module, target global state (`html[data-mode="dark"]`, `html[data-sidebar-collapsed="true"]`, `body.profile-mode`, or shared classes like `.qrew-ui-btn`) with `:global(...)` (e.g. `:global(body.profile-mode) .sidebar` or `.btn:global(.qrew-ui-btn)`).
- `next.config.ts` excludes `*.module.css` (`condition: { not: { path: "*.module.css" } }`) from the `@tailwindcss/turbopack` `*.css` (`as: "*.css"`) rule so Turbopack runs Next's CSS Module pipeline on them. Without that exclusion, `*.module.css` files are compiled as plain global CSS, `:global(...)` triggers CSS parse warnings, and `import styles from "./Foo.module.css"` evaluates to `undefined` for every class key.

## Permanent vs. Legacy Global Files

- `tokens.css` — Permanent static scale tokens (`--space-*`, `--type-*`, `--z-*`, `--control-h-*`, `--icon-*`, `--motion-*`, brand palette) plus `@layer base` document metrics.
- `ui-primitives.css` — Shared styles for `src/components/ui/` primitives (zero raw token violations).
- `components.css` — Legacy shared rules kept only for unmigrated screens. Each screen refactor removes or moves the blocks it owns using the table below.
- Screen-specific legacy stylesheets (`account.css`, `landing.css`, `office.css`, `office-config.css`, `roles-permissions.css`) — Retired by each screen's refactor issue.

## `components.css` Ownership Map

Every remaining block in `src/styles/components.css` and which features/components still depend on it:

| Block / Selectors | Owners (Features / Modules) | Retire When |
| --- | --- | --- |
| **Buttons** (`.btn`, `.btn-primary`, `.btn-secondary`, `.btn-outline`, `.btn-danger`, `.btn-danger-light`, `.btn-sm`) | `account`, `auth`, `landing`, `office`, `office-config`, `platform`, `profile`, `shell` (`RouteNotFound`), `super-admin`, `theme-studio` | All screens use `<Button>` from `@/components/ui` (and `RouteNotFound` uses `<Button>` or local link style) |
| **Cards & Containers** (`.card`, `.card-header`, `.card-title`, `.card-subtitle`, `.card-body`) | `platform`, `super-admin`, `theme-studio` | Those features move to `<Card>` primitive |
| **Metrics & Overview Layout** (`.metrics-grid`, `.metric-card`, `.metric-header`, `.metric-label`, `.metric-icon-wrap`, `.metric-value-row`, `.metric-value`, `.metric-subtext`) | `super-admin` | `super-admin` moves to `<StatCard>` & CSS Modules |
| **Tables & ID Badges** (`.table-wrapper`, `.data-table`, `th`, `td`, `tbody tr`, `.id-badge`) | `office`, `office-config`, `super-admin` (`.id-badge`: `office-config`) | Those screens move to Table primitives / CSS Modules |
| **Badges & Tags** (`.badge`, `.badge-dot`, `.badge-active`, `.badge-suspended`, `.badge-role*`) | `ui-primitives` (`Badges.tsx`: `StatusBadge`, `RoleBadge`), plus direct usage in `platform`, `profile`, `super-admin` | Features migrate to `Badge`/`StatusBadge`/`RoleBadge` and `Badges.tsx` styles move to `ui-primitives.css` |
| **Table Action Buttons** (`.table-actions`, `.action-icon-btn*`, `.btn.disabled`) | `office`, `office-config`, `platform` (`.table-actions`: `office`; `.btn.disabled`: legacy screens) | Those screens move to `<Button iconOnly>` |
| **Legacy Modal Body / Footer** (`.modal-body`, `.modal-footer`) | `account`, `office`, `office-config`, `platform`, `profile`, `tenant` | Those modals drop `bareBody` legacy wrappers and rely on `<Modal>` `.qrew-ui-modal-body` / `footer` prop |
| **Form Styles** (`.form-group`, `.form-label`, `.form-label .required`, `.form-input`, `.form-select`, `.form-textarea`, `.form-hint`) | `account`, `auth`, `office`, `office-config`, `platform`, `profile`, `super-admin`, `theme-studio` | All forms move to `<Input>`, `<Select>`, `<Textarea>` primitives |
| **Toasts & Notifications** (`.toast-container`, `.toast`, `.toast-success`, `.toast-danger`, `.toast-info`, `@keyframes toastIn`) | `providers` (`UiFeedbackProvider`), `platform` | `UiFeedbackProvider` gets its own CSS Module or moves toast styling into `ui-primitives.css` |
| **Empty States** (`.empty-state`, `.empty-title`, `.empty-desc`) | `office-config` (`EmptyState` itself now uses `empty-state.module.css`) | `office-config` moves to `<EmptyState>` |
| **Tree-View Explorer & All Tenants List** (`.tree-view-wrapper`, `.tree-toolbar*`, `.tree-search-*`, `.tree-root-list`, `.tenant-*`, `.qrew-ui-field.tenant-*`, `.qrew-ui-btn.tree-*`, `.qrew-ui-btn.action-icon-btn*`, `.tree-tenant-*`, `.tree-chevron`, `.tree-folder-icon`, `.tree-id-badge`, `.tree-meta-*`, `.tree-branch-container*`, `@keyframes branchSlideDown`) | `platform` (`PlatformTenantsView`, `PlatformArchiveView`) | `platform` refactor moves tree explorer & tenant list rules to feature CSS Modules |
| **Tree View Cards & Rows** (`.tree-tenant-card*`, `.tree-tenant-row*`, `.tree-folder-toggle-btn*`, `.tree-tenant-link*`, `.tree-owner-link*`, `.tree-branch-container.nested-offices-branch*`, `.tree-office-item*`) | `platform` | `platform` refactor |
| **Tree Columns & Branch Connectors** (`.tree-col-*`, `.tree-branch-connector*`, `.tree-office-icon-wrap`, `.tree-title-group`, `.tree-entity-name`, `.tree-tenant-text`, `.tree-office-text`, `.tree-meta-pill*`, `.action-icon-btn.office-config-btn:hover`) | `platform` | `platform` refactor |
| **Tree Responsive Rules** (`@media` for `.tree-col-*`, `.tree-branch-container`, `.tree-tenant-row`, `.tree-office-item`, `.tree-toolbar*`, `.tree-search-wrap`) | `platform` | `platform` refactor |
| **Profile & Account Settings** (`.settings-*`, `.avatar-sm`, `.avatar-preview-wrap`, `.avatar-hover-*`, `.avatar-large*`, `.avatar-options-popover`, `.avatar-popover-*`, `.color-swatch-*`, `.security-2fa-box*`, `.twofa-*`) | `profile`, `app` (`profile/page.tsx` uses `.settings-container`) | `profile` refactor moves all `.settings-*`, `.avatar-*`, `.twofa-*` rules to CSS Modules |
| **Responsive Adaptations** (`@media` for `.tree-office-item`, `.settings-*`, `.card`, `.data-table`, `.form-row-2col`, `.modal-body`, `.modal-footer`, `.tree-toolbar*`) | `profile`, `office`, `office-config`, `super-admin`, `platform`, `account`, `tenant` (`.modal-*` only) | Each owning screen removes its selectors from these `@media` blocks |
| **Shared Page Headers** (`.page-header`, `.page-title-group`, `.page-title`, `.page-subtitle`, `.page-actions` + `@media (max-width: 768px)`) | `office`, `office-config`, `platform`, `profile`, `super-admin` (`BlankTitledPage` already wraps `<PageHeader>`) | All screens use `<PageHeader>` from `@/components/ui` |
| **Theme Toggle Icons** (`.theme-toggle-icon-sun`, `.theme-toggle-icon-moon`) | `auth` (`SignInView`, `SignUpView`), `landing` (`PlatformLandingView`, `TenantLandingView`) | `auth` and `landing` refactors scope toggle icon rules locally |
| **Compact Density Overrides** (`body.density-compact .data-table*`, `.form-input`, `.form-select`, `.btn`) | `providers` (`ShellLayoutProvider` toggles `body.density-compact`) + legacy screens using `.data-table`, `.form-input`, `.form-select`, `.btn` | Legacy table/form/button classes retire and primitives handle density |
| **Relocated Shared Legacy Helpers** (`.user-avatar`, `.nav-divider`, `.icon-btn` + `@media`) | `.user-avatar`: `super-admin`; `.nav-divider`: `profile`; `.icon-btn`: `office-config` (`InvoiceTemplatesView`) | Those screens replace them with `<Avatar>`, `<Separator>`, and `<Button iconOnly>` |
| **Workspace Context Tabs** (`.workspace-tabs`, `.workspace-tab*`, `.ws-split-*`, `.ws-tab-indicator*`, `.ws-tab-icon*` + `@media`) | `shell` (`WorkspaceSwitcherPills`), `landing` (`PlatformLandingView`, `TenantLandingView`, `landing.css`), `auth` (`SignInView`) | `landing` and `auth` refactors move `WorkspaceSwitcherPills` and `TenantLandingView` pills to CSS Modules |
