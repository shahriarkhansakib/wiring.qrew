import {
  MODULE_LABEL_DEFAULTS,
  type CustomFieldEntity,
  type InventoryModuleConfig,
  type OfficeModuleKey,
  type OrdersModuleConfig,
} from "@/contracts";

/** All 8 customer-facing feature modules that have a dedicated per-module config page. */
export const CONFIGURABLE_FEATURE_MODULES: readonly OfficeModuleKey[] = [
  "clients",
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
  clients: "clients-config",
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
  "clients-config": "clients",
  "customers-config": "clients",
  "products-config": "products",
  "inventory-config": "inventory",
  "orders-config": "orders",
  "suppliers-config": "suppliers",
  "channels-config": "channels",
  "ops-files-config": "ops_files",
  "files-config": "ops_files",
  "workspace-tasks-config": "workspace_tasks",
};

/**
 * Modules whose status names are edited on their own Status page
 * (`/office-config/<t>/<o>/<view>`), not on the module's labels page.
 */
export const MODULE_STATUS_VIEW_BY_KEY: Readonly<Partial<Record<OfficeModuleKey, string>>> = {
  orders: "orders-statuses",
};

export const MODULE_KEY_BY_STATUS_VIEW: Readonly<Record<string, OfficeModuleKey>> = {
  "orders-statuses": "orders",
};

/** Custom field entities owned by each module's config page. */
export const MODULE_CUSTOM_FIELD_ENTITIES: Readonly<
  Partial<Record<OfficeModuleKey, readonly CustomFieldEntity[]>>
> = {
  products: ["product", "variant"],
  clients: ["customer"],
};

export const ORDER_STATUS_KEYS = [
  "status.pending",
  "status.confirmed",
  "status.shipped",
  "status.delivered",
  "status.cancelled",
] as const;

export const DEFAULT_ORDERS_CONFIG: OrdersModuleConfig = {
  numbering: { prefix: "ORD-" },
  defaultDeliveryFeeMinor: 0,
};

export const DEFAULT_INVENTORY_CONFIG: InventoryModuleConfig = {
  defaultLowStockThreshold: 10,
};

export interface ResolvedModuleLabelEntry {
  readonly nav: string;
  readonly singular: string;
  readonly plural: string;
  readonly statusLabels: Readonly<Record<string, string>>;
}

export function getModuleLabelEntry(
  labelsMap: Readonly<Partial<Record<OfficeModuleKey, Readonly<Record<string, string>>>>> | undefined,
  moduleKey: OfficeModuleKey
): ResolvedModuleLabelEntry {
  const defaults = MODULE_LABEL_DEFAULTS[moduleKey] as Readonly<Record<string, string>>;
  const custom = labelsMap?.[moduleKey] ?? {};

  const nav = custom.nav ?? defaults.nav ?? moduleKey;
  const singular = custom.singular ?? defaults.singular ?? nav;
  const plural = custom.plural ?? defaults.plural ?? nav;

  const statusLabels: Record<string, string> = {};
  for (const [k, defVal] of Object.entries(defaults)) {
    if (k.startsWith("status.")) {
      statusLabels[k] = custom[k] ?? defVal;
    }
  }

  return { nav, singular, plural, statusLabels };
}

export function getModuleCustomFieldEntities(
  moduleKey: OfficeModuleKey
): readonly CustomFieldEntity[] {
  return MODULE_CUSTOM_FIELD_ENTITIES[moduleKey] ?? [];
}

export function isConfigurableFeatureModule(moduleKey: OfficeModuleKey): boolean {
  return CONFIGURABLE_FEATURE_MODULES.includes(moduleKey);
}
