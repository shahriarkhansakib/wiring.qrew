# Office Config workspace (`src/features/office-config/`)

## What
`/office-config/[tenantSlug]/[officeSlug]/[view]`: `OfficeConfigRouteView` picks overview, section config, invoice templates, roles and permissions, or QrewFlow.

## How
- **Overview & Section Config** are split into `OfficeConfigOverviewView.tsx`, `useOfficeConfigOverview.ts`, `OfficeConfigPagesDirectory.tsx`, `OfficeSectionConfigView.tsx`, `useOfficeSectionConfig.ts`, `OfficeSectionWidgetsActions.tsx`, `OfficeSectionFieldsEditor.tsx`, `OfficeSectionListsEditor.tsx`, `OfficeSectionModals.tsx`, `OfficeConfigStateGuard.tsx`, `office-section-config-meta.ts` (pure helpers, tested in `__tests__/office-section-config.test.ts`), and `OfficeConfigShared.module.css`.
- **Office Roles & Permissions** is split into `OfficeRolesPermissionsView.tsx`, `useOfficeRolesStudio.ts`, `OfficeRoleListRail.tsx`, `OfficeRolePermissionsPanel.tsx`, `OfficeRoleStaffPanel.tsx`, `OfficeRoleModals.tsx`, `office-roles-helpers.ts`, and `OfficeRolesPermissionsView.module.css`.
- **Invoice Templates (`/office-config/[tenantSlug]/[officeSlug]/invoice-templates`):** Split into `InvoiceTemplatesView.tsx`, `useInvoiceTemplateStudio.tsx`, `invoice-studio-helpers.ts`, `InvoiceStudioHeader.tsx`, `InvoiceStudioSections.tsx`, `InvoiceStudioRow.tsx`, `TemplateDirectory.tsx`, `FileDetailsGrid.tsx`, `FileDetailsGridCell.tsx`, `FileDetailsGridToolbar.tsx`, `useFileDetailsGridDrag.ts`, `TokenPoolSidebar.tsx`, `TokenPoolTokensTab.tsx`, `TokenPoolCatalogTab.tsx`, `TemplateCreateModal.tsx`, `TemplateStructureModals.tsx`, `TemplateHeaderFieldModal.tsx`, `TemplateFormulaModals.tsx`, `TemplatePreviewModal.tsx`, plus CSS Modules (`InvoiceTemplates.module.css`, `TemplateDirectory.module.css`, `FileDetailsGrid.module.css`, `TokenPoolSidebar.module.css`, `StudioModals.module.css`).
- **Header grid logic:** Pure layout/drag/preset helpers live in `header-grid/` (`header-grid-core.ts`, `header-grid-ops.ts`, `header-grid-drag.ts`, `header-grid-presets.ts`), re-exported via `header-grid.ts` and tested in `__tests__/header-grid.test.ts`.

## Why
Where an office's sections, fields, documents and roles are set up.

## Data
- **Office Config Overview & Section Config (`/office-config/[tenantSlug]/[officeSlug]/overview`, `/*-config`):** Migrated to `src/api` hooks (`useOfficeConfigWorkspace`, `useOfficeConfigPreview`, `useSaveOfficeConfigDraft`, `usePublishOfficeConfig`, `useResetOfficeConfig`, plus `useOfficeConfig` / `useClearRenamedOfficeFields` for published field consumers) backed by `src/contracts/proposed/office-config.ts` and `src/contracts/proposed/office-common.ts`.
  - **Endpoints:**
    - `GET /api/v1/offices/{officeId}/config/workspace` → `OfficeConfigWorkspaceDto` (office/tenant metadata, published `facility` & `workspaceConfig`, unpublished `facilityDraft` & `draft`, `status`, `version`).
    - `GET /api/v1/offices/{officeId}/config/preview` → `OfficeConfigPreviewDto` (`changedPages[]`, `renamedFieldsByPage`).
    - `PUT /api/v1/offices/{officeId}/config/draft` → saves unpublished draft without altering `GET /api/v1/offices/{officeId}/config`.
    - `POST /api/v1/offices/{officeId}/config/publish` → promotes draft/inline changes to published config and clears renamed field values on record-backed pages when `confirmClearRenamedFields: true`.
    - `POST /api/v1/offices/{officeId}/config/reset` → discards draft (`scope: "draft"`) or restores defaults (`scope: "page"` | `"all"`).
    - `GET /api/v1/offices/{officeId}/config` & `POST .../clear-renamed-fields` → published field definitions and explicit field-data cleanup for Office runtime screens.
  - **Rules:**
    - **Draft vs Published isolation:** `GET /config` always returns the published configuration; `PUT /config/draft` never leaks into Office runtime screens until `POST /config/publish` runs.
    - **Field keys & system fields:** Built-in system fields (`isSystem: true`) cannot be removed (`409 OFFICE_CONFIG_SYSTEM_FIELD_LOCKED`). Field keys within a page must be unique (`422 VALIDATION_ERROR`), and custom `select` fields require at least one non-empty option (`422 VALIDATION_ERROR`).
    - **Rename vs delete & data cleanup:** Renaming a field label on a record-backed page (`files`, `customers`, `staffs`, `products`, `suppliers`, `orders`) requires `confirmClearRenamedFields: true` on publish (`409 OFFICE_CONFIG_RENAME_CONFIRMATION_REQUIRED` otherwise) and clears stored values for those field keys across that office's records via the API instead of cross-feature store calls.
    - **Currency lock & sync:** `currencyCode` validates against `CurrencyCodeSchema` (ISO 4217; no free-text `currencySymbol`). Changing `currencyCode` on draft/publish when any money record exists returns `409 OFFICE_CURRENCY_LOCKED`; publishing or resetting (`scope: "all"`) syncs `resolved.state.currency` (`GET /settings`) and derives `currencySymbol` for legacy `DataStore`.
    - **Optimistic concurrency:** Writes carrying `expectedVersion` fail with `409 OFFICE_CONFIG_CONFLICT` when another session updated the office configuration first.
    - **Reset:** `scope: "page"` requires `pageId` (`422 VALIDATION_ERROR`).
    - **Who may edit:** `office:settings:read` / `office:settings:manage` (not enforced yet in mock mode, #3).
- **Office Roles & Permissions (`/office-config/[tenantSlug]/[officeSlug]/roles-permissions`):** Migrated to `src/api` hooks (`useOfficeRoles`, `useCreateOfficeRole`, `useUpdateOfficeRole`, `useDuplicateOfficeRole`, `useResetOfficeRole`, `useDeleteOfficeRole`, `useAssignOfficeRoleMember`, `useUpdateOfficeRoleMember`, `useRemoveOfficeRoleMember`) and `usePermissionCatalog({ scope: "office" })` (`src/contracts/proposed/office-roles.ts`, `src/contracts/proposed/permission-catalog.ts`).
  - **Rules:**
    - Built-in system roles (`isSystem: true`) cannot be renamed or deleted (`409 ROLE_BUILT_IN`), though their permissions/color/description can be updated or reset to factory baseline (`POST .../reset`).
    - Custom role `name` (2–80 chars) must be unique per office (case-insensitive → `422 VALIDATION_ERROR` with `details[].field = "name"`). Renaming a custom role keeps `officeStaff` role assignments synchronized.
    - Deleting a custom role currently assigned to any office staff returns `409 ROLE_IN_USE`.
    - `permissions[]` entries validate against `PermissionKeySchema` (`<scope>:<resource>:<action>`).
    - Assigning/reassigning/removing office staff (`.../roles/members`) requires a valid `userId` belonging to the parent tenant (`404 USER_NOT_FOUND` for unknown or cross-tenant users, `409 MEMBER_ALREADY_ASSIGNED` on duplicate assignment).
    - Who may edit roles: not enforced yet in mock mode (#3).
- **Invoice Templates (`/office-config/[tenantSlug]/[officeSlug]/invoice-templates`):** Migrated to `src/api` hooks (`useOfficeInvoiceTemplates`, `useOfficeInvoiceTemplateResources`, `useCreateInvoiceTemplate`, `useUpdateInvoiceTemplate`, `useDuplicateInvoiceTemplate`, `useSetDefaultInvoiceTemplate`, `useArchiveInvoiceTemplate`, `useDeleteInvoiceTemplate`) backed by `src/contracts/proposed/office-invoice-templates.ts` and `src/contracts/proposed/office-common.ts`.
  - **Endpoints:**
    - `GET /api/v1/offices/{officeId}/invoice-templates` → `InvoiceTemplateDto[]`
    - `GET /api/v1/offices/{officeId}/invoice-templates/resources` → `InvoiceTemplateResourcesDto` (`catalog`, `operationalFiles`)
    - `POST /api/v1/offices/{officeId}/invoice-templates` → `201 InvoiceTemplateDto`
    - `PATCH /api/v1/offices/{officeId}/invoice-templates/{templateId}` → `200 InvoiceTemplateDto`
    - `POST /api/v1/offices/{officeId}/invoice-templates/{templateId}/duplicate` → `201 InvoiceTemplateDto`
    - `POST /api/v1/offices/{officeId}/invoice-templates/{templateId}/set-default` → `200 InvoiceTemplateDto`
    - `POST /api/v1/offices/{officeId}/invoice-templates/{templateId}/archive` (`{ archived: boolean }`) → `200 InvoiceTemplateDto`
    - `DELETE /api/v1/offices/{officeId}/invoice-templates/{templateId}` → `204`
  - **Rules:**
    - **Server-stamped office currency:** `CreateInvoiceTemplateRequest` and `UpdateInvoiceTemplateRequest` reject client-supplied `currency` and `currencySymbol` (`422 VALIDATION_ERROR`); newly created templates stamp `currency` and derived `currencySymbol` server-side from office settings (`GET /settings`).
    - **Archived templates are read-only:** `PATCH` requests against an `Archived` template fail with `409 OFFICE_RECORD_ARCHIVED` until restored via `POST .../archive` (`{ archived: false }`).
    - **Single default template per office:** Exactly one Active template per office has `isDefault: true`. Creating the first active template auto-sets `isDefault: true`; `POST .../set-default` promotes an Active template (archived templates reject with `409 OFFICE_RECORD_ARCHIVED`); unsetting the sole default via `PATCH { isDefault: false }` returns `409 OFFICE_INVOICE_TEMPLATE_DEFAULT_REQUIRED`; archiving or deleting the current default auto-promotes the next active template if one exists.
    - **Token pool & DAG validation:** Every identifier referenced in row, charge, subtotal, or grandTotal formulas must exist in the template's token pool (global/local constants, header fields/grid cells, row/charge/subtotal/grandTotal tokens, or built-in expense category tokens) and form an acyclic graph; unknown tokens or cycles return `422 VALIDATION_ERROR` with `details[]`.
    - **Issued invoice delete guard:** Deleting a template referenced by an issued invoice returns `409 OFFICE_INVOICE_TEMPLATE_IN_USE`.
    - **Who may edit:** `office:invoice-templates:read` / `office:invoice-templates:manage` (not enforced yet in mock mode, #3).
- **Other views:** QrewFlow (#105) remains on the old store.
