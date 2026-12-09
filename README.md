# Qrew — Multi-Tenant Access Control Platform

Next.js App Router + TypeScript application for **Qrew**, a hierarchical multi-tenant B2B SaaS platform (`Platform → Tenant → Office → Department → Member`) with client-persisted demo state and a governed per-tenant Theme Package system.

## Architecture & Hierarchy

```text
Platform → Tenant → Office → Department → Member
```

| Level | Owns | Key Workspaces |
|---|---|---|
| **Platform / Super Admin** | Tenants (CRUD, suspend, restore, delete), platform access, permission catalog, platform settings, per-tenant Theme Packages | `/platform/*`, `/super-admin/*` |
| **Tenant / Tenant Super Admin** | Branch offices (CRUD), tenant member pool, tenant roles, company profile, domain & plan settings | `/tenant/[tenantSlug]/*`, `/tenant-super-admin/[tenantSlug]/*` |
| **Office / Office Admin / Office Config** | Branch dashboard, invoice template studio (DAG formula engine + file details grid), role permissions, staff management | `/office/[tenantSlug]/[officeSlug]/*`, `/office-admin/...`, `/office-config/...` |
| **Department** | Department KPIs, staff roster, operational task queue | `/department/[deptId]/*` |
| **Member** | Personal schedule, assigned duties, shift details, team contacts, activity feed | `/member/[userId]/*` |
| **UI Components** | Interactive component showcase & filterable/resizable expense data table | `/ui-components/*` |
| **Profile** | Personal profile details, 2FA/security settings, and tenant-bounded Appearance customization | `/profile` |

## Folder Structure

```text
src/
  app/                 Next.js App Router layouts, landing pages, and workspace routes
  components/          AppShell, Sidebar, Topbar, PersonaModal, providers, ThemeCustomizer, shared UI
  features/            Feature modules per workspace (platform, super-admin, tenant, office-config, etc.)
  lib/                 DataStore (localStorage), seed data, routes, workspace config, theme governance, DAG engine
  styles/              Design token bridge, shell, component, and workspace CSS
  theme/               Portable 3-tier OKLCH theme engine, zero-FOUC head script, entitlements, Vitest suite
public/
  assets/              Logos and static brand assets
```

## Theme Governance Model

- **Zero-FOUC Engine (`src/theme/`)**: Deterministic light/dark Tier 2 semantic token generation, blocking `<head>` prepaint script, and `html[data-mode="dark"]` switching.
- **Super Admin Theme Settings (`/super-admin/theme-settings`)**: Builds isolated **Theme Packages** per tenant (bundled presets, custom presets, default mode/density, route rules, and checkbox feature permissions).
- **Personal Appearance (`/profile?tab=appearance`)**: Lets individual users customize their personal appearance within the boundaries of their active tenant's Theme Package.

## Getting Started

Prerequisites: Node.js `>= 20` and `pnpm` (`12.21.0`).

```bash
# Install dependencies
pnpm install

# Start development server (http://localhost:3000)
pnpm dev

# Run unit tests (Vitest)
pnpm test

# Run linter & type check
pnpm lint
pnpm exec tsc --noEmit

# Production build
pnpm build
```

## Demo State & Testing

- Demo data is seeded in `src/lib/seed-data.ts` and persisted in browser `localStorage` under `qrew_platform_state_v5`.
- Use **Profile menu → Reset Demo Data** in the topbar (or clear storage) to restore the initial seed state.
- Use **Switch Persona** on the landing page (controlled by `NEXT_PUBLIC_ENABLE_DEMO_PERSONAS`) to jump directly into Platform, Super Admin, Tenant, Office Config, Department, or Member roles.
