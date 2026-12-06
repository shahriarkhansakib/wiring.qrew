# UI Primitives (`src/components/ui/`)

Shared, presentation-first UI primitives reused across Qrew workspaces and reference screens.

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

| Primitive | File | When to use |
| :--- | :--- | :--- |
| `StatusBadge` | [Badges.tsx](Badges.tsx) | Display tenant, office, or subscription lifecycle status (`Active`, `Trial`, `Pending`, `Expired`, `Suspended`, `Cancelled`). |
| `RoleBadge` | [Badges.tsx](Badges.tsx) | Render scoped role tags (`platform`, `tenant`, `office`) with optional category swatch dot. |
| `ActionBadge` | [Badges.tsx](Badges.tsx) | Highlight audit log action verbs (`CREATE`, `UPDATE`, `STATUS`, `DELETE`). |
| `EmptyState` | [Badges.tsx](Badges.tsx) | Standard empty-list placeholder with icon, title, explanation, and optional primary recovery action. |
| `BlankTitledPage` | [Badges.tsx](Badges.tsx) | Minimal page-header frame for empty or work-in-progress workspace routes. |
| `QrewIcon` | [Icons.tsx](Icons.tsx) | Workspace and action SVG icon set keyed by `IconName`; pass standard icon sizes or inherit default stroke sizing. |
| `SegmentedPills` | [SegmentedPills.tsx](SegmentedPills.tsx) | Accessible `tablist` switcher with animated selection glider for mutually exclusive view or filter pills. |

## Adding New Primitives

- Co-locate new shared primitives under `src/components/ui/` (and shared stylesheet rules in `src/styles/ui-primitives.css` if added), follow `.agents/rules/ui-design-standards.md`, and run `pnpm test` so the static raw-value scanner verifies compliance.
