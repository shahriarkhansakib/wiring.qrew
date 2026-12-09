# Profile (`src/features/profile/`)

## What
`/profile?tab=…` (`ProfileView`); the workspace and ids come from query parameters, else the `qrew_active_workspace` / `qrew_active_context` `sessionStorage` keys, else `platform` and default ids.

## How
`TwoFactorModals` is the two-factor demo. The Appearance tab is bounded by the tenant's Theme Package.

## Why
Each user changes their own details and appearance, only for themselves.

## Data
Old store (not migrated). `useQrewStore` and `useQrewTheme`, plus the `qrew_panel_user_overrides` and `qrew_2fa_*` `localStorage` keys and the two `sessionStorage` keys above.
