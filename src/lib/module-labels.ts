import type {
  CustomFieldEntity,
  InventoryModuleSettings,
  ModuleLabelsInput,
  OfficeModuleKey,
  OrdersModuleSettings,
  ResolvedModuleLabels,
  ResolvedTenantLabels,
  TenantLabelsInput,
} from "@/contracts";
import { buildTerms, DEFAULT_TERMS } from "./terms";

/** All 8 customer-facing feature modules that have a dedicated per-module config page. */
export const CONFIGURABLE_FEATURE_MODULES: readonly OfficeModuleKey[] = [
  "customers",
  "products",
  "inventory",
  "orders",
  "suppliers",
  "channels",
  "ops_files",
  "workspace_tasks",
];

/** Canonical `/office-config/<t>/<o>/<view>` slug for each configurable module. */
export const MODULE_CONFIG_VIEW_BY_KEY: Readonly<Partial<Record<OfficeModuleKey, string>>> = {
  customers: "customers-config",
  products: "products-config",
  inventory: "inventory-config",
  orders: "orders-config",
  suppliers: "suppliers-config",
  channels: "channels-config",
  ops_files: "ops-files-config",
  workspace_tasks: "workspace-tasks-config",
};

/** Maps `/office-config/<t>/<o>/<view>` (including legacy aliases) to `OfficeModuleKey`. */
export const MODULE_KEY_BY_CONFIG_VIEW: Readonly<Record<string, OfficeModuleKey>> = {
  "customers-config": "customers",
  "clients-config": "customers",
  "products-config": "products",
  "inventory-config": "inventory",
  "orders-config": "orders",
  "suppliers-config": "suppliers",
  "channels-config": "channels",
  "ops-files-config": "ops_files",
  "files-config": "ops_files",
  "workspace-tasks-config": "workspace_tasks",
};

/** Custom field entities owned by each module's config page. */
export const MODULE_CUSTOM_FIELD_ENTITIES: Readonly<
  Partial<Record<OfficeModuleKey, readonly CustomFieldEntity[]>>
> = {
  products: ["product", "variant"],
  customers: ["customer"],
};

export const MODULE_STATUS_DEFAULTS: Readonly<
  Partial<Record<OfficeModuleKey, Readonly<Record<string, string>>>>
> = {
  orders: {
    pending: "Pending",
    confirmed: "Confirmed",
    shipped: "Shipped",
    delivered: "Delivered",
    cancelled: "Cancelled",
  },
};

export const DEFAULT_ORDERS_SETTINGS: OrdersModuleSettings = {
  numberPrefix: "ORD-",
  defaultDeliveryFeeMinor: 0,
};

export const DEFAULT_INVENTORY_SETTINGS: InventoryModuleSettings = {
  defaultLowStockThreshold: 10,
};

export const DEFAULT_MODULE_LABELS: Readonly<Record<OfficeModuleKey, ResolvedModuleLabels>> = {
  customers: { navLabel: "Customers", singular: "Customer", plural: "Customers", statusLabels: {} },
  products: { navLabel: "Products", singular: "Product", plural: "Products", statusLabels: {} },
  inventory: { navLabel: "Inventory", singular: "Inventory Item", plural: "Inventory Items", statusLabels: {} },
  orders: {
    navLabel: "Orders",
    singular: "Order",
    plural: "Orders",
    statusLabels: { ...MODULE_STATUS_DEFAULTS.orders },
  },
  suppliers: { navLabel: "Suppliers", singular: "Supplier", plural: "Suppliers", statusLabels: {} },
  channels: { navLabel: "Channels", singular: "Channel", plural: "Channels", statusLabels: {} },
  ops_files: { navLabel: "Operations Files", singular: "File", plural: "Files", statusLabels: {} },
  workspace_tasks: { navLabel: "Workspace Tasks", singular: "Task", plural: "Tasks", statusLabels: {} },
  office_config: { navLabel: "Office Config", singular: "Config", plural: "Configs", statusLabels: {} },
  roles: { navLabel: "Roles & Permissions", singular: "Role", plural: "Roles", statusLabels: {} },
  members: { navLabel: "Staff Management", singular: "Member", plural: "Members", statusLabels: {} },
  custom_fields: { navLabel: "Custom Fields", singular: "Field", plural: "Fields", statusLabels: {} },
  settings: { navLabel: "Settings", singular: "Setting", plural: "Settings", statusLabels: {} },
  theme: { navLabel: "Theme", singular: "Theme", plural: "Themes", statusLabels: {} },
  invoice_templates: { navLabel: "Invoice Templates", singular: "Template", plural: "Templates", statusLabels: {} },
  dashboard_config: { navLabel: "Dashboard Config", singular: "Dashboard", plural: "Dashboards", statusLabels: {} },
};

function cleanLabel(value: string | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Resolves tenant-wide labels over Qrew English defaults. */
export function resolveEffectiveTenantLabels(
  overrides: TenantLabelsInput = {}
): ResolvedTenantLabels {
  const dict = buildTerms(overrides);
  return {
    tenant: dict.tenant || DEFAULT_TERMS.tenant,
    tenants: dict.tenants || DEFAULT_TERMS.tenants,
    office: dict.office || DEFAULT_TERMS.office,
    offices: dict.offices || DEFAULT_TERMS.offices,
    member: dict.member || DEFAULT_TERMS.member,
    members: dict.members || DEFAULT_TERMS.members,
  };
}

/** Resolves effective labels for a single module: office overrides > tenant labels > defaults. */
export function resolveEffectiveModuleLabels(
  moduleKey: OfficeModuleKey,
  officeOverrides: ModuleLabelsInput = {},
  tenantLabels?: ResolvedTenantLabels
): ResolvedModuleLabels {
  const base = DEFAULT_MODULE_LABELS[moduleKey];
  let defaultNav = base.navLabel;
  let defaultSingular = base.singular;
  let defaultPlural = base.plural;

  if (moduleKey === "members" && tenantLabels) {
    const dict = buildTerms(tenantLabels);
    defaultSingular = dict.Member;
    defaultPlural = dict.Members;
  } else if (moduleKey === "office_config" && tenantLabels) {
    const dict = buildTerms(tenantLabels);
    defaultNav = `${dict.Office} Config`;
  }

  const navLabel = cleanLabel(officeOverrides.navLabel) ?? defaultNav;
  const singular = cleanLabel(officeOverrides.singular) ?? defaultSingular;
  const plural = cleanLabel(officeOverrides.plural) ?? defaultPlural;

  const statusDefaults = MODULE_STATUS_DEFAULTS[moduleKey] ?? {};
  const statusLabels: Record<string, string> = {};
  for (const [k, defVal] of Object.entries(statusDefaults)) {
    statusLabels[k] = cleanLabel(officeOverrides.statusLabels?.[k]) ?? defVal;
  }
  if (officeOverrides.statusLabels) {
    for (const [k, val] of Object.entries(officeOverrides.statusLabels)) {
      if (!(k in statusLabels)) {
        const cleaned = cleanLabel(val);
        if (cleaned) statusLabels[k] = cleaned;
      }
    }
  }

  return {
    navLabel,
    singular,
    plural,
    statusLabels,
  };
}

export function getDefaultModuleSettings(moduleKey: OfficeModuleKey): Record<string, unknown> {
  if (moduleKey === "orders") return { ...DEFAULT_ORDERS_SETTINGS };
  if (moduleKey === "inventory") return { ...DEFAULT_INVENTORY_SETTINGS };
  return {};
}

export function getModuleCustomFieldEntities(
  moduleKey: OfficeModuleKey
): readonly CustomFieldEntity[] {
  return MODULE_CUSTOM_FIELD_ENTITIES[moduleKey] ?? [];
}

export function isConfigurableFeatureModule(moduleKey: OfficeModuleKey): boolean {
  return CONFIGURABLE_FEATURE_MODULES.includes(moduleKey);
}
