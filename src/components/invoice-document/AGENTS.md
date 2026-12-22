# Shared Invoice Document Editor (`src/components/invoice-document/`)

## What
Route-agnostic `InvoiceDocumentEditor` component shared by the template builder and invoice editor, built on `InvoiceDocument` (`@/contracts/qrew1/invoices`) and `@/lib/formula` (`computeDocument`, `validateDocument`, `renderFormula`, `parseDisplayFormula`).

## How
- `ops/` contains pure, structurally-shared operations (`header-ops.ts`, `document-ops.ts`, `formula-helpers.ts`, `formula-tokens.ts`, `formula-editing.ts`, `history.ts`, `numeric-input.ts`, `column-width.ts`, `delete-prefs.ts`) tested independently of React.
- `InvoiceDocumentEditor.tsx` orchestrates `EditorToolbar`, sticky `FormulaBar` (with cursor-aware insertion, `FormulaAutocomplete`, `FormulaKeypad` for `@qrew/formula` functions, local draft undo/redo, and cycle guards), `HeaderGridSection`, `DocumentTable` (`DocumentRowItem` + `SectionHeaderRow` + `SectionFooterRows`), sticky `TokenSidebar` (Token Pool with live computed values, inline constant add/edit/delete, collapsible `TokenSectionTree`, `TokenLegendModal`, pinned Grand Total footer, and cycle guards), and modals (`HeaderCellModal`, `ColumnConfigModal`, `ReservedRowModal`, `DeleteUsageModal`).
- All delete actions (column, section, row, charge, constant, reserved row, header row/col) route through `DeleteUsageModal` with per-template `"Don't ask again for this template"` persisted in `localStorage` (`documentKey`); items with `usages.length > 0` always force the formula-breakage warning modal.
- Every permission-controlled action is gated by `capabilities` (hidden or read-only when off).
- `reservedCatalog: false` (invoices) hides adding and deleting reserved catalog rows; inserting one stays.
- `ops/row-permissions.ts` decides who edits and deletes a row, matching Qrew's keys. `values` alone lets someone fill in cells. `rows` (add template rows, lock) is for the template builder only: an invoice passes `rows: false`, and a template passes `values: false` unless the person may edit rows.
- `useDocumentAutosave.ts` is the autosave both editors use (`createDocumentAutosaver` is its React-free core, tested with fake timers): one request at a time, later edits saved next with the new `lockVersion`; `409 STALE_LOCK_VERSION` (templates) or `INVOICE_VERSION_CONFLICT` (invoices) stops it; a failed save keeps the edits for a retry; leaving the screen flushes (`documentKey` + `whenDocumentSaved()` lets the next load wait for that). Never replace the document with a save response; take only `lockVersion`, `computed` and `problems`. Reload by remounting with a new `key`.
- Rows, charges, subtotals, columns, header cells and the total carry `data-location` (`locationKey()`), so a screen can jump to a problem.
- Adding, renaming and deleting charges needs `sections` and `formulas` (Qrew saves charges under the `rows` key).
