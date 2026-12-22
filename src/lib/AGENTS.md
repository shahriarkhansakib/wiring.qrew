# Data Layer (`src/lib/`)

Client-side state, seed data, domain types, routing helpers, and theme governance for the prototype.

## Entry points (facades)

Callers outside `src/lib/` (`StoreProvider`, `src/mocks/`, `src/api/`, and screens) import **only** the public entry points:

| Entry point | Purpose | Backing modules |
| :--- | :--- | :--- |
| [`data-store.ts`](data-store.ts) | `DataStore` facade preserving all public methods, plus repository and helper re-exports | `store/`, [`repository.ts`](repository.ts) |
| [`seed-data.ts`](seed-data.ts) | `STORAGE_KEY`, composed `DEFAULT_DATA`, and UI showcase seed re-exports | `seed/` |
| [`types/index.ts`](types/index.ts) (`@/lib/types`) | `PlatformStateData` and re-exports of all domain and shared types | `types/` |

`STORAGE_KEY = "qrew_platform_state_v6"` and the `PlatformStateData` JSON shape in `localStorage` stay unchanged so existing browser sessions never re-seed unnecessarily.

`LocalStorageQrewRepository` upgrades data saved with the removed built-in roles on load (`store/access/built-in-role-upgrade.ts`).

## Access (`access.ts`, ADR-0011)

A tenant grant covers tenant targets only, an office grant that office and its departments. `built-in-roles.ts` names the two built-in roles and the owner-only keys; `interface-switch.ts` decides who sees the tenant / office switch; `role-options.ts` builds role selects.

## Client addresses (`client-host.ts`, ADR-0012)

Which hosts are Qrew's own (`isQrewHost`, one rule for the proxy and the browser) and which paths a client's address serves (an allowlist: add a new tenant route root there). The proxy sets the `qrew_client_tenant` cookie on a client address, and `universalSignInPath()` (`auth-redirect.ts`) then answers the tenant's sign-in instead of `/sign-in`. `client-host-pages.ts` holds the "isn't set up" and error pages.

## Formula engine (`formula/`)

`formula/` is Qrew's `packages/formula/src` (without tests), copied verbatim and hash-locked by
`formula/manifest.json` (`pnpm check:contracts`). Never edit it by hand: copy the files again from
Qrew, then run `node scripts/check-contracts.mjs --update-formula`. Current source: Qrew `bc2aea5`.
Invoice totals always come from it (`computeDocument`, decimal arithmetic), never from
floating-point code.

`invoice-file-values.ts` adds what `file` invoices need on top of it (Qrew#166): the `file` header source, filling file cells, `EXP_` tokens and the mapping to a document the engine can compute. The mock and the screens share it.

## Domain → module map

Every domain owns its store functions (`src/lib/store/`), seed data (`src/lib/seed/`), and types (`src/lib/types/`). Each future API contract domain under `src/contracts/` maps onto a store domain module in this table (the screen-to-domain guide):

| Domain | Store module(s) | Sections | Seed module(s) | Types module |
| :--- | :--- | :--- | :--- | :--- |
| **tenancy** | [`store/tenancy/tenants.ts`](store/tenancy/tenants.ts)<br>[`store/tenancy/offices.ts`](store/tenancy/offices.ts)<br>[`store/tenancy/memberships.ts`](store/tenancy/memberships.ts)<br>[`store/tenancy/users.ts`](store/tenancy/users.ts) | Statistics, Tenants<br>Offices<br>Tenant Members, Office Staff<br>Current User, Platform Users | [`seed/tenancy.ts`](seed/tenancy.ts) | [`types/tenancy.ts`](types/tenancy.ts) |
| **access** | [`store/access/roles.ts`](store/access/roles.ts)<br>[`store/access/studio-roles.ts`](store/access/studio-roles.ts)<br>[`store/access/audit.ts`](store/access/audit.ts) | Roles & Permissions<br>Tenant Studio Roles<br>Audit Logs | [`seed/access.ts`](seed/access.ts) | [`types/access.ts`](types/access.ts) |
| **organisation** | [`store/organisation.ts`](store/organisation.ts) | Departments, Department Members, Member Workspace Tasks & Activity | [`seed/organisation.ts`](seed/organisation.ts) | [`types/organisation.ts`](types/organisation.ts) |
| **office-config** | [`store/office-config.ts`](store/office-config.ts) | Office Configuration, Operational Files & Deliverables, Invoice Templates | [`seed/office-config.ts`](seed/office-config.ts)<br>[`seed/invoice-templates.ts`](seed/invoice-templates.ts) | [`types/office-config.ts`](types/office-config.ts) |
| **billing** | [`store/billing.ts`](store/billing.ts) | Subscription Plans & Entitlements (`DEFAULT_PLAN_CURRENCY`, `normalizePlanCurrency`) | [`seed/billing.ts`](seed/billing.ts) | [`types/billing.ts`](types/billing.ts) |
| **account** | [`store/account.ts`](store/account.ts) | Qrew Account Hub, Sub-Platform Slugs & Demo Auth (`slugifyTenantName`) | Uses `tenancy` seed | Uses `@/lib/types` |

Supporting non-domain modules:
- [`store/context.ts`](store/context.ts): `StoreContext` (`data`, `save`, `addAuditLog`, `clone`, and facade callbacks) and `cloneValue`.
- [`repository.ts`](repository.ts): `QrewRepository`, `LocalStorageQrewRepository`, `OBSOLETE_STORAGE_KEYS`.
- [`seed/ui-showcase.ts`](seed/ui-showcase.ts): `INITIAL_EXPENSES`, `DETAILS_MODAL_DATA`.
- [`terms.ts`](terms.ts): typed UI terminology dictionary (`DEFAULT_TERMS`, `terms`, `useTerms()`, `getTerm()`, `formatTermCount()`) for standardizing tenant/office/member display copy.
- [`types/shared.ts`](types/shared.ts): shared primitives (`WorkspaceId`, `ThemeMode`, `DensityMode`, role string types, `PanelUserInfo`, `ExpenseRecord`, `DetailsModalEntry`, `IconName`).

## Rules

- **No domain module imports another domain module.** Enforced by `qrew/import-boundaries` in `eslint.config.mjs`. Cross-domain cascades (`deleteTenant`, `updateOfficeRole`, plan deletion/reset reassigning tenants, `createTenantFromAccountHub`) operate on `ctx.data` directly or go through `StoreContext` / the `DataStore` facade only.
- **Contract-to-store parity:** every new contract domain added under `src/contracts/` matches one of the store domain modules above (or adds a dedicated domain module with matching `store/`, `seed/`, and `types/`).
- **Facade-only external imports:** `src/mocks/` and `src/api/` import only `@/lib/data-store`, `@/lib/seed-data`, and `@/lib/types`. `src/features/` is blocked from importing `data-store`, `repository`, `store/**`, `seed-data`, and `seed/**` by ESLint (`no-restricted-imports`).
