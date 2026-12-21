import {
  OFFICE_MODULE_DEPENDENCIES,
  RESERVED_OFFICE_MODULE_DEPENDENCIES,
  type OfficeModuleKey,
  type OfficeModuleStateDto,
  type ReservedOfficeModuleKey,
} from "@/contracts";
import { getModuleLabelEntry } from "@/lib/module-labels";
import type { TermsDictionary } from "@/lib/terms";

export interface OfficeModuleCatalogEntry {
  readonly moduleKey: OfficeModuleKey;
  readonly name: string;
  readonly description: string;
  readonly disableImpact: string;
  readonly dependsOn: readonly OfficeModuleKey[];
}

export interface ReservedModuleCatalogEntry {
  readonly moduleKey: ReservedOfficeModuleKey;
  readonly name: string;
  readonly description: string;
  readonly dependsOn: readonly string[];
}

export function getOfficeModuleCatalog(
  terms: TermsDictionary,
  moduleLabels?: Readonly<Partial<Record<OfficeModuleKey, Readonly<Record<string, string>>>>>
): readonly OfficeModuleCatalogEntry[] {
  const labelFor = (key: OfficeModuleKey, fallback: string) =>
    moduleLabels?.[key]?.nav ?? fallback;
  const clientsEntry = getModuleLabelEntry(moduleLabels, "clients");
  const clientsLabel = clientsEntry.nav;
  const clientsPluralLower = clientsEntry.plural.toLowerCase();
  const productsLabel = labelFor("products", "Products");
  const inventoryLabel = labelFor("inventory", "Inventory");
  const ordersLabel = labelFor("orders", "Orders");
  const suppliersLabel = labelFor("suppliers", "Suppliers");
  const channelsLabel = labelFor("channels", "Channels");
  const opsFilesLabel = labelFor("ops_files", "Operations Files");
  const tasksLabel = labelFor("workspace_tasks", "Workspace Tasks");
  const walletsLabel = labelFor("wallets", "Wallets");
  const expensesLabel = labelFor("expenses", "Expenses");
  const financesLabel = labelFor("finances", "Finances");
  const invoicesLabel = labelFor("invoices", "Invoices");

  const entries: Omit<OfficeModuleCatalogEntry, "dependsOn">[] = [
    {
      moduleKey: "products",
      name: productsLabel,
      description: `Product catalog, variants, and product images for this ${terms.office}.`,
      disableImpact: `Turning off ${productsLabel} hides product routes and requires dependent modules (${inventoryLabel}, ${ordersLabel}, ${suppliersLabel}, ${channelsLabel}) to be off in this ${terms.office}.`,
    },
    {
      moduleKey: "inventory",
      name: inventoryLabel,
      description: `Stock levels, low-stock alerts, and stock movements for this ${terms.office}.`,
      disableImpact: `Turning off ${inventoryLabel} hides inventory routes and requires ${ordersLabel} to be off in this ${terms.office}.`,
    },
    {
      moduleKey: "clients",
      name: clientsLabel,
      description: `Directory and profiles for ${clientsPluralLower} in this ${terms.office}.`,
      disableImpact: `Turning off ${clientsLabel} hides ${clientsPluralLower} routes and requires ${ordersLabel} and ${financesLabel} to be off in this ${terms.office}.`,
    },
    {
      moduleKey: "orders",
      name: ordersLabel,
      description: `Order intake, fulfillment, and courier tracking for this ${terms.office}.`,
      disableImpact: `Turning off ${ordersLabel} hides order routes and requires ${channelsLabel} to be off in this ${terms.office}.`,
    },
    {
      moduleKey: "suppliers",
      name: suppliersLabel,
      description: `Vendor and supplier records for this ${terms.office}.`,
      disableImpact: `Turning off ${suppliersLabel} hides supplier navigation and blocks supplier routes in this ${terms.office}.`,
    },
    {
      moduleKey: "channels",
      name: channelsLabel,
      description: `External sales channel connections and sync for this ${terms.office}.`,
      disableImpact: `Turning off ${channelsLabel} hides sales-channel routes in this ${terms.office}.`,
    },
    {
      moduleKey: "ops_files",
      name: opsFilesLabel,
      description: `Operational file tracking and stage workflows for this ${terms.office}.`,
      disableImpact: `Turning off ${opsFilesLabel} hides file navigation and blocks file routes in this ${terms.office}.`,
    },
    {
      moduleKey: "workspace_tasks",
      name: tasksLabel,
      description: `Task queues and operational assignments for this ${terms.office}.`,
      disableImpact: `Turning off ${tasksLabel} hides task queue features in this ${terms.office}.`,
    },
    {
      moduleKey: "wallets",
      name: walletsLabel,
      description: `${terms.Member} wallets, requisitions and balances for this ${terms.office}.`,
      disableImpact: `Turning off ${walletsLabel} hides wallet and requisition features and requires ${expensesLabel} to be off in this ${terms.office}.`,
    },
    {
      moduleKey: "expenses",
      name: expensesLabel,
      description: `Expenses paid from wallets and expense categories for this ${terms.office}.`,
      disableImpact: `Turning off ${expensesLabel} hides expense features in this ${terms.office}.`,
    },
    {
      moduleKey: "finances",
      name: financesLabel,
      description: `Client ledger, payments and client credit for this ${terms.office}.`,
      disableImpact: `Turning off ${financesLabel} hides client ledger features in this ${terms.office}.`,
    },
    {
      moduleKey: "invoices",
      name: invoicesLabel,
      description: `Invoices with calculated totals and PDF export for this ${terms.office}.`,
      disableImpact: `Turning off ${invoicesLabel} hides invoice features and requires Invoice Templates to be off in this ${terms.office}.`,
    },
    {
      moduleKey: "office_config",
      name: `${terms.Office} Config`,
      description: `Configuration center for ${terms.office} roles, custom fields, templates, and theme defaults.`,
      disableImpact: `Turning off ${terms.Office} Config hides the entire ${terms.Office} Configuration Center and requires dependent modules (Roles & Permissions, Custom Fields, Theme, Invoice Templates, Dashboard Config) to be off in this ${terms.office}.`,
    },
    {
      moduleKey: "roles",
      name: "Roles & Permissions",
      description: `Custom role studio and permission assignment for this ${terms.office}.`,
      disableImpact: `Turning off Roles & Permissions hides the role studio in ${terms.Office} Config.`,
    },
    {
      moduleKey: "members",
      name: "Staff Management",
      description: `Staff directory and ${terms.member} management for this ${terms.office}.`,
      disableImpact: `Turning off Staff Management hides staff management routes in ${terms.Office} Admin.`,
    },
    {
      moduleKey: "custom_fields",
      name: "Custom Fields",
      description: `Custom field definitions for products, variants, and ${clientsPluralLower} in this ${terms.office}.`,
      disableImpact: `Turning off Custom Fields hides custom field configuration in ${terms.Office} Config.`,
    },
    {
      moduleKey: "settings",
      name: "Settings",
      description: `General configuration and operating defaults for this ${terms.office}.`,
      disableImpact: `Turning off Settings hides settings configuration for this ${terms.office}.`,
    },
    {
      moduleKey: "theme",
      name: "Theme",
      description: `Appearance preset and color mode defaults for this ${terms.office}.`,
      disableImpact: `Turning off Theme hides ${terms.office} theme defaults in ${terms.Office} Config.`,
    },
    {
      moduleKey: "invoice_templates",
      name: "Invoice Templates",
      description: `Printable and custom invoice templates for this ${terms.office}.`,
      disableImpact: `Turning off Invoice Templates hides invoice template configuration in ${terms.Office} Config.`,
    },
    {
      moduleKey: "dashboard_config",
      name: "Dashboard Config",
      description: `Dashboard layout and section configuration for this ${terms.office}.`,
      disableImpact: `Turning off Dashboard Config hides dashboard configuration in ${terms.Office} Config.`,
    },
  ];

  return entries.map((entry) => ({
    ...entry,
    dependsOn: OFFICE_MODULE_DEPENDENCIES[entry.moduleKey],
  }));
}

export function getReservedModuleCatalog(
  terms: TermsDictionary
): readonly ReservedModuleCatalogEntry[] {
  const entries: Array<Omit<ReservedModuleCatalogEntry, "dependsOn">> = [
    {
      moduleKey: "analytics",
      name: "Analytics",
      description: `Sales, stock, and fulfillment reporting for this ${terms.office}.`,
    },
    {
      moduleKey: "reviews",
      name: "Reviews",
      description: `Product ratings and feedback moderation for this ${terms.office}.`,
    },
    {
      moduleKey: "delivery",
      name: "Delivery",
      description: `Courier dispatch and delivery tracking for this ${terms.office}.`,
    },
    {
      moduleKey: "returns",
      name: "Returns",
      description: `Order returns and refund processing for this ${terms.office}.`,
    },
    {
      moduleKey: "promotions",
      name: "Promotions",
      description: `Discounts, coupons, and campaign pricing for this ${terms.office}.`,
    },
    {
      moduleKey: "quotations",
      name: "Quotations",
      description: `Customer quotes and estimates for this ${terms.office}.`,
    },
  ];
  return entries.map((entry) => ({
    ...entry,
    dependsOn: RESERVED_OFFICE_MODULE_DEPENDENCIES[entry.moduleKey],
  }));
}

export function getMissingDependencies(
  moduleKey: OfficeModuleKey,
  enabledKeys: ReadonlySet<OfficeModuleKey>
): OfficeModuleKey[] {
  return OFFICE_MODULE_DEPENDENCIES[moduleKey].filter((dep) => !enabledKeys.has(dep));
}

export function getEnabledDependents(
  moduleKey: OfficeModuleKey,
  enabledKeys: ReadonlySet<OfficeModuleKey>
): OfficeModuleKey[] {
  const dependents: OfficeModuleKey[] = [];
  for (const [candidate, deps] of Object.entries(OFFICE_MODULE_DEPENDENCIES) as Array<
    [OfficeModuleKey, readonly OfficeModuleKey[]]
  >) {
    if (enabledKeys.has(candidate) && deps.includes(moduleKey)) {
      dependents.push(candidate);
    }
  }
  return dependents;
}

export interface OfficeModuleGroups {
  /** Granted by the plan: switchable (when the tenant allows toggling), listed first. */
  readonly granted: readonly OfficeModuleCatalogEntry[];
  /** Not granted: shown muted without a switch, listed after the granted modules. */
  readonly notGranted: readonly OfficeModuleCatalogEntry[];
}

/** Splits the catalog by plan grant, keeping catalog order. A module the API omits is not granted. */
export function groupModulesByGrant(
  catalog: readonly OfficeModuleCatalogEntry[],
  states: readonly Pick<OfficeModuleStateDto, "moduleKey" | "granted">[]
): OfficeModuleGroups {
  const grantedKeys = new Set(states.filter((s) => s.granted).map((s) => s.moduleKey));
  return {
    granted: catalog.filter((entry) => grantedKeys.has(entry.moduleKey)),
    notGranted: catalog.filter((entry) => !grantedKeys.has(entry.moduleKey)),
  };
}

export function getModulesPageDescription(terms: TermsDictionary, allowModuleToggle: boolean): string {
  return allowModuleToggle
    ? `Turn subscribed modules on or off for this ${terms.office}. Changes apply immediately to navigation and route access.`
    : `See which modules are active for this ${terms.office}. Navigation and route access follow your Qrew plan.`;
}

export function formatModuleEnabledMeta(dto: { readonly enabledAt: string | null }): string {
  const raw = dto.enabledAt?.trim();
  if (!raw) return "Enabled";
  const date = new Date(raw);
  const formattedDate = Number.isNaN(date.getTime())
    ? raw
    : date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  return `Enabled on ${formattedDate}`;
}
