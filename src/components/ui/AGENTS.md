# UI Primitives (`src/components/ui/`)

Shared, presentation-first UI primitives reused across Qrew workspaces and reference screens. Import from `@/components/ui` (barrel: [index.ts](index.ts)).

## Token Rule (Enforced by `src/lib/__tests__/design-token-scales.test.ts`)

- Use **only** Tier 2 semantic color/radius/shadow tokens (`src/theme`) and static scale tokens (`src/styles/tokens.css`) for:
  - **Spacing** (`padding`, `margin`, `gap`): `--space-*` (`0` allowed)
  - **Typography** (`font-size`, `line-height`, `font-weight`): `--type-*`, `--weight-*`, `--leading-none`
  - **Layering** (`z-index`): `--z-*`
  - **Control & icon sizing** (`height`): `--control-h-*`, `--icon-*`
  - **Motion** (`transition`, `transition-duration`): `--motion-duration-*`, `--motion-ease-*`
- Do **not** hardcode raw `px`, `rem`, or `ms` values for any of the properties above (`0` and `1px` borders are the only exceptions).
- Never use legacy `--color-*`, `--panel-accent*`, or `[data-theme="dark"]` selectors; dark mode is governed via `html[data-mode="dark"]` and `src/theme`.

## Primitives Inventory

| Primitive(s) | File | When to use |
| :--- | :--- | :--- |
| `Alert` | [alert.tsx](alert.tsx) | Inline status banners (`info`, `success`, `warning`, `danger`) and recoverable error states with optional retry actions. |
| `Avatar` | [avatar.tsx](avatar.tsx) | User/member initials or photo avatars with optional presence dot (`online`, `away`, `busy`). |
| `Badge` | [badge.tsx](badge.tsx) | Compact semantic pills (`neutral`, `accent`, `success`, `warning`, `danger`, `info`, `mono`) with optional dot. |
| `StatusBadge`, `RoleBadge`, `ActionBadge`, `BlankTitledPage` | [Badges.tsx](Badges.tsx) | Domain badges for subscription/account states, scoped roles, audit actions, and minimal headers (thin wrapper around `PageHeader`). |
| `Button` | [button.tsx](button.tsx) | Primary/secondary/outline/ghost/danger/danger-soft buttons across `sm`, `md`, `lg`, icon-only, and async loading states. |
| `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter` | [card.tsx](card.tsx) | Elevated surface containers for grouped details, policies, and structured sections. |
| `Checkbox` | [checkbox.tsx](checkbox.tsx) | Accessible binary form selection with label and optional helper description. |
| `ConfirmDialog` | [confirm-dialog.tsx](confirm-dialog.tsx) | Confirmation dialog built on `Modal` with default/danger variants, safe Cancel focus, async loading, and optional `"Don't ask again"` toggle. |
| `DescriptionList` | [description-list.tsx](description-list.tsx) | Responsive `<dl>` key-value metadata grid (`columns` or `minItemWidth`, `plain`/`bordered`). |
| `DataTable` | [DataTable.tsx](DataTable.tsx) | The one list table: search, sorting, column show/hide, per-column tools, and filtering by clicking a cell. Rules below. A column takes `align: "right"` for numbers and `noWrap` for dates and short codes. |
| `Drawer` | [drawer.tsx](drawer.tsx) | Slide-over side panel (`left` or `right`) with Escape dismissal, backdrop click close, and entry/exit transitions. `size="lg"` for content with a table. |
| `DropdownMenu` | [dropdown-menu.tsx](dropdown-menu.tsx) | Keyboard-accessible contextual action menu portaled to `document.body` with viewport collision positioning, separators, and destructive items. |
| `EmptyState` | [empty-state.tsx](empty-state.tsx) | Centered empty-list state with configurable `icon`, `title`, `description`, `action`, `variant` (`plain`/`dashed`/`card`), and `size`. |
| `Grid` | [grid.tsx](grid.tsx) | Responsive CSS grid (`columns` `1`–`4` or `{ base, sm, md, lg }`, or clamped fluid `minItemWidth` with `auto-fit`/`auto-fill`). |
| `QrewIcon` | [Icons.tsx](Icons.tsx) | Workspace and action SVG icon set keyed by `IconName`. |
| `Input` | [input.tsx](input.tsx) | Text input field with label pairing, required marker, left icon, right slot, hint, and inline validation error. |
| `Modal` | [modal.tsx](modal.tsx) | Accessible modal built on native `<dialog>` (`showModal()`) with dimmed/blurred backdrop, pinned header/footer, scrollable middle body, and `@starting-style` transitions. Closes when its route is hidden by Next (`cacheComponents` keeps left pages mounted) and counts as dismissed on return; `onClosed` runs once it has left the screen (print after it). |
| `PageHeader` | [page-header.tsx](page-header.tsx) | Semantic `<header>` with `<h1>`, optional `breadcrumbs` / `backLink`, `badge`, `description`, and responsive `actions`. |
| `Section` | [section.tsx](section.tsx) | Semantic `<section aria-labelledby>` grouping a titled block (`plain` or `surface` framed) with `badge`, `description`, and `actions`. |
| `SegmentedPills` | [SegmentedPills.tsx](SegmentedPills.tsx) | Accessible `tablist` switcher with animated selection glider for mutually exclusive view or filter pills. One row; it scrolls inside its track when it does not fit. |
| `Select` | [select.tsx](select.tsx) | Styled native select dropdown with label, hint, and validation state. |
| `Separator` | [separator.tsx](separator.tsx) | Horizontal (with optional centered label) or vertical hairline divider. |
| `Skeleton` | [skeleton.tsx](skeleton.tsx) | Shimmering loading placeholders (`text`, `rect`, `circle`). |
| `Stack` | [stack.tsx](stack.tsx) | Vertical/horizontal flex layout with `--space-*` `gap`, `align`, `justify`, `wrap`, and semantic `as` tag. |
| `StatCard` | [stat-card.tsx](stat-card.tsx) | KPI summary card with label, metric value, directional delta, and optional icon/hint. |
| `Switch` | [switch.tsx](switch.tsx) | Accessible `role="switch"` toggle control with optional label and description. |
| `Tabs` | [tabs.tsx](tabs.tsx) | Keyboard-navigable horizontal tab bar with count badges and disabled states. |
| `Textarea` | [textarea.tsx](textarea.tsx) | Multiline form input with label, hint, and validation error support. |
| `Toolbar` | [toolbar.tsx](toolbar.tsx) | Responsive `start`/`end` bar (`plain`/`surface`/`attached`) for search, filters, counts, and actions. |
| `Tooltip` | [tooltip.tsx](tooltip.tsx) | Hover/focus contextual tooltip positioned cleanly on `top` or `bottom`. |

> **Page container:** There is no separate `PageContent` primitive because `AppShell` ([AppShell.module.css](../shell/AppShell.module.css)) already owns the outer `--content-max-width` and responsive padding for all workspace routes; screens compose vertical page rhythm inside it with `<Stack gap="6">`.

## DataTable: who sorts and filters

| The list | Use | What the tools cover |
| :--- | :--- | :--- |
| All rows are loaded | nothing extra; `sortable`, `filterable` on the column | every row, in the browser, with no request |
| Paged, and the endpoint sorts or filters | `server={list.server}` with [`useServerTable`](use-server-table.ts) | the whole list |
| Paged, and the endpoint can't | `pageOnly` | this page, and the table says so |

- **`useServerTable(spec)`** holds page, search, sort and filters, and returns to page 1 on any change. Send `list.query` to the endpoint. The `spec` maps a column key to the endpoint's sort key and to its query parameters; a column that is missing there offers no tool, whatever `sortable` or `filterable` says. Keep the spec next to the columns and outside the component (or in `useMemo`).
- A control outside the table that filters the same thing (status pills, a select) shares the state through `list.filterValue(key)` and `list.setFilter(key, ...)`, so it always agrees with the chip.
- Filters that live only outside the table (dates, a currency): pass `hasOtherFilters` and reset them in `onResetFilters`, so "no match" offers "Clear all".
- Pass a failed request as `error`, and keep the table mounted while loading: search text and chips must survive both.
- **`cellFilter(row)`** makes a cell filterable: `{ value, label }`, or `null` when it is empty. Use it for values that repeat, never for numbers or names that are unique to a row. One cell has one value: split a column that shows two.
- Clicking the text filters, and clicking the same value again clears it. Links, buttons, badges and clickable rows keep their own click; the small button at the cell's edge filters there and with the keyboard. Selecting text never filters.

## Adding New Primitives

- Co-locate new shared primitives under `src/components/ui/`, export them from [index.ts](index.ts), place styles in `src/styles/ui-primitives.css` or a co-located `*.module.css` next to the component, follow `.agents/rules/ui-design-standards.md`, and run `pnpm test` so `design-token-scales.test.ts` verifies zero raw-value violations.
- **Smooth Size Transitions:** `tokens.css` opts `:root` into `interpolate-size: allow-keywords`. Primitives that change `width`, `max-width`, `height`, or `block-size` across states should transition those dimension properties with `--motion-duration-base` / `--motion-duration-overlay` and disable them inside `@media (prefers-reduced-motion: reduce)`.
- **Uniform Borders:** Never use thick or colored left-border accent bars (`border-left: 3px solid ...`) on components; use uniform 1px borders and surface tints (`--accent-subtle`, `--accent-border`).
