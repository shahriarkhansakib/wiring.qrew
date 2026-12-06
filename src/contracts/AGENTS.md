# API contracts (`src/contracts/`)

Zod 4 schemas for every request and response the app exchanges with `/api/v1`. They are the
API spec the backend team builds from: the client (`src/api/`) parses every response with
them, and the mock backend (`src/mocks/`) validates every request with them.

## Source of truth

| Folder | What | Rule |
| :--- | :--- | :--- |
| [`qrew1/`](qrew1) | Copied **verbatim** from qrew1 `packages/contracts/src` (`@qrew/contracts`) | **Never edit.** Re-sync from qrew1 instead. |
| [`proposed/`](proposed) | What the UI needs beyond qrew1, written here first | Only additive (`.extend()` a copied schema, or a new schema or endpoint). Listed in the table below. |

- **qrew1 source commit:** `ad5229128717f59f8e0faf47c1138816d75e251e` (`shahriarkhansakib/qrew1`, zod `4.6.7`).
- Each copied file's header names its source file, the commit and which exports it copies. The
  only change allowed in a copy: relative imports drop qrew1's `.js` suffix.
- The rule for every screen: **copied schemas are never edited; UI needs beyond qrew1 go into
  clearly marked proposed additions.** A proposed schema extends the copied one, so a qrew1
  response stays valid against both (a test checks this for the tenant list).

## Copied from qrew1

| Export | qrew1 file | Used by |
| :--- | :--- | :--- |
| `ApiErrorSchema`, `ApiErrorDetailSchema`, `UuidSchema`, `UuidV7Schema`, `PaginationQuerySchema`, `PaginationMetaSchema`, `createPaginatedResponseSchema`, `HealthResponseSchema` | `common.ts` (whole file) | error envelope, ids, future paginated lists |
| `PlatformTenantSummaryDtoSchema` | `platform.ts` | base of the tenant list item |
| `OfficeDtoSchema` | `tenancy.ts` | base of the tenant office item |

## Proposed changes to qrew1

Proposed upstream in [qrew1#9](https://github.com/shahriarkhansakib/qrew1/issues/9).

| Schema or endpoint | Why the UI needs it | Status |
| :--- | :--- | :--- |
| Paginate `GET /api/v1/platform/tenants` (`{ items, meta }`) | The tenant list grows with every customer. | Proposed. The prototype keeps qrew1's bare array until qrew1 decides. |
| `PlatformTenantListItemDtoSchema` = summary + `ownerName`, `planKey`, `lifecycleStatus` ([proposed/platform-tenants.ts](proposed/platform-tenants.ts)) | All Tenants shows the owner (and opens their profile), the plan, and filters by Active / Trial / Expired / Pending / Suspended / Cancelled. qrew1's `status` only has `active` / `suspended`. | Proposed; served by the mock. |
| `GET /api/v1/platform/tenants/{tenantId}/offices` → `PlatformTenantOfficeDto[]` (`OfficeDto` + `location`, `staffCount`, `lifecycleStatus`) | All Tenants nests each tenant's offices under it, searches office names and locations, and shows suspended offices as Suspended. qrew1's office `status` only has `active` / `archived`. | Proposed; served by the mock. Add `lifecycleStatus` to qrew1#9. |

## Endpoints

| Endpoint | Response | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/platform/tenants` | `PlatformTenantListItemDto[]` (bare array), every tenant in store order | 403 | `platform:tenants:read` |
| `GET /api/v1/platform/tenants/{tenantId}/offices` (proposed) | `PlatformTenantOfficeDto[]` | 400 `VALIDATION_ERROR` (`tenantId` not a UUIDv7), 403, 404 `TENANT_NOT_FOUND` | `platform:tenants:read` |

Rules the backend applies (the mock implements them in [`../mocks/mappers.ts`](../mocks/mappers.ts)):

- Tenant `status` is `suspended` exactly when `lifecycleStatus` is `suspended`; otherwise `active`.
- Office `lifecycleStatus` is `active`, `suspended` or `archived`; office `status` is `archived`
  exactly when `lifecycleStatus` is `archived`; otherwise `active`.
- `memberCount` and `officeCount` count every membership and office of the tenant.
- Dates are ISO 8601 strings. The mock turns a missing store date into the Unix epoch; the
  backend stores `createdAt` as NOT NULL, so that never happens there.
- Slugs are unique per scope in qrew1. The mock derives office slugs from the name (the store has
  none), so in the prototype they are not unique and change on rename.
- An unknown `/api/v1` route answers 404 `ROUTE_NOT_FOUND` with the error envelope.

## Re-syncing from qrew1

1. Pick the qrew1 commit; diff `packages/contracts/src` against the copies here.
2. Replace each copied export verbatim (keep the header; update the commit in it and above).
3. If qrew1 now ships something from the proposed table, delete the proposed schema, point the
   imports at the copy, and mark the row "Adopted in qrew1 `<commit>`".
4. Run `pnpm typecheck` and `pnpm test`: the contract tests in `src/mocks/__tests__/` fail when
   a mock no longer matches.
