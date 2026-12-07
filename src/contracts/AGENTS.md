# API contracts (`src/contracts/`)

Zod 4 schemas for every request and response the app exchanges with `/api/v1`. They are the
API spec the backend team builds from: the client (`src/api/`) parses every response with
them, and the mock backend (`src/mocks/`) validates every request with them.

**Contract changes need the code owner's review** (`.github/CODEOWNERS`; the same applies to
`src/mocks/`).

## Source of truth

| Folder | What | Rule |
| :--- | :--- | :--- |
| [`qrew1/`](qrew1) | Copied **verbatim** from qrew1 `packages/contracts/src` (`@qrew/contracts`) | What qrew1 implements today, so `NEXT_PUBLIC_API_MODE=http` keeps working. **Never edit by hand** (a should-fix in review); see "Contract lifecycle". |
| [`proposed/`](proposed) | What the UI needs beyond qrew1, written here first | Only additive (`.extend()` a copied schema, or a new schema or endpoint). Listed in the table below. |

- **qrew1 source commit:** `ad5229128717f59f8e0faf47c1138816d75e251e` (`shahriarkhansakib/qrew1`, zod `4.6.7`).
- Each copied file's header names its source file, the commit and which exports it copies. The
  only change allowed in a copy: relative imports drop qrew1's `.js` suffix.
- The rule for every screen: **copied schemas are never edited; UI needs beyond qrew1 go into
  clearly marked proposed additions.** A proposed schema extends the copied one, so a qrew1
  response stays valid against both (a test checks this for the tenant list).

## Contract lifecycle

Contracts are designed in this repository, then adopted by qrew1.

1. **Design in `proposed/`.** A new contract, and a change to an existing qrew1 endpoint, both
   start there. Never edit `qrew1/` for them.
2. **Name the upstream issue.** The file's leading comment has
   `// @upstream shahriarkhansakib/qrew1#N`, or `// @upstream pending` while no qrew1 issue
   exists yet. `pnpm check:contracts` fails without it.
3. **Move on adoption.** Once qrew1 implements it, copy qrew1's file into `qrew1/` and delete the
   proposed one, in one PR ("Re-syncing from qrew1" below).

Nothing in CI compares `qrew1/` with qrew1, so keeping it a faithful copy is up to review.

## Copied from qrew1

| Export | qrew1 file | Used by |
| :--- | :--- | :--- |
| `ApiErrorSchema`, `ApiErrorDetailSchema`, `UuidSchema`, `UuidV7Schema`, `PaginationQuerySchema`, `PaginationMetaSchema`, `createPaginatedResponseSchema`, `HealthResponseSchema` | `common.ts` (whole file) | error envelope, ids, future paginated lists |
| `PlatformTenantSummaryDtoSchema` | `platform.ts` | base of the tenant list item (also the plan's tenants) |
| `OfficeDtoSchema` | `tenancy.ts` | base of the tenant office item |

## Proposed changes to qrew1

Proposed upstream in [qrew1#9](https://github.com/shahriarkhansakib/qrew1/issues/9) (tenants) and [qrew1#10](https://github.com/shahriarkhansakib/qrew1/issues/10) (subscription plans).

| Schema or endpoint | Why the UI needs it | Status |
| :--- | :--- | :--- |
| Paginate `GET /api/v1/platform/tenants` (`{ items, meta }`) | The tenant list grows with every customer. | Proposed. The prototype keeps qrew1's bare array until qrew1 decides. |
| `PlatformTenantListItemDtoSchema` = summary + `ownerName`, `planKey`, `lifecycleStatus` ([proposed/platform-tenants.ts](proposed/platform-tenants.ts)) | All Tenants shows the owner (and opens their profile), the plan, and filters by Active / Trial / Expired / Pending / Suspended / Cancelled. qrew1's `status` only has `active` / `suspended`. | Proposed; served by the mock. |
| `GET /api/v1/platform/tenants/{tenantId}/offices` → `PlatformTenantOfficeDto[]` (`OfficeDto` + `location`, `staffCount`, `lifecycleStatus`) | All Tenants nests each tenant's offices under it, searches office names and locations, and shows suspended offices as Suspended. qrew1's office `status` only has `active` / `archived`. | Proposed; served by the mock. Add `lifecycleStatus` to qrew1#9. |
| The whole subscription plans API ([proposed/subscription-plans.ts](proposed/subscription-plans.ts), endpoints below) | Plans & Entitlements lists, creates, edits, deletes and resets plans, and shows the tenants on each plan. qrew1 has no plans API. | Proposed; served by the mock. Proposed upstream in [qrew1#10](https://github.com/shahriarkhansakib/qrew1/issues/10). |
| `CurrencyCodeSchema`, `MinorAmountSchema` ([proposed/currency.ts](proposed/currency.ts)) | Every plan has its own ISO 4217 currency; amounts are integer minor units. | Proposed with the plans API. |

## Endpoints

| Endpoint | Response | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/platform/tenants` | `PlatformTenantListItemDto[]` (bare array), every tenant in store order | 403 | `platform:tenants:read` |
| `GET /api/v1/platform/tenants/{tenantId}/offices` (proposed) | `PlatformTenantOfficeDto[]` | 422 `VALIDATION_ERROR` (`tenantId` not a UUIDv7), 403, 404 `TENANT_NOT_FOUND` | `platform:tenants:read` |

### Subscription plans (proposed)

| Endpoint | Success | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/platform/subscription-plans?page&pageSize` | 200 `{ items: SubscriptionPlanDto[], meta }`, catalog order (built-ins, then custom plans by creation) | 422 (qrew1 pagination: `page` ≥ 1, `pageSize` 1–100), 403 | `platform:plans:read` |
| `GET /api/v1/platform/subscription-plans/{planId}` | 200 `SubscriptionPlanDto` | 422 (`planId` not a UUIDv7), 403, 404 `PLAN_NOT_FOUND` | `platform:plans:read` |
| `GET /api/v1/platform/subscription-plans/{planId}/tenants?page&pageSize` | 200 `{ items: PlatformTenantListItemDto[], meta }`, store order | 422, 403, 404 `PLAN_NOT_FOUND` | `platform:plans:read` |
| `POST /api/v1/platform/subscription-plans` | **201** `SubscriptionPlanDto` | 422 `VALIDATION_ERROR` (one `details[]` per field; 400 for a body that is not JSON), 403, 409 `PLAN_NAME_TAKEN` | `platform:plans:manage` |
| `PATCH /api/v1/platform/subscription-plans/{planId}` | 200 `SubscriptionPlanDto` | 422 `VALIDATION_ERROR`, 400 `PLAN_BUILT_IN_IMMUTABLE` or a body that is not JSON, 403, 404, 409 `PLAN_NAME_TAKEN` | `platform:plans:manage` |
| `DELETE /api/v1/platform/subscription-plans/{planId}?reassignTo={planId}` | **204**, no body | 422 (`reassignTo` malformed, unknown or the same plan), 403, 404 (also a second delete), 409 `PLAN_BUILT_IN`, 409 `PLAN_IN_USE` | `platform:plans:manage` |
| `POST /api/v1/platform/subscription-plans/reset` | 200 `{ items, meta }` (page 1, pageSize 25) | 403 | `platform:plans:manage` |

Plan rules:

- **Money:** `monthlyPriceMinor` and `annualPriceMinor` are integers ≥ 0 in minor units (poisha,
  cents) of the plan's own `currency` (ISO 4217, from the table in `proposed/currency.ts`; the
  exponent says how many minor units make one major unit). At most 10^12 minor units
  (`MAX_MINOR_AMOUNT`). Fractions, negatives, larger amounts, a missing or unknown currency → 422. `annualPriceMinor` is the price **per month** when billed annually.
  Totals across plans are summed per currency, never converted. No float arithmetic on amounts.
- **Create:** `name`, `currency` and both prices are required; unknown fields → 422. `name` is
  trimmed, 1–80 characters; `key` defaults to the name. `tagline` ≤ 160, `badge` ≤ 40,
  `auditRetention` / `supportSla` ≤ 40, `accentColor` `#RRGGBB` (returned upper case, null = theme
  default). Omitted text defaults: `tagline` and `badge` "", `auditRetention` "1 Year",
  `supportSla` "4h Priority". Quotas are integers 1–1,000,000; missing ones default to 10 offices,
  50 staff, 500 clients, 250 GB, 2,500 invoices a month. Missing or empty `entitlements` give the baseline
  feature list, all off; at most 50, names 1–80 and unique (case-insensitive). Created plans are
  custom (`isCustom: true`).
- **Unique:** no two plans share a name, or a key, ignoring case → 409 `PLAN_NAME_TAKEN` with a
  `details[]` entry for each clashing field (`name`, `key`).
- **Update:** every field optional, at least one. Quotas merge; `entitlements` replaces the list.
  A built-in plan rejects `name` or `key` with 400 `PLAN_BUILT_IN_IMMUTABLE` (one detail per
  field). Changing `currency` needs both prices in the new currency (422 naming each missing
  price). Renaming a key moves every tenant on the old key to the new one.
- **Best Choice:** at most one plan has `isPopular`. Setting it demotes every other plan and clears
  their "Most Popular" / "Best Choice" badge.
- **Delete:** built-in → 409 `PLAN_BUILT_IN`. With tenants on the plan and no `reassignTo` → 409
  `PLAN_IN_USE`, `details: [{ field: 'reassignTo', message: 'N tenants use this plan' }]`. With
  `reassignTo`, the tenants move to that plan first.
- **Reset:** restores the built-in set (prices, quotas, entitlements), deletes every custom plan,
  and moves the tenants of each deleted custom plan to Enterprise. Other tenants keep their plan.
- **`tenantCount`** counts tenants whose plan key equals the plan's key, ignoring case.
- Every write adds an audit log entry (`CREATE_` / `UPDATE_` / `DELETE_SUBSCRIPTION_PLAN`,
  `RESET_SUBSCRIPTION_PLANS`).

### Rules for every endpoint

Rules the backend applies (the mock implements them in [`../mocks/mappers.ts`](../mocks/mappers.ts)):

- Tenant `status` is `suspended` exactly when `lifecycleStatus` is `suspended`; otherwise `active`.
- Office `lifecycleStatus` is `active`, `suspended` or `archived`; office `status` is `archived`
  exactly when `lifecycleStatus` is `archived`; otherwise `active`.
- `memberCount` and `officeCount` count every membership and office of the tenant.
- Dates are ISO 8601 strings. The mock turns a missing store date into the Unix epoch; the
  backend stores `createdAt` as NOT NULL, so that never happens there.
- An unknown `/api/v1` route answers 404 `ROUTE_NOT_FOUND` with the error envelope.

## Slugs and ids

Rules the backend applies (the prototype implements them in `src/lib/slugs.ts`,
`src/lib/route-resolver.ts` and `DataStore`):

- Every record id is a UUIDv7. Data and API calls use ids only.
- Routes use slugs for tenants and offices (`/tenant/{tenantSlug}`,
  `/office/{tenantSlug}/{officeSlug}`) and ids for everything else.
- A tenant slug is unique across the platform; an office slug is unique within its tenant.
- A slug is lowercase letters, digits and single hyphens, 2–63 characters, made from the name.
  A clash appends `-2`, `-3`; a name with no usable characters gives `tenant` or `office`.
  A tenant slug the user types (account hub) is rejected when taken, not suffixed.
- Renaming never changes a slug. The prototype has no slug editing; qrew1 allows it
  (`UpdateTenantRequest.slug`), and then the old slug answers "not found" — no redirect, because
  there is no slug history and a freed slug can be taken by another organisation.
- An unknown slug or id is "not found", never another record. An office slug is looked up only
  inside the tenant in the route.
- Needed from the API and not in any copied contract yet: resolving a tenant and an office by slug.
- Resolving a slug or id is not access control (#3).

## Re-syncing from qrew1

1. Pick the qrew1 commit; diff `packages/contracts/src` against the copies here.
2. Replace each copied export verbatim (keep the header; update the commit in it and above).
3. If qrew1 now ships something from the proposed table, delete the proposed schema (and its file
   once empty) in the same PR, point the
   imports at the copy, and mark the row "Adopted in qrew1 `<commit>`".
4. Run `pnpm typecheck` and `pnpm test`: the contract tests in `src/mocks/__tests__/` fail when
   a mock no longer matches.
