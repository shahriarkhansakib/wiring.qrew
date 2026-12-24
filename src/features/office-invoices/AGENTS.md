# Invoices (`src/features/office-invoices/`)

## What
- `/office/[tenantSlug]/[officeSlug]/invoices`: `OfficeInvoicesView` lists invoices (search, status filter, sort and paging by the server) and `CreateInvoiceModal` starts a draft from a published template, for a client or a typed recipient.
- `.../invoices/[invoiceId]`: `InvoiceDetailView` shows the draft editor (`InvoiceDraftEditor`) to someone with `office.invoice.general.update`, otherwise the stored snapshot in `InvoicePaper`, plus issue (`IssueInvoiceModal`), void (`VoidInvoiceModal`), revise (`InvoiceRevisionEditor`), revision history (`InvoiceRevisionHistory`), browser print, server PDF download (`PdfExportAction`), and a link to the client's ledger when `finances` is enabled.

## How
- **File invoices** (Qrew#166): `FileInvoicesSection`, the feature's one public export (`index.ts`), is the file page's list of that file's invoices with "Create invoice" (`CreateFileInvoiceModal`: published `file` templates only; a file with a client is billed to it, otherwise client or typed recipient). The list page's "New invoice" makes `general` invoices only; the list has a Kind column and a File filter.
- Create, edit, issue, void and revise take `office.invoice.file.*` for a `file` invoice and `office.invoice.general.*` otherwise (`accessForKind`). A draft of a file with a client shows that client read-only (`DraftRecipientFields`; the picker returns, with a warning, if the file has moved to another client). A file value no formula reads shows as a warning and does not stop issue or revision (`blockingProblems`). A draft shows the file's current values and `EXP_` totals; an issued one keeps its snapshot; a revision keeps the printed values until "Refresh file values" is ticked, and the review dialog lists what would change.
- `useInvoiceAccess` reads Qrew's keys; `toCapabilities` maps draft permissions (`values` = `general.update`, `structure.sections` also covers header cells, `rows` is never on) and `toRevisionCapabilities` gates revisions (`values` = `general.revise.values`; structural/row keys also require `general.revise.structure`).
- Draft saving uses `useDocumentAutosave`, and issuing flushes pending autosaves first so `lockVersion` is current (`useInvoiceDraftSave`). A due date, terms, rate or recipient that the contract or Qrew refuses is sent as last saved and shows its reason, so the other edits are saved; issuing waits until it is fixed. A newer `lockVersion` from a refetch reloads a draft without unsaved edits. Revisions never autosave: edits stay local until `revisions/preview` shows every difference and old/new total, then `POST .../revisions` saves once with a required reason (keeping local edits on `INVOICE_VERSION_CONFLICT`). Cancel and in-app links ask before edits are dropped (`useLeaveGuard`).
- Issued/voided invoices always render their stored `computedSnapshot` in `InvoicePaper` (never recomputed). `PdfExportAction` warns when `pdfWarnings` is non-empty and offers browser Print instead.
- `staleInvoiceTitle` says what happened when only a reload helps (draft, issue, void, revise). `describeDifference` shows names instead of tokens.
- The list has no "has errors" field, so `DraftTotal` reads a draft listed at 0 to tell an error from a real zero.
- Revision history only fetches `useOfficeMembers` when `office.member.read` is allowed; otherwise author names are omitted.
- Pure logic: `invoice-helpers.ts`, `draft-state.ts`, tested in `__tests__/`.

## Why
Staff bill clients from the office's published templates, issue/revise/void with full auditability, and export or print exact snapshots.

## Data
- `@/api` hooks over `src/contracts/qrew1/invoices.ts` (`/api/v1/tenants/{tenantId}/offices/{officeId}/invoices`, `.../preview`, `.../template-upgrade`, `.../issue`, `.../void`, `.../revisions/preview`, `.../revisions`, `.../revisions/{revisionNo}`, `.../pdf` via `apiFetchBinary`), the template list from `useInvoiceTemplates`, plus commerce customers, office members (when permitted), and `my-offices`. The mock follows Qrew#126 and Qrew#128 (`src/mocks/handlers/invoices.ts`).
- Permissions: `office.invoice.read`, `.general.create`, `.general.update`, `.general.issue`, `.general.void`, `.general.revise.values`, `.general.revise.structure`, `.export`, `.rows.reserved`, `.rows.custom`, `.rows.arrange`, `.structure.formulas`, `.structure.sections`, `.structure.columns`, `office.member.read`, `office.finance.ledger.read`; modules `invoices`, `clients`, `finances`.
