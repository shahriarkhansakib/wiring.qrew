---
trigger: always_on
description: "Unified UI/UX design, semantic theme token, responsiveness, and accessibility standards for Qrew."
---

# Qrew Unified UI/UX Design Standards

> Consolidated baseline rulebook aligned with the `src/theme` unified token architecture and Next.js App Router codebase. Intended as a living specification to be revisited and expanded as the design system matures.

---

## 1. Core Design Philosophy

- **Distinctive B2B SaaS Identity**: Warm, crisp, high-clarity enterprise interface tailored for dense multi-tenant workflows (`Platform → Tenant → Office → Department → Member`).
- **Anti-AI Tropes Mandate**:
  - No gratuitous purple/blue neon gradients, unprompted glassmorphism, or decorative glowing orbs.
  - No repetitive card-grid clutter when compact tables, trees, or structured lists communicate better.
  - Every badge, icon, border, and surface tint must serve an explicit functional purpose.
- **Pre-Flight Check**: Before creating or updating any UI, identify the target persona/workspace, prioritize ergonomics and keyboard/touch clarity, and verify layout behavior from `360px` mobile to ultra-wide desktop (`>= 1440px`).

---

## 2. Unified Theme & Token System (`src/theme`)

All component and workspace styles **must** integrate cleanly with the governed `src/theme` token engine (see `src/theme/AGENTS.md` for engine boundaries):

- **Use Tier 2 Semantic Tokens Only** — never introduce legacy `--color-*` or `--panel-accent*` variables, and avoid hardcoded hex colors where a semantic token applies:
  - **Surfaces**: `--bg-canvas`, `--bg-surface`, `--bg-surface-hover`, `--bg-surface-active`, `--bg-elevated`, `--bg-subtle`, `--bg-overlay`
  - **Text**: `--text-primary`, `--text-secondary`, `--text-muted`, `--text-link`, `--text-on-accent` (use `--text-link` for accent-colored text/icons on surfaces or `--accent-subtle` tints; reserve `--accent-default` for solid accent fills paired with `--text-on-accent`)
  - **Borders & Focus**: `--border-subtle`, `--border-default`, `--border-strong`, `--focus-ring`
  - **Accent**: `--accent-default`, `--accent-hover`, `--accent-active`, `--accent-subtle`, `--accent-border`
  - **Status**: `--status-success*`, `--status-warning*`, `--status-danger*`, `--status-info*` (`-bg`, `-border`, `-text`)
  - **Elevation, Shape & Scrollbars**: `--radius-sm`, `--radius-md`, `--radius-lg`, `--radius-xs`, `--radius-full`, `--shadow-xs`, `--shadow-sm`, `--shadow-md`, `--shadow-lg`, `--scrollbar-track`, `--scrollbar-thumb`
- **Dark Mode Selectors**:
  - Always scope dark-mode overrides to `html[data-mode="dark"]`.
  - **Never** use `[data-theme="dark"]` (legacy static wireframe attribute).
- **Default Workspace Palette Governance**:
  - Default workspace brand accents—Platform/Super Admin Blue (`#2563EB`), Tenant Violet (`#7C3AED`), Office/Department/Member/UI Components Teal (`#0F766E`), Office Admin Orange (`#EA580C`), and Office Config Plum (`#78618A`)—are governed via presets and rules in `src/lib/theme-config.ts` and per-tenant Theme Packages in `src/lib/theme-governance.ts`, never hardcoded in component CSS.
- **CSS Mixing & Transitions**:
  - Prefer `color-mix(in oklab, ...)` over `in oklch` when blending near-neutral colors to avoid powerless-hue shifts.
  - Never add global `* { transition: color ..., background-color ... }`; atomic theme swaps are managed via `html[data-theme-switching="true"]`.

---

## 3. Typography, Spacing & Layout Rhythm

- **Font Stacks**: System UI sans-serif (`var(--font-sans)`) for UI copy and monospace (`var(--font-mono)`) for IDs, tokens, formulas, timestamps, and tabular numbers.
- **Weight Discipline**: Primarily Regular (`400`), Medium (`500`), and Semi-Bold (`600`), reserving `700` sparingly for high-density KPI numbers or key table headers.
- **Spacing & Flex Safety**:
  - Maintain consistent `4px` / `8px` spacing increments and prefer parent `gap` over child margin chains.
  - Any flex/grid child containing truncating text (`text-overflow: ellipsis`) **must** set `min-width: 0` on its flex parent/item.
  - Avoid unnecessary `!important` overrides; manage specificity via clean CSS structure and `@layer base` resets (`src/theme/styles/reset.css`).

---

## 4. Universal Responsiveness

Every page, table, modal, drawer, and control bar must adapt cleanly across viewports:
- **Breakpoints**: Mobile (`< 640px`), Tablet (`640px – 1023px`), Desktop (`1024px – 1439px`), Wide (`>= 1440px`).
- **Fluid Containers**: Never lock layout containers to rigid pixel widths that overflow narrow screens; use `width: 100%`, `max-width`, percentages, and `flex-wrap`. Enforce `box-sizing: border-box`.
- **Tables & Wide Canvases**: Wrap wide data tables and studio grids in horizontal scroll containers (`overflow-x: auto; -webkit-overflow-scrolling: touch;`) so the viewport never scrolls horizontally.
- **Modals & Overlays**: Keep dialogs bounded to `width: 90vw` (with appropriate `max-width`), `max-height: 90vh`, and `overflow-y: auto`, stacking multi-column form rows cleanly on mobile.
- **Touch Targets**: Keep interactive controls (`button`, toggles, selects) at least `36px–44px` on mobile / coarse-pointer devices.

---

## 5. Interactive States & Accessibility

- **Full State Coverage**: Define clear **Rest**, **Hover**, **Active**, **Focus-Visible**, **Disabled** (`opacity: 0.5; cursor: not-allowed;`), and **Feedback** (loading, empty, inline error) states for interactive elements.
- **Contrast & Semantics**:
  - Maintain WCAG AA contrast (`>= 4.5:1` for body text and `--text-on-accent`; `>= 3:1` for large text, borders, and UI icons).
  - Use semantic HTML (`<button>` for actions, `<a>`/`<Link>` for navigation, proper landmarks) and pair icon-only buttons with centered SVG alignment (`display: inline-flex; align-items: center; justify-content: center;`) plus `aria-label` / `title`.
- **Keyboard & Motion**:
  - Ensure `Tab` / `Shift+Tab`, `Enter` / `Space` activation, and `Escape` dismissal for modals, popovers, and menus.
  - Never suppress focus rings without providing a clear `:focus-visible` ring (`--focus-ring`).
  - Respect `@media (prefers-reduced-motion: reduce)`.

---

## 6. Web Platform Reference Guides

- For standard techniques (accessible forms and error messages, dialogs and popovers, menus, modern CSS layout, safe rendering of user content), use the `web-standards` skill to open the matching guide in `.agents/references/web-standards/`.
- This rulebook, the `src/theme` tokens and the primitives in `src/components/ui/` take precedence over those guides. Never add a dependency because a guide mentions one.
