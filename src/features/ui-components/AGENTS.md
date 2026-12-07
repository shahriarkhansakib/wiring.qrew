# UI components workspace (`src/features/ui-components/`)

## What
`/ui-components`, `/ui-components/design-system` (`UiComponentsOverviewView`) and `/ui-components/table` (`UiComponentsTableView`).

## How
`overview/` holds the sections of the overview page.
`table/` holds the pure grouping helpers, view renderers (`TreeGroupView`, `FolderGroupView`), and configuration modals (`AmountSplitModal`, `DateDepthModal`, `ExpenseRecordForm`) backing `UiComponentsTableView`.

## Why
A living reference of the primitives and patterns. It is not a customer screen.

## Data
Sample data from `src/lib/seed-data.ts`; the samples and token previews are not saved. The overview's colour mode switch does save the user's own mode (`useQrewTheme`).
