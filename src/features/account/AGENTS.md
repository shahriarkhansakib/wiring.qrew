# Account hub (`src/features/account/`)

## What
`/account/hub`, `/account/tenants` (`AccountHubView`) and the tenant portal redirect `/t/[slug]` (`TenantSlugRedirectClient`).

## How
`MonitoringModalContent` is the hub's monitoring modal.

## Why
The account holder's view across their tenants, before entering one tenant's workspace.

## Data
Old store (not migrated). `useQrewStore`; also reads the `qrew_2fa_*` `localStorage` flags written by Profile.
