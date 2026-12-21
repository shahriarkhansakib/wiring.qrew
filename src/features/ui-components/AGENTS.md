# UI components workspace (`src/features/ui-components/`)

## What
`/docs/ui-components/design-system` (`UiComponentsOverviewView`), `/docs/ui-components/table` (`UiComponentsTableView`), `/docs/ui-components/invoice-document` (`UiComponentsInvoiceDocumentView`), and `/docs/ui-components/invoice-paper` (`UiComponentsInvoicePaperView`), mounted under the unified `/docs` workspace (with redirects from legacy `/ui-components/*` URLs).

## How
- `overview/` holds the Design Reference sections (`ThemesPreviewSection`, `TokenEditorSection`, `FoundationsSection`, `MotionAndSpacingSection`, `IconsSection`, `ComponentsShowcaseSection` composing `ButtonsAndFormsShowcase`, `SurfacesAndDataShowcase`, `NavigationAndOverlaysShowcase`, `LayoutShowcaseSection`, and `DedicatedPagesSection`) plus `SectionHeading`, all styled via CSS Modules (`overview.module.css`, `tokens.module.css`, `LayoutShowcaseSection.module.css`) and `@/components/ui` primitives.
- `invoice-paper/` holds `samples.ts` (short, 100-row long, void, and minimal `InvoiceDocument` fixtures computed via `computeDocument` from `@/lib/formula`) and `invoice-paper-gallery.module.css` (with `.noPrint` hiding gallery chrome on `@media print`), rendered by `UiComponentsInvoicePaperView` using `@/components/invoice-paper`.
- `table/` holds the pure helper modules (`records.ts`, `filtering.ts`, `grouping.ts` with `(-Infinity, +Infinity)` open-ended amount ranges plus hierarchy filter/sort preservation, `table-helpers.ts`), custom state/layout/menu hooks (`useTableRecordsState`, `useTableColumnLayout`, `useTableMenus`), view and toolbar components (`TableToolbar`, `TableHeaderRow`, `TableRecordRow`, `TableEmptyState`, `TablePortals`, `TreeGroupView`, `FolderGroupView`, `GroupByMenuControl`), configuration modals (`AmountSplitModal`, `AmountPointLineStage`, `DateDepthModal`, `ExpenseRecordForm`), and co-located CSS Modules (`table-shell.module.css`, `table-grid.module.css`, `table-portals.module.css`, `TreeGroupView.module.css`, `FolderGroupView.module.css`, `GroupByMenuControl.module.css`, `TableModals.module.css`). All three view modes (`list`, `tree`, `folder`) share `TableHeaderRow` search/empty/sort controls, retain selected `sortConfig` and `groupBy` configuration (`dateMaxDepth`, `amountSplitPoints`) when switching formats, show `Archived at` strictly on archived records, and show `Unarchive` + permanent `Delete` actions on archived rows.

## Why
A living reference of the `@/components/ui` primitives, semantic tokens, scale tokens, and CSS Module patterns. It is not a customer screen.

## Data
Static sample fixtures in `src/features/ui-components/table/sample-data.ts`; the samples and token previews are not saved. The overview's colour mode switch saves the user's own mode (`useQrewTheme`).
