# Super Admin workspace (`src/features/super-admin/`)

## What
`/super-admin/platform-access`, `permission-catalog`, `platform-settings`, `theme-settings`.

## How
Theme Settings assembles one tenant's Theme Package; it never restyles Qrew's own workspaces (root `AGENTS.md`). `office-config` imports the permission catalog from here. Permission Catalog groups each category's items into separate 2-column tag bands (`View`, `Modify`, `Destructive`) via `SuperAdminPermissionCatalogView.module.css` with inline per-tag quick toggles and multi-select type filters.

## Why
Qrew's internal controls: platform users, permissions and tenant deliverables.

## Data
- Platform Access: old store (not migrated).
- Theme Settings: `useQrewTheme`.
- Permission Catalog: static `permission-catalog-data.ts`. Platform Settings: hard-coded placeholder values.
