import {
  ACCOUNT_HUB_ENDPOINTS,
  AUTH_ENDPOINTS,
  LANDING_ENDPOINTS,
} from "./auth-account-landing";
import { COMMERCE_CUSTOMERS_ENDPOINTS } from "./commerce-customers";
import { COMMERCE_ORDERS_ENDPOINTS } from "./commerce-orders";
import { COMMERCE_PRODUCTS_ENDPOINTS } from "./commerce-products";
import { COMMERCE_STOCK_ENDPOINTS } from "./commerce-stock";
import { FINANCES_ENDPOINTS } from "./finances";
import { OFFICE_ADMIN_SETTINGS_ENDPOINTS } from "./office-admin-settings";
import { OFFICE_ECOMMERCE_ENDPOINTS } from "./office-ecommerce";
import { OFFICE_FINANCIALS_ENDPOINTS, OFFICE_ROLES_ENDPOINTS } from "./office-finance-roles";
import { OFFICE_INVOICE_TEMPLATES_ENDPOINTS } from "./office-invoice-templates";
import {
  OFFICE_CONFIG_ENDPOINTS,
  OFFICE_FILES_ENDPOINTS,
  OFFICE_RECORDS_ENDPOINTS,
  OFFICE_SETTINGS_ENDPOINTS,
} from "./office-operations";
import {
  PERMISSION_CATALOG_ENDPOINTS,
  PLATFORM_ACCESS_ENDPOINTS,
  PLATFORM_SETTINGS_ENDPOINTS,
  THEME_PACKAGES_ENDPOINTS,
} from "./platform-admin";
import {
  PLATFORM_TENANTS_ENDPOINTS,
  SUBSCRIPTION_PLANS_ENDPOINTS,
} from "./platform-tenants-plans";
import { MEMBER_ENDPOINTS, PROFILE_ENDPOINTS } from "./profile-member";
import { MODULE_CONFIG_ENDPOINTS } from "./module-config";
import {
  TENANT_ROLES_ENDPOINTS,
  TENANT_SETTINGS_ENDPOINTS,
} from "./tenant";
import { TENANT_WORKSPACE_ENDPOINTS } from "./tenant-workspace";
import type { EndpointDefinition } from "./types";
import { WORKFLOWS_ENDPOINTS } from "./workflows";

export * from "./types";

export const DOMAIN_DESCRIPTIONS: Readonly<Record<string, string>> = {
  "account-hub": "Authenticated session, account-holder tenants, portal slug lookup, and audit logs.",
  auth: "Sign in, sign up, and mock-mode demo credential presets.",
  landing: "Public platform and tenant landing pages.",
  member: "Member workspace context, shift checklist tasks, and activity feed.",
  "module-config": "Tenant-wide vocabulary labels, per-office module configuration (labels, settings), and platform field-definition mirrors.",
  "office-config": "Published office page field configurations and renamed-field cleanup.",
  "office-ecommerce": "Office-scoped e-commerce products, media uploads, inventory, orders, reviews, customers, and suppliers.",
  "office-files": "Office files and QrewFlow stage advancement.",
  "office-invoice-templates": "Office-scoped invoice templates, header grid layout, token pool, and formula definitions.",
  "office-financials": "Office requisitions, expenses, staff wallets, and ledger transactions.",
  finances: "Client ledger statements, balances, money receipts, manual adjustments, and office payment methods.",
  "office-records": "Office clients and staff records with dynamic configured fields.",
  "office-roles": "Office-scoped RBAC role studio and staff role assignments.",
  "office-settings": "Per-office ISO 4217 currency configuration.",
  "permission-catalog": "Canonical shared permission catalog across platform, tenant, and office scopes.",
  "platform-access": "Super Admin platform administrator directory and role assignments.",
  "platform-settings": "Super Admin global platform safety invariants and editable policies.",
  "platform-tenants": "Platform Admin tenant directory, lifecycle management, and nested office creation.",
  profile: "Personal profile, password management, TOTP two-factor auth, and Theme Package-bounded appearance.",
  "subscription-plans": "Platform subscription plan catalog, quotas, entitlements, and tenant reassignment.",
  "tenant-roles": "Tenant-scoped RBAC role studio for tenant and office roles.",
  "tenant-settings": "Tenant organization profile, custom domain, and plan summary.",
  "tenant-workspace": "Tenant overview summary, branch office CRUD, and tenant membership management.",
  "theme-packages": "Per-tenant Theme Package deliverable configuration in Super Admin.",
  workflows: "Office-scoped QrewFlow folders, workflow graphs, and immutable published versions.",
};

export const API_ENDPOINTS: readonly EndpointDefinition[] = [
  ...AUTH_ENDPOINTS,
  ...ACCOUNT_HUB_ENDPOINTS,
  ...LANDING_ENDPOINTS,
  ...PLATFORM_TENANTS_ENDPOINTS,
  ...SUBSCRIPTION_PLANS_ENDPOINTS,
  ...PERMISSION_CATALOG_ENDPOINTS,
  ...PLATFORM_ACCESS_ENDPOINTS,
  ...PLATFORM_SETTINGS_ENDPOINTS,
  ...THEME_PACKAGES_ENDPOINTS,
  ...TENANT_ROLES_ENDPOINTS,
  ...TENANT_SETTINGS_ENDPOINTS,
  ...TENANT_WORKSPACE_ENDPOINTS,
  ...PROFILE_ENDPOINTS,
  ...MEMBER_ENDPOINTS,
  ...OFFICE_SETTINGS_ENDPOINTS,
  ...OFFICE_ADMIN_SETTINGS_ENDPOINTS,
  ...OFFICE_CONFIG_ENDPOINTS,
  ...MODULE_CONFIG_ENDPOINTS,
  ...OFFICE_INVOICE_TEMPLATES_ENDPOINTS,
  ...OFFICE_FILES_ENDPOINTS,
  ...OFFICE_FINANCIALS_ENDPOINTS,
  ...FINANCES_ENDPOINTS,
  ...OFFICE_RECORDS_ENDPOINTS,
  ...OFFICE_ROLES_ENDPOINTS,
  ...COMMERCE_CUSTOMERS_ENDPOINTS,
  ...COMMERCE_ORDERS_ENDPOINTS,
  ...COMMERCE_PRODUCTS_ENDPOINTS,
  ...COMMERCE_STOCK_ENDPOINTS,
  ...OFFICE_ECOMMERCE_ENDPOINTS,
  ...WORKFLOWS_ENDPOINTS,
];
