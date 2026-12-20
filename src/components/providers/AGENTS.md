# Providers (`src/components/providers/`)

## What
Client-side React context providers wrapping the application shell (`AccessProvider`, `ApiProvider`, `QrewThemeProvider`, `ShellLayoutProvider`, `StoreProvider`, `TermsProvider`, `UiFeedbackProvider`).

## How
- **`TermsProvider.tsx`:** Resolves effective structure words (`Tenant`/`Office`/`Member`) and module labels for the active workspace and provides them via `TermsContext` (`useTerms()`, `useModuleLabel()`, `useEffectiveLabels()`):
  - **Platform, Super Admin, Account Hub, Landing, and Docs workspaces:** Never fetch tenant/office label endpoints; always return canonical `DEFAULT_TERMS` and `MODULE_LABEL_DEFAULTS`.
  - **Tenant workspaces (`tenant`, `tenant-super-admin`):** Fetch `GET /api/v1/tenants/{tenantId}/labels` (`useTenantInterfaceLabels`) in both `mock` and `http` modes and apply the tenant's `terms` and `labels`.
  - **Office workspaces (`office`, `office-admin`, `office-config`, `department`, `member`):** Fetch `GET /api/v1/tenants/{tenantId}/offices/{officeId}/labels` (`useOfficeEffectiveLabels`) in both `mock` and `http` modes and apply the office's own `labels` (no tenant label inheritance) and the tenant's `terms`.
  - **Failure fallback:** Any failed or pending labels request falls back to `DEFAULT_EFFECTIVE_LABELS_CONTEXT` without breaking the shell.

## Why
Keeps platform interfaces canonical while letting tenant and office interfaces reflect per-tenant structure words and per-interface module labels from Qrew's API.

## Data
Backed by `src/contracts/qrew1/module-config.ts` (`TenantInterfaceLabelsDtoSchema`, `EffectiveOfficeLabelsDtoSchema`) via `useTenantInterfaceLabels` and `useOfficeEffectiveLabels` in `src/api/hooks/module-config.ts`.
