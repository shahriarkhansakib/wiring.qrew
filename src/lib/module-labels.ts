import {
  MODULE_LABEL_DEFAULTS,
  type CustomFieldEntity,
  type InventoryModuleConfig,
  type OfficeModuleKey,
  type OrdersModuleConfig,
} from "@/contracts";

/** All customer-facing feature modules that have a dedicated per-module config page. */
export const CONFIGURABLE_FEATURE_MODULES: readonly OfficeModuleKey[] = [
  "clients",
  "products",
  "inventory",
  "orders",
  "finances",
  "invoices",
  "suppliers",
  "channels",
  "ops_files",
  "workspace_tasks",
  "wallets",
  "expenses",
];

/** Canonical `/office-config/<t>/<o>/<view>` slug for each configurable module. */
export const MODULE_CONFIG_VIEW_BY_KEY: Readonly<Partial<Record<OfficeModuleKey, string>>> = {
  clients: "clients-config",
  products: "products-config",
  inventory: "inventory-config",
  orders: "orders-config",
  finances: "finances-config",
  invoices: "invoices-config",
  suppliers: "suppliers-config",
  channels: "channels-config",
  ops_files: "ops-files-config",
  workspace_tasks: "workspace-tasks-config",
  wallets: "wallets-config",
  expenses: "expenses-config",
};

/** Maps `/office-config/<t>/<o>/<view>` (including legacy aliases) to `OfficeModuleKey`. */
export const MODULE_KEY_BY_CONFIG_VIEW: Readonly<Record<string, OfficeModuleKey>> = {
  "clients-config": "clients",
  "customers-config": "clients",
  "products-config": "products",
  "inventory-config": "inventory",
  "orders-config": "orders",
  "finances-config": "finances",
  "invoices-config": "invoices",
  "suppliers-config": "suppliers",
  "channels-config": "channels",
  "ops-files-config": "ops_files",
  "files-config": "ops_files",
  "workspace-tasks-config": "workspace_tasks",
  "wallets-config": "wallets",
  "expenses-config": "expenses",
};

export interface ModuleNumberingMeta {
  readonly defaultFormat: string;
  readonly sectionTitle: string;
  readonly prefixFallbackFormat?: string;
}

/** Shared number-format editor defaults per module (orders keeps its prefix-only field). */
export const MODULE_NUMBERING_DEFAULTS: Readonly<
  Partial<Record<OfficeModuleKey, ModuleNumberingMeta>>
> = {
  wallets: { defaultFormat: "REQ-{SEQ:4}", sectionTitle: "Requisition Numbering" },
  expenses: { defaultFormat: "EXP-{SEQ:4}", sectionTitle: "Expense Numbering" },
  finances: { defaultFormat: "MR-{SEQ:4}", sectionTitle: "Money Receipt Numbering" },
  ops_files: {
    defaultFormat: "FILE-{SEQ:4}",
    sectionTitle: "File Numbering",
    prefixFallbackFormat: "{PREFIX}-{SEQ:4}",
  },
};

/** Custom field entities owned by each module's config page. */
export const MODULE_CUSTOM_FIELD_ENTITIES: Readonly<
  Partial<Record<OfficeModuleKey, readonly CustomFieldEntity[]>>
> = {
  products: ["product", "variant"],
  clients: ["customer"],
  ops_files: ["file"],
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

/** Modules whose contract holds only a navigation label: no nouns and no settings yet. */
export function hasOnlyNavLabel(moduleKey: OfficeModuleKey): boolean {
  return !("singular" in MODULE_LABEL_DEFAULTS[moduleKey]);
}
