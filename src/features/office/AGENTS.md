# Office workspace (`src/features/office/`)

## Data

- **API-backed views** (`files/`, `financials/`, `requisitions/`, `records/`): read and write via `@/api` hooks backed by MSW (`src/mocks/handlers/office-*.ts`) and Zod contracts in `src/contracts/proposed/`:
  - **Config & settings**: `GET /api/v1/offices/{officeId}/config` (`office-config.ts`), `POST /api/v1/offices/{officeId}/config/clear-renamed-fields` (`office-config.ts`), `GET/PATCH /api/v1/offices/{officeId}/settings` (`office-settings.ts`). Required dynamic fields and table/form visibility come from the office's published config; renaming a field in `office-config` clears stale keys via `useClearRenamedOfficeFields` (no cross-feature localStorage helper).
  - **Files** (`files/OfficeFilesView.tsx`, `OfficeFileModal.tsx`): `GET/POST /api/v1/offices/{officeId}/files`, `PATCH /files/{fileId}`, `POST /files/{fileId}/stage`, `POST /files/{fileId}/archive`. Archived files are read-only (`409 OFFICE_RECORD_ARCHIVED`) until restored.
  - **Financials & requisitions** (`financials/`, `requisitions/`): `GET/POST /requisitions`, `PATCH /requisitions/{id}`, `POST /requisitions/{id}/transition`, `GET/POST /expenses`, `POST /expenses/{id}/archive`, `GET /wallets`, `GET /wallets/{staffId}/transactions`. Money is integer minor units in the office's configured currency.
  - **Clients & staffs** (`records/OfficeClientsView.tsx`, `records/OfficeStaffsView.tsx`): `GET/POST /clients`, `PATCH /clients/{clientId}`, `POST /clients/{clientId}/archive`, `GET /staffs`, `PATCH /staffs/{staffId}`. Archived clients are read-only (`409 OFFICE_RECORD_ARCHIVED`) until restored; duplicate staff email in an office is `409`; invalid payloads return `422 VALIDATION_ERROR`.
  - **Permissions**: RBAC permission keys are documented in `src/contracts/AGENTS.md` (not enforced in the mock yet; tracked in #3).
- **E-commerce views** (`ecommerce/`): read and write via `@/api` hooks (`useEcommerceProducts`, `useEcommerceOrders`, `useEcommerceCustomers`, `useEcommerceSuppliers`, `useEcommerceReviews`, `useEcommerceStockMovements`, `useUploadProductImage`, plus `useOfficeSettings` and `useOfficeConfig`) backed by MSW (`src/mocks/handlers/office-ecommerce.ts`) and Zod contracts in `src/contracts/proposed/office-ecommerce.ts`:
  - **Currency**: inherited from `GET /api/v1/offices/{officeId}/settings` as integer minor units; e-commerce products and orders count as money records locking office currency (`409 OFFICE_CURRENCY_LOCKED`).
  - **Dynamic fields**: Products, Customers, Suppliers, and Orders validate and render published configured fields from `GET /api/v1/offices/{officeId}/config` (`OfficeConfiguredFieldsSchema`), and field renames clear stale keys via `POST /api/v1/offices/{officeId}/config/clear-renamed-fields`.
  - **Product images**: presigned upload (`POST .../ecommerce/media/presign` → `PUT` upload URL → store `objectKey`/`url`, reusing `OfficeFileAttachmentSchema` shape, allowed `image/jpeg | image/png | image/webp`, max `2 MB`, zero `data:` base64 strings).
  - **Soft archive only**: Products, Customers, and Suppliers support archive/restore only (`POST .../{id}/archive`), are read-only while archived (`409 OFFICE_RECORD_ARCHIVED`), and have no hard delete.
  - **Stock & orders**: adding/reducing stock (`POST .../products/{id}/stock`) enforces available units (`409 OFFICE_INSUFFICIENT_STOCK`) and requires `supplierId` for `"New Purchase"` (`422`); order status transitions (`Pending | Processing | Shipped | Delivered | Cancelled`) commit, deduct, or release stock accordingly.

## What
`/office/[tenantSlug]/[officeSlug]/[view]`: `OfficeRouteView` resolves route slugs to IDs and renders `OfficeFilesView`, `OfficeRequisitionsView`, `OfficeExpensesView`, `OfficeWalletsView`, `OfficeFinancialsView`, `OfficeClientsView`, `OfficeStaffsView` (`staff` / `staffs`), or `EcommerceWorkspaceView` (`ecommerce/`: `dashboard`/`overview`, `products`, `inventory`, `orders`, `customers`, `suppliers`).

## How
- Shared `@/components/ui` `DataTable` + `office-ui-helpers.tsx` (`ConfiguredFieldsInputs`, `buildConfiguredFieldColumns`, `OfficeQueryErrorAlert`, `extractApiErrors`) power all office views, with screen CSS in `office-views.module.css` and `ecommerce/ecommerce.module.css`.

## Why
Day-to-day office work: files, financials, requisitions, clients, staff, and e-commerce operations.
