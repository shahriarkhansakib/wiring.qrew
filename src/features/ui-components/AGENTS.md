# UI components workspace (`src/features/ui-components/`)

## What
`/ui-components`, `/ui-components/design-system` (`UiComponentsOverviewView`) and `/ui-components/table` (`UiComponentsTableView`).

## How
`overview/` holds the sections of the overview page.
`table/` holds the pure table helper modules (`records.ts`, `filtering.ts`, and `grouping.ts` with `(-Infinity, +Infinity)` open-ended amount ranges plus hierarchy filter/sort preservation), strictly prefixed (`qrew-tbl-*`) co-located stylesheets (`table-views.css`, `table-nested.css`, `table-tree.css`, `table-folders.css`, `table-modals.css`), view renderers (`TreeGroupView`, `FolderGroupView`), toolbar group-by control (`GroupByMenuControl`), and configuration modals (`AmountSplitModal`, `DateDepthModal`, `ExpenseRecordForm`) backing `UiComponentsTableView`. All three view modes (`list`, `tree`, `folder`) share `renderTh` column header search/empty/sort controls, retain selected `sortConfig` and `groupBy` configuration (`dateMaxDepth`, `amountSplitPoints`) when switching between formats, show `Archived at` strictly on archived records, and show `Unarchive` + permanent `Delete` actions on archived rows. Note: the co-located `table/*.css` files stay strictly prefixed under `qrew-tbl-*` to align cleanly with legacy `.ui-data-table` rules in `src/styles/ui-components.css`.

## Why
A living reference of the primitives and patterns. It is not a customer screen.

## Data
Sample data from `src/lib/seed-data.ts`; the samples and token previews are not saved. The overview's colour mode switch does save the user's own mode (`useQrewTheme`).
