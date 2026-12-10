# `qrew1` E-commerce v1 Planned Database Schema

`docs/schema/qrew1.sql` is the conceptual pre-migration PostgreSQL DDL specification for the **`qrew1` E-commerce v1** backend launch. It is designed and reviewed in `wiring.qrew` alongside the Zod contracts (`src/contracts/`) and OpenAPI spec (`public/spec/openapi.json`) before backend migrations are written.

## Schema Lifecycle

1. **Design & Review (`wiring.qrew`):**
   - `docs/schema/qrew1.sql` captures tables, primary/foreign keys, composite tenant/office scoping, `CHECK` invariants, partial unique indexes, and structured `JSONB` column metadata.
   - `docs/schema/jsonb-manifest.json` links every `JSONB` column to its Zod 4 contract in `src/contracts/` via `z.toJSONSchema()`.
   - `scripts/check-schema-sql.mjs` enforces structural invariants in CI via `pnpm test:scripts` (and `pnpm schema:check`).
2. **Interactive ERD (`docs/schema/erd/`):**
   - `pnpm schema:erd` builds the static Liam ERD (`@liam-hq/cli`) directly from `docs/schema/qrew1.sql`.
   - The generated `docs/schema/erd/` bundle is gitignored and ready to mount inside `/docs` after `#104`.
3. **Graduation to `qrew1`:**
   - Once `qrew1` owns live PostgreSQL migrations, `docs/schema/qrew1.sql` moves into `qrew1`'s migration pipeline and Liam ERD runs in `qrew1` CI.

## Commands

| Command | Purpose |
| :--- | :--- |
| `pnpm schema:check` | Validate `docs/schema/qrew1.sql` invariants and verify `docs/schema/jsonb-manifest.json` is up to date |
| `pnpm schema:jsonb` | Regenerate `docs/schema/jsonb-manifest.json` from `docs/schema/qrew1.sql` and `src/contracts/` |
| `pnpm schema:erd` | Build the interactive Liam ERD static bundle in `docs/schema/erd/` |

## Domain & Multi-Tenant Invariants

- **18 E-commerce v1 Tables:**
  - **Identity, Tenancy, Plans & Audit (6):** `subscription_plans`, `users`, `sessions`, `tenants`, `tenant_members`, `audit_logs`
  - **Office & Minimal Configuration (4):** `offices`, `office_settings`, `office_staff`, `office_page_configs`
  - **E-commerce Operations (8):** `office_products`, `office_product_media`, `office_stock_movements`, `office_customers`, `office_suppliers`, `office_orders`, `office_order_items`, `office_product_reviews`
- **UUIDv7 Primary Keys:** Every table declares an explicit `UUID PRIMARY KEY` populated by application-generated UUIDv7.
- **Composite Tenant + Office Scoping:** Every `office_*` table carries `(tenant_id, office_id)` with a composite foreign key to `offices (tenant_id, id)` and composite child FKs (`(tenant_id, office_id, <record_id>)`), preventing cross-tenant or cross-office joins at the database level.
- **Minor-Unit Money & Currency Lock:** All monetary amounts use `BIGINT` integer minor units paired with `CHAR(3)` uppercase ISO 4217 currency codes (`CHECK (currency ~ '^[A-Z]{3}$')`). Office currency lives in `office_settings.currency` and locks once any `office_products` or `office_orders` row exists (`409 OFFICE_CURRENCY_LOCKED`).
- **Soft-Archive vs. Append-Only:**
  - Mutable office/tenant/user records use nullable `archived_at TIMESTAMPTZ` (no hard deletes; writes to archived rows return `409 OFFICE_RECORD_ARCHIVED`) and partial unique indexes (`WHERE archived_at IS NULL`) so slugs, SKUs, codes, and emails can be reused safely after archiving.
  - `audit_logs` and `office_stock_movements` are strictly append-only (no `updated_at`, no `archived_at`), with `office_stock_movements` enforcing `CHECK (delta_qty <> 0)` and `CHECK (updated_stock >= 0 AND updated_stock = previous_stock + delta_qty)`.
- **Media Guardrails (`office_product_media`):** Enforces `size_bytes > 0 AND size_bytes <= 2097152` (2 MB), `mime_type IN ('image/jpeg', 'image/png', 'image/webp')`, and forbids inline `data:` URLs.
- **Structured `JSONB` Contracts:** Every `JSONB` column stays a single typed `JSONB` column annotated with `COMMENT ON COLUMN`:
  ```sql
  COMMENT ON COLUMN <table>.<column> IS
    'jsonb: kind=<static-versioned|config-driven-dynamic|semi-structured>; schema=<ZodSchema>; [field=<prop>;] [collection=array;] contract=<src/contracts/...>; index=<opaque|gin-jsonb-path-ops|expression> | <description>';
  ```
  Columns with `index=gin-jsonb-path-ops` declare a matching `USING GIN (<column> jsonb_path_ops)` index.

## Out of Scope (v1.1+)

Standard Office tables (`office_files`, `workflows`, `workflow_versions`, `office_requisitions`, `office_expenses`, `office_wallets`, `office_wallet_transactions`) and custom role / invoice-template tables will be appended in v1.1 after `#74`–`#77` stabilize.
