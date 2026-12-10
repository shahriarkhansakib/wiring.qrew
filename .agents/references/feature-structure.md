# Feature folder structure

How code under `src/features/` is laid out, and which rules CI checks. Today's folders are mostly
flat lists of large files; each screen reaches this shape in its own refactor issue (`refactor-screen`
skill).

## Target layout

```
src/features/<feature>/
├── AGENTS.md          # What, How, Why, Data (required; CLAUDE.md is generated next to it)
├── <Screen>View.tsx   # one per screen; reads data, composes components
├── components/        # parts of the screens: tables, panels, modals
│   └── Foo.module.css # only CSS that is specific to this component
├── hooks/             # screen state and behaviour (data hooks live in `src/api`)
├── lib/               # pure feature logic
├── __tests__/         # happy paths, edge cases, error cases
└── index.ts           # optional: the only thing other features may import
```

Add a sub-folder when there is something to put in it.

## A real example: `src/features/qrewflow/`

`QrewFlowView.tsx` is the screen, `components/` holds the canvas, nodes, edges and preview modal,
`lib/workflow.ts` the pure logic and `types/` the shapes. It still has gaps this layout closes: a
view over the size budget and a global stylesheet instead of CSS Modules.

For the data side, copy Platform → Plans & Entitlements (`src/features/platform/`): it reads and
writes only through `src/api` hooks and shows its loading, empty and error states.

## Rules

| Rule | Checked by | Why |
| --- | --- | --- |
| Every direct child of `src/features/` has an `AGENTS.md` with `## What`, `## How`, `## Why`, `## Data`. | `pnpm agents:check` | People and agents learn a folder without reading all of it. `## Data` is the backend team's spec: endpoints and contract files, or "old store (not migrated)". |
| A file over 400 lines (`.ts`, `.tsx`) or 600 (`.css`) has an entry in `file-size-exceptions.json` with `ceiling`, `reason` and `issue`. | `pnpm check:size` | Small files can be reviewed and changed safely. There is no hard limit: a person judges the reason. |
| A feature imports another feature only through its `index.ts`. | `pnpm lint` (`qrew/import-boundaries`) | Internals can change without breaking other screens. |
| `src/lib` imports nothing from `src/features` or `src/components`; `src/components/ui` nothing from `src/features`. | same | Shared code stays reusable and free of cycles. |
| Features import nothing from `src/mocks`. | same | `getMockDb()` is the shared store: a way round the data-layer rule. |
| No new file in `src/styles/`, no new `@import` in `src/app/globals.css`, and no new plain `*.css` file under `src/features/` or `src/components/`. | `pnpm lint:css` | Global and unscoped CSS ships or leaks across pages and nobody knows what is safe to delete. |
| `fetch` is called only in `src/api/client.ts` (tests exempt). | `pnpm lint` | Every response is checked against its contract. |
| Custom properties are defined only in `src/styles/tokens.css` and `src/theme`; `var()` names a known token. A value specific to a component is `--local-*`: defined in its CSS Module, or set from JSX. | `pnpm lint:css`; `pnpm lint` allows only `--local-*` keys in `style` | A mistyped token or a one-off token fails instead of silently rendering nothing. `--local-*` names themselves are not checked, so review does. |
| Screens are built from `@/components/ui` primitives (`Stack`, `Grid`, `PageHeader`, `Toolbar`, `Section`, `DescriptionList`, `EmptyState`, plus controls and surfaces; `AppShell` owns outer page width/padding) and tokens; remaining screen CSS is a CSS Module next to its component. | `pnpm lint`, `pnpm lint:css` (including blocking new plain `*.css` under `src/features/` and `src/components/`) | Scoped class names, deleted together with the component. |

## Size exceptions

- `ceiling` is the line count rounded up to the next 50, so a small fix does not fail CI.
- `pnpm check:size --write` resets every ceiling to the current count, removes entries no longer
  needed and adds missing ones with an empty `reason` and no `issue`; fill both in by hand. It keeps
  the reasons already written.
- A renamed file loses its entry: move the old `reason` and `issue` to the new path.
- A new entry or a raised ceiling is explained in the PR.

## Baselines

Existing boundary violations are in `eslint-suppressions.json`, existing token violations in
`stylelint-baseline.json`. They only go down: after fixing one, run `pnpm lint:prune` or
`pnpm lint:css:baseline`. Never add to a baseline by hand.
