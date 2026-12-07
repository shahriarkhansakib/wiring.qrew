# UI components workspace (`src/features/ui-components/`)

## What
`/ui-components`, `/ui-components/design-system` (`UiComponentsOverviewView`) and `/ui-components/table` (`UiComponentsTableView`).

## How
`overview/` holds the sections of the overview page.
`table/` holds the pure grouping helpers, strictly prefixed (`qrew-tbl-*`) co-located stylesheets (`table-views.css`, `table-tree.css`, `table-folders.css`, `table-modals.css`), view renderers (`TreeGroupView`, `FolderGroupView`), toolbar group-by control (`GroupByMenuControl`), and configuration modals (`AmountSplitModal`, `DateDepthModal`, `ExpenseRecordForm`) backing `UiComponentsTableView`. Note: `next.config.ts` maps `*.css` to `@tailwindcss/turbopack`, which strips CSS Module exports (`styles.*` becomes `undefined`), so co-located `.css` imports with strict `.qrew-tbl-*` scoping are used instead of `.module.css` until `next.config.ts` excludes CSS Modules.

## Why
A living reference of the primitives and patterns. It is not a customer screen.

## Data
Sample data from `src/lib/seed-data.ts`; the samples and token previews are not saved. The overview's colour mode switch does save the user's own mode (`useQrewTheme`).
