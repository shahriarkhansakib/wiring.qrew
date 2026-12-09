# Office workspace (`src/features/office/`)

## Data

- **API-backed views** (`files/`, `financials/`, `requisitions/`, `records/`): read and write via `@/api` hooks backed by MSW (`src/mocks/handlers/office-*.ts`) and Zod contracts in `src/contracts/proposed/`:
  - **Config & settings**: `GET /api/v1/offices/{officeId}/config` (`office-config.ts`), `POST /api/v1/offices/{officeId}/config/clear-renamed-fields` (`office-config.ts`), `GET/PATCH /api/v1/offices/{officeId}/settings` (`office-settings.ts`). Required dynamic fields and table/form visibility come from the office's published config; renaming a field in `office-config` clears stale keys via `useClearRenamedOfficeFields` (no cross-feature localStorage helper).
  - **Files** (`files/OfficeFilesView.tsx`, `OfficeFileModal.tsx`): `GET/POST /api/v1/offices/{officeId}/files`, `PATCH /files/{fileId}`, `POST /files/{fileId}/stage`, `POST /files/{fileId}/archive`. Archived files are read-only (`409 OFFICE_RECORD_ARCHIVED`) until restored.
  - **Financials & requisitions** (`financials/`, `requisitions/`): `GET/POST /requisitions`, `PATCH /requisitions/{id}`, `POST /requisitions/{id}/transition`, `GET/POST /expenses`, `POST /expenses/{id}/archive`, `GET /wallets`, `GET /wallets/{staffId}/transactions`. Money is integer minor units in the office's configured currency.
  - **Clients & staffs** (`records/OfficeClientsView.tsx`, `records/OfficeStaffsView.tsx`): `GET/POST /clients`, `PATCH /clients/{clientId}`, `POST /clients/{clientId}/archive`, `GET /staffs`, `PATCH /staffs/{staffId}`. Archived clients are read-only (`409 OFFICE_RECORD_ARCHIVED`) until restored; duplicate staff email in an office is `409`; invalid payloads return `422 VALIDATION_ERROR`.
  - **Permissions**: RBAC permission keys are documented in `src/contracts/AGENTS.md` (not enforced in the mock yet; tracked in #3).
- **E-commerce views** (`OfficeEcommerceViews.tsx`, `EcommerceModals.tsx`, `useEcommerceStore.ts`, `ecommerce-data.ts`): still on legacy `useQrewStore` + `localStorage` (`qrew_office_ecommerce_v1`) until their separate migration issue.

## What
`/office/[tenantSlug]/[officeSlug]/[view]`: `OfficeRouteView` resolves route slugs to IDs and renders `OfficeFilesView`, `OfficeRequisitionsView`, `OfficeExpensesView`, `OfficeWalletsView`, `OfficeFinancialsView`, `OfficeClientsView`, `OfficeStaffsView` (`staff` / `staffs`), or falls back to `OfficeWorkspaceView` (`OfficeEcommerceViews`).

## How
- Shared `@/components/ui` `DataTable` + `office-ui-helpers.tsx` (`ConfiguredFieldsInputs`, `buildConfiguredFieldColumns`, `OfficeQueryErrorAlert`, `extractApiErrors`) power all migrated views, with screen CSS in `office-views.module.css`.
- `office-config` imports `ecommerceController` from here for e-commerce field renames (baselined boundary violation until e-commerce migrates).

## Why
Day-to-day office work: files, financials, requisitions, clients, staff, and e-commerce operations.
