-- ============================================================================
-- qrew1 E-commerce v1 — Planned PostgreSQL DDL Specification
-- ============================================================================
-- Conceptual pre-migration schema design owned by wiring.qrew.
-- Once qrew1 owns live PostgreSQL migrations, this DDL graduates into qrew1.
--
-- Core invariants encoded here:
--   1. All primary keys are application-generated UUIDv7 stored as UUID.
--   2. Every monetary column uses BIGINT integer minor units (never FLOAT/NUMERIC),
--      paired with a CHAR(3) uppercase ISO 4217 currency code.
--   3. Every office-scoped table carries (tenant_id, office_id) with a composite
--      foreign key to offices (tenant_id, id) so cross-tenant leaks are impossible.
--   4. Soft-archived tables use nullable archived_at TIMESTAMPTZ and partial unique
--      indexes (WHERE archived_at IS NULL) so identifiers can be reused safely.
--   5. audit_logs and office_stock_movements are strictly append-only (no updated_at,
--      no archived_at).
--   6. Every JSONB column has a structured COMMENT ON COLUMN naming its kind,
--      linked Zod schema in src/contracts/, and PostgreSQL indexing strategy.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Identity, Tenancy, Plans & Audit
-- ----------------------------------------------------------------------------

CREATE TABLE subscription_plans (
  id UUID PRIMARY KEY,
  key VARCHAR(80) NOT NULL CHECK (LENGTH(TRIM(key)) >= 1),
  name VARCHAR(80) NOT NULL CHECK (LENGTH(TRIM(name)) >= 1),
  tagline VARCHAR(160) NOT NULL DEFAULT '',
  badge VARCHAR(40) NOT NULL DEFAULT '',
  accent_color CHAR(7) CHECK (accent_color IS NULL OR accent_color ~ '^#[0-9A-F]{6}$'),
  currency CHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  monthly_price_minor BIGINT NOT NULL CHECK (monthly_price_minor >= 0 AND monthly_price_minor <= 1000000000000),
  annual_price_minor BIGINT NOT NULL CHECK (annual_price_minor >= 0 AND annual_price_minor <= 1000000000000),
  is_popular BOOLEAN NOT NULL DEFAULT FALSE,
  is_custom BOOLEAN NOT NULL DEFAULT TRUE,
  audit_retention VARCHAR(40) NOT NULL DEFAULT '1 Year',
  support_sla VARCHAR(40) NOT NULL DEFAULT '4h Priority',
  quotas JSONB NOT NULL,
  entitlements JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX uq_subscription_plans_key_ci
  ON subscription_plans (LOWER(key));

CREATE UNIQUE INDEX uq_subscription_plans_name_ci
  ON subscription_plans (LOWER(name));

CREATE UNIQUE INDEX uq_subscription_plans_single_popular
  ON subscription_plans (is_popular)
  WHERE is_popular = TRUE;

COMMENT ON COLUMN subscription_plans.quotas IS
  'jsonb: kind=static-versioned; schema=PlanQuotasSchema; contract=src/contracts/proposed/subscription-plans.ts; index=opaque | Fixed 5-quota object (offices, staff, clients, storageGB, invoicesPerMonth)';

COMMENT ON COLUMN subscription_plans.entitlements IS
  'jsonb: kind=static-versioned; schema=PlanEntitlementSchema; collection=array; contract=src/contracts/proposed/subscription-plans.ts; index=opaque | Ordered array of { name, included } feature flags (max 50)';


CREATE TABLE users (
  id UUID PRIMARY KEY,
  email VARCHAR(320) NOT NULL CHECK (LENGTH(TRIM(email)) >= 3),
  name VARCHAR(120) NOT NULL CHECK (LENGTH(TRIM(name)) >= 2),
  password_hash TEXT NOT NULL CHECK (LENGTH(password_hash) >= 1),
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_users_email_active
  ON users (LOWER(email))
  WHERE archived_at IS NULL;


CREATE TABLE sessions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  ip_address INET,
  user_agent VARCHAR(512),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_sessions_expiry CHECK (expires_at > created_at)
);

CREATE INDEX idx_sessions_user_active
  ON sessions (user_id, expires_at DESC)
  WHERE revoked_at IS NULL;


CREATE TABLE tenants (
  id UUID PRIMARY KEY,
  name VARCHAR(160) NOT NULL CHECK (LENGTH(TRIM(name)) >= 2),
  slug VARCHAR(63) NOT NULL CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND LENGTH(slug) >= 2),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  lifecycle_status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (
    lifecycle_status IN ('active', 'trial', 'expired', 'pending', 'suspended', 'cancelled')
  ),
  plan_id UUID NOT NULL REFERENCES subscription_plans (id),
  owner_user_id UUID NOT NULL REFERENCES users (id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at TIMESTAMPTZ,
  CONSTRAINT chk_tenants_status_sync CHECK ((status = 'suspended') = (lifecycle_status = 'suspended'))
);

CREATE UNIQUE INDEX uq_tenants_slug_active
  ON tenants (slug)
  WHERE archived_at IS NULL;

CREATE INDEX idx_tenants_plan_id
  ON tenants (plan_id)
  WHERE archived_at IS NULL;


CREATE TABLE tenant_members (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants (id),
  user_id UUID NOT NULL REFERENCES users (id),
  role_key VARCHAR(80) NOT NULL CHECK (LENGTH(TRIM(role_key)) >= 1),
  membership_status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (
    membership_status IN ('active', 'suspended', 'revoked')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_tenant_members_tenant_user UNIQUE (tenant_id, user_id)
);

CREATE INDEX idx_tenant_members_user_id
  ON tenant_members (user_id, membership_status);


-- ----------------------------------------------------------------------------
-- 2. Office & Minimal Configuration
-- ----------------------------------------------------------------------------

CREATE TABLE offices (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES tenants (id),
  name VARCHAR(160) NOT NULL CHECK (LENGTH(TRIM(name)) >= 1),
  slug VARCHAR(63) NOT NULL CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND LENGTH(slug) >= 2),
  location VARCHAR(200) NOT NULL DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  lifecycle_status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (
    lifecycle_status IN ('active', 'suspended', 'archived')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at TIMESTAMPTZ,
  CONSTRAINT uq_offices_tenant_id UNIQUE (tenant_id, id),
  CONSTRAINT chk_offices_status_sync CHECK ((status = 'archived') = (lifecycle_status = 'archived')),
  CONSTRAINT chk_offices_archived_at_sync CHECK ((status = 'archived') = (archived_at IS NOT NULL))
);

CREATE UNIQUE INDEX uq_offices_tenant_slug_active
  ON offices (tenant_id, slug)
  WHERE archived_at IS NULL;


CREATE TABLE audit_logs (
  id UUID PRIMARY KEY,
  actor_user_id UUID REFERENCES users (id),
  actor_email VARCHAR(320),
  actor_name VARCHAR(120),
  tenant_id UUID REFERENCES tenants (id),
  office_id UUID,
  scope_type VARCHAR(20) NOT NULL CHECK (scope_type IN ('authn', 'platform', 'tenant', 'office')),
  action VARCHAR(120) NOT NULL CHECK (LENGTH(TRIM(action)) >= 1),
  target_type VARCHAR(80) NOT NULL CHECK (LENGTH(TRIM(target_type)) >= 1),
  target_id VARCHAR(128) NOT NULL CHECK (LENGTH(TRIM(target_id)) >= 1),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_audit_logs_office_requires_tenant CHECK (office_id IS NULL OR tenant_id IS NOT NULL),
  CONSTRAINT fk_audit_logs_office FOREIGN KEY (tenant_id, office_id) REFERENCES offices (tenant_id, id)
);

CREATE INDEX idx_audit_logs_tenant_created
  ON audit_logs (tenant_id, created_at DESC);

CREATE INDEX idx_audit_logs_office_created
  ON audit_logs (tenant_id, office_id, created_at DESC)
  WHERE office_id IS NOT NULL;

CREATE INDEX idx_audit_logs_metadata_gin
  ON audit_logs USING GIN (metadata jsonb_path_ops);

COMMENT ON COLUMN audit_logs.metadata IS
  'jsonb: kind=semi-structured; schema=AuditLogDtoSchema; field=metadata; contract=src/contracts/qrew1/authz.ts; index=gin-jsonb-path-ops | Append-only event metadata including human-readable description and diff context';


CREATE TABLE office_settings (
  office_id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_office_settings_office FOREIGN KEY (tenant_id, office_id) REFERENCES offices (tenant_id, id)
);


CREATE TABLE office_staff (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  office_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES users (id),
  staff_code VARCHAR(64) NOT NULL CHECK (LENGTH(TRIM(staff_code)) >= 1),
  name VARCHAR(160) NOT NULL CHECK (LENGTH(TRIM(name)) >= 1),
  email VARCHAR(320) NOT NULL CHECK (LENGTH(TRIM(email)) >= 3),
  office_role VARCHAR(120) NOT NULL CHECK (LENGTH(TRIM(office_role)) >= 1),
  staff_status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (staff_status IN ('active', 'on_leave')),
  currency CHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  wallet_balance_minor BIGINT NOT NULL DEFAULT 0 CHECK (
    wallet_balance_minor >= -1000000000000 AND wallet_balance_minor <= 1000000000000
  ),
  fields JSONB NOT NULL DEFAULT '{}'::jsonb,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at TIMESTAMPTZ,
  CONSTRAINT fk_office_staff_office FOREIGN KEY (tenant_id, office_id) REFERENCES offices (tenant_id, id),
  CONSTRAINT uq_office_staff_scope_id UNIQUE (tenant_id, office_id, id)
);

CREATE UNIQUE INDEX uq_office_staff_user_active
  ON office_staff (tenant_id, office_id, user_id)
  WHERE archived_at IS NULL;

CREATE UNIQUE INDEX uq_office_staff_code_active
  ON office_staff (tenant_id, office_id, LOWER(staff_code))
  WHERE archived_at IS NULL;

CREATE INDEX idx_office_staff_fields_gin
  ON office_staff USING GIN (fields jsonb_path_ops);

COMMENT ON COLUMN office_staff.fields IS
  'jsonb: kind=config-driven-dynamic; schema=OfficeConfiguredFieldsSchema; contract=src/contracts/proposed/office-common.ts; index=gin-jsonb-path-ops | Per-office dynamic fields validated against office_page_configs.pages->staffs';


CREATE TABLE office_page_configs (
  office_id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  mode VARCHAR(20) NOT NULL DEFAULT 'ecommerce' CHECK (mode IN ('ecommerce', 'standard')),
  schema_version INTEGER NOT NULL DEFAULT 1 CHECK (schema_version >= 1),
  pages JSONB NOT NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_office_page_configs_office FOREIGN KEY (tenant_id, office_id) REFERENCES offices (tenant_id, id)
);

COMMENT ON COLUMN office_page_configs.pages IS
  'jsonb: kind=static-versioned; schema=OfficeConfiguredPagesDtoSchema; field=pages; contract=src/contracts/proposed/office-config.ts; index=opaque | Published per-page field definitions (files, customers, staffs, products, suppliers, orders), schema_version=1';


-- ----------------------------------------------------------------------------
-- 3. E-commerce Operations
-- ----------------------------------------------------------------------------

CREATE TABLE office_products (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  office_id UUID NOT NULL,
  name VARCHAR(160) NOT NULL CHECK (LENGTH(TRIM(name)) >= 1),
  sku VARCHAR(64) NOT NULL CHECK (LENGTH(TRIM(sku)) >= 1),
  price_minor BIGINT NOT NULL CHECK (price_minor >= 0 AND price_minor <= 1000000000000),
  currency CHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  committed INTEGER NOT NULL DEFAULT 0 CHECK (committed >= 0),
  unavailable INTEGER NOT NULL DEFAULT 0 CHECK (unavailable >= 0),
  incoming INTEGER NOT NULL DEFAULT 0 CHECK (incoming >= 0),
  minimum INTEGER NOT NULL DEFAULT 0 CHECK (minimum >= 0),
  category VARCHAR(80) NOT NULL CHECK (LENGTH(TRIM(category)) >= 1),
  description VARCHAR(2000) NOT NULL CHECK (LENGTH(TRIM(description)) >= 1),
  lifecycle_status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (lifecycle_status IN ('active', 'archived')),
  fields JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at TIMESTAMPTZ,
  CONSTRAINT fk_office_products_office FOREIGN KEY (tenant_id, office_id) REFERENCES offices (tenant_id, id),
  CONSTRAINT uq_office_products_scope_id UNIQUE (tenant_id, office_id, id),
  CONSTRAINT chk_office_products_lifecycle_sync CHECK ((lifecycle_status = 'archived') = (archived_at IS NOT NULL))
);

CREATE UNIQUE INDEX uq_office_products_sku_active
  ON office_products (tenant_id, office_id, LOWER(sku))
  WHERE archived_at IS NULL;

CREATE INDEX idx_office_products_category_active
  ON office_products (tenant_id, office_id, category)
  WHERE archived_at IS NULL;

CREATE INDEX idx_office_products_fields_gin
  ON office_products USING GIN (fields jsonb_path_ops);

COMMENT ON COLUMN office_products.fields IS
  'jsonb: kind=config-driven-dynamic; schema=OfficeConfiguredFieldsSchema; contract=src/contracts/proposed/office-common.ts; index=gin-jsonb-path-ops | Per-office dynamic product attributes validated against office_page_configs.pages->products';


CREATE TABLE office_product_media (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  office_id UUID NOT NULL,
  product_id UUID NOT NULL,
  file_name VARCHAR(255) NOT NULL CHECK (LENGTH(TRIM(file_name)) >= 1),
  mime_type VARCHAR(32) NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 2097152),
  object_key VARCHAR(255) NOT NULL CHECK (LENGTH(TRIM(object_key)) >= 1),
  url VARCHAR(500) NOT NULL CHECK (LENGTH(TRIM(url)) >= 1 AND LOWER(url) NOT LIKE 'data:%'),
  is_primary BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at TIMESTAMPTZ,
  CONSTRAINT fk_office_product_media_office FOREIGN KEY (tenant_id, office_id) REFERENCES offices (tenant_id, id),
  CONSTRAINT fk_office_product_media_product FOREIGN KEY (tenant_id, office_id, product_id)
    REFERENCES office_products (tenant_id, office_id, id)
);

CREATE UNIQUE INDEX uq_office_product_media_object_key_active
  ON office_product_media (tenant_id, office_id, object_key)
  WHERE archived_at IS NULL;

CREATE UNIQUE INDEX uq_office_product_media_primary_active
  ON office_product_media (tenant_id, office_id, product_id)
  WHERE is_primary = TRUE AND archived_at IS NULL;


CREATE TABLE office_suppliers (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  office_id UUID NOT NULL,
  name VARCHAR(160) NOT NULL CHECK (LENGTH(TRIM(name)) >= 1),
  contact_person VARCHAR(120) NOT NULL DEFAULT '',
  email VARCHAR(160) NOT NULL DEFAULT '',
  phone VARCHAR(40) NOT NULL DEFAULT '',
  address VARCHAR(300) NOT NULL DEFAULT '',
  website VARCHAR(240) NOT NULL DEFAULT '',
  notes VARCHAR(500) NOT NULL DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  lifecycle_status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (lifecycle_status IN ('active', 'archived')),
  fields JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at TIMESTAMPTZ,
  CONSTRAINT fk_office_suppliers_office FOREIGN KEY (tenant_id, office_id) REFERENCES offices (tenant_id, id),
  CONSTRAINT uq_office_suppliers_scope_id UNIQUE (tenant_id, office_id, id),
  CONSTRAINT chk_office_suppliers_lifecycle_sync CHECK ((lifecycle_status = 'archived') = (archived_at IS NOT NULL))
);

CREATE UNIQUE INDEX uq_office_suppliers_name_active
  ON office_suppliers (tenant_id, office_id, LOWER(name))
  WHERE archived_at IS NULL;

CREATE UNIQUE INDEX uq_office_suppliers_email_active
  ON office_suppliers (tenant_id, office_id, LOWER(email))
  WHERE archived_at IS NULL AND email <> '';

CREATE INDEX idx_office_suppliers_fields_gin
  ON office_suppliers USING GIN (fields jsonb_path_ops);

COMMENT ON COLUMN office_suppliers.fields IS
  'jsonb: kind=config-driven-dynamic; schema=OfficeConfiguredFieldsSchema; contract=src/contracts/proposed/office-common.ts; index=gin-jsonb-path-ops | Per-office dynamic supplier fields validated against office_page_configs.pages->suppliers';


CREATE TABLE office_stock_movements (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  office_id UUID NOT NULL,
  product_id UUID NOT NULL,
  supplier_id UUID,
  performed_by_user_id UUID REFERENCES users (id),
  performed_by VARCHAR(120) NOT NULL CHECK (LENGTH(TRIM(performed_by)) >= 1),
  transaction_type VARCHAR(80) NOT NULL CHECK (LENGTH(TRIM(transaction_type)) >= 1),
  reason VARCHAR(120) NOT NULL CHECK (LENGTH(TRIM(reason)) >= 1),
  previous_stock INTEGER NOT NULL CHECK (previous_stock >= 0),
  delta_qty INTEGER NOT NULL CHECK (delta_qty <> 0),
  updated_stock INTEGER NOT NULL CHECK (updated_stock >= 0 AND updated_stock = previous_stock + delta_qty),
  reference_number VARCHAR(120) NOT NULL DEFAULT '',
  notes VARCHAR(500) NOT NULL DEFAULT '',
  purchase_cost_minor BIGINT CHECK (
    purchase_cost_minor IS NULL OR (purchase_cost_minor >= 0 AND purchase_cost_minor <= 1000000000000)
  ),
  currency CHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_office_stock_movements_office FOREIGN KEY (tenant_id, office_id) REFERENCES offices (tenant_id, id),
  CONSTRAINT fk_office_stock_movements_product FOREIGN KEY (tenant_id, office_id, product_id)
    REFERENCES office_products (tenant_id, office_id, id),
  CONSTRAINT fk_office_stock_movements_supplier FOREIGN KEY (tenant_id, office_id, supplier_id)
    REFERENCES office_suppliers (tenant_id, office_id, id)
);

CREATE INDEX idx_office_stock_movements_product_created
  ON office_stock_movements (tenant_id, office_id, product_id, created_at DESC);


CREATE TABLE office_customers (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  office_id UUID NOT NULL,
  name VARCHAR(160) NOT NULL CHECK (LENGTH(TRIM(name)) >= 1),
  email VARCHAR(160) NOT NULL DEFAULT '',
  phone VARCHAR(40) NOT NULL DEFAULT '',
  address VARCHAR(300) NOT NULL DEFAULT '',
  lifecycle_status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (lifecycle_status IN ('active', 'archived')),
  fields JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at TIMESTAMPTZ,
  CONSTRAINT fk_office_customers_office FOREIGN KEY (tenant_id, office_id) REFERENCES offices (tenant_id, id),
  CONSTRAINT uq_office_customers_scope_id UNIQUE (tenant_id, office_id, id),
  CONSTRAINT chk_office_customers_lifecycle_sync CHECK ((lifecycle_status = 'archived') = (archived_at IS NOT NULL))
);

CREATE UNIQUE INDEX uq_office_customers_email_active
  ON office_customers (tenant_id, office_id, LOWER(email))
  WHERE archived_at IS NULL AND email <> '';

CREATE INDEX idx_office_customers_fields_gin
  ON office_customers USING GIN (fields jsonb_path_ops);

COMMENT ON COLUMN office_customers.fields IS
  'jsonb: kind=config-driven-dynamic; schema=OfficeConfiguredFieldsSchema; contract=src/contracts/proposed/office-common.ts; index=gin-jsonb-path-ops | Per-office dynamic customer fields validated against office_page_configs.pages->customers';


CREATE TABLE office_orders (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  office_id UUID NOT NULL,
  order_code VARCHAR(40) NOT NULL CHECK (LENGTH(TRIM(order_code)) >= 1),
  customer_id UUID,
  customer_name VARCHAR(160) NOT NULL CHECK (LENGTH(TRIM(customer_name)) >= 1),
  email VARCHAR(160) NOT NULL DEFAULT '',
  phone VARCHAR(40) NOT NULL DEFAULT '',
  address VARCHAR(300) NOT NULL DEFAULT '',
  total_minor BIGINT NOT NULL CHECK (total_minor >= 0 AND total_minor <= 1000000000000),
  currency CHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  payment_status VARCHAR(60) NOT NULL CHECK (LENGTH(TRIM(payment_status)) >= 1),
  payment_reference VARCHAR(80) NOT NULL DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (
    status IN ('Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled')
  ),
  shipping_method VARCHAR(80) NOT NULL CHECK (LENGTH(TRIM(shipping_method)) >= 1),
  shipping_reference VARCHAR(120) NOT NULL DEFAULT '',
  stock_committed BOOLEAN NOT NULL DEFAULT FALSE,
  stock_deducted BOOLEAN NOT NULL DEFAULT FALSE,
  fields JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at TIMESTAMPTZ,
  CONSTRAINT fk_office_orders_office FOREIGN KEY (tenant_id, office_id) REFERENCES offices (tenant_id, id),
  CONSTRAINT fk_office_orders_customer FOREIGN KEY (tenant_id, office_id, customer_id)
    REFERENCES office_customers (tenant_id, office_id, id),
  CONSTRAINT uq_office_orders_scope_id UNIQUE (tenant_id, office_id, id)
);

CREATE UNIQUE INDEX uq_office_orders_code_active
  ON office_orders (tenant_id, office_id, LOWER(order_code))
  WHERE archived_at IS NULL;

CREATE INDEX idx_office_orders_status_created
  ON office_orders (tenant_id, office_id, status, created_at DESC)
  WHERE archived_at IS NULL;

CREATE INDEX idx_office_orders_fields_gin
  ON office_orders USING GIN (fields jsonb_path_ops);

COMMENT ON COLUMN office_orders.fields IS
  'jsonb: kind=config-driven-dynamic; schema=OfficeConfiguredFieldsSchema; contract=src/contracts/proposed/office-common.ts; index=gin-jsonb-path-ops | Per-office dynamic order fields validated against office_page_configs.pages->orders';


CREATE TABLE office_order_items (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  office_id UUID NOT NULL,
  order_id UUID NOT NULL,
  product_id UUID NOT NULL,
  product_name VARCHAR(160) NOT NULL CHECK (LENGTH(TRIM(product_name)) >= 1),
  quantity INTEGER NOT NULL CHECK (quantity > 0 AND quantity <= 100000),
  unit_price_minor BIGINT NOT NULL CHECK (unit_price_minor >= 0 AND unit_price_minor <= 1000000000000),
  currency CHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_office_order_items_office FOREIGN KEY (tenant_id, office_id) REFERENCES offices (tenant_id, id),
  CONSTRAINT fk_office_order_items_order FOREIGN KEY (tenant_id, office_id, order_id)
    REFERENCES office_orders (tenant_id, office_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_office_order_items_product FOREIGN KEY (tenant_id, office_id, product_id)
    REFERENCES office_products (tenant_id, office_id, id)
);

CREATE INDEX idx_office_order_items_order_id
  ON office_order_items (tenant_id, office_id, order_id);


CREATE TABLE office_product_reviews (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  office_id UUID NOT NULL,
  order_id UUID NOT NULL,
  product_id UUID NOT NULL,
  customer_id UUID,
  customer_name VARCHAR(160) NOT NULL CHECK (LENGTH(TRIM(customer_name)) >= 1),
  rating SMALLINT NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment VARCHAR(1000) NOT NULL CHECK (LENGTH(TRIM(comment)) >= 1),
  status VARCHAR(20) NOT NULL DEFAULT 'Published' CHECK (status IN ('Published', 'Hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at TIMESTAMPTZ,
  CONSTRAINT fk_office_product_reviews_office FOREIGN KEY (tenant_id, office_id) REFERENCES offices (tenant_id, id),
  CONSTRAINT fk_office_product_reviews_order FOREIGN KEY (tenant_id, office_id, order_id)
    REFERENCES office_orders (tenant_id, office_id, id),
  CONSTRAINT fk_office_product_reviews_product FOREIGN KEY (tenant_id, office_id, product_id)
    REFERENCES office_products (tenant_id, office_id, id),
  CONSTRAINT fk_office_product_reviews_customer FOREIGN KEY (tenant_id, office_id, customer_id)
    REFERENCES office_customers (tenant_id, office_id, id)
);

CREATE UNIQUE INDEX uq_office_product_reviews_order_product_active
  ON office_product_reviews (tenant_id, office_id, order_id, product_id)
  WHERE archived_at IS NULL;
