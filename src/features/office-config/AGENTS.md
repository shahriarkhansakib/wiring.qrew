# Office Config workspace (`src/features/office-config/`)

## What
`/office-config/[tenantSlug]/[officeSlug]/[view]`: `OfficeConfigRouteView` picks overview, section config, custom fields (`fields` / `custom-fields`), modules (`modules`), theme (`theme`), labels and terms (`labels-terms` / `terms`), invoice templates, or QrewFlow.

## How
- **Modules (`/office-config/[tenantSlug]/[officeSlug]/modules`):** Split into `OfficeModulesView.tsx`, `office-modules-helpers.ts`, and `OfficeModulesView.module.css`, tested in `__tests__/office-modules.test.ts`.
- **Theme (`/office-config/[tenantSlug]/[officeSlug]/theme`, mock mode only):** `OfficeThemeView.tsx` + `OfficeThemeView.module.css` lets an office admin pick the office's default preset and color mode strictly within the tenant's delivered Theme Package (pick only; never edits the package). Hidden in `http` mode via `HTTP_ALLOWED_VIEWS`. Gated with `office.settings.update` / `platform.office.manage`. Office selection helpers live in `src/lib/office-theme.ts` and are tested in `__tests__/office-theme.test.ts`.
- **Custom Fields (`/office-config/[tenantSlug]/[officeSlug]/fields`):** Split into `OfficeCustomFieldsView.tsx`, `OfficeCustomFieldModal.tsx`, `office-custom-fields-helpers.ts`, and `OfficeCustomFieldsView.module.css`, tested in `__tests__/office-custom-fields.test.tsx`.
- **Dashboard (`/office-config/[tenantSlug]/[officeSlug]/overview`):** `OfficeConfigDashboardView.tsx` + `OfficeConfigDashboardView.module.css` show "Done" / "Not set" status tiles with links: qrew1-backed tiles (`useOfficeModules`, `useCommerceFieldDefinitions`, `useOfficeRoles`) in both modes, and mock-only tiles (`useOfficeInvoiceTemplates`, `useOfficeConfigWorkspace`) hidden in `http` mode.
- **Overview & Section Config** are split into `OfficeConfigOverviewView.tsx`, `useOfficeConfigOverview.ts`, `OfficeConfigPagesDirectory.tsx`, `OfficeSectionConfigView.tsx`, `useOfficeSectionConfig.ts`, `OfficeSectionWidgetsActions.tsx`, `OfficeSectionFieldsEditor.tsx`, `OfficeSectionListsEditor.tsx`, `OfficeSectionModals.tsx`, `OfficeConfigStateGuard.tsx`, `office-section-config-meta.ts` (pure helpers, tested in `__tests__/office-section-config.test.ts`), and `OfficeConfigShared.module.css`.
- **Office Roles & Permissions (`/office-config/[tenantSlug]/[officeSlug]/roles-permissions`):** Split into `OfficeRolesPermissionsView.tsx`, `useOfficeRolesStudio.ts`, `OfficeRoleListRail.tsx`, `OfficeRolePermissionsPanel.tsx`, `OfficeRoleModals.tsx`, `office-roles-helpers.ts`, and `OfficeRolesPermissionsView.module.css` (no member lists; includes the per-office `"Office Admin may create and edit roles"` delegation switch).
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
    - **Who may edit:** `office.settings.read` / `office.settings.update` (not enforced yet in mock mode, #3).
- **Office Roles & Permissions (`/office-config/[tenantSlug]/[officeSlug]/roles-permissions`):** Wired to Qrew's nested endpoints via `src/api` hooks (`useOfficeRoles`, `useCreateOfficeRole`, `useUpdateOfficeRole`, `useDeleteOfficeRole`, `useOfficeConfigSettings`, `useUpdateOfficeConfigSettings`, plus `usePermissionCatalog()`), using Qrew's verbatim contracts in `src/contracts/qrew1/authz.ts` and `src/contracts/qrew1/modules.ts`. Member role assignment lives in Office Admin (`src/features/office-admin/`); Office Config never renders member lists.
  - **Rules:**
    - Built-in system roles (`isSystem: true`) are strictly read-only (`409 ROLE_BUILT_IN` on `PATCH` or `DELETE`); mock-only `duplicate` and `reset` endpoints are removed.
    - Custom role `name` (2–100 chars) and `key` (2–63 lowercase slug chars) must be unique per office (case-insensitive → `409 CONFLICT` with `details[].field`).
    - Deleting a custom role assigned as a base role or attached custom role returns `409 ROLE_IN_USE`.
    - `permissions[]` entries validate against the active catalog filtered to `office` and `shared` scopes (`422 VALIDATION_ERROR` with `details[].field = "permissions"` for unknown or tenant/platform-scoped keys); roles with zero permissions (`[]`) are allowed, and sensitive keys are flagged with a warning badge.
    - Per-office `"Office Admin may create and edit roles"` switch (`GET/PATCH /tenants/{tenantId}/offices/{officeId}/config/settings`, default `false`, gated on `office.settings.update` + `office_config`) controls whether Office Admin may write custom roles (`403 ROLE_MANAGEMENT_DISABLED` otherwise).
    - Role updates and deletions invalidate `queryKeys.account.access()` so the current user's access snapshot refetches immediately.
    - Every action is gated with `useCan()` on Qrew dot keys (`office.role.create`, `office.role.update`, `office.role.grant_permission`, `office.role.delete`, `office.settings.update`).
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
    - **Who may edit:** `office.finance.invoice_template.read` / `office.finance.invoice_template.create` / `update` / `delete` (not enforced yet in mock mode, #3).
- **Other views:** QrewFlow (#105) remains on the old store.
- **Custom Fields (`/office-config/[tenantSlug]/[officeSlug]/fields`):** Wired to Qrew's nested endpoints via `src/api` hooks (`useCommerceFieldDefinitions`, `useCreateFieldDefinition`, `useUpdateFieldDefinition`, `useRetireFieldDefinition`) backed by `src/contracts/qrew1/commerce.ts`.
  - **Endpoints:**
    - `GET /api/v1/tenants/{tenantId}/offices/{officeId}/field-definitions` (`?entity=product|variant|customer`) → `FieldDefinitionDto[]` (active definitions sorted by `sortOrder`).
    - `POST /api/v1/tenants/{tenantId}/offices/{officeId}/field-definitions` → `201 FieldDefinitionDto` (`409 DUPLICATE_KEY` on active key collision; retired keys may be re-added).
    - `PATCH /api/v1/tenants/{tenantId}/offices/{officeId}/field-definitions/{fieldId}` → `200 FieldDefinitionDto` (`entity`, `key`, `type` immutable; `409 FIELD_DEFINITION_RETIRED` on retired fields).
    - `POST /api/v1/tenants/{tenantId}/offices/{officeId}/field-definitions/{fieldId}/retire` → `200 FieldDefinitionDto` (soft-retires from active forms while preserving existing record values read-only).
  - **Rules:**
    - `select` and `multiselect` require at least one option; other types reject non-empty `options` (`422 VALIDATION_ERROR`).
    - Screen and actions are gated with `useCan()` / `<Can>` on `office.custom_field.read`, `office.custom_field.create`, `office.custom_field.update`, and `office.custom_field.retire`.
    - Live form preview renders active definitions via `CustomFieldsForm`.
- **Modules (`/office-config/[tenantSlug]/[officeSlug]/modules`):** Wired to Qrew's nested endpoints via `src/api` hooks (`useOfficeModules`, `useEnableOfficeModule`, `useDisableOfficeModule`) backed by `src/contracts/qrew1/modules.ts` and `src/contracts/qrew1/commerce.ts` (16 active atomic module keys, including `office_config` which gates the entire `/office-config/...` workspace and is required by `roles`, `custom_fields`, `theme`, `invoice_templates`, and `dashboard_config`).
  - **Endpoints:**
    - `GET /api/v1/tenants/{tenantId}/offices/{officeId}/modules` → `OfficeModulesDto` (`{ allowModuleToggle, modules[16] }`; each entry `{ moduleKey, granted, enabled, enabledAt, enabledBy }`)
    - `PUT /api/v1/tenants/{tenantId}/offices/{officeId}/modules/{moduleKey}` → `200 OfficeModuleDto` (`403 MODULE_TOGGLE_DISABLED` when the tenant may not toggle, `403 MODULE_NOT_GRANTED` for a module the office was not granted, `404 MODULE_NOT_FOUND` for unknown/reserved key, `409 MODULE_DEPENDENCY_MISSING` when required `OFFICE_MODULE_DEPENDENCIES` are off)
    - `DELETE /api/v1/tenants/{tenantId}/offices/{officeId}/modules/{moduleKey}` → `204` (`404 MODULE_NOT_FOUND` for unknown/reserved key, `409 MODULE_HAS_DEPENDENTS` when enabled modules depend on it)
  - **Rules:**
    - **Workspace & Modules visibility (#233):** Every `/office-config/...` route and entry point (workspace switcher, sidebar, Office Admin overview links) requires `office_config` to be granted and enabled. In addition, the Modules page is visible in the sidebar/overview and accessible by direct URL only when `office_config` is usable **and** `allowModuleToggle` is `true` (when `allowModuleToggle` is `false`, `RouteGuard` and `OfficeModulesView` render the standard `not-entitled` `AccessDenied` / `TenantAccessDenied` view).
    - **Three states (#230):** a module the platform never granted (`granted: false`) is listed after the granted ones under "Not in your plan": muted, no switch. A granted module has a switch when `allowModuleToggle` is true (dependency errors stay inline). A new office has nothing granted (mock default for non-seeded offices, same as production). A `MODULE_TOGGLE_DISABLED` / `MODULE_NOT_GRANTED` answer reloads the list so a changed plan shows at once.
    - Gated on office-scoped `office.module.read` / `platform.office.manage` (with `office_config` entitlement) in `ROUTE_POLICIES`, and tenant-scoped `office.module.read`, `office.module.enable`, and `office.module.disable` via `useCan()`.
    - Enabling/disabling invalidates `officeKeys.modules.all` and `queryKeys.account.access()`, updating `AccessSnapshotDto.entitlements` so sidebar navigation hides disabled-module items and `RouteGuard` renders the `"not-entitled"` state immediately without a reload.
    - Dependency graph (`OFFICE_MODULE_DEPENDENCIES`) is enforced both client-side and in the MSW mock (`inventory -> products`, `orders -> products, inventory, customers`, `channels -> products, orders`, `suppliers -> products`).
- **Theme (`/office-config/[tenantSlug]/[officeSlug]/theme`):** The office's choice is stored in `localStorage` under `qrew_office_theme_defaults_v1`, mock mode only.
