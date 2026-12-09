# QrewFlow (workflow builder) (`src/features/qrewflow/`)

## What
Opened from Office Config (`workflows` or `qrewflow` view) as `QrewFlowView`.

## How
`components/` (canvas, nodes, edges, preview), `lib/workflow.ts`, `types/`. The only feature styled with Tailwind (`qrewflow.css`).

## Why
Lets an office draw its own states and transitions.

## Data
Its own `localStorage` key `qrewflow-workspace-v1`; no `DataStore` and no API yet. It is not scoped to a tenant or office.
