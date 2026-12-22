# API client (`src/api/`)

How screens read and write data: typed endpoint functions over `fetch('/api/v1/...')`,
wrapped in TanStack Query hooks. These hooks are what stays unchanged when the prototype moves
to qrew1: switching `NEXT_PUBLIC_API_MODE` from `mock` to `hybrid` (for vertical slices via
`NEXT_PUBLIC_HTTP_PASSTHROUGH`) or `http` changes the backend, not the screens.

## Rules

- **Screens use hooks only** (`useTenants()`, `useTenantOffices()`, `useSubscriptionPlans()`,
  `usePlanTenants()`, `useCreatePlan()` / `useUpdatePlan()` / `useDeletePlan()` /
  `useResetPlans()`, `useAccessSnapshot()`, ...), imported from `@/api`.
  A migrated screen imports nothing from `src/lib/data-store.ts`, `src/lib/seed-data.ts`, `StoreProvider` or `fetch`.
- **Every response is parsed** with its contract schema from `src/contracts/`: `apiFetch` requires
  `schema`, and `schema: null` is only for responses with no body (204). Every failure
  rejects with one `ApiError` (`status`, `code`, `message`, `details[]`, `requestId`), carrying
  qrew1's error envelope. Client-side codes: `NETWORK_ERROR` (no response), `INVALID_RESPONSE`
  (bad JSON, missing envelope, or a body that breaks the contract), `MOCK_UNAVAILABLE`.
- **Every screen designs four states:** loading (Skeleton), empty, error (Alert with Retry →
  `refetch()`), forbidden (403: Alert without Retry).
- **Forms show server errors where they belong:** map each 422 `details[].field` to its input
  (inline error), and show 409 and anything unmapped as a form-level Alert. A 404 on a write means
  someone else deleted the record: close the form, toast, let the list refresh.
- **Money** is integer minor units plus a currency in every contract. Format with
  `formatMoney()` and parse what people type with `parseMajorInput()` (`src/lib/money.ts`); never
  multiply or divide amounts as floats, and never add amounts of different currencies.
- **Mutations invalidate every key whose data they change.** Plan writes refresh
  `['platform', 'subscription-plans']` and `['platform', 'tenants']`, because rename, delete with
  reassign and reset change tenants' plans.

## Office setup by the platform team

Qrew mirrors an office's setup routes under `/platform` (invoice templates, file stages, expense
categories, payment methods, role definitions). The same hooks serve both: under
`<SetupScopeProvider value="platform">` ([`setup-scope.tsx`](setup-scope.tsx)) they call
`officeSetupApi.platform` ([`endpoints/office-setup.ts`](endpoints/office-setup.ts)) and cache under
`['platform-setup', ...]`. A new setup hook reads `useSetupScope()`; a modal rendered outside the
tree needs the provider again.

## Files

| File | What |
| :--- | :--- |
| [`config.ts`](config.ts) | `API_MODE` (`mock` default, `hybrid`, `http`), `HTTP_PASSTHROUGH_PREFIXES` (`NEXT_PUBLIC_HTTP_PASSTHROUGH`), segment-bounded `matchesPassthroughPrefix()`, `buildBackendRewrites()` (`QREW_BACKEND_ORIGIN`), `buildAuthAliasRedirects()` (`/login` → `/sign-in` always, wired in `next.config.ts`), and base URL (`NEXT_PUBLIC_API_BASE_URL`, default `${basePath}/api/v1`) |
| [`../proxy.ts`](../proxy.ts) | Next.js 16 Proxy, `http` mode only (mock and hybrid pass through). On Qrew's own hosts (`isQrewHost`: `*.vercel.app`, `*.github.io`, IP addresses, names without a dot) it only sets `x-qrew-proxy-secret` on the sign-in routes (`/api/auth/*`, `/api/v1/t/{slug}/auth/*`, `/api/v1/t/{slug}/invitations/accept`; client hosts too) from server-only `QREW_PROXY_SHARED_SECRET` (overwriting or stripping any browser-supplied value) while preserving `x-forwarded-for`, so Qrew rate-limits auth per visitor (Qrew `docs/deployment.md`, "Client IP and rate limits"). Any other host is a client address (ADR-0012): not set up → 404 plain page, lookup failed → 503 plain page, secondary → `308` to the primary, primary → that tenant's paths only (allowlist in `lib/client-host.ts`; a new route is closed until listed; `/api/v1/tenants/{id}` is not checked, Qrew authorizes it by session), `/` → `/t/{slug}`, brand name and icon in the tab |
| [`server/public-host.ts`](server/public-host.ts) | Server-only `lookupPublicHost()` for the proxy (`GET /api/v1/public/hosts/{host}` at `QREW_BACKEND_ORIGIN`): cached 60 s when active, 10 s when not set up, failures not cached. A failed lookup keeps serving the last active answer for up to an hour (retried every 10 s); Qrew's `NOT_FOUND` replaces it at once. No mock: MSW never runs on the server |
| [`client.ts`](client.ts) | `apiFetch(path, { method, query, body, schema })`: the only `fetch` call for `/api/v1` (plus `apiUploadPresigned`, the one cross-origin `PUT` of a product image or expense receipt to its presigned storage URL: only `Content-Type`, `credentials: "omit"`); sends `credentials: "include"` and invokes registered `setOnUnauthorized` (`401`) and `setOnForbidden` (`403`) listeners |
| [`errors.ts`](errors.ts) | `ApiError`, `isApiError`, client error codes |
| [`mock-ready.ts`](mock-ready.ts) | `ensureMockReady()`: in `mock` and `hybrid` modes `apiFetch` awaits MSW before its first request (passing `HTTP_PASSTHROUGH_PREFIXES` in `hybrid`); skipped in `http` mode; pages without API calls never wait |
| [`query-client.ts`](query-client.ts) | `createQueryClient()`: `staleTime` 30 s, retry only network errors (once), no mutation retries |
| [`query-keys.ts`](query-keys.ts) | Every query key, rooted at the resource path (`['platform', 'tenants', ...]`) |
| [`endpoints/`](endpoints) | One function per endpoint, grouped as `api.platform.tenants.list()`, `api.platform.subscriptionPlans.create()` |
| [`hooks/`](hooks) | Query and mutation hooks (`useAccessSnapshot` and `useTenantAccessSnapshot` schedule background refresh 30 s before the server lifetime `expiresAt - issuedAt` elapses from `dataUpdatedAt`, refetch on window focus, and retry 5xx/network errors up to 2 times) |

`ApiProvider` (`src/components/providers/ApiProvider.tsx`) mounts the query client. In mock
mode it also invalidates every `['platform', ...]` query whenever DataStore changes, so writes
from unmigrated old-store screens (for example `TenantModals`) show up in API-backed screens
without per-modal invalidation.

## Add an endpoint

1. **Contract** — copy it from qrew1 into `src/contracts/qrew1/` if qrew1 has it; otherwise add a
   proposed schema in `src/contracts/proposed/` and a row in the proposed-changes table in
   `src/contracts/AGENTS.md`.
2. **Endpoint function** — add it in `endpoints/<area>.ts` with `apiFetch(path, { schema })`
   (`schema: null` for a 204); pass the `signal` through for queries.
3. **Query key and hook** — add the key in `query-keys.ts` and the hook in `hooks/<area>.ts`.
   Mutations invalidate every key whose data they change.
4. **Mock handler** — implement it in `src/mocks/handlers/<area>.ts`: validate params and body
   with the contract (422 `VALIDATION_ERROR` with `details[]`; 400 only for a body that is not
   JSON), map store errors to 404 / 409, and register it in
   `src/mocks/handlers/index.ts`.
5. **Tests** — in `src/mocks/__tests__/<area>.contract.test.ts`: parse every success and error
   response with its schema, in happy / edge / error sections.
6. **Screen** — use the hook and design the loading, empty, error and forbidden states.
