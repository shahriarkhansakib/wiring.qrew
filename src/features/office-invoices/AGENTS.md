# Invoices (`src/features/office-invoices/`)

## What
- `/office/[tenantSlug]/[officeSlug]/invoices`: `OfficeInvoicesView` lists invoices (search, status filter, sort and paging by the server) and `CreateInvoiceModal` starts a draft from a published template, for a client or a typed recipient.
- `.../invoices/[invoiceId]`: `InvoiceDetailView` shows the draft editor (`InvoiceDraftEditor`) to someone with `office.invoice.general.update`, otherwise the read-only `InvoicePaper`.

## How
- `useInvoiceAccess` reads Qrew's keys; `toCapabilities` maps them to the editor (`values` = `general.update`, `structure.sections` also covers header cells, `rows` is never on).
- A newer template version shows a notice with the differences, lost values included, before it is applied (`TemplateUpgradeNotice`). `404` / `409` from the check mean there is nothing newer.
- Saving: `useDocumentAutosave` (shared with the template builder). A saved response never replaces newer local edits; only `lockVersion`, `computed`, `problems` and each row's `origin` / `locked` are taken. A version conflict offers a reload; a failed save keeps the edits and offers a retry.
- Reopening a draft waits for a just-left editor to finish saving (`whenDocumentSaved`).
- Without the create key the list shows no template names (the list endpoint returns ids only).
- Without the `clients` module there is no client picker.
- Pure logic: `invoice-helpers.ts`, `draft-state.ts`, tested in `__tests__/`.

## Why
Staff bill clients from the office's published templates, changing only what their permissions allow.

## Data
- `@/api` hooks over `src/contracts/qrew1/invoices.ts` (`/api/v1/tenants/{tenantId}/offices/{officeId}/invoices`, `.../preview`, `.../template-upgrade`), the template list from `useInvoiceTemplates`, plus commerce customers for the picker and `my-offices` for the office name. The mock follows Qrew#126 (`src/mocks/handlers/invoices.ts`).
- Permissions: `office.invoice.read`, `.general.create`, `.general.update`, `.rows.reserved`, `.rows.custom`, `.rows.arrange`, `.structure.formulas`, `.structure.sections`, `.structure.columns`; module `invoices`.
