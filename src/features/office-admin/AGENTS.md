# Office Admin (`src/features/office-admin/`)

## Data
- **Overview, Staffs Management, and Roles:** Migrated to `@/api` hooks (`useOfficeRoles`, `useOfficeMembers`, `useCreateOfficeRole`, `useUpdateOfficeRole`, `useDeleteOfficeRole`, `useAssignOfficeMember`, `useUpdateOfficeAssignment`, `useAttachOfficeCustomRole`, `useDetachOfficeCustomRole`, `usePermissionCatalog`, `useTenantMembers`) backed by `src/contracts/qrew1/authz.ts`, `src/contracts/qrew1/commerce.ts`, and `src/contracts/qrew1/tenancy.ts`. No `useQrewStore`, `data-store`, or `seed-data` imports.
- **Invoice Templates are shared with the platform (#272):** `index.ts` exports `InvoiceTemplatesView`. Its hooks read `useSetupScope()`, so under the platform provider they call the platform routes; it must not call other office-only routes there (office settings, `my offices`).
- **Delivery & Payment Settings (mock mode only):** Wired to `@/api` hooks (`useOfficeDeliverySettings`, `useUpdateOfficeDeliverySettings`, `useOfficePaymentSettings`, `useUpdateOfficePaymentSettings`) backed by `src/contracts/proposed/office-admin-settings.ts`. Out of `HTTP_ALLOWED_VIEWS`.

- **Invoice Templates (`/office-admin/[tenantSlug]/[officeSlug]/invoice-templates`):** Qrew's API (`src/contracts/qrew1/invoices.ts`) through `useInvoiceTemplates`, `useInvoiceTemplate`, `useInvoiceTemplateVersions`, `useInvoiceTemplateVersion`, `useInvoiceNumberPreview` and the create, update, save-draft, publish, numbering, archive and restore hooks; live in `http` mode. Preview also reads the office currency (commerce settings, `USD` if unreadable) and customer field definitions.
  - **Endpoints** (under `/api/v1/tenants/{tenantId}/offices/{officeId}/invoice-templates`): `GET /`, `POST /` (blank, or `sourceTemplateId` to duplicate), `GET|PATCH /{id}`, `PUT /{id}/draft`, `POST /{id}/publish`, `GET /{id}/versions[/{no}]`, `PUT /{id}/numbering`, `GET /{id}/numbering/preview`, `POST /{id}/archive`, `POST /{id}/restore`. There is no delete.
  - **Rules:**
    - **Draft and versions:** the draft autosaves with `lockVersion` (`409 STALE_LOCK_VERSION` offers a reload, never overwrites). It may hold formula errors; publishing lists every one (`422`) and jumps to it. An unchanged draft cannot be published (`409 NOTHING_TO_PUBLISH`). Versions never change; existing invoices keep theirs.
    - **Default:** only a published, active template (`409 TEMPLATE_NOT_PUBLISHED`); the first published one becomes it; archiving clears it.
    - **Archived templates** are read-only (`409 RECORD_ARCHIVED`).
    - **Code and numbers:** unique per office (`409 TEMPLATE_CODE_TAKEN`); two templates whose formats could print the same number conflict (`409 INVOICE_NUMBER_FORMAT_CONFLICT`). `{FILE_NO}` is refused. Numbering applies at once and is not versioned.
    - **Who may edit:** `office.invoice_template.read` / `create` / `publish` / `numbering` / `archive`; a draft save needs a key per changed part: header table `header_fields`; rows, charges and every formula `rows`; reserved rows `reserved_items`; columns, sections, constants and total label `layout` (not enforced in mock mode, #3).
    - **Unpublished changes** in the list is computed in the browser (draft against latest version): the list DTO has no such field.

## What
- `/office-admin/[tenantSlug]/[officeSlug]/overview`: `OfficeAdminOverviewView` renders the Office Admin dashboard (roles count linking to `roles`, active members count linking to `staffs-management`, and mock-only delivery/payment settings tiles hidden in `http` mode; a settings tile shows, and reads, only when the `settings` module and the permission allow its page).
- `/office-admin/[tenantSlug]/[officeSlug]/staffs-management` (`staff`): `OfficeAdminStaffView` assigns tenant members to office roles, updates base roles, attaches/detaches custom office roles, and revokes assignments. The owner is marked and offers no role change or removal; **Transfer ownership** (`TransferOfficeOwnershipModal.tsx`, `office.owner.transfer` or `tenant.office.assign_owner`) moves it to another active office member after a confirmation (`POST .../offices/{officeId}/ownership/transfer`). Office invitations are not built yet (Qrew#140).
- `/office-admin/[tenantSlug]/[officeSlug]/roles` (`roles-permissions`): `OfficeAdminRolesView` (with `OfficeAdminRoleModals.tsx` and `office-admin-roles-helpers.ts`) creates, edits and deletes custom roles as far as the person's permissions go, and is read-only without them. Needs the `roles` module. Office Admin routes never require `office_config`.
- `/office-admin/[tenantSlug]/[officeSlug]/invoice-templates`: the template builder (below). Needs the `invoice_templates` module; the old Office Config URL redirects here.
- `/office-admin/[tenantSlug]/[officeSlug]/delivery-settings`: `OfficeDeliverySettingsView` configures web and staff order delivery fee rules (`flat`, `free_above`, `disabled`) with a checkout fee preview (mock mode only).
- `/office-admin/[tenantSlug]/[officeSlug]/payment-settings`: `OfficePaymentSettingsView` manages Cash on Delivery settings while marking online payment gateways as coming later (mock mode only).
- Other `/office-admin/[tenantSlug]/[officeSlug]/[view]` routes fall back to `BlankTitledPage`.

## How
- **Template kind:** "New template" asks General or File; the kind shows in the list and never changes, and a copy keeps it. A `file` draft also offers the header source "File field" (number, title, stage, client, file custom fields) and an `EXP_<token>` token per expense category (listed with `office.expense_category.read`); the preview fills them with sample values, and its number format may use `{FILE_NO}`.
- **Invoice Templates (`/office-admin/[tenantSlug]/[officeSlug]/invoice-templates`):** In `invoice-templates/`: `InvoiceTemplatesView.tsx` switches between `TemplateList.tsx` (with `TemplateFormModal.tsx`, `UnpublishedChanges.tsx`) and `TemplateBuilder.tsx` → `TemplateDraftSession.tsx` (tabs: the shared `InvoiceDocumentEditor`, interactive `TemplatePaper.tsx` preview with ephemeral local sample values, `VersionsPanel.tsx`, `NumberingPanel.tsx`; `PublishDialog.tsx`; `SaveStatus.tsx`). Pure helpers in `template-helpers.ts`, permission keys in `useTemplatePermissions.ts`, tested in `__tests__/invoice-templates.test.ts`.
- `OfficeAdminRouteView.tsx` resolves `{ tenantSlug, officeSlug }` to `{ tenantId, officeId }` via `useRouteResolution`.
- `OfficeAdminOverviewView.tsx`, `OfficeAdminStaffView.tsx`, `OfficeAdminRolesView.tsx`, `OfficeDeliverySettingsView.tsx`, and `OfficePaymentSettingsView.tsx` gate actions with `useCan()` and provide loading, empty, and error states.
- Pure helpers (`office-admin-roles-helpers.ts`, `office-admin-settings-helpers.ts`) are tested in `__tests__/office-admin-roles.test.ts`, `__tests__/office-delivery-settings.test.ts`, and `__tests__/office-payment-settings.test.ts`.
- Screen styles live in CSS Modules using Tier 2 semantic and scale tokens.

## Why
Separates who may do what and how the office trades (member role assignment, role management, delivery, payments) from the daily office workspace and Office Configuration Center.
