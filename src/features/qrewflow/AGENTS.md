# QrewFlow (workflow builder) (`src/features/qrewflow/`)

## What
Opened from Office Config (`workflows` or `qrewflow` view) as `QrewFlowView` (exported via `src/features/qrewflow/index.ts`).

## How
`components/` (canvas, nodes, edges, context menus, file explorer, preview modal, workflows table), `lib/workflow.ts`, `lib/edge-geometry.ts`, `lib/mappers.ts`, and `types/`. Styled with CSS Modules (`*.module.css`) using Tier 2 semantic tokens (`src/theme`) and scale tokens (`src/styles/tokens.css`), plus Tailwind utilities.

## Why
Lets an office draw, validate, preview, and publish its own workflow states and transitions.

## Data
Reads and writes through `src/api` hooks (`useOfficeWorkflows` and workflow mutation hooks) backed by `/api/v1/offices/{officeId}/workflows` endpoints and `src/contracts/proposed/workflows.ts` (MSW mocks in `src/mocks/`). Published `WorkflowVersionDto` snapshots are immutable, and workflow files are pinned to `workflowVersionId`.
