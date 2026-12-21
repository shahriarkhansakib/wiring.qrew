# Shared Invoice Document Editor (`src/components/invoice-document/`)

## What
Route-agnostic `InvoiceDocumentEditor` component shared by the template builder and invoice editor, built on `InvoiceDocument` (`@/contracts/qrew1/invoices`) and `@/lib/formula` (`computeDocument`, `validateDocument`, `renderFormula`, `parseDisplayFormula`).

## How
- `ops/` contains pure, structurally-shared operations (`header-ops.ts`, `document-ops.ts`, `formula-helpers.ts`, `history.ts`) tested independently of React.
- `InvoiceDocumentEditor.tsx` orchestrates `EditorToolbar`, `FormulaBar`, `HeaderGridSection`, `DocumentTable` (`DocumentRowItem` + `SectionFooterRows`), `TokenSidebar`, and modals (`HeaderCellModal`, `ColumnConfigModal`, `DeleteUsageModal`).
- Every permission-controlled action is gated by `capabilities` (hidden or read-only when off).
- `reservedCatalog: false` (invoices) hides adding and deleting reserved catalog rows; inserting one stays.
- `ops/row-permissions.ts` decides who edits and deletes a row, matching Qrew's keys. `values` alone lets someone fill in cells. `rows` (add template rows, lock) is for the template builder only: an invoice passes `rows: false`, and a template passes `values: false` unless the person may edit rows.
