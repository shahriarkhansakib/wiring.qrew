# Profile (`src/features/profile/`)

## What
`/profile?tab=…` (`ProfileView`); the workspace and ids it belongs to arrive as query parameters.

## How
`TwoFactorModals` is the two-factor demo. The Appearance tab is bounded by the tenant's Theme Package.

## Why
Each user changes their own details and appearance, only for themselves.

## Data
Old store (not migrated). `useQrewStore` and `useQrewTheme`, plus the `qrew_panel_user_overrides` and `qrew_2fa_*` `localStorage` keys.
