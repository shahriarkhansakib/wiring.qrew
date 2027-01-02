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

- **qrew1 source commit:** `ad5229128717f59f8e0faf47c1138816d75e251e` (`shahriarkhansakib/Qrew`, then named `qrew1`; zod `4.6.7`).
- **Clients module re-sync (#238):** `qrew1/` was re-copied from the Qrew PR #99 branch head `109f29e0945502a6d3ebe1f865b168d39d5fb74b` (`refactor/95-clients-module`, not merged when copied; re-sync again if the branch moves before merge): module key `customers` -> `clients`, `crm` dropped, `office.crm.contact.*` -> `office.client.*`, permission catalog `3.0.0`. `module-config.ts` (Qrew#97) is copied but not wired yet. The `/customers` paths, `Customer*` names and `commerce-customers.ts` are unchanged (Qrew#98 decides later).
- **Phase 0 re-sync (#243):** `modules.ts`, `commerce.ts`, `module-config.ts` and the new `wallets.ts`, `finances.ts`, `files.ts` and `numbering.ts` were copied from Qrew `main` `542b594a2d8ba6b3099d565c2226d16a902ea16d` (Qrew#108, #110, #111, #112): `wallets`, `expenses` and `finances` are active module keys, `file` is a custom-field entity, and the permission catalog is `3.3.0`. The wallet, finance and file endpoints are not wired to screens yet (#244-#246), and `wallets.ts` stays out of the `@/contracts` barrel until #244 removes `proposed/office-financials.ts` (both export `RequisitionStatus`).
- **Invoice engine re-sync (#249):** `modules.ts`, `module-config.ts` and the new `invoices.ts` were copied from Qrew `main` `bc2aea5` (Qrew#130): `invoices` is an active module key, `invoice_templates` depends on it, and the permission catalog is `4.0.0` (`office.invoice.*`, `office.invoice_template.*`). #252 removed `proposed/office-invoice-templates.ts` and added `invoices.ts` to the `@/contracts` barrel. The formula engine in `src/lib/formula/` is copied from `490985d` (Qrew#133: values out of the printable range are `INVALID_NUMBER`).
- **Separate access re-sync (#270):** `tenancy.ts` was copied from Qrew `main` `f579fb28d8be93456441cfdd3160939f2168b2d2` (Qrew#138, PR Qrew#151): a member's role may be `null`, invitations, assignments and role changes accept no role, and `TenantSummaryDto` lost `todayOrders`. The mock's permission catalog is `4.1.0` (`office.module.*` are office-scoped; new owner-only keys).
- **Module stages re-sync (#226):** `modules.ts`, `module-config.ts`, `commerce.ts` and the new `currency.ts` were copied from the Qrew#163 branch head `0fc1dab75b2facc3ab9c086e9eb3c7c81e190e05` (`feat/84-module-stages`, not merged when copied; re-sync against Qrew `main` before this merges): no `custom_fields` module, no `allowModuleToggle` or `officeAdminRoleManagement`, a platform office update sends both `granted` and `enabled`, and commerce settings carry `minorUnits`. `tenancy.ts` and `wallets.ts` differ upstream for other issues and were not re-synced.
- **Office ownership re-sync (#271):** `tenancy.ts` was copied from Qrew `main` `52b94c0137f4f5fd972961c808432dd23ddc4027` (Qrew#158, #162): office `owner` on the tenant office list, assign and transfer ownership, assignable roles and add-to-office.
- **Office invitations re-sync (#271):** `tenancy.ts` was copied from Qrew `main` `24bd83fc65c147c022a2f810ef34cfd8d2e15509` (Qrew#140, PRs Qrew#204 and Qrew#206): `CreateOfficeInvitationRequestSchema`, optional `name`/`password` on `AcceptTenantInvitationRequestSchema`, and a required `roleId` on `CreateInvitationRequestSchema`: only an office's own invitation comes without a tenant role.
- **Expense receipts re-sync (#292):** `wallets.ts` was copied from Qrew `main` `995c1e0f6d6625d4cb54af2bbd0378bfc3916ac7` (Qrew#114, PR Qrew#155): receipt schemas and limits. The mock's permission catalog gained the three `office.expense.receipt.*` keys (`4.2.0`).
- **Own-only money re-sync (#308):** `wallets.ts` and `module-config.ts` were copied from the Qrew#197 branch head `4448702a461a573f1d934a15cccb233d7dd97af9` (`feat/188-own-only-money`, not merged when copied; re-sync if the branch moves before merge): `WalletsControlsSchema` and the optional `decidedByRequester` and `approvedAboveRequest` on a requisition. The mock's permission catalog is `5.2.0` (`read_all` keys).
- **Money recorded once (#309):** `finances.ts` was copied from Qrew `main` `24bd83fc65c147c022a2f810ef34cfd8d2e15509` (Qrew#189, PR Qrew#198): only the note on `paidOn` changed. The six money routes read an optional `Idempotency-Key` header, which is not part of a schema.
- **Order source filter (#331):** `commerce-orders.ts` was copied from the Qrew#207 branch head `a1f924037baeb3e4cea49f01a46968727263f714` (not merged when copied; re-sync if the branch moves before merge): `source` on `ListOrdersQuerySchema`. The mock's text of `office.member.update` follows the same PR.
- **Money lists re-sync (#313):** `wallets.ts`, `finances.ts` and the new `money-lists.ts` were copied from Qrew `main` `bf76d8c1829cf92474a8195db8180f21c7d2eaed` (Qrew#195, PR Qrew#205): `sort`, `order`, `search` and amount and date ranges on the expense, requisition, wallet and payment lists. The group totals schemas are copied but not used yet (#315).
- **Client addresses (#274):** the proxy reads the public host lookup (`GET /api/v1/public/hosts/{hostname}`, `PublicHostDtoSchema` in `client-domains.ts`) on the server, through `src/api/server/public-host.ts`.
- **Company sign-in re-sync (#275):** `tenancy.ts` (the #271 copy from `52b94c0`, which includes Qrew#160); `client-domains.ts` is the #276 copy from `995c1e0`, the same code: the company login may answer `{ twoFactorRequired: true }`, a new two-factor step, and the public client-address lookup. `tenancy.ts` also brought the office-owner and tenant-side role schemas (Qrew#161, #162); no screen uses them yet.
- **Currencies re-sync (#299):** `currency.ts`, `finances.ts`, `invoices.ts` and `numbering.ts` were copied from Qrew `main` `e21d79e1ed93dadcac0b638e3f6241246330da35` (Qrew#181, PR Qrew#183): balances, payments and the summary per currency, a currency and a bill or estimate type per template, number series, a typed number on issue, `{MMM}` and `{DD}`, and `convertToInvoiceCurrency`. Screens use the currency parts; estimates, series and typed numbers have none yet (#299 part 2, #300).
- **Removed lines and blank amounts (#299):** `invoices.ts` and `src/lib/formula/` were copied from Qrew `main` `1c6a7015af9587f79fd8740dbdc4e5a734408a1b` (Qrew#180, PR Qrew#199): `formulaWarnings`, a removed template line counts as 0, unfilled amounts print blank, `.5` and `12.` are numbers.
- Each copied file's header names its source file, the commit and which exports it copies. The
  only change allowed in a copy: relative imports drop qrew1's `.js` suffix.
- The rule for every screen: **copied schemas are never edited; UI needs beyond qrew1 go into
  clearly marked proposed additions.** A proposed schema extends the copied one, so a qrew1
  response stays valid against both (a test checks this for the tenant list).
- **HTTP-allowed screens rule:** A screen in `HTTP_ALLOWED_VIEWS` may only call endpoints whose
  request and response schemas come from `src/contracts/qrew1/`. Proposed contracts are for mock
  mode and for screens not yet allowed. Verify the route in the Qrew repo, not the mock.

> **Repository rename (2026-12-12):** the backend repository `shahriarkhansakib/qrew1` is now `shahriarkhansakib/Qrew`, and the name `Qrew1` belongs to the old v1 repository, so old `qrew1#N` links open the wrong repository. Upstream tags and links use `shahriarkhansakib/Qrew#N`. The folder `qrew1/` and the headers inside its hash-locked files keep the old name until the next re-sync.

## Contract lifecycle

Contracts are designed in this repository, then adopted by qrew1.

1. **Design in `proposed/`.** A new contract, and a change to an existing qrew1 endpoint, both
   start there. Never edit `qrew1/` for them.
2. **Name the upstream issue.** The file's leading comment has
   `// @upstream shahriarkhansakib/Qrew#N`, or `// @upstream pending` while no qrew1 issue
   exists yet. `pnpm check:contracts` fails without it.
3. **Move on adoption.** Once qrew1 implements it, copy qrew1's file into `qrew1/` and delete the
   proposed one, in one PR ("Re-syncing from qrew1" below).

`pnpm check:contracts` verifies every file in `qrew1/` against its SHA-256 hash in `qrew1/manifest.json` so accidental hand-edits fail CI immediately; comparing against `qrew1` itself is done during re-sync.

## Copied from qrew1

| Export | qrew1 file | Used by |
| :--- | :--- | :--- |
| `ApiErrorSchema`, `ApiErrorDetailSchema`, `UuidSchema`, `UuidV7Schema`, `PaginationQuerySchema`, `PaginationMetaSchema`, `createPaginatedResponseSchema`, `HealthResponseSchema`, `LivenessResponseSchema` | `common.ts` (from `109f29e`, whole file) | error envelope, ids, future paginated lists |
| `AuthenticatedUserDtoSchema`, `SessionResponseDtoSchema` | `auth.ts` (whole file) | current authenticated account holder & MFA status (`GET /api/v1/me`) |
| `HostnameSchema`, `TenantBrandUpdateSchema`, `TenantBrandDtoSchema`, `PublicHostDtoSchema` | `client-domains.ts` (from `995c1e0`, Qrew#159, whole file) | client hostnames and white-label tenant brand (`displayName`, `logoUrl`, `iconUrl`) |
| `AccessSnapshotDtoSchema` and its parts (`AccessScopeSchema`, `AccessSubjectSchema`, `AccessGrantSchema`, `AccessEntitlementSchema`), `PermissionScopeTypeSchema`, `PermissionCatalogItemDtoSchema`, `RoleKeySchema`, `RoleScopeTypeSchema`, `RoleDtoSchema`, `CreateCustomRoleRequestSchema`, `CreateOfficeCustomRoleRequestSchema`, `UpdateCustomRoleRequestSchema` | `authz.ts` (from `109f29e`, whole file) | `GET /api/v1/me/access`, `GET /api/v1/permissions`, tenant & office role studios |
| `AuditScopeTypeSchema`, `AuditLogDtoSchema`, `AuditLogQuerySchema` | `authz.ts` | tenant audit logs (`GET /api/v1/tenants/{tenantId}/audit-logs`) |
| `PrincipalTypeSchema`, `EntryScopeSchema`, `PlatformRoleKeySchema`, `AccessContextDtoSchema`, `PlatformStatusDtoSchema`, `UpdatePlatformSecuritySettingsRequestSchema`, `PlatformSecuritySettingsDtoSchema`, `ProvisionPlatformAdminRequestSchema`, `PlatformAdminAssignmentDtoSchema`, `PlatformAdminListItemDtoSchema`, `UpdatePlatformAdminStatusRequestSchema`, `PlatformTenantSummaryDtoSchema`, `TenantLifecycleStatusSchema`, `PlatformTenantListItemDtoSchema`, `PaginatedPlatformTenantsResponseSchema`, `OfficeLifecycleStatusSchema`, `PlatformTenantOfficeDtoSchema`, `PaginatedPlatformTenantOfficesResponseSchema`, `UpdatePlatformTenantStatusRequestSchema`, `PlatformSummaryDtoSchema` | `platform.ts` (from `910132d`, Qrew#71 & #72) | `GET /api/v1/access-context`, `GET /api/v1/platform/summary`, paginated `GET /api/v1/platform/tenants`, paginated `GET /api/v1/platform/tenants/{tenantId}/offices`, `PATCH /api/v1/platform/tenants/{tenantId}/status` |
| `SlugSchema`, `CreateTenantRequestSchema`, `TenantDtoSchema`, `TenantWithRoleDtoSchema`, `CreateOfficeRequestSchema`, `UpdateOfficeRequestSchema`, `OfficeDtoSchema`, `OfficeWithRoleDtoSchema`, `InvitationStatusSchema`, `MembershipStatusSchema`, `TenantAccountTypeSchema`, `CreateInvitationRequestSchema`, `TenantInvitationDtoSchema`, `TenantPortalSummaryDtoSchema`, `InvitationPreviewDtoSchema`, `AcceptTenantInvitationRequestSchema`, `AcceptInvitationRequestSchema`, `AcceptInvitationResponseDtoSchema`, `TenantMemberLoginRequestSchema`, `OfficeAssignmentStatusSchema`, `AttachedRoleDtoSchema`, `AssignCustomRoleRequestSchema`, `OfficeAssignmentDtoSchema`, `TenantMemberDtoSchema`, `UpdateMemberRoleRequestSchema`, `UpdateMemberStatusRequestSchema`, `AssignOfficeMemberRequestSchema`, `UpdateOfficeAssignmentRequestSchema`, `TenantMemberForgotPasswordRequestSchema`, `TenantMemberResetPasswordRequestSchema`, `TenantPortalAccessContextDtoSchema`, `DEFAULT_SUMMARY_TIMEZONE`, `TenantSummaryDtoSchema` | `tenancy.ts` (from `910132d`, Qrew#72) | account-hub tenant list/create, portal slug redirect, tenant portal access context & member sign-in, staff invitation preview & accept, tenant offices (`my-offices` returns `OfficeWithRoleDto`), tenant members & invitations, office member role assignments, tenant member password reset, and `GET /api/v1/tenants/{tenantId}/summary` |
| `ACTIVE_OFFICE_MODULE_KEYS`, `RESERVED_OFFICE_MODULE_KEYS`, `ALL_OFFICE_MODULE_KEYS`, `OfficeModuleKeySchema`, `ReservedOfficeModuleKeySchema`, `AnyOfficeModuleKeySchema`, `OFFICE_MODULE_DEPENDENCIES`, `RESERVED_OFFICE_MODULE_DEPENDENCIES`, `ALL_OFFICE_MODULE_DEPENDENCIES`, `PlatformTenantModulesDtoSchema`, `UpdatePlatformTenantModulesRequestSchema`, `PlatformOfficeModulesDtoSchema`, `UpdatePlatformOfficeModulesRequestSchema` | `modules.ts` (from `0fc1dab`, Qrew#163) | 19 active atomic office module keys (6 more reserved), dependency map, and platform tenant/office grant DTOs |
| `CURRENCY_CODES`, `CURRENCY_MINOR_UNITS`, `isCurrencyCode`, `Iso4217CurrencyCodeSchema`, `MAX_MINOR_AMOUNT`, `MinorAmountSchema` | `currency.ts` (from `e21d79e`, Qrew#181) | circulating ISO 4217 currency table, minor-unit exponents, and non-negative minor-unit amount schema |
| `OfficeModuleDtoSchema`, `OfficeModuleStateDtoSchema`, `OfficeModulesDtoSchema`, `CommerceOfficeSettingsDtoSchema`, `UpdateOfficeCurrencyRequestSchema`, `CustomFieldEntitySchema`, `CustomFieldTypeSchema`, `CustomFieldKeySchema`, `CreateFieldDefinitionRequestSchema`, `UpdateFieldDefinitionRequestSchema`, `ListFieldDefinitionsQuerySchema`, `FieldDefinitionDtoSchema`, `TodayOrdersByStatusDtoSchema`, `TodayOrdersBySourceDtoSchema`, `OfficeSummaryDtoSchema` | `commerce.ts` (from `0fc1dab` & `cf7de13`, Qrew#143 & #163) | `GET /api/v1/tenants/{tenantId}/offices/{officeId}/modules` (`OfficeModulesDto`, read only), `GET /api/v1/tenants/{tenantId}/offices/{officeId}/commerce/settings`, `GET/PUT /api/v1/platform/tenants/{tenantId}/offices/{officeId}/currency`, `GET/POST/PATCH/retire .../field-definitions`, `GET /api/v1/tenants/{tenantId}/offices/{officeId}/summary`, shared `CustomFieldsForm` |
| `CatalogStatusSchema`, `MAX_STOCK`, `CreateVariantRequestSchema`, `CreateProductRequestSchema`, `UpdateProductRequestSchema`, `UpdateVariantRequestSchema`, `ListProductsQuerySchema`, `ProductDtoSchema`, `ProductVariantDtoSchema`, `ProductDetailDtoSchema`, `ProductListDtoSchema`, and the image schemas (`ImageContentTypeSchema`, `MAX_IMAGE_BYTES`, `MAX_PRODUCT_IMAGES`, `CreateImageUploadRequestSchema`, `ImageUploadDtoSchema`, `ConfirmImageRequestSchema`, `UpdateImageRequestSchema`, `ReorderImagesRequestSchema`, `ProductImageDtoSchema`, `ProductImageListDtoSchema`) | `commerce-products.ts` (from `109f29e`, Qrew#55 & #99) | Office Commerce Products & Variants (`/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/products`, `/variants`) and product images (`.../products/{productId}/images`, see "Product images") |
| `TenantMemberLoginResponseDtoSchema`, `TenantMemberTwoFactorRequestSchema` | `tenancy.ts` (from `52b94c0`, Qrew#160) | company sign-in and its two-factor step |
| Whole file | `wallets.ts` (from `bf76d8c`, Qrew#110, #114, #188 & #195) | wallets, requisitions, expenses, categories and expense receipts (`/tenants/{tenantId}/offices/{officeId}/...`) |
| Whole file | `money-lists.ts` (from `bf76d8c`, Qrew#195) | sort order, filters and ranges that the wallet and finance lists share |
| Whole file | `finances.ts` (from `bf76d8c`, Qrew#181 & #195) | client ledger, payments, client credit and payment methods, per currency |
| Whole file | `files.ts` (from `542b594`, Qrew#112) | operations files, stages, transitions and history; not wired to screens yet (#246) |
| Whole file | `numbering.ts` (from `e21d79e`, Qrew#181) | number format and reset period used by `module-config.ts` |
| Whole file | `invoices.ts` (from `1c6a701`, Qrew#180) | invoice documents, templates, invoices and revisions; the template builder uses the template schemas (#252), invoices are not wired yet (#253) |
| `CreateCustomerRequestSchema`, `UpdateCustomerRequestSchema`, `ListCustomersQuerySchema`, `CustomerDtoSchema`, `CustomerDetailDtoSchema`, `CustomerListDtoSchema` | `commerce-customers.ts` (from `abe2f25`) | Office Commerce Customers (`/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/customers`) |
| `StockMovementReasonSchema`, `AdjustStockRequestSchema`, `ReceiveStockRequestSchema`, `ListStockMovementsQuerySchema`, `StockMovementDtoSchema`, `StockMovementListDtoSchema`, `LowStockVariantDtoSchema`, `LowStockListDtoSchema` | `commerce-stock.ts` (from `887cf0a`) | Office Commerce Inventory Stock (`/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/variants/{variantId}/stock/*`, `/commerce/stock/*`) |
| `OrderStatusSchema`, `OrderSourceSchema`, `IdempotencyKeySchema`, `CreateOrderItemRequestSchema`, `CreateOrderRequestSchema`, `UpdateOrderStatusRequestSchema`, `CancelOrderRequestSchema`, `ListOrdersQuerySchema`, `OrderItemDtoSchema`, `OrderDtoSchema`, `OrderDetailDtoSchema`, `OrderListDtoSchema` | `commerce-orders.ts` (from `109f29e`; `displayNumber` required, `deliveryFeeMinor` optional) | Office Commerce Orders (`/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/orders/*`) |
| `CommerceAnalyticsQuerySchema`, `CommerceRevenueByDayDtoSchema`, `CommerceAnalyticsTotalsDtoSchema`, `CommerceTopVariantDtoSchema`, `CommerceAnalyticsDtoSchema` | `commerce-analytics.ts` (from `e21d79e`, Qrew#18, whole file) | Office Commerce Analytics Dashboard (`GET /api/v1/tenants/{tenantId}/offices/{officeId}/commerce/analytics?from&to`) |

## Proposed changes to qrew1

Proposed upstream in [Qrew#9](https://github.com/shahriarkhansakib/Qrew/issues/9) (tenants) and [Qrew#10](https://github.com/shahriarkhansakib/Qrew/issues/10) (subscription plans).

| Schema or endpoint | Why the UI needs it | Status |
| :--- | :--- | :--- |
| Paginate `GET /api/v1/platform/tenants` (`{ items, meta }`) | The tenant list grows with every customer. | Adopted in Qrew#71 (`910132d`). |
| `PlatformTenantListItemDtoSchema` = summary + `ownerName`, `planKey`, `lifecycleStatus` | All Tenants shows the owner (and opens their profile), and filters by Active / Trial / Expired / Pending / Suspended / Cancelled. | Adopted in Qrew#71 (`910132d`, no `ownerEmail`; `planKey` is `'enterprise'` placeholder until Qrew#10). |
| `GET /api/v1/platform/tenants/{tenantId}/offices` → `{ items: PlatformTenantOfficeDto[], meta }` (`OfficeDto` + `location`, `staffCount`, `lifecycleStatus`) | All Tenants nests each tenant's offices under it, searches office names and locations, and shows office status. | Adopted in Qrew#71 (`910132d`). |
| The whole subscription plans API ([proposed/subscription-plans.ts](proposed/subscription-plans.ts), endpoints below) | Plans & Entitlements lists, creates, edits, deletes and resets plans, and shows the tenants on each plan. qrew1 has no plans API. | Proposed; served by the mock. Proposed upstream in [Qrew#10](https://github.com/shahriarkhansakib/Qrew/issues/10). |
| `CurrencyCodeSchema`, `MinorAmountSchema` ([proposed/currency.ts](proposed/currency.ts)) | Every plan has its own ISO 4217 currency; amounts are integer minor units. | Proposed with the plans API. |
| Office common primitives, error codes & permission keys ([proposed/office-common.ts](proposed/office-common.ts)) | Shared `officeId` route params, `OFFICE_ERROR_CODES`, `OFFICE_PERMISSION_KEYS`, integer minor-unit amounts, and dynamic `OfficeConfiguredFieldsSchema` driven by `office-sections-config.ts`. | Proposed (`@upstream pending`, Issue #43). |
| Office Files & QrewFlow stages API ([proposed/office-files.ts](proposed/office-files.ts)) | Files list/create/update/stage-advance/soft-archive with QrewFlow workflow tracking, integer `totalExpensesMinor`, attachments, and invoices. | Proposed (`@upstream pending`, Issue #43). |
| Office Clients & Staffs API ([proposed/office-records.ts](proposed/office-records.ts)) | Office Clients (dynamic config `fields`, soft-archive only) and Office Staffs (`walletBalanceMinor` + `currency` + dynamic `fields`). | Proposed (`@upstream pending`, Issue #43). |
| Office Settings API ([proposed/office-settings.ts](proposed/office-settings.ts)) | `GET` / `PATCH /api/v1/offices/{officeId}/settings` for each office's single ISO 4217 `currency` (prototype defaults to `DEFAULT_PLAN_CURRENCY`; locked once money records exist). | Proposed (`@upstream pending`, Issue #43). |
| Member workspace API ([proposed/member.ts](proposed/member.ts)) | `MemberWorkspaceDto` (with `TenantPortalSummaryDto` & `OfficeDto` from `qrew1`), `MemberTaskDto`, `MemberActivityDto` (ISO 8601 `createdAt`), and member checklist read/create/toggle endpoints. | Proposed (`@upstream pending`, Issue #80). |
| Office configured page fields & Configuration Center API ([proposed/office-config.ts](proposed/office-config.ts)) | Per-office **published** configured field definitions (`GET /config`) plus Configuration Center `workspace`, `preview`, `draft`, `publish`, `reset`, and `clear-renamed-fields` across all 9 configurable office pages. | Proposed (`@upstream pending`, Issues #65, #75, #78). |
| Office E-commerce API ([proposed/office-ecommerce.ts](proposed/office-ecommerce.ts), [proposed/office-ecommerce-crm.ts](proposed/office-ecommerce-crm.ts)) | Office-scoped legacy dashboard/reviews/suppliers and presigned product image uploads (`image/jpeg \| image/png \| image/webp`, max 2 MB, no base64 `data:` strings). Inherited office currency in minor units, dynamic configured fields, soft-archive only (`409 OFFICE_RECORD_ARCHIVED`). (Products/variants moved to `qrew1/commerce-products.ts` in #136; customers moved to `qrew1/commerce-customers.ts` in #137; stock moved to `qrew1/commerce-stock.ts` in #138; orders moved to `qrew1/commerce-orders.ts` in #139.) | Proposed (`@upstream pending`, Issue #78). |
| Office Workflows API ([proposed/workflows.ts](proposed/workflows.ts)) | Office-scoped QrewFlow folders, workflow graphs, publish validation (`422 VALIDATION_ERROR` with `details[]`), and immutable published `versions[]` keyed by `workflowVersionId`. | Proposed (`@upstream pending`, Issue #32 / #61). |
| Tenant Theme Packages API ([proposed/theme-packages.ts](proposed/theme-packages.ts)) | Per-tenant Theme Package (`GET`/`PUT /super-admin/tenants/{tenantId}/theme-package`, `POST .../reset`) with bundle/default-preset validation and expired temporary override fallback. | Proposed (`@upstream pending`, Issue #90). |
| Platform Access API ([proposed/platform-access.ts](proposed/platform-access.ts)) | Super Admin platform administrator directory, role catalog (`GET /super-admin/platform-roles`), direct account creation, role/status updates, and deletion with `422` role validation and `409` last-admin / Tenant-Owner separation guards. | Proposed (`@upstream pending`, Issue #88). |
| Platform Tenant Domains, Email Sender & Brand API ([proposed/platform-domains.ts](proposed/platform-domains.ts)) | Platform tenant **Domains & branding** tab (`GET/POST /platform/tenants/{tenantId}/domains`, `POST .../{domainId}/check`, `POST .../{domainId}/primary`, `DELETE .../{domainId}`, `POST .../email-sender`, `POST .../email-sender/check`, `GET/PATCH .../brand`) with DNS/certificate/email record status, failing-recheck preservation on active hosts, `409 DOMAIN_HOSTNAME_TAKEN`, and invite readiness flags (ADR-0012 §3). | Proposed (`@upstream shahriarkhansakib/Qrew#149`, Issue #276). |
| Platform Settings API ([proposed/platform-settings.ts](proposed/platform-settings.ts)) | Global platform policies (`GET`/`PATCH /super-admin/platform-settings`) separating 10 locked safety invariants (`409 PLATFORM_SETTING_LOCKED`) from 9 typed editable settings (`422 VALIDATION_ERROR`). | Proposed (`@upstream pending`, Issue #88). |
| Permission key format & proposed keys ([proposed/permission-keys.ts](proposed/permission-keys.ts)) | `PermissionKeySchema` (Qrew's dot keys and colon foundation keys) and `PROPOSED_PERMISSION_KEYS`, the keys of screens that do not ship at launch (empty since #243: Qrew ships them all). | Proposed ([Qrew#23](https://github.com/shahriarkhansakib/Qrew/issues/23)). |
| Account Hub path params & audit log list ([proposed/account-hub.ts](proposed/account-hub.ts)) | `GET/POST /api/v1/tenants` now uses `qrew1`'s `TenantWithRoleDtoSchema`; `proposed/account-hub.ts` keeps path params and `TenantAuditLogListResponseSchema`. | Proposed (`@upstream pending`, Issue #82). |
| Auth Sign In, Sign Up & Demo Presets ([proposed/auth.ts](proposed/auth.ts)) | `SignInRequestSchema`, `SignUpRequestSchema`, `AuthSessionResponseDtoSchema` (`SessionResponseDto` + `defaultRedirectPath`), and mock-only `DemoAuthPresetDtoSchema`. `qrew1` handles sign-in/sign-up via Better Auth (`/api/auth/*`) rather than `/api/v1/auth/*` DTOs. | Proposed (`@upstream pending`, Issue #83). |
| Public Platform & Tenant Landing ([proposed/landing.ts](proposed/landing.ts)) | `PlatformLandingDtoSchema` (`GET /api/v1/landing/platform`) and `TenantLandingDtoSchema` (`GET /api/v1/landing/tenants/{tenantSlug}`, extending qrew1's `TenantPortalSummaryDtoSchema` with public domain, counts, delivered Theme Package branding flags, and workspace links). | Proposed (`@upstream pending`, Issue #84). |
| Profile, Personal Appearance & Two-Factor ([proposed/profile.ts](proposed/profile.ts)) | User profile (`GET/PATCH/DELETE /api/v1/profile`), password change (`POST /profile/password`), TOTP 2FA enrol/confirm/backup-codes/disable, and per-user Appearance preferences bounded by the tenant Theme Package (`GET/PUT /profile/appearance`, `POST .../reset`). | Proposed (`@upstream pending`, Issue #81). |
| Tenant Settings API ([proposed/tenant-settings.ts](proposed/tenant-settings.ts)) | Organization profile, custom domain, and plan summary (`GET/PATCH /tenants/{tenantId}/settings`) with `.strict()` updates and minor-unit plan pricing. | Proposed (`@upstream pending`, Issue #74). |
| Per-Module Config, Labels & Structure Words API ([qrew1/module-config.ts](qrew1/module-config.ts)) | Adopted in Qrew#97 & Qrew#100, re-copied at `542b594` (Qrew#108: numbering `format` / `resetPeriod`; config for `ops_files`, `wallets`, `expenses`, `finances`). Includes `GET /api/v1/tenants/{tenantId}/labels`, `terms` structure words on tenant/office label DTOs, and no-inheritance office label resolution. Mock-only `proposed/tenant-terms.ts` removed. | Adopted in qrew1 `724249a`. |

## Endpoints

| Endpoint | Response | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/platform/summary` (`qrew1`) | 200 `PlatformSummaryDto` (`{ tenants: { total, active, suspended }, officeCount, recentTenants }`, up to 5 most recently created tenants) | 401, 403 | `platform.read` |
| `GET /api/v1/tenants/{tenantId}/summary` (`qrew1`) | 200 `TenantSummaryDto` (`{ timeZone, officeCount?, memberCount?, pendingInvitations? }`; fields the caller cannot read are omitted, never 0) | 401, 403, 404 `TENANT_NOT_FOUND`, 422 `VALIDATION_ERROR` | active tenant membership (each field gated by its permission) |
| `GET /api/v1/tenants/{tenantId}/offices/{officeId}/summary` (`qrew1`) | 200 `OfficeSummaryDto` (`{ timeZone, todayOrdersByStatus?, pendingOrders?, todayOrdersBySource?, lowStockVariantCount? }`; fields the caller cannot read are omitted, never 0) | 401, 403, 404 `TENANT_NOT_FOUND` / `OFFICE_NOT_FOUND`, 422 `VALIDATION_ERROR` | `office.read` \| `office.profile.read` \| `office.commerce.order.read` \| `office.commerce.stock.read` |
| `GET /api/v1/platform/tenants?page&pageSize` (`qrew1`) | 200 `{ items: PlatformTenantListItemDto[], meta }` (`pageSize` defaults to 25, max 100; UI requests 100) | 401, 403, 422 | `platform.tenant.read` |
| `POST /api/v1/platform/tenants` (proposed) | 201 `PlatformTenantListItemDto` | 422 `VALIDATION_ERROR`, 403, 409 `TENANT_SLUG_CONFLICT` | `platform.tenant.manage` |
| `PATCH /api/v1/platform/tenants/{tenantId}` (proposed) | 200 `PlatformTenantListItemDto` | 422 `VALIDATION_ERROR`, 403, 404 `TENANT_NOT_FOUND`, 409 `TENANT_SLUG_CONFLICT` | `platform.tenant.manage` |
| `POST /api/v1/platform/tenants/{tenantId}/archive` (proposed) | 200 `PlatformTenantListItemDto` | 422 `VALIDATION_ERROR`, 403, 404 `TENANT_NOT_FOUND` | `platform.tenant.manage` |
| `DELETE /api/v1/platform/tenants/{tenantId}` (proposed) | 200 `DeletePlatformTenantResponse` (archive & 0 offices only) | 422 `VALIDATION_ERROR`, 403, 404 `TENANT_NOT_FOUND`, 409 `TENANT_NOT_ARCHIVED` / `TENANT_NOT_EMPTY` | `platform.tenant.manage` |
| `GET /api/v1/platform/tenants/{tenantId}/offices?page&pageSize` (`qrew1`) | 200 `{ items: PlatformTenantOfficeDto[], meta }` | 422 `VALIDATION_ERROR` (`tenantId` not a UUIDv7 or invalid pagination), 401, 403, 404 `TENANT_NOT_FOUND` | `platform.tenant.read` |
| `POST /api/v1/platform/tenants/{tenantId}/offices` (proposed) | 201 `PlatformTenantOfficeDto` | 422 `VALIDATION_ERROR`, 403, 404 `TENANT_NOT_FOUND`, 409 `TENANT_ARCHIVED` / `OFFICE_SLUG_CONFLICT` | `platform.tenant.manage` |
| `GET /api/v1/platform/tenants/{tenantId}/modules` (`qrew1`) | 200 `PlatformTenantModulesDto` (`{ tenantId, granted }`) | 401, 403, 404 `TENANT_NOT_FOUND`, 422 `VALIDATION_ERROR` | `platform.tenant.module.read` |
| `PUT /api/v1/platform/tenants/{tenantId}/modules` (`qrew1`) | 200 `PlatformTenantModulesDto` | 400, 401, 403, 404 `TENANT_NOT_FOUND`, 409 `MODULE_DEPENDENCY_MISSING` / `MODULE_HAS_DEPENDENTS`, 422 `VALIDATION_ERROR` | `platform.tenant.module.update` |
| `GET /api/v1/platform/tenants/{tenantId}/offices/{officeId}/modules` (`qrew1`) | 200 `PlatformOfficeModulesDto` (`{ tenantId, officeId, tenantGranted, granted, enabled }`) | 401, 403, 404 `TENANT_NOT_FOUND` / `OFFICE_NOT_FOUND`, 422 `VALIDATION_ERROR` | `platform.office.module.read` |
| `PUT /api/v1/platform/tenants/{tenantId}/offices/{officeId}/modules` (`qrew1`), body `{ granted, enabled }` | 200 `PlatformOfficeModulesDto` | 400, 401, 403, 404 `TENANT_NOT_FOUND` / `OFFICE_NOT_FOUND`, 409 `MODULE_NOT_GRANTED_TO_TENANT` / `MODULE_NOT_GRANTED_TO_OFFICE` / `MODULE_DEPENDENCY_MISSING` / `MODULE_HAS_DEPENDENTS`, 422 `VALIDATION_ERROR` | `platform.office.module.update` |
| `GET /api/v1/platform/tenants/{tenantId}/offices/{officeId}/currency` (`qrew1`) | 200 `CommerceOfficeSettingsDto` (`{ currency, minorUnits }`) | 401, 403 (`MODULE_NOT_GRANTED` if `settings` not granted), 404 `OFFICE_NOT_FOUND` / `OFFICE_SETTINGS_NOT_FOUND`, 422 `VALIDATION_ERROR` | `platform.office.module.read` |
| `PUT /api/v1/platform/tenants/{tenantId}/offices/{officeId}/currency` (`qrew1`) | 200 `CommerceOfficeSettingsDto` (`{ currency, minorUnits }`) | 401, 403 (`MODULE_NOT_GRANTED`), 404, 409 `CURRENCY_DECIMALS_LOCKED`, 422 `VALIDATION_ERROR` | `platform.office.module.update` |

### Office ownership (`qrew1`, Qrew#158 & #162)

All under `/api/v1/tenants/{tenantId}/offices`. A previous owner stays an office member without a role; the owner cannot be revoked, re-roled, suspended or removed (`409 OFFICE_OWNER_PROTECTED`).

| Endpoint | Success | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `GET /` | 200 `OfficeWithOwnerDto[]` (`owner` or `null`) | 401, 403, 404 | `office.read` |
| `PUT /{officeId}/owner` | 200 `OfficeOwnershipResponseDto` | 403 `TENANT_MEMBERSHIP_INACTIVE`, 404 `OFFICE_NOT_FOUND` / `MEMBERSHIP_NOT_FOUND`, 422 | `tenant.office.assign_owner` |
| `POST /{officeId}/ownership/transfer` | 200 `OfficeOwnershipResponseDto` | 403 `OWNER_TRANSFER_FORBIDDEN`, 404 `OFFICE_ASSIGNMENT_NOT_FOUND`, 422 | `tenant.office.assign_owner`, or `office.owner.transfer` as the current owner |
| `GET /{officeId}/assignable-roles` | 200 `AssignableOfficeRoleDto[]` (never Office Owner) | 403, 404 (archived too), 422 | `tenant.office.member.assign` |
| `POST /{officeId}/tenant-members` | **201** `OfficeAssignmentDto` | 403 `OWNER_ROLE_ASSIGNMENT_FORBIDDEN` / `TENANT_MEMBERSHIP_INACTIVE`, 404 `OFFICE_NOT_FOUND` / `ROLE_NOT_FOUND` / `MEMBERSHIP_NOT_FOUND`, 409 `OFFICE_MEMBER_ALREADY_EXISTS`, 422 | `tenant.office.member.assign` |

### Office invitations (`qrew1`, Qrew#140)

All under `/api/v1/tenants/{tenantId}/offices/{officeId}/invitations`. Accepting an office invitation keeps an existing active tenant member's tenant role and credentials unchanged (no new session cookie minted). Brand-new office-only invitees receive a `tenant_memberships` row with `roleId: null`, an `office_assignments` row for that office, and redirect to `/t/{tenantSlug}/offices/{officeId}`. A tenant invitation that also names the office carries a tenant role: the office doesn't list or revoke it (404), and an existing member who accepts it gets 409 `MEMBER_ALREADY_EXISTS`.

| Endpoint | Success | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `GET /` | 200 `TenantInvitationDto[]` | 401, 403, 404 | `office.member.read` |
| `POST /` | **201** `TenantInvitationDto` | 403 `MODULE_DISABLED` / `OWNER_ROLE_ASSIGNMENT_FORBIDDEN` / `CROSS_OFFICE_ROLE_DENIED` / `DELEGATION_LIMIT_EXCEEDED` (a role above the inviter's own permissions; the mock doesn't check it) / `TENANT_MEMBERSHIP_INACTIVE`, 404 `OFFICE_NOT_FOUND` / `ROLE_NOT_FOUND`, 409 `TENANT_ARCHIVED` / `OFFICE_MEMBER_ALREADY_EXISTS` / `INVITATION_ALREADY_PENDING`, 422, 502 `INVITATION_EMAIL_FAILED` | `office.member.add` (`members` module) |
| `DELETE /{invitationId}` | 200 `{ id, status: "revoked" }` | 403 `MODULE_DISABLED`, 404 `INVITATION_NOT_FOUND`, 409 `INVITATION_NOT_PENDING`, 422 | `office.member.add` (`members` module) |

### Account Hub & Tenant Portal (Issue #82)

| Endpoint | Success | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/me` (`qrew1`) | 200 `SessionResponseDto` (`{ authenticated: true, user }`) | 401 `UNAUTHORIZED` | authenticated universal session |
| `GET /api/v1/me/access` (`qrew1`) | 200 `AccessSnapshotDto` (`{ catalogVersion, subject, grants, entitlements, issuedAt, expiresAt }`) | 401 `UNAUTHORIZED` | authenticated session |
| `GET /api/v1/tenants` (`qrew1` + `AccountTenantItemDto` proposed fields) | 200 `AccountTenantItemDto[]` (bare array) | 401 `UNAUTHORIZED`, 403 `FORBIDDEN` | universal customer user |
| `POST /api/v1/tenants` (`qrew1` + `AccountTenantItemDto` response) | **201** `AccountTenantItemDto` | 400 (non-JSON), 401 `UNAUTHORIZED`, 403 `FORBIDDEN`, 409 `TENANT_SLUG_TAKEN` (`details[].field = "slug"`), 422 `VALIDATION_ERROR` | universal customer user |
| `GET /api/v1/t/{tenantSlug}` (`qrew1`) | 200 `TenantPortalSummaryDto` (`{ id, name, slug, status }`) | 422 `VALIDATION_ERROR` (bad slug), 404 `TENANT_NOT_FOUND` | public slug lookup |
| `GET /api/v1/tenants/{tenantId}/audit-logs?limit` (`qrew1`) | 200 `AuditLogDto[]` (newest first) | 422 `VALIDATION_ERROR`, 401, 403, 404 `TENANT_NOT_FOUND` | `shared.audit.event.read` |

Account Hub rules:
- **Slug uniqueness:** User-supplied `slug` on `POST /api/v1/tenants` is never auto-suffixed; a clash returns `409 TENANT_SLUG_TAKEN` with `details: [{ field: "slug", message }]`.
- **Suspended portal redirect:** `GET /api/v1/t/{tenantSlug}` resolves suspended tenants (`status: "suspended"`) as 200 so `/t/[slug]` redirects to `/tenant/{slug}/overview`.
- **Audit log description:** `AuditLogDto.metadata.description` carries the human-readable event text when present (mock populates it from `AuditLogEntry.description`).

### Company sign-in and client addresses (`qrew1`, Qrew#159 & #160)

| Endpoint | Success | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/public/hosts/{hostname}` | 200 `PublicHostDto` | 404 `NOT_FOUND` (unknown, pending, removed or malformed), 429 | public |
| `POST /api/v1/t/{tenantSlug}/auth/login` | 200 `TenantPortalAccessContextDto` or `{ twoFactorRequired: true }` | 401 `INVALID_CREDENTIALS`, 403 `TENANT_SUSPENDED` / `MEMBERSHIP_INACTIVE` / `EMAIL_NOT_VERIFIED` / `PLATFORM_ADMIN_CUSTOMER_ACCESS_DENIED`, 404 `TENANT_NOT_FOUND`, 422 | public |
| `POST /api/v1/t/{tenantSlug}/auth/two-factor`, body `{ code, method }` | 200 `TenantPortalAccessContextDto` | 400 (too many attempts), 401 (wrong code or expired challenge), 403, 404, 429 | the challenge cookie from login |

### Auth (`/sign-in` & `/sign-up`, Issue #83)

| Endpoint | Success | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/auth/demo-presets` (mock only) | 200 `DemoAuthPresetDto[]` | 403, 500 (via `mock_error`) | public in mock mode only |
| `POST /api/v1/auth/sign-in` (proposed) | 200 `AuthSessionResponseDto` | 400 (non-JSON), 401 `INVALID_CREDENTIALS`, 403, 422 `VALIDATION_ERROR` | public |
| `POST /api/v1/auth/sign-up` (proposed) | **201** `AuthSessionResponseDto` | 400 (non-JSON), 403, 409 `EMAIL_ALREADY_REGISTERED` (`details[].field = "email"`), 422 `VALIDATION_ERROR` | public |
| `POST /api/auth/sign-in/email` (Better Auth) | 200 `BetterAuthSignInSuccessResponse` or `{ twoFactorRedirect: true }` | 401 `INVALID_CREDENTIALS`, 403 `EMAIL_NOT_VERIFIED` | public |
| `POST /api/auth/two-factor/enable` (Better Auth) | 200 `{ totpURI, backupCodes }` | 400/401 `INVALID_PASSWORD` | authenticated universal session |
| `POST /api/auth/two-factor/verify-totp` (Better Auth) | 200 `BetterAuthTwoFactorVerifyResponse` | 401 `INVALID_TWO_FACTOR_AUTHENTICATION`, 400 `TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE`, 429 `ACCOUNT_TEMPORARILY_LOCKED` (10 failures → 15 min) | authenticated or pending 2FA challenge |
| `POST /api/auth/two-factor/verify-backup-code` (Better Auth) | 200 `BetterAuthTwoFactorVerifyResponse` (single-use) | 400/401 `INVALID_BACKUP_CODE`, 429 `ACCOUNT_TEMPORARILY_LOCKED` | pending 2FA challenge |
| `POST /api/auth/two-factor/disable` (Better Auth) | 200 `{ status }` | 400/401 `INVALID_PASSWORD` | authenticated universal session |

Auth rules:
- **Sign-in verification:** Requires trimmed `email` and non-empty `password` (1–128 chars → `422` if blank/invalid); verifies password against mock seed demo accounts or accounts registered via sign-up, returning `401 INVALID_CREDENTIALS` (`"Invalid email or password"`) on unknown email or password mismatch.
- **Sign-up validation & uniqueness:** Requires `name` (trimmed 2–120 chars), valid `email`, and `password` (8–128 chars); duplicate email (case-insensitive) returns `409 EMAIL_ALREADY_REGISTERED` with `details: [{ field: "email", message }]`.
- **Demo accounts:** Fictional credentials live exclusively in mock seed data (`src/mocks/demo-credentials.ts`), never in UI components or `http` builds.

### Subscription plans (proposed)

| Endpoint | Success | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/platform/subscription-plans?page&pageSize` | 200 `{ items: SubscriptionPlanDto[], meta }`, catalog order (built-ins, then custom plans by creation) | 422 (qrew1 pagination: `page` ≥ 1, `pageSize` 1–100), 403 | `platform.plan.read` |
| `GET /api/v1/platform/subscription-plans/{planId}` | 200 `SubscriptionPlanDto` | 422 (`planId` not a UUIDv7), 403, 404 `PLAN_NOT_FOUND` | `platform.plan.read` |
| `GET /api/v1/platform/subscription-plans/{planId}/tenants?page&pageSize` | 200 `{ items: PlatformTenantListItemDto[], meta }`, store order | 422, 403, 404 `PLAN_NOT_FOUND` | `platform.plan.read` |
| `POST /api/v1/platform/subscription-plans` | **201** `SubscriptionPlanDto` | 422 `VALIDATION_ERROR` (one `details[]` per field; 400 for a body that is not JSON), 403, 409 `PLAN_NAME_TAKEN` | `platform.plan.update` |
| `PATCH /api/v1/platform/subscription-plans/{planId}` | 200 `SubscriptionPlanDto` | 422 `VALIDATION_ERROR`, 400 `PLAN_BUILT_IN_IMMUTABLE` or a body that is not JSON, 403, 404, 409 `PLAN_NAME_TAKEN` | `platform.plan.update` |
| `DELETE /api/v1/platform/subscription-plans/{planId}?reassignTo={planId}` | **204**, no body | 422 (`reassignTo` malformed, unknown or the same plan), 403, 404 (also a second delete), 409 `PLAN_BUILT_IN`, 409 `PLAN_IN_USE` | `platform.plan.update` |
| `POST /api/v1/platform/subscription-plans/reset` | 200 `{ items, meta }` (page 1, pageSize 25) | 403 | `platform.plan.update` |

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

### Office workspace (proposed, Issue #43)

**Dynamic Configured Fields (Core Rule):**
- Per-office field definitions come from `OfficePageConfig.fields` (`src/lib/office-sections-config.ts`, persisted per office in the store/API).
- Records for **Clients**, **Staffs**, **Files**, and **Financials** each store a fixed core (`id`, `officeId`, timestamps, etc.) plus a dynamic `fields` map (`OfficeConfiguredFieldsSchema`) keyed by the office's `OfficeFieldConfig[]`.
- `validateOfficeConfiguredFields(fields, pageFieldConfigs, { partial })` / `buildConfiguredFieldsSchema(fieldConfigs)` validate submitted `fields` against the office's config — unknown keys, missing required fields, and wrong value types (`number`, `checkbox`, `email`, `url`, `select` options, `text`/`textarea`/`tel`/`date`) return `422 VALIDATION_ERROR` with one `details[]` entry per failing field (`details: [{ field: "fields.<key>", message }]`).
- Field editability is governed by the office's page config (`showInForm` / `enabled`) plus the record's edit permission (`office.ops.file.update`, `office.client.update`, `office.member.update`) — there are no separate per-field RBAC keys.
- No hard-coded office-specific columns (such as `category` or `contactPerson`) live in the contracts.

| Endpoint | Success | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/offices/{officeId}/config` | 200 `OfficeConfiguredPagesDto` | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_NOT_FOUND` | `office.settings.read` |
| `GET /api/v1/offices/{officeId}/config/workspace` | 200 `OfficeConfigWorkspaceDto` | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_NOT_FOUND` | `office.settings.read` |
| `GET /api/v1/offices/{officeId}/config/preview` | 200 `OfficeConfigPreviewDto` | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_NOT_FOUND` | `office.settings.read` |
| `PUT /api/v1/offices/{officeId}/config/draft` | 200 `OfficeConfigWorkspaceDto` | 400 (bad JSON), 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_NOT_FOUND`, 409 `OFFICE_CONFIG_CONFLICT` / `OFFICE_CONFIG_SYSTEM_FIELD_LOCKED` / `OFFICE_CURRENCY_LOCKED` | `office.settings.update` |
| `POST /api/v1/offices/{officeId}/config/publish` | 200 `PublishOfficeConfigResponse` | 400 (bad JSON), 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_NOT_FOUND`, 409 `OFFICE_CONFIG_CONFLICT` / `OFFICE_CONFIG_RENAME_CONFIRMATION_REQUIRED` / `OFFICE_CONFIG_SYSTEM_FIELD_LOCKED` / `OFFICE_CURRENCY_LOCKED` | `office.settings.update` |
| `POST /api/v1/offices/{officeId}/config/reset` | 200 `OfficeConfigWorkspaceDto` | 400 (bad JSON), 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_NOT_FOUND`, 409 `OFFICE_CONFIG_CONFLICT` | `office.settings.update` |
| `POST /api/v1/offices/{officeId}/config/clear-renamed-fields` | 200 `ClearRenamedOfficeFieldsResponse` | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_NOT_FOUND` | `office.settings.update` |
| `GET /api/v1/offices/{officeId}/settings` | 200 `OfficeSettingsDto` | 403, 404 `OFFICE_NOT_FOUND` | `office.settings.read` |
| `PATCH /api/v1/offices/{officeId}/settings` | 200 `OfficeSettingsDto` | 422 `VALIDATION_ERROR` (unknown or lowercase currency code), 403, 404 `OFFICE_NOT_FOUND`, 409 `OFFICE_CURRENCY_LOCKED` | `office.settings.update` |
| `GET /api/v1/offices/{officeId}/files?page&pageSize&lifecycleStatus&stageKey&clientId&search` | 200 `{ items: OfficeFileDto[], meta }` | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_NOT_FOUND` | `office.ops.file.read` |
| `POST /api/v1/offices/{officeId}/files` | 201 `OfficeFileDto` | 422 `VALIDATION_ERROR`, 403, 404 | `office.ops.file.create` |
| `PATCH /api/v1/offices/{officeId}/files/{fileId}` | 200 `OfficeFileDto` | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_FILE_NOT_FOUND`, 409 `OFFICE_RECORD_ARCHIVED` | `office.ops.file.update` |
| `POST /api/v1/offices/{officeId}/files/{fileId}/stage` | 200 `OfficeFileDto` | 422 `VALIDATION_ERROR` (unknown `targetStageKey` in `workflowVersionId`), 403, 404, 409 `OFFICE_RECORD_ARCHIVED` / `OFFICE_FILE_STAGE_INVALID` (unreachable stage) | `office.ops.file.update` / `office.ops.file.advance_stage` |
| `POST /api/v1/offices/{officeId}/files/{fileId}/archive` | 200 `OfficeFileDto` | 422 `VALIDATION_ERROR`, 403, 404 | `office.ops.file.archive` |
| `GET /api/v1/tenants/{tenantId}/offices/{officeId}/wallets?page&pageSize` (`qrew1`) | 200 `WalletListDto` | 401, 403, 404, 422 | `office.wallet.read` |
| `POST /api/v1/tenants/{tenantId}/offices/{officeId}/wallets` (`qrew1`) | 201 `WalletDto` | 401, 403, 404, 409 `WALLET_EXISTS`, 422 | `office.wallet.create` |
| `GET /api/v1/tenants/{tenantId}/offices/{officeId}/wallets/{walletId}` (`qrew1`) | 200 `WalletDto` | 401, 403, 404, 422 | `office.wallet.read` |
| `GET /api/v1/tenants/{tenantId}/offices/{officeId}/wallets/{walletId}/statement?page&pageSize` (`qrew1`) | 200 `WalletStatementDto` | 401, 403, 404, 422 | `office.wallet.read` |
| `POST /api/v1/tenants/{tenantId}/offices/{officeId}/wallets/{walletId}/settlements` (`qrew1`) | 201 `WalletTransactionDto` | 401, 403, 404, 422 | `office.wallet.settle` |
| `POST /api/v1/tenants/{tenantId}/offices/{officeId}/wallets/{walletId}/adjustments` (`qrew1`) | 201 `WalletTransactionDto` | 401, 403, 404, 422 | `office.wallet.adjust` |
| `GET /api/v1/tenants/{tenantId}/offices/{officeId}/requisitions?page&pageSize&walletId&fileId&status` (`qrew1`) | 200 `RequisitionListDto` | 401, 403, 404, 422 | `office.requisition.read` |
| `POST /api/v1/tenants/{tenantId}/offices/{officeId}/requisitions` (`qrew1`) | 201 `RequisitionDto` | 401, 403, 404, 422 | `office.requisition.create` |
| `POST /api/v1/tenants/{tenantId}/offices/{officeId}/requisitions/{requisitionId}/approve` (`qrew1`) | 200 `RequisitionDto` | 401, 403, 404, 409 `REQUISITION_STATE_CONFLICT`, 422 | `office.requisition.approve` |
| `POST /api/v1/tenants/{tenantId}/offices/{officeId}/requisitions/{requisitionId}/reject` (`qrew1`) | 200 `RequisitionDto` | 401, 403, 404, 409 `REQUISITION_STATE_CONFLICT`, 422 | `office.requisition.reject` |
| `POST /api/v1/tenants/{tenantId}/offices/{officeId}/requisitions/{requisitionId}/disburse` (`qrew1`) | 200 `RequisitionDto` | 401, 403, 404, 409 `REQUISITION_STATE_CONFLICT`, 422 | `office.requisition.disburse` |
| `GET /api/v1/tenants/{tenantId}/offices/{officeId}/expense-categories` (`qrew1`) | 200 `ExpenseCategoryListDto` | 401, 403, 404, 422 | `office.expense_category.read` |
| `POST /api/v1/tenants/{tenantId}/offices/{officeId}/expense-categories` (`qrew1`) | 201 `ExpenseCategoryDto` | 401, 403, 404, 409 `CATEGORY_TOKEN_TAKEN`, 422 | `office.expense_category.manage` |
| `PATCH /api/v1/tenants/{tenantId}/offices/{officeId}/expense-categories/{categoryId}` (`qrew1`) | 200 `ExpenseCategoryDto` | 401, 403, 404, 409 `CATEGORY_TOKEN_TAKEN`, 422 | `office.expense_category.manage` |
| `POST /api/v1/tenants/{tenantId}/offices/{officeId}/expense-categories/{categoryId}/archive` (`qrew1`) | 200 `ExpenseCategoryDto` | 401, 403, 404, 422 | `office.expense_category.manage` |
| `GET /api/v1/tenants/{tenantId}/offices/{officeId}/expenses?page&pageSize&walletId&fileId&clientId&categoryId&status&from&to` (`qrew1`) | 200 `ExpenseListDto` | 401, 403, 404, 422 | `office.expense.read` |
| `POST /api/v1/tenants/{tenantId}/offices/{officeId}/expenses` (`qrew1`) | 201 `ExpenseDto` | 401, 403, 404, 409 `CATEGORY_ARCHIVED`, 422 | `office.expense.create` |
| `POST /api/v1/tenants/{tenantId}/offices/{officeId}/expenses/{expenseId}/receipts/upload-url` (`qrew1`) | 200 `ReceiptUploadDto` | 401, 403, 404, 409 `EXPENSE_VOIDED`/`RECEIPT_LIMIT_REACHED`, 413, 415, 422, 503 | `office.expense.receipt.upload` |
| `POST /api/v1/tenants/{tenantId}/offices/{officeId}/expenses/{expenseId}/receipts` (`qrew1`) | 201 `ReceiptDto` | 401, 403, 404, 409 `EXPENSE_VOIDED`/`RECEIPT_LIMIT_REACHED`/`RECEIPT_ALREADY_ADDED`, 413, 422 `RECEIPT_KEY_INVALID`/`RECEIPT_NOT_UPLOADED`/`RECEIPT_CONTENT_MISMATCH`, 503 | `office.expense.receipt.upload` |
| `GET /api/v1/tenants/{tenantId}/offices/{officeId}/expenses/{expenseId}/receipts` (`qrew1`) | 200 `ReceiptListDto` (oldest first) | 401, 403, 404, 503 | `office.expense.read` and `office.expense.receipt.read` |
| `GET /api/v1/tenants/{tenantId}/offices/{officeId}/expenses/{expenseId}/receipts/{receiptId}/link` (`qrew1`) | 200 `ReceiptLinkDto` (5 minutes) | 401, 403, 404, 503 | `office.expense.read` and `office.expense.receipt.read` |
| `DELETE /api/v1/tenants/{tenantId}/offices/{officeId}/expenses/{expenseId}/receipts/{receiptId}` (`qrew1`) | 204 | 401, 403, 404, 409 `EXPENSE_VOIDED`, 503 | `office.expense.receipt.delete` |
| `GET /api/v1/tenants/{tenantId}/offices/{officeId}/expenses/totals?fileId&from&to` (`qrew1`) | 200 `ExpenseTotalsDto` | 401, 403, 404, 422 | `office.expense.read` |
| `POST /api/v1/tenants/{tenantId}/offices/{officeId}/expenses/{expenseId}/void` (`qrew1`) | 200 `ExpenseDto` | 401, 403, 404, 409 `EXPENSE_ALREADY_VOIDED`, 422 | `office.expense.void` |
| `GET /api/v1/offices/{officeId}/clients?page&pageSize&lifecycleStatus&search` | 200 `{ items: OfficeClientDto[], meta }` | 422 `VALIDATION_ERROR`, 403, 404 | `office.client.read` |
| `POST /api/v1/offices/{officeId}/clients` | 201 `OfficeClientDto` | 422 `VALIDATION_ERROR`, 403, 404 | `office.client.create` |
| `PATCH /api/v1/offices/{officeId}/clients/{clientId}` | 200 `OfficeClientDto` | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_CLIENT_NOT_FOUND`, 409 `OFFICE_RECORD_ARCHIVED` | `office.client.update` |
| `POST /api/v1/offices/{officeId}/clients/{clientId}/archive` | 200 `OfficeClientDto` | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_CLIENT_NOT_FOUND` | `office.client.archive` |
| `GET /api/v1/offices/{officeId}/staffs?page&pageSize&staffStatus&officeRole&search` | 200 `{ items: OfficeStaffDto[], meta }` | 422 `VALIDATION_ERROR`, 403, 404 | `office.member.read` |
| `PATCH /api/v1/offices/{officeId}/staffs/{staffId}` | 200 `OfficeStaffDto` | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_STAFF_NOT_FOUND` | `office.member.update` |
| `GET /api/v1/offices/{officeId}/workflows` | 200 `WorkflowWorkspaceResponse` (`{ folders, workflows }`) | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_NOT_FOUND` | `office.automation.workflow.read` |
| `POST /api/v1/offices/{officeId}/workflow-folders` | **201** `WorkflowFolderDto` | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_NOT_FOUND` / `FOLDER_NOT_FOUND` (`parentId`) | `office.automation.workflow.create` |
| `PATCH /api/v1/offices/{officeId}/workflow-folders/{folderId}` | 200 `WorkflowFolderDto` | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_NOT_FOUND` / `FOLDER_NOT_FOUND` | `office.automation.workflow.update` |
| `DELETE /api/v1/offices/{officeId}/workflow-folders/{folderId}` | **204**, no body | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_NOT_FOUND` / `FOLDER_NOT_FOUND`, 409 `FOLDER_NOT_EMPTY` | `office.automation.workflow.update` |
| `POST /api/v1/offices/{officeId}/workflows` | **201** `WorkflowDetailDto` | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_NOT_FOUND` / `FOLDER_NOT_FOUND` | `office.automation.workflow.create` |
| `GET /api/v1/offices/{officeId}/workflows/{workflowId}` | 200 `WorkflowDetailDto` | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_NOT_FOUND` / `WORKFLOW_NOT_FOUND` | `office.automation.workflow.read` |
| `PATCH /api/v1/offices/{officeId}/workflows/{workflowId}` | 200 `WorkflowDetailDto` | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_NOT_FOUND` / `WORKFLOW_NOT_FOUND` / `FOLDER_NOT_FOUND` | `office.automation.workflow.update` |
| `DELETE /api/v1/offices/{officeId}/workflows/{workflowId}` | **204**, no body | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_NOT_FOUND` / `WORKFLOW_NOT_FOUND` | `office.automation.workflow.delete_draft` |
| `PUT /api/v1/offices/{officeId}/workflows/{workflowId}/graph` | 200 `WorkflowDetailDto` | 422 `VALIDATION_ERROR`, 403, 404 `OFFICE_NOT_FOUND` / `WORKFLOW_NOT_FOUND` | `office.automation.workflow.update` |
| `POST /api/v1/offices/{officeId}/workflows/{workflowId}/publish` | 200 `WorkflowDetailDto` | 422 `VALIDATION_ERROR` (graph rules `details[]`), 403, 404 `OFFICE_NOT_FOUND` / `WORKFLOW_NOT_FOUND` | `office.automation.workflow.activate` |

### Invoice templates (`qrew1`, Qrew#125)

All under `/api/v1/tenants/{tenantId}/offices/{officeId}/invoice-templates`; office scope, then the `invoice_templates` module. An archived template refuses a draft save, publish and `isDefault`; Qrew still accepts a rename or new numbering (the screen offers neither).

| Endpoint | Success | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `GET /` | 200 `InvoiceTemplateListDto` (archived ones too) | 401, 403, 404 | `office.invoice_template.read` or `office.invoice.general.create` |
| `POST /` | 201 `InvoiceTemplateDto` | 404, 409 `TEMPLATE_CODE_TAKEN` / `INVOICE_NUMBER_FORMAT_CONFLICT`, 422 | `office.invoice_template.create` |
| `GET /{templateId}` | 200 `InvoiceTemplateDto` | 404 `INVOICE_TEMPLATE_NOT_FOUND` | `.read` |
| `PATCH /{templateId}` | 200 `InvoiceTemplateDto` | 409 `TEMPLATE_CODE_TAKEN` / `TEMPLATE_NOT_PUBLISHED` / `RECORD_ARCHIVED`, 422 | `.layout` |
| `PUT /{templateId}/draft` | 200 `InvoiceTemplateDto` | 403, 409 `STALE_LOCK_VERSION` / `RECORD_ARCHIVED`, 422 | by changed part: `.header_fields`, `.rows`, `.reserved_items`, `.layout` |
| `POST /{templateId}/publish` | 201 `InvoiceTemplateVersionDto` | 409 `STALE_LOCK_VERSION` / `RECORD_ARCHIVED` / `NOTHING_TO_PUBLISH`, 422 (one detail per formula problem) | `.publish` |
| `GET /{templateId}/versions` and `/{versionNo}` | 200 list / version | 404 `INVOICE_TEMPLATE_VERSION_NOT_FOUND` | `.read` |
| `PUT /{templateId}/numbering` | 200 `InvoiceTemplateDto` | 409 `INVOICE_NUMBER_FORMAT_CONFLICT`, 422 | `.numbering` |
| `GET /{templateId}/numbering/preview` | 200 `InvoiceNumberPreviewDto` (takes no number) | 404 | `.numbering` |
| `POST /{templateId}/archive` and `/restore` | 200 `InvoiceTemplateDto` | 404 | `.archive` |

Office rules (runtime `409`/`404`/`403` and atomic disbursement handler behavior will be exercised with MSW mock handlers in PR 3):
- **Published Office Configuration:** `GET /api/v1/offices/{officeId}/config` returns the **published** configuration of the office (from the Configuration Center's draft → preview → publish lifecycle), never an unpublished draft. Pages with no configured fields return empty arrays (`files: []`, `customers: []`, `staffs: []`), never missing keys.
- **Currency Inheritance & Consistency:** The office currency comes from the office settings (`GET /api/v1/offices/{officeId}/settings`). Prototype behaviour: a new office's settings row starts with `DEFAULT_PLAN_CURRENCY` (`USD`) until an admin changes it; the backend decides the real default at office creation. The server stamps the office currency on every new requisition, expense, file, wallet, and ledger transaction (create requests omit `currency`, and `.strict()` rejects clients that send it with `422 VALIDATION_ERROR`). Currency can only change while the office has no money records: once any wallet balance, requisition, expense, or ledger transaction exists, `PATCH /api/v1/offices/{officeId}/settings` with a different currency answers `409 OFFICE_CURRENCY_LOCKED`; sending the same value is a no-op `200`. Because the currency is locked once money exists, a mismatch cannot happen; the backend still asserts equality on disbursement and expense creation and answers `422 VALIDATION_ERROR` (`details: [{ field: "currency", message }]`) if it ever does not hold. All monetary amounts are integer minor units (`PositiveMinorAmountSchema` > 0; `SignedMinorAmountSchema` for wallet balances).
- **Wallets, Negative Balances & Expense Ledger:** Wallets **may go negative** when expenses exceed disbursements (product decision — never `409` on expense creation). Creating an expense debits the staff wallet (`type: "debit"`, `referenceType: "expense"`). Archiving/voiding an expense creates a compensating `credit` reversal (`referenceType: "expense_reversal"`) and subtracts `amountMinor` from the linked file's `totalExpensesMinor`. Un-archiving (`archived: false`) an archived expense re-applies it: creates a new `debit` transaction (`referenceType: "expense"`, same `referenceId`), reduces the staff wallet balance (which may go negative), and restores the linked file's `totalExpensesMinor`. Every ledger transaction's `amountMinor` is a positive magnitude (`> 0`); the sign comes from `type` (`credit` adds, `debit` subtracts).
- **Requisition Decisions, Self-Approval & Transition Response:** `OfficeRequisitionDto` carries `decidedBy`, `decidedByName`, `decidedAt`, and `rejectionReason` (all `null` while `pending`; populated on `approved`/`rejected`, with `rejectionReason` required when transitioning to `rejected` -> `422 VALIDATION_ERROR` if missing or blank). A requester **cannot** approve their own requisition (`requestedByUserId === actorUserId` -> `403 FORBIDDEN`). Requisitions have terminal states `disbursed` and `rejected` and no `lifecycleStatus` or archive endpoint. `POST .../transition` returns `TransitionRequisitionResponseSchema` (`{ requisition, ledgerTransaction }`), where `ledgerTransaction` is non-null iff `requisition.status === "disbursed"`, and `null` for `approved` / `rejected`.
- **QrewFlow Workflow Versioning & Stage Transitions:** Each office is seeded with a default published `created -> completed` workflow in QrewFlow data (`published: true`, `version: "1.0"`, `publishedVersionId` populated). Every folder, workflow, state, transition, and version id is a UUIDv7, and every route validates `officeId` (`404 OFFICE_NOT_FOUND` when unknown). Publishing freezes an immutable `WorkflowVersionDto` snapshot into `versions[]` (and updates `publishedVersionId`); `PUT .../graph` on a published workflow bumps the working draft version (`published: false`) without mutating any published `WorkflowVersionDto`, while renaming or moving (`PATCH .../workflows/{workflowId}`) never unpublishes or bumps the version. Folder deletion rejects non-empty folders (containing workflows or subfolders) with `409 FOLDER_NOT_EMPTY`, and unknown `folderId` / `parentId` values answer `404 FOLDER_NOT_FOUND`. `OfficeFileDto` stores both `workflowId` and `workflowVersionId`, keeping existing files pinned to the `workflowVersionId` they started on. Advancing stage returns `422 VALIDATION_ERROR` when `targetStageKey` does not exist in `workflowVersionId`, and `409 OFFICE_FILE_STAGE_INVALID` when the stage exists in that version but is not reachable via a directed edge from the current `stageKey`.
- **Soft-Archive:** Clients, Files, and Expenses are soft-archived (`lifecycleStatus: "archived"`), never hard-deleted; writes to archived Clients or Files fail with `409 OFFICE_RECORD_ARCHIVED`.
- **Shared `OfficeStaffDtoSchema`:** `OfficeStaffDtoSchema` is shared with the Office Staff screen refactor (S-A-ALIF) and will be reconciled if that screen lands first.
- **File Permission Split (`create` / `update` vs `office.ops.file.archive`):** `office.ops.file.create` governs creating files (`POST /files`); `office.ops.file.update` governs updating file metadata/configured fields (`PATCH /files/{fileId}`), and advancing QrewFlow stages (`POST /files/{fileId}/stage`, alongside `office.ops.file.advance_stage`). `office.ops.file.archive` is distinct and governs soft-archiving/restoring files (`POST /files/{fileId}/archive`).
- **Wallet & Ledger Scope Rule ("Own Wallet" vs Office-Wide):**
  - `Staff` (and non-finance `Approver`) has **self-scoped** wallet & ledger read access (`staffId === actorUserId` only; requesting another staff member's wallet or ledger transactions returns `403 FORBIDDEN`).
  - `Office Admin` and `Accountant` have **office-wide** wallet & ledger read access across all staff in that office.
- **Role-to-Permission Mapping (keys other than the `office:*` role labels exist in `OFFICE_PERMISSION_KEYS` in `proposed/office-common.ts`):**
  - **Owner / Tenant Admin / Office Admin (`office.profile.update`):** `office.settings.read`, `office.settings.update`, `office.ops.file.read`, `office.ops.file.create`, `office.ops.file.update`, `office.ops.file.archive`, `office.ops.file.advance_stage`, `office.client.read`, `office.client.create`, `office.client.update`, `office.client.archive`, `office.member.read`, `office.member.update`, `office.finance.requisition.read`, `office.finance.requisition.create`, `office.finance.requisition.update_amount`, `office.finance.requisition.approve`, `office.finance.requisition.reject`, `office.finance.requisition.disburse`, `office.finance.expense.read`, `office.finance.expense.create`, `office.finance.expense.void`, `office.finance.wallet.read` (office-wide).
  - **Office Manager / Approver (non-finance):** `office.settings.read`, `office.ops.file.read`, `office.ops.file.create`, `office.ops.file.update`, `office.ops.file.archive`, `office.ops.file.advance_stage`, `office.client.read`, `office.client.create`, `office.client.update`, `office.client.archive`, `office.member.read`, `office.finance.requisition.read`, `office.finance.requisition.create`, `office.finance.requisition.update_amount`, `office.finance.requisition.approve`, `office.finance.requisition.reject`, `office.finance.expense.read`, `office.finance.expense.create`, `office.finance.expense.void`, `office.finance.wallet.read` (self-scoped only).
  - **Finance / Accountant:** `office.settings.read`, `office.ops.file.read`, `office.client.read`, `office.member.read`, `office.finance.requisition.read`, `office.finance.requisition.approve`, `office.finance.requisition.reject`, `office.finance.requisition.disburse`, `office.finance.expense.read`, `office.finance.expense.create`, `office.finance.expense.void`, `office.finance.wallet.read` (office-wide).
  - **Staff / Member (`office.profile.read`):** `office.settings.read`, `office.ops.file.read`, `office.ops.file.create`, `office.ops.file.update`, `office.ops.file.advance_stage`, `office.client.read`, `office.finance.requisition.read`, `office.finance.requisition.create`, `office.finance.expense.read`, `office.finance.expense.create`, `office.finance.wallet.read` (self-scoped only).

### Member workspace (proposed, Issue #80)

| Endpoint | Success | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/members/{userId}/workspace` | 200 `MemberWorkspaceDto` | 422 `VALIDATION_ERROR`, 403, 404 `MEMBER_NOT_FOUND` | `office.workspace.read` (not enforced yet, #3) |
| `GET /api/v1/members/{userId}/tasks` | 200 `MemberTaskDto[]` | 422 `VALIDATION_ERROR`, 403, 404 `MEMBER_NOT_FOUND` | `office.workspace.task.read` (not enforced yet, #3) |
| `POST /api/v1/members/{userId}/tasks` | **201** `MemberTaskDto` | 400 (bad JSON), 422 `VALIDATION_ERROR`, 403, 404 `MEMBER_NOT_FOUND` / `DEPARTMENT_NOT_FOUND`, 409 `MEMBER_NOT_ASSIGNED` / `MEMBER_TASK_DUPLICATE` | `office.workspace.task.create` (not enforced yet, #3) |
| `PATCH /api/v1/members/{userId}/tasks/{taskId}` | 200 `MemberTaskDto` | 400 (bad JSON), 422 `VALIDATION_ERROR`, 403, 404 `MEMBER_NOT_FOUND` / `MEMBER_TASK_NOT_FOUND`, 409 `MEMBER_TASK_INVALID_TRANSITION` / `MEMBER_TASK_CONFLICT` | `office.workspace.task.update` (not enforced yet, #3) |
| `GET /api/v1/members/{userId}/activities` | 200 `MemberActivityDto[]` | 422 `VALIDATION_ERROR`, 403, 404 `MEMBER_NOT_FOUND` | `office.workspace.activity.read` (not enforced yet, #3) |

Member workspace rules:
- **Unassigned users:** A known user with no active `officeStaff` assignment returns `200` on `GET /workspace` with `tenant: null`, `office: null`, and `assignment: null` (`MemberView` shows the `"No office assignment"` empty state); `POST /tasks` rejects unassigned users with `409 MEMBER_NOT_ASSIGNED`.
- **Task validation & duplicates:** `.strict()` create payloads require `deptId` (UUIDv7 belonging to a department inside the member's assigned office **or** a department where the member has an explicit `departmentMembers` row — supporting specialist cross-office department assignments in seed data such as Mongla office staff belonging to Chittagong Security; any other department returns `404 DEPARTMENT_NOT_FOUND`), trimmed `title` (1–200 chars), allowed `category` and `priority`, and trimmed `dueTime` (1–60 chars). Creating a non-completed (`Pending` or `In Progress`) task with the same normalized title in the same department returns `409 MEMBER_TASK_DUPLICATE`.
- **Allowed status transitions & optimistic concurrency:** Allowed transitions are `Pending → Completed`, `In Progress → Completed`, and `Completed → In Progress`; any other transition returns `409 MEMBER_TASK_INVALID_TRANSITION`. If `expectedStatus` is sent and differs from the current status (e.g. updated in another tab), `PATCH` returns `409 MEMBER_TASK_CONFLICT`.
- **Own-data scope & demo switcher:** Task lookups and updates require `task.userId === userId` (cross-user task IDs return `404 MEMBER_TASK_NOT_FOUND`). Creating or toggling a task appends a shift/task event with an ISO 8601 `createdAt` timestamp to the member's activity feed. `MemberWorkspaceDto` does not return other users (`switchableMembers`); the Member switcher bar is strictly client-side and mock/demo-only (`#3`).

### Super Admin — Platform Access & Platform Settings (proposed, Issue #88)

| Endpoint | Success | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/super-admin/platform-users` | 200 `PlatformUserDto[]` (bare array) | 403 | `platform.member.read` (not enforced yet, #3) |
| `GET /api/v1/super-admin/platform-roles` | 200 `PlatformRoleSummaryDto[]` | 403 | `platform.member.read` (not enforced yet, #3) |
| `POST /api/v1/super-admin/platform-users` | **201** `PlatformUserDto` | 400 (bad JSON), 403, 409 `EMAIL_ALREADY_REGISTERED`, 422 `VALIDATION_ERROR` | `platform.member.add` (not enforced yet, #3) |
| `PATCH /api/v1/super-admin/platform-users/{userId}` | 200 `PlatformUserDto` | 400 (bad JSON), 403, 404 `PLATFORM_USER_NOT_FOUND`, 409 `PLATFORM_ROLE_CONFLICT` / `LAST_PLATFORM_ADMIN`, 422 `VALIDATION_ERROR` | `platform.member.assign_role` (not enforced yet, #3) |
| `DELETE /api/v1/super-admin/platform-users/{userId}` | **204**, no body | 403, 404 `PLATFORM_USER_NOT_FOUND`, 409 `LAST_PLATFORM_ADMIN`, 422 `VALIDATION_ERROR` | `platform.member.remove` (not enforced yet, #3) |
| `GET /api/v1/super-admin/platform-settings` | 200 `PlatformSettingsDto \| null` | 403 | `platform.setting.read` (not enforced yet, #3) |
| `PATCH /api/v1/super-admin/platform-settings` | 200 `PlatformSettingsDto` | 400 (bad JSON), 403, 409 `PLATFORM_SETTING_LOCKED`, 422 `VALIDATION_ERROR` | `platform.setting.update` (not enforced yet, #3) |

Super Admin Access & Settings rules:
- **Role existence & naming:** `platformRole` on create/update must match an existing platform role (`"Platform Owner"`, `"Platform Admin"`, `"Platform User"` — consistent with `roles.platform` and #89); unknown role names return `422 VALIDATION_ERROR` with `details[].field = "platformRole"`.
- **Separation of duties:** A user holding an active/existing `"Tenant Owner"` membership cannot be promoted to `"Platform Owner"` (`409 PLATFORM_ROLE_CONFLICT`).
- **Last platform admin protection:** Demoting, suspending, or deleting a user that would leave `0` active `"Platform Owner"` accounts or `0` combined active `"Platform Owner"` + `"Platform Admin"` accounts returns `409 LAST_PLATFORM_ADMIN`.
- **Locked vs editable platform settings:** Ten baseline safety invariants (`mfaRequirement`, `reauthForSensitiveActions`, `revokeSessionsOnRoleChange`, `platformRootDomain`, `tenantSubdomainFormat`, `customDomainVerificationRequired`, `tlsEnforcement`, `coreSecurityEventLogging`, `sensitiveActionLogging`, `adminAuditOwnActions`) cannot be changed via `PATCH` (`409 PLATFORM_SETTING_LOCKED`); the 9 editable settings enforce typed bounds (`422 VALIDATION_ERROR`) and keep *Data Retention & Recovery* fields editable.

### Profile, Appearance & Two-Factor (proposed, Issue #81)

| Endpoint | Success | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/profile?workspace&tenantId&officeId&deptId&userId` | 200 `ProfileDto \| null` | 422 `VALIDATION_ERROR`, 403, 404 `PROFILE_NOT_FOUND` | authenticated caller (self) |
| `PATCH /api/v1/profile?...` | 200 `ProfileDto` | 400 (bad JSON), 422 `VALIDATION_ERROR`, 403, 404 `PROFILE_NOT_FOUND`, 409 `EMAIL_ALREADY_REGISTERED` | authenticated caller (self) |
| `DELETE /api/v1/profile?...` | 200 `ProfileDto` (restores defaults) | 422 `VALIDATION_ERROR`, 403, 404 `PROFILE_NOT_FOUND` | authenticated caller (self) |
| `POST /api/v1/profile/password?...` | 200 `ChangePasswordResponse` | 400 (bad JSON), 422 `VALIDATION_ERROR` / `INVALID_CURRENT_PASSWORD`, 403, 404 `PROFILE_NOT_FOUND` | authenticated caller (self) |
| `POST /api/v1/profile/two-factor/enroll?...` | 200 `TwoFactorEnrollResponse` | 422 `VALIDATION_ERROR`, 403, 404 `PROFILE_NOT_FOUND`, 409 `TWO_FACTOR_ALREADY_ENABLED` | authenticated caller (self) |
| `POST /api/v1/profile/two-factor/confirm?...` | 200 `TwoFactorConfirmResponse` | 400 (bad JSON), 422 `VALIDATION_ERROR` / `INVALID_TWO_FACTOR_CODE`, 403, 404 `PROFILE_NOT_FOUND`, 409 `TWO_FACTOR_NOT_ENROLLED` / `TWO_FACTOR_ALREADY_ENABLED` | authenticated caller (self) |
| `GET /api/v1/profile/two-factor/backup-codes?...` | 200 `TwoFactorBackupCodesResponse` | 422 `VALIDATION_ERROR`, 403, 404 `PROFILE_NOT_FOUND`, 409 `TWO_FACTOR_NOT_ENABLED` | authenticated caller (self) |
| `POST /api/v1/profile/two-factor/disable?...` | 200 `TwoFactorDisableResponse` | 422 `VALIDATION_ERROR`, 403, 404 `PROFILE_NOT_FOUND`, 409 `TWO_FACTOR_NOT_ENABLED` | authenticated caller (self) |
| `GET /api/v1/profile/appearance?workspace&tenantId&officeId&deptId&userId` | 200 `ProfileAppearanceDto \| null` | 422 `VALIDATION_ERROR`, 403, 404 `TENANT_NOT_FOUND` | authenticated caller (self) |
| `PUT /api/v1/profile/appearance?...` | 200 `ProfileAppearanceDto` | 400 (bad JSON), 403 `APPEARANCE_FEATURE_DISABLED`, 404 `TENANT_NOT_FOUND`, 422 `VALIDATION_ERROR` | authenticated caller (self, gated by tenant Theme Package) |
| `POST /api/v1/profile/appearance/reset?...` | 200 `ProfileAppearanceDto` | 422 `VALIDATION_ERROR`, 403, 404 `TENANT_NOT_FOUND` | authenticated caller (self) |

Profile & Appearance rules:
- **Per-user isolation:** Profile, 2FA, and personal appearance changes affect only the signed-in user within their resolved scope (`tenantId` or `__platform__`).
- **Tenant Theme Package bounds:** `PUT /api/v1/profile/appearance` rejects `globalMode` when `!allowModeSwitch` (`403`), `presetId` selection when `!allowPresetSwitch && !allowSeedBuilder` (`403`), unknown or unbundled `presetId` (`422 VALIDATION_ERROR`), `customPresets` edits when `!allowSeedBuilder` (`403`), token `overrides` when `!allowTokenOverrides` (`403`), and `customRules`/`useCustomRules` when `!allowWorkspaceRules` (`403`).
- **Two-factor lifecycle:** `enroll` generates a runtime TOTP key and URI (never seeded), `confirm` validates a 6-digit code and returns single-use recovery codes, `backup-codes` requires active 2FA (`409` otherwise), and `disable` requires active 2FA (`409` otherwise).

### Permission keys and catalog (`qrew1`)

| Endpoint | Success | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/permissions` | 200 `PermissionCatalogItemDto[]` (flat, active entries) | 401 `UNAUTHORIZED` | authenticated session |

Permission rules:
- **Two separate scopes (Qrew ADR-0011).** A tenant role works on tenant pages only and an office assignment on office pages only; a tenant grant never covers an office. Every office route needs an active assignment (`403 FORBIDDEN`), and an assignment or membership may hold no role (`roleId: null`), which grants nothing.
- **Built-in roles.** Only Tenant Owner and Office Owner, each holding every active permission of its own scope. Selects never hand them out (`403 OWNER_ROLE_ASSIGNMENT_FORBIDDEN`, `403 OWNER_INVITE_FORBIDDEN`), they are read-only (`409 ROLE_BUILT_IN`), and the last owner cannot be demoted or removed (`409 LAST_OWNER_PROTECTED`).
- **Role permissions.** A role takes keys of its own scope plus shared ones (`403 PERMISSION_SCOPE_INELIGIBLE`), never an owner-only key (`403 PERMISSION_OWNER_ONLY`); unknown keys are `422`.
- **Qrew owns the keys.** Keys use dot notation (`office.commerce.product.read`, `office.profile.read`, `platform.tenant.read`). Never invent one. A missing key is a Qrew issue.
- **Proposed keys.** Screens that do not ship at launch use the names in [Qrew#23](https://github.com/shahriarkhansakib/Qrew/issues/23), listed once in `PROPOSED_PERMISSION_KEYS`. A route-policy test fails on any other key. Qrew does not enforce these yet.
- **Modules, not plans.** The access snapshot lists each office's enabled `modules` (19 atomic keys), and a permission of a disabled module is not in the office grant. `moduleOfPermission` (`src/lib/access.ts`) copies Qrew's `permission-modules.ts`; a permission not listed there is core. Without its module the answer is `not-entitled`. Office routes of a disabled module answer `403 MODULE_DISABLED`. Plan features do not gate permissions.
- **Platform administrators.** Qrew gives them platform grants only. The mock also keeps any customer memberships a demo platform user holds.
- **Catalog display.** Qrew's entries have no title, read/write/danger type or sensitive flag, so screens show the description and group by `scopeType` and `moduleKey`.

### Tenant Overview, Offices & Members (proposed, Issue #73)

| Endpoint | Success | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/tenants/{tenantId}/overview` | 200 `TenantOverviewDto` | 403, 404 `TENANT_NOT_FOUND`, 422 `VALIDATION_ERROR` | `tenant.read` (not enforced yet, #3) |
| `GET /api/v1/tenants/{tenantId}/offices` | 200 `TenantOfficeDto[]` | 403, 404 `TENANT_NOT_FOUND`, 422 `VALIDATION_ERROR` | `office.read` (not enforced yet, #3) |
| `POST /api/v1/tenants/{tenantId}/offices` | **201** `TenantOfficeDto` | 400 (bad JSON), 403, 404 `TENANT_NOT_FOUND`, 409 `TENANT_ARCHIVED` / `OFFICE_SLUG_CONFLICT`, 422 `VALIDATION_ERROR` | `office.create` (not enforced yet, #3) |
| `PATCH /api/v1/tenants/{tenantId}/offices/{officeId}` | 200 `TenantOfficeDto` | 400 (bad JSON), 403 (also `OFFICE_ARCHIVE_OWNER_ONLY`: a `status` change, archive or restore, is Tenant Owner only), 404 `TENANT_NOT_FOUND` / `OFFICE_NOT_FOUND`, 422 `VALIDATION_ERROR` | `office.profile.update` (not enforced yet, #3) |
| `DELETE /api/v1/tenants/{tenantId}/offices/{officeId}` | **204**, no body | 403, 404 `TENANT_NOT_FOUND` / `OFFICE_NOT_FOUND`, 422 `VALIDATION_ERROR` | `office.delete` (not enforced yet, #3) |
| `GET /api/v1/tenants/{tenantId}/members` | 200 `TenantMembersDirectoryDto` | 403, 404 `TENANT_NOT_FOUND`, 422 `VALIDATION_ERROR` | `tenant.member.read` (not enforced yet, #3) |
| `POST /api/v1/tenants/{tenantId}/members` | **201** `TenantMemberDto` | 400 (bad JSON), 403, 404 `TENANT_NOT_FOUND` / `USER_NOT_FOUND`, 409 `MEMBER_ALREADY_EXISTS` / `PLATFORM_OWNER_RESTRICTED`, 422 `VALIDATION_ERROR` | `tenant.member.invite` (not enforced yet, #3) |
| `PATCH /api/v1/tenants/{tenantId}/members/{userId}` | 200 `TenantMemberDto` | 400 (bad JSON), 403, 404 `TENANT_NOT_FOUND` / `MEMBER_NOT_FOUND`, 409 `PLATFORM_OWNER_RESTRICTED`, 422 `VALIDATION_ERROR` | `tenant.member.assign_role` (not enforced yet, #3) |
| `DELETE /api/v1/tenants/{tenantId}/members/{userId}` | **204**, no body | 403, 404 `TENANT_NOT_FOUND` / `MEMBER_NOT_FOUND`, 422 `VALIDATION_ERROR` | `tenant.member.remove` (not enforced yet, #3) |

Tenant workspace rules:
- **Office slug & lifecycle:** Creating an office under a suspended tenant returns `409 TENANT_ARCHIVED`. User-supplied office slugs must be unique within the tenant (`409 OFFICE_SLUG_CONFLICT` with `details[].field = "slug"`); omitted slugs auto-generate uniquely within the tenant. `PATCH`/`DELETE` verify `office.tenantId === tenantId` (`404 OFFICE_NOT_FOUND` on cross-tenant ids), and `DELETE` revokes all `officeStaff` rows for that office.
- **Member roles & Platform Owner separation:** `POST`/`PATCH` validate `tenantRole` against the tenant's assignable roles (`422 VALIDATION_ERROR` with `details[].field = "tenantRole"`), reject duplicate membership (`409 MEMBER_ALREADY_EXISTS`), and forbid assigning `"Tenant Owner"` to a `"Platform Owner"` (`409 PLATFORM_OWNER_RESTRICTED`). `DELETE` cascades removal to all `officeStaff` rows in child offices of that tenant.

### Product images (`qrew1`, Qrew#55)

| Endpoint | Success | Errors | Permission |
| :--- | :--- | :--- | :--- |
| `POST .../commerce/products/{productId}/images/upload-url` | 200 `ImageUploadDto` (`uploadUrl`, `storageKey`, `expiresAt`, valid 5 minutes) | 422 `VALIDATION_ERROR` (type not jpeg/png/webp, `bytes` 0 or over 5 MB), 404 `PRODUCT_NOT_FOUND` / `VARIANT_NOT_FOUND`, 409 `RECORD_ARCHIVED` / `IMAGE_LIMIT_REACHED`, 503 `IMAGES_NOT_CONFIGURED` | `office.commerce.product.update` |
| `POST .../images` | **201** `ProductImageDto` | 422 `IMAGE_KEY_INVALID` / `IMAGE_NOT_UPLOADED` / `IMAGE_MISMATCH`, 404, 409 `IMAGE_ALREADY_ADDED` / `IMAGE_LIMIT_REACHED` / `RECORD_ARCHIVED`, 503 | `office.commerce.product.update` |
| `PATCH .../images/order` | 200 `{ items: ProductImageDto[] }` | 422 `IMAGE_ORDER_INVALID` (list every image exactly once), 503 | `office.commerce.product.update` |
| `PATCH .../images/{imageId}` | 200 `ProductImageDto` (`alt` / `variantId`, `null` clears) | 404 `IMAGE_NOT_FOUND` / `VARIANT_NOT_FOUND`, 409 `RECORD_ARCHIVED`, 503 | `office.commerce.product.update` |
| `DELETE .../images/{imageId}` | **204**, no body (the file is deleted too) | 404 `IMAGE_NOT_FOUND`, 503 | `office.commerce.product.update` |

Image rules:
- **Direct upload:** the browser `PUT`s the file to `uploadUrl` with the same `Content-Type` (object storage, cross-origin, not a Qrew call): the one `fetch` exception, `apiUploadPresigned` in `src/api/client.ts`, sends only `Content-Type` and omits credentials. Storage answers a plain `403` for an expired URL or another type or size. Then `POST .../images` with the `storageKey` confirms it; the image exists only after that.
- **Limits:** jpeg, png, webp, at most 5 MB, at most 20 images per product (`409 IMAGE_LIMIT_REACHED`, also when asking for an upload URL).
- **Order and variants:** a new image goes last (`position` max + 1). An image belongs to the whole product (`variantId: null`) or to one active variant of that product. `ProductDto.images` is ordered by `position`.
- **Not configured:** without object storage every image route answers `503 IMAGES_NOT_CONFIGURED` and product DTOs return `images: []`; the UI then hides the upload area with a short note.
- **Order lines:** `OrderItemDto` carries no product id or image, so the order thumbnail matches the product by name, only when exactly one loaded product has that name (placeholder otherwise). Ask Qrew for an `imageUrl` on order items.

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
4. Update `qrew1/manifest.json` with `pnpm check:contracts -- --update-qrew1`.
5. Run `pnpm typecheck`, `pnpm check:contracts`, and `pnpm test`: the contract tests in `src/mocks/__tests__/` fail when
   a mock no longer matches.

## No API spec or endpoint registry here

Never add an OpenAPI file, an endpoint registry or a spec generator to this repository
(`pnpm check:contracts` fails if the old ones come back). Qrew generates its spec from its real
routes at `/api/openapi.json`; a second, hand-kept copy only cost merge conflicts and failed CI.
A new endpoint needs exactly three things here:

1. its Zod schemas in `qrew1/` (copied) or `proposed/`;
2. its typed call in `src/api/endpoints/`, with a hook;
3. its mock handler with a contract test in `src/mocks/__tests__/`.

- **Workspace enum note:** `ProfileWorkspaceSchema` (`proposed/profile.ts`) uses `"docs"` (replacing `"ui-components"`).
