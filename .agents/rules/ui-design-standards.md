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
  - **No colored/highlighted left borders** (`border-left: 3px solid ...`) on nav items, cards, toasts, tabs, or rows anywhere in the UI; use uniform borders (`1px solid var(--border-*)` / `--accent-border`) and clean surface tints instead.
- **Pre-Flight Check**: Before creating or updating any UI, identify the target persona/workspace, prioritize ergonomics and keyboard/touch clarity, and check the layout at these widths. Laptops and desktop monitors come first:

  | Checked width | Device | Daily screens | Builder and setup screens |
  |---|---|---|---|
  | `360px` | phone | usable | open and read without breaking; editing not promised |
  | `768px` | tablet | usable | same as phone |
  | `1366px`, `1440px`, `1920px` | laptop, monitor | full quality | full quality (supported from `1024px` up) |

- **What Blocks a Launch**:
  - At `1366px`, `1440px` and `1920px`: anything **broken** (a task can't be finished, a value is wrong or cut off, text can't be read) or **unprofessional** (visibly broken styling, such as browser-default buttons).
  - At `360px` and `768px`: only broken things. Swiping a list table sideways is not broken.
  - Light and dark both count. Small spacing differences never block.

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

## 3. Scales (`src/styles/tokens.css` & `src/lib/breakpoints.ts`)

Colour, radius, and shadow tokens come dynamically from `src/theme`. All structural scales live statically in `:root` in `src/styles/tokens.css`, stay identical across presets and in light and dark modes, and must not be duplicated with raw `px`, `rem`, `ms`, or `z-index` literals in primitives or components (`0` and `1px` hairlines excepted):

- **Spacing** (4px base with 2px, 6px, and 10px half steps):
  - `--space-0` (`0`), `--space-0-5` (`2px`), `--space-1` (`4px`), `--space-1-5` (`6px`), `--space-2` (`8px`), `--space-2-5` (`10px`), `--space-3` (`12px`), `--space-4` (`16px`), `--space-5` (`20px`), `--space-6` (`24px`), `--space-8` (`32px`), `--space-10` (`40px`), `--space-12` (`48px`), `--space-16` (`64px`).
  - Snap legacy odd spacings (`3px`, `5px`, `7px`, `14px`, `18px`) to the nearest step (`--space-1`, `--space-1-5`, `--space-2`, `--space-3`/`--space-4`, `--space-4`/`--space-5`).
- **Typography Roles, Weights & Leading**:
  - Weights & leading: `--weight-regular` (`400`), `--weight-medium` (`500`), `--weight-semibold` (`600`), `--weight-bold` (`700`), `--leading-none` (`1`, for badges and icons).
  - Role tokens (`-size`, `-lh`, `-weight`, `-tracking`):
    - `--type-label-*` (`11px / 1.2`, semibold, `0.06em`) — replaces `10px`, `11px`, `11.5px`
    - `--type-sm-*` (`12.5px / 1.45`, regular) — replaces `12px`, `12.5px`
    - `--type-table-*` (`13px / 1.4`, regular) — replaces `13px`, `13.5px` (dense table cells, controls, badges)
    - `--type-body-*` (`14px / 1.5`, regular) — replaces `14px`, `14.5px`
    - `--type-h3-*` (`15px / 1.4`, semibold) — replaces `15px`
    - `--type-h2-*` (`18px / 1.35`, semibold) — replaces `16px`, `18px`
    - `--type-h1-*` (`22px / 1.25`, semibold) — replaces `20px`, `22px`, `24px`
    - `--type-display-*` (`28px / 1.2`, bold) — replaces `28px+`
    - `--type-mono-*` (`12.5px / 1.4`, regular) — monospace IDs, formulas, timestamps, tokens
- **Layers (Z-Index)**:
  - `--z-raised` (`10`), `--z-sticky` (`100`), `--z-dropdown` (`1000`), `--z-drawer` (`1100`), `--z-modal` (`1200`), `--z-popover` (`1300`), `--z-toast` (`1400`), `--z-tooltip` (`1500`).
- **Control Heights & Icon Sizes**:
  - Controls: `--control-h-sm` (`28px`), `--control-h-md` (`32px`), `--control-h-lg` (`40px`). Under `@media (pointer: coarse)`, all three elevate automatically to `44px`.
  - Icons: `--icon-sm` (`14px`), `--icon-md` (`16px`), `--icon-lg` (`20px`).
- **Motion**:
  - Durations: `--motion-duration-fast` (`120ms`), `--motion-duration-base` (`200ms`), `--motion-duration-slow` (`280ms`), with overlay/popover tokens (`--motion-duration-overlay`, `--motion-duration-popover`) bridged to them. Under `@media (prefers-reduced-motion: reduce)`, all `--motion-duration-*` tokens drop to `0.01ms`.
  - Easing: `--motion-ease-standard` (`cubic-bezier(0.2, 0, 0, 1)`), `--motion-ease-emphasized` (`cubic-bezier(0.16, 1, 0.3, 1)`), with `--motion-ease-overlay` bridged to `--motion-ease-emphasized`.
- **Breakpoints**:
  - CSS variables cannot be used inside `@media`, so JS/TS consumers import `BREAKPOINTS` (`sm: 640`, `md: 1024`, `lg: 1440`) and `MEDIA_QUERIES` from `src/lib/breakpoints.ts`, matching Section 5 below.
  - In CSS, only `max-width: 639px | 1023px | 1439px` and `min-width: 640px | 1024px | 1440px` are allowed (`pnpm lint:css` fails on any other value and on range syntax such as `width < 700px`).

---

## 4. Typography, Spacing & Layout Rhythm

- **Font Stacks**: System UI sans-serif (`var(--font-sans)`) for UI copy and monospace (`var(--font-mono)`) for IDs, tokens, formulas, timestamps, and tabular numbers.
- **Weight Discipline**: Primarily `--weight-regular` (`400`), `--weight-medium` (`500`), and `--weight-semibold` (`600`), reserving `--weight-bold` (`700`) sparingly for high-density KPI numbers or key table headers.
- **Spacing & Flex Safety**:
  - Maintain consistent `4px` / `8px` spacing increments using `--space-*` tokens and prefer parent `gap` over child margin chains.
  - Any flex/grid child containing truncating text (`text-overflow: ellipsis`) **must** set `min-width: 0` on its flex parent/item.
  - Avoid unnecessary `!important` overrides; manage specificity via clean CSS structure and `@layer base` resets (`src/theme/styles/reset.css`).

---

## 5. Universal Responsiveness

Every page, table, modal, drawer, and control bar must hold at the widths checked in Section 1:
- **Breakpoints**: Mobile (`< 640px`), Tablet (`640px – 1023px`), Desktop (`1024px – 1439px`), Wide (`>= 1440px`). No others.
- **Sidebar**: a drawer below `1024px`. The shell still switches at `768px`; that change comes separately.
- **Fluid Containers**: Never lock layout containers to rigid pixel widths that overflow narrow screens; use `width: 100%`, `max-width`, percentages, and `flex-wrap`. Enforce `box-sizing: border-box`.
- **List Tables on Phones** (below `640px`): each row becomes a stacked card, with the first column as its title, the other columns as label and value, and row actions always visible; a column can be marked hidden on phones. This is built once in `DataTable`, never per screen. **`DataTable` does not do this yet**: it is planned after launch, and until then lists scroll sideways in their own container.
- **Wide Canvases**: Line-item grids, ledgers and statements, and the template builder keep horizontal scrolling inside their own container (`overflow-x: auto`), at every width. The page itself never scrolls sideways.
- **Modals & Overlays**: Keep dialogs bounded to `width: 90vw` (with appropriate `max-width`), `max-height: 90vh`, and `overflow-y: auto`, stacking multi-column form rows cleanly on mobile.
- **Touch Targets**: Keep interactive controls (`button`, toggles, selects) at least `36px–44px` on mobile / coarse-pointer devices.

---

### Standard list page

In this order: `PageHeader` (title, description, main button), optional number cards, optional tabs, one filter row, table.
- **Filter row**: search on the left (about `320px`), filters beside it, Sort and Columns on the right. It wraps on narrow screens.
- Build it with the existing `PageHeader` and `Toolbar`; there is no separate page component.
- The shell alone sets page width and outer padding. A screen doesn't set its own `max-width` or page padding.

### Sharing components

- If `src/components/ui` already covers it, use it from the first time. `pnpm lint` fails on a hand-made table, dialog, tab list, menu or switch outside that folder. Every list uses the one `DataTable`.
- Two copies of any other pattern are fine. Whoever needs a third moves it to `src/components/ui` and switches all three in the same PR.
- A shared component gets a new option only when two real screens need it now.
- Old copies are replaced when their screen is touched, not in a sweep.

---

## 6. Interactive States & Accessibility

- **Full State Coverage**: Define clear **Rest**, **Hover**, **Active**, **Focus-Visible**, **Disabled** (`opacity: 0.5; cursor: not-allowed;`), and **Feedback** (loading, empty, inline error) states for interactive elements.
- **Contrast & Semantics**:
  - Maintain WCAG AA contrast (`>= 4.5:1` for body text and `--text-on-accent`; `>= 3:1` for large text, borders, and UI icons).
  - Use semantic HTML (`<button>` for actions, `<a>`/`<Link>` for navigation, proper landmarks) and pair icon-only buttons with centered SVG alignment (`display: inline-flex; align-items: center; justify-content: center;`) plus `aria-label` / `title`.
- **Keyboard & Motion**:
  - Ensure `Tab` / `Shift+Tab`, `Enter` / `Space` activation, and `Escape` dismissal for modals, popovers, and menus.
  - Never suppress focus rings without providing a clear `:focus-visible` ring (`--focus-ring`).
  - Respect `@media (prefers-reduced-motion: reduce)`.

---

## 7. Web Platform Reference Guides

- For standard techniques (accessible forms and error messages, dialogs and popovers, menus, modern CSS layout, safe rendering of user content), use the `web-standards` skill to open the matching guide in `.agents/references/web-standards/`.
- This rulebook, the `src/theme` tokens and the primitives in `src/components/ui/` take precedence over those guides. Never add a dependency because a guide mentions one.
